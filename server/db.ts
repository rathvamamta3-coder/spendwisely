import crypto from 'node:crypto';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const dbPath = path.resolve(process.cwd(), 'spendwise.db');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bank_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    bank_name TEXT NOT NULL,
    masked_number TEXT NOT NULL,
    sync_type TEXT NOT NULL CHECK (sync_type IN ('CSV', 'AA')),
    consent_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (consent_status IN ('ACTIVE', 'PENDING', 'REVOKED')),
    consent_handle TEXT,
    last_synced_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    account_id INTEGER,
    date TEXT NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    type TEXT NOT NULL CHECK (type IN ('Income', 'Expense')),
    category TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'Manual' CHECK (source IN ('Manual', 'CSV', 'AA')),
    tx_hash TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES bank_accounts(id) ON DELETE SET NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_user_hash
    ON transactions (user_id, tx_hash)
    WHERE tx_hash IS NOT NULL;

  CREATE INDEX IF NOT EXISTS idx_transactions_user_date
    ON transactions (user_id, date DESC);

  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    month_year TEXT NOT NULL,
    limit_amount REAL NOT NULL CHECK (limit_amount > 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id, month_year),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'success', 'warning', 'alert')),
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function computeTxHash(date: string, amount: number, description: string): string {
  const normalized = `${date.trim()}|${Number(amount).toFixed(2)}|${description.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function maskAccountNumber(last4: string): string {
  const digits = last4.replace(/\D/g, '').slice(-4);
  if (digits.length !== 4) {
    throw new Error('Exactly 4 digits are required for masked account identification.');
  }
  return `XXXX${digits}`;
}

export function createNotification(
  userId: number,
  title: string,
  message: string,
  level: 'info' | 'success' | 'warning' | 'alert' = 'info'
): void {
  db.prepare(
    'INSERT INTO notifications (user_id, title, message, level) VALUES (?, ?, ?, ?)'
  ).run(userId, title, message, level);
}

export function evaluateBudgetAlerts(userId: number, monthYear: string): void {
  const budgetRow = db
    .prepare('SELECT limit_amount FROM budgets WHERE user_id = ? AND month_year = ?')
    .get(userId, monthYear) as { limit_amount: number } | undefined;

  if (!budgetRow) return;

  const spendRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense' AND substr(date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { total: number };

  const pct = (spendRow.total / budgetRow.limit_amount) * 100;

  if (pct >= 100) {
    const title = `Budget Exceeded (${monthYear})`;
    const existing = db
      .prepare('SELECT id FROM notifications WHERE user_id = ? AND title = ? LIMIT 1')
      .get(userId, title);
    if (!existing) {
      createNotification(
        userId,
        title,
        `Monthly spending reached ₹${Math.round(spendRow.total).toLocaleString('en-IN')}, exceeding your ₹${Math.round(budgetRow.limit_amount).toLocaleString('en-IN')} budget (${Math.round(pct)}%).`,
        'alert'
      );
    }
  } else if (pct >= 80) {
    const title = `Budget Approaching Limit (${monthYear})`;
    const existing = db
      .prepare('SELECT id FROM notifications WHERE user_id = ? AND title = ? LIMIT 1')
      .get(userId, title);
    if (!existing) {
      createNotification(
        userId,
        title,
        `You have used ${Math.round(pct)}% (₹${Math.round(spendRow.total).toLocaleString('en-IN')}) of your ₹${Math.round(budgetRow.limit_amount).toLocaleString('en-IN')} monthly budget.`,
        'warning'
      );
    }
  }
}

export function getDemoUserId(): number {
  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get('arjun.mehta@spendwise.in') as { id: number } | undefined;

  if (existing) return existing.id;

  const demoSecret = crypto.randomBytes(24).toString('hex');
  const insertUser = db
    .prepare('INSERT INTO users (name, email, password_hash, currency) VALUES (?, ?, ?, ?)')
    .run('Arjun Mehta', 'arjun.mehta@spendwise.in', hashPassword(demoSecret), 'INR');

  const userId = Number(insertUser.lastInsertRowid);

  const hdfcInsert = db
    .prepare(
      `INSERT INTO bank_accounts (user_id, bank_name, masked_number, sync_type, consent_status, last_synced_at)
       VALUES (?, ?, ?, ?, 'ACTIVE', datetime('now'))`
    )
    .run(userId, 'HDFC Bank', 'XXXX4512', 'CSV');

  const sbiInsert = db
    .prepare(
      `INSERT INTO bank_accounts (user_id, bank_name, masked_number, sync_type, consent_status, consent_handle, last_synced_at)
       VALUES (?, ?, ?, ?, 'ACTIVE', ?, datetime('now'))`
    )
    .run(userId, 'State Bank of India', 'XXXX8821', 'AA', 'aa-consent-demo-8821');

  const hdfcId = Number(hdfcInsert.lastInsertRowid);
  const sbiId = Number(sbiInsert.lastInsertRowid);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const twoMonthsAgoDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const twoMonthsAgo = `${twoMonthsAgoDate.getFullYear()}-${String(twoMonthsAgoDate.getMonth() + 1).padStart(2, '0')}`;

  const seedTransactions: Array<{
    accountId: number | null;
    date: string;
    description: string;
    amount: number;
    type: 'Income' | 'Expense';
    category: string;
    payment_method: string;
    source: 'Manual' | 'CSV' | 'AA';
  }> = [
    {
      accountId: hdfcId,
      date: `${currentMonth}-01`,
      description: 'NEFT Salary Credit — Meridian Systems Pvt Ltd',
      amount: 85000,
      type: 'Income',
      category: 'Salary',
      payment_method: 'Net Banking',
      source: 'CSV',
    },
    {
      accountId: sbiId,
      date: `${currentMonth}-03`,
      description: 'House Rent Transfer — Koramangala',
      amount: 18500,
      type: 'Expense',
      category: 'Bills',
      payment_method: 'Net Banking',
      source: 'AA',
    },
    {
      accountId: hdfcId,
      date: `${currentMonth}-05`,
      description: 'BESCOM Electricity & Fiber Broadband',
      amount: 3420,
      type: 'Expense',
      category: 'Bills',
      payment_method: 'Google Pay',
      source: 'CSV',
    },
    {
      accountId: null,
      date: `${currentMonth}-06`,
      description: 'Freelance UI Audit — FinLedger Client',
      amount: 18500,
      type: 'Income',
      category: 'Freelancing',
      payment_method: 'PayPal',
      source: 'Manual',
    },
    {
      accountId: hdfcId,
      date: `${currentMonth}-08`,
      description: 'Swiggy Instamart & Dinner Orders',
      amount: 2480,
      type: 'Expense',
      category: 'Food',
      payment_method: 'Google Pay',
      source: 'CSV',
    },
    {
      accountId: sbiId,
      date: `${currentMonth}-10`,
      description: 'Namma Metro & Uber Airport Commute',
      amount: 1940,
      type: 'Expense',
      category: 'Travel',
      payment_method: 'PhonePe',
      source: 'AA',
    },
    {
      accountId: hdfcId,
      date: `${currentMonth}-11`,
      description: 'Amazon India — Desk Monitor Stand & Cables',
      amount: 4650,
      type: 'Expense',
      category: 'Shopping',
      payment_method: 'Credit Card',
      source: 'CSV',
    },
    {
      accountId: null,
      date: `${currentMonth}-12`,
      description: 'Apollo Pharmacy & Routine Health Check',
      amount: 2150,
      type: 'Expense',
      category: 'Healthcare',
      payment_method: 'Paytm',
      source: 'Manual',
    },
    {
      accountId: hdfcId,
      date: `${currentMonth}-13`,
      description: 'Zomato Weekend Lunch & Coffee',
      amount: 1380,
      type: 'Expense',
      category: 'Food',
      payment_method: 'Google Pay',
      source: 'CSV',
    },
    {
      accountId: null,
      date: `${currentMonth}-14`,
      description: 'Local Fresh Market Groceries',
      amount: 1120,
      type: 'Expense',
      category: 'Food',
      payment_method: 'Cash',
      source: 'Manual',
    },
    {
      accountId: sbiId,
      date: `${currentMonth}-15`,
      description: 'BookMyShow IMAX & Spotify Annual',
      amount: 1690,
      type: 'Expense',
      category: 'Entertainment',
      payment_method: 'Debit Card',
      source: 'AA',
    },
    {
      accountId: hdfcId,
      date: `${prevMonth}-01`,
      description: 'NEFT Salary Credit — Meridian Systems Pvt Ltd',
      amount: 85000,
      type: 'Income',
      category: 'Salary',
      payment_method: 'Net Banking',
      source: 'CSV',
    },
    {
      accountId: sbiId,
      date: `${prevMonth}-04`,
      description: 'House Rent Transfer — Koramangala',
      amount: 18500,
      type: 'Expense',
      category: 'Bills',
      payment_method: 'Net Banking',
      source: 'AA',
    },
    {
      accountId: hdfcId,
      date: `${prevMonth}-12`,
      description: 'Swiggy & BigBasket Monthly Groceries',
      amount: 6420,
      type: 'Expense',
      category: 'Food',
      payment_method: 'Google Pay',
      source: 'CSV',
    },
    {
      accountId: hdfcId,
      date: `${prevMonth}-18`,
      description: 'IndiGo Flight Booking — Pune Trip',
      amount: 7850,
      type: 'Expense',
      category: 'Travel',
      payment_method: 'Credit Card',
      source: 'CSV',
    },
    {
      accountId: null,
      date: `${prevMonth}-22`,
      description: 'Coursera Annual Certification Renewal',
      amount: 3999,
      type: 'Expense',
      category: 'Education',
      payment_method: 'Debit Card',
      source: 'Manual',
    },
    {
      accountId: hdfcId,
      date: `${twoMonthsAgo}-01`,
      description: 'NEFT Salary Credit — Meridian Systems Pvt Ltd',
      amount: 82000,
      type: 'Income',
      category: 'Salary',
      payment_method: 'Net Banking',
      source: 'CSV',
    },
    {
      accountId: sbiId,
      date: `${twoMonthsAgo}-05`,
      description: 'House Rent & Maintenance',
      amount: 18500,
      type: 'Expense',
      category: 'Bills',
      payment_method: 'Net Banking',
      source: 'AA',
    },
    {
      accountId: hdfcId,
      date: `${twoMonthsAgo}-15`,
      description: 'Dividend Payout — Index Fund',
      amount: 4200,
      type: 'Income',
      category: 'Investments',
      payment_method: 'Net Banking',
      source: 'CSV',
    },
    {
      accountId: null,
      date: `${twoMonthsAgo}-20`,
      description: 'Myntra & Reliance Digital Accessories',
      amount: 8400,
      type: 'Expense',
      category: 'Shopping',
      payment_method: 'PhonePe',
      source: 'Manual',
    },
  ];

  const insertTx = db.prepare(`
    INSERT OR IGNORE INTO transactions
      (user_id, account_id, date, description, amount, type, category, payment_method, source, tx_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const tx of seedTransactions) {
    const hash = computeTxHash(tx.date, tx.amount, tx.description);
    insertTx.run(
      userId,
      tx.accountId,
      tx.date,
      tx.description,
      tx.amount,
      tx.type,
      tx.category,
      tx.payment_method,
      tx.source,
      hash
    );
  }

  db.prepare(
    'INSERT OR IGNORE INTO budgets (user_id, month_year, limit_amount) VALUES (?, ?, ?)'
  ).run(userId, currentMonth, 45000);

  db.prepare(
    'INSERT OR IGNORE INTO budgets (user_id, month_year, limit_amount) VALUES (?, ?, ?)'
  ).run(userId, prevMonth, 42000);

  createNotification(
    userId,
    'Privacy-First Ledger Ready',
    'Your HDFC Bank (XXXX4512) and SBI (XXXX8821) records are masked and protected with duplicate detection.',
    'success'
  );
  evaluateBudgetAlerts(userId, currentMonth);

  return userId;
}
