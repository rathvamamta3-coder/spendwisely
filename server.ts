import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { createSessionToken, requireAuth } from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import {
  computeTxHash,
  createNotification,
  db,
  evaluateBudgetAlerts,
  getDemoUserId,
  hashPassword,
  maskAccountNumber,
  verifyPassword,
} from './server/db.ts';
import {
  fetchSandboxAATransactions,
  generateSampleStatementCsv,
  parseCsvBufferInMemory,
} from './server/parser.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));

// Zero-disk-storage multer configuration: CSV buffers stay strictly in memory and are discarded after parsing.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const VALID_TYPES = new Set(['Income', 'Expense']);
const VALID_CATEGORIES = new Set([
  'Food',
  'Shopping',
  'Travel',
  'Education',
  'Bills',
  'Healthcare',
  'Entertainment',
  'Salary',
  'Business',
  'Freelancing',
  'Investments',
  'Other',
]);
const VALID_METHODS = new Set([
  'Google Pay',
  'PhonePe',
  'Paytm',
  'PayPal',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'UPI',
  'Other',
]);

// --- Auth Routes ---

app.post('/api/auth/register', (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const passwordHash = hashPassword(password);
  const result = db
    .prepare('INSERT INTO users (name, email, password_hash, currency) VALUES (?, ?, ?, ?)')
    .run(name, email, passwordHash, 'INR');

  const userId = Number(result.lastInsertRowid);
  createNotification(
    userId,
    'Welcome to SpendWise',
    'Your privacy-first ledger is ready. Log your first transaction or import a CSV bank statement.',
    'info'
  );

  const user = db
    .prepare('SELECT id, name, email, currency, created_at FROM users WHERE id = ?')
    .get(userId);
  const token = createSessionToken(userId, email);

  res.status(201).json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare('SELECT id, name, email, password_hash, currency, created_at FROM users WHERE email = ?')
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        currency: string;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = createSessionToken(row.id, row.email);
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    currency: row.currency,
    created_at: row.created_at,
  };
  res.json({ token, user });
});

app.post('/api/auth/demo', (_req, res) => {
  const demoUserId = getDemoUserId();
  const user = db
    .prepare('SELECT id, name, email, currency, created_at FROM users WHERE id = ?')
    .get(demoUserId) as { id: number; name: string; email: string; currency: string; created_at: string };

  const token = createSessionToken(user.id, user.email);
  res.json({ token, user });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = db
    .prepare('SELECT id, name, email, currency, created_at FROM users WHERE id = ?')
    .get(req.userId!);
  res.json({ user });
});

// --- Dashboard Summary ---

app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  const totals = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 0) AS total_expenses
       FROM transactions
       WHERE user_id = ?`
    )
    .get(userId) as { total_income: number; total_expenses: number };

  const monthTotals = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 0) AS month_income,
        COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 0) AS month_expenses
       FROM transactions
       WHERE user_id = ? AND substr(date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { month_income: number; month_expenses: number };

  const budget =
    (db
      .prepare('SELECT * FROM budgets WHERE user_id = ? AND month_year = ?')
      .get(userId, monthYear) as
      | { id: number; user_id: number; month_year: string; limit_amount: number; created_at: string; updated_at: string }
      | undefined) ?? null;

  const budgetPercent = budget ? Math.round((monthTotals.month_expenses / budget.limit_amount) * 100) : 0;
  let budgetStatus: 'none' | 'normal' | 'warning' | 'exceeded' = 'none';
  if (budget) {
    if (budgetPercent >= 100) budgetStatus = 'exceeded';
    else if (budgetPercent >= 80) budgetStatus = 'warning';
    else budgetStatus = 'normal';
  }

  const categoryBreakdown = db
    .prepare(
      `SELECT category, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense' AND substr(date, 1, 7) = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(userId, monthYear);

  const paymentMethodBreakdown = db
    .prepare(
      `SELECT payment_method, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense' AND substr(date, 1, 7) = ?
       GROUP BY payment_method
       ORDER BY total DESC`
    )
    .all(userId, monthYear);

  const monthlyTrend = db
    .prepare(
      `SELECT
        substr(date, 1, 7) AS month,
        ROUND(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 2) AS expenses
       FROM transactions
       WHERE user_id = ?
       GROUP BY substr(date, 1, 7)
       ORDER BY month ASC
       LIMIT 6`
    )
    .all(userId);

  const recentTransactions = db
    .prepare(
      `SELECT t.*, b.bank_name, b.masked_number
       FROM transactions t
       LEFT JOIN bank_accounts b ON t.account_id = b.id
       WHERE t.user_id = ?
       ORDER BY t.date DESC, t.id DESC
       LIMIT 8`
    )
    .all(userId);

  const unreadRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(userId) as { cnt: number };

  res.json({
    month_year: monthYear,
    total_income: totals.total_income,
    total_expenses: totals.total_expenses,
    available_balance: totals.total_income - totals.total_expenses,
    month_income: monthTotals.month_income,
    month_expenses: monthTotals.month_expenses,
    budget,
    budget_percent: budgetPercent,
    budget_status: budgetStatus,
    category_breakdown: categoryBreakdown,
    payment_method_breakdown: paymentMethodBreakdown,
    monthly_trend: monthlyTrend,
    recent_transactions: recentTransactions,
    unread_notifications: unreadRow.cnt,
  });
});

// --- Transactions CRUD ---

app.get('/api/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const conditions = ['t.user_id = ?'];
  const params: Array<string | number> = [userId];

  const type = String(req.query.type ?? '').trim();
  if (type && VALID_TYPES.has(type)) {
    conditions.push('t.type = ?');
    params.push(type);
  }

  const category = String(req.query.category ?? '').trim();
  if (category && category !== 'All') {
    conditions.push('t.category = ?');
    params.push(category);
  }

  const paymentMethod = String(req.query.payment_method ?? '').trim();
  if (paymentMethod && paymentMethod !== 'All') {
    conditions.push('t.payment_method = ?');
    params.push(paymentMethod);
  }

  const source = String(req.query.source ?? '').trim();
  if (source && source !== 'All') {
    conditions.push('t.source = ?');
    params.push(source);
  }

  const fromDate = String(req.query.from ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    conditions.push('t.date >= ?');
    params.push(fromDate);
  }

  const toDate = String(req.query.to ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    conditions.push('t.date <= ?');
    params.push(toDate);
  }

  const month = String(req.query.month ?? '').trim();
  if (/^\d{4}-\d{2}$/.test(month)) {
    conditions.push('substr(t.date, 1, 7) = ?');
    params.push(month);
  }

  const q = String(req.query.q ?? '').trim();
  if (q) {
    conditions.push('(LOWER(t.description) LIKE ? OR LOWER(t.category) LIKE ?)');
    const pattern = `%${q.toLowerCase()}%`;
    params.push(pattern, pattern);
  }

  const sql = `
    SELECT t.*, b.bank_name, b.masked_number
    FROM transactions t
    LEFT JOIN bank_accounts b ON t.account_id = b.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY t.date DESC, t.id DESC
  `;

  const rows = db.prepare(sql).all(...params);
  res.json({ transactions: rows });
});

app.post('/api/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const date = String(req.body?.date ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const amount = Number(req.body?.amount);
  const type = String(req.body?.type ?? '').trim();
  const category = String(req.body?.category ?? 'Other').trim();
  const paymentMethod = String(req.body?.payment_method ?? 'UPI').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Please provide a valid date (YYYY-MM-DD).' });
    return;
  }
  if (!description || description.length < 2) {
    res.status(400).json({ error: 'Please enter a short description.' });
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Amount must be greater than zero.' });
    return;
  }
  if (!VALID_TYPES.has(type)) {
    res.status(400).json({ error: 'Type must be Income or Expense.' });
    return;
  }
  if (!VALID_CATEGORIES.has(category)) {
    res.status(400).json({ error: 'Invalid category selected.' });
    return;
  }
  if (!VALID_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Invalid payment method selected.' });
    return;
  }

  const txHash = computeTxHash(date, amount, description);
  const result = db
    .prepare(
      `INSERT INTO transactions
        (user_id, account_id, date, description, amount, type, category, payment_method, source, tx_hash)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, 'Manual', ?)`
    )
    .run(userId, date, description, Number(amount.toFixed(2)), type, category, paymentMethod, txHash);

  createNotification(
    userId,
    `${type} Recorded`,
    `${type === 'Income' ? '+' : '-'}₹${amount.toLocaleString('en-IN')} (${category}) via ${paymentMethod}`,
    type === 'Income' ? 'success' : 'info'
  );

  if (type === 'Expense') {
    evaluateBudgetAlerts(userId, date.slice(0, 7));
  }

  const created = db.prepare('SELECT * FROM transactions WHERE id = ?').get(Number(result.lastInsertRowid));
  res.status(201).json({ transaction: created });
});

app.put('/api/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const txId = Number(req.params.id);
  const existing = db
    .prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?')
    .get(txId, userId) as { id: number; date: string; type: string } | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }

  const date = String(req.body?.date ?? existing.date).trim();
  const description = String(req.body?.description ?? '').trim();
  const amount = Number(req.body?.amount);
  const type = String(req.body?.type ?? existing.type).trim();
  const category = String(req.body?.category ?? 'Other').trim();
  const paymentMethod = String(req.body?.payment_method ?? 'Other').trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !description || !Number.isFinite(amount) || amount <= 0) {
    res.status(400).json({ error: 'Invalid transaction update fields.' });
    return;
  }
  if (!VALID_TYPES.has(type) || !VALID_CATEGORIES.has(category) || !VALID_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Invalid type, category, or payment method.' });
    return;
  }

  const txHash = computeTxHash(date, amount, description);
  db.prepare(
    `UPDATE transactions
     SET date = ?, description = ?, amount = ?, type = ?, category = ?, payment_method = ?, tx_hash = ?
     WHERE id = ? AND user_id = ?`
  ).run(date, description, Number(amount.toFixed(2)), type, category, paymentMethod, txHash, txId, userId);

  if (type === 'Expense') {
    evaluateBudgetAlerts(userId, date.slice(0, 7));
  }

  const updated = db.prepare('SELECT * FROM transactions WHERE id = ? AND user_id = ?').get(txId, userId);
  res.json({ transaction: updated });
});

app.delete('/api/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const txId = Number(req.params.id);
  const result = db
    .prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?')
    .run(txId, userId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Transaction not found.' });
    return;
  }
  res.json({ deleted: true });
});

// --- Bank Import (Tier 1: Zero-Disk-Storage CSV & Tier 2: RBI AA Sandbox) ---

app.get('/api/import/sample-csv', (_req, res) => {
  const csv = generateSampleStatementCsv();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="spendwise-sample-statement.csv"');
  res.send(csv);
});

app.post(
  '/api/import/csv-preview',
  requireAuth,
  upload.single('file'),
  (req: AuthenticatedRequest, res) => {
    const userId = req.userId!;
    const bankName = String(req.body?.bank_name ?? '').trim();
    const last4 = String(req.body?.last4 ?? '').trim();

    if (!bankName) {
      res.status(400).json({ error: 'Please select a bank name.' });
      return;
    }
    let maskedNumber: string;
    try {
      maskedNumber = maskAccountNumber(last4);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid last 4 digits.' });
      return;
    }

    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: 'Please attach a CSV statement file.' });
      return;
    }

    try {
      // Buffer is read directly in memory and garbage collected immediately after parsing.
      const rows = parseCsvBufferInMemory(userId, req.file.buffer);
      res.json({
        bank_name: bankName,
        masked_number: maskedNumber,
        sync_type: 'CSV',
        rows,
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse CSV statement.',
      });
    }
  }
);

app.post('/api/aa/initiate', requireAuth, (req: AuthenticatedRequest, res) => {
  const bankName = String(req.body?.bank_name ?? '').trim();
  const last4 = String(req.body?.last4 ?? '').trim();
  const mobile = String(req.body?.mobile ?? '').trim();

  if (!bankName) {
    res.status(400).json({ error: 'Please select your bank.' });
    return;
  }
  let maskedNumber: string;
  try {
    maskedNumber = maskAccountNumber(last4);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid last 4 digits.' });
    return;
  }
  if (!/^\d{10}$/.test(mobile.replace(/\D/g, '').slice(-10))) {
    res.status(400).json({ error: 'Enter a valid 10-digit mobile number linked with your bank.' });
    return;
  }

  const consentHandle = `aa-${crypto.randomBytes(6).toString('hex')}`;
  const mode =
    process.env.SETU_AA_CLIENT_ID && process.env.SETU_AA_CLIENT_SECRET
      ? 'setu-sandbox'
      : 'interactive-sandbox';

  res.json({
    consent_handle: consentHandle,
    bank_name: bankName,
    masked_number: maskedNumber,
    mode,
    consent_window_days: 30,
  });
});

app.post('/api/aa/fetch', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const bankName = String(req.body?.bank_name ?? '').trim();
  const last4 = String(req.body?.last4 ?? '').trim();
  const otp = String(req.body?.otp ?? '').trim();
  const consentHandle = String(req.body?.consent_handle ?? '').trim();

  if (!bankName || !consentHandle) {
    res.status(400).json({ error: 'Missing bank or consent handle.' });
    return;
  }
  if (!/^\d{6}$/.test(otp)) {
    res.status(400).json({ error: 'Please enter the 6-digit sandbox OTP (123456) on the consent screen.' });
    return;
  }

  let maskedNumber: string;
  try {
    maskedNumber = maskAccountNumber(last4);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid last 4 digits.' });
    return;
  }

  const rows = fetchSandboxAATransactions(userId, bankName);
  res.json({
    bank_name: bankName,
    masked_number: maskedNumber,
    sync_type: 'AA',
    consent_handle: consentHandle,
    rows,
  });
});

app.post('/api/import/confirm', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const bankName = String(req.body?.bank_name ?? '').trim();
  const maskedNumber = String(req.body?.masked_number ?? '').trim();
  const syncType = req.body?.sync_type === 'AA' ? 'AA' : 'CSV';
  const consentHandle = req.body?.consent_handle ? String(req.body.consent_handle) : null;
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];

  if (!bankName || !/^XXXX\d{4}$/.test(maskedNumber)) {
    res.status(400).json({ error: 'Masked account number (XXXX1234) and bank name are required.' });
    return;
  }
  if (!rows.length) {
    res.status(400).json({ error: 'No transactions selected for import.' });
    return;
  }

  let importedCount = 0;
  let skippedDuplicates = 0;
  const affectedMonths = new Set<string>();

  db.exec('BEGIN');
  try {
    let account = db
      .prepare(
        'SELECT id FROM bank_accounts WHERE user_id = ? AND bank_name = ? AND masked_number = ?'
      )
      .get(userId, bankName, maskedNumber) as { id: number } | undefined;

    let accountId: number;
    if (!account) {
      const accRes = db
        .prepare(
          `INSERT INTO bank_accounts
            (user_id, bank_name, masked_number, sync_type, consent_status, consent_handle, last_synced_at)
           VALUES (?, ?, ?, ?, 'ACTIVE', ?, datetime('now'))`
        )
        .run(userId, bankName, maskedNumber, syncType, consentHandle);
      accountId = Number(accRes.lastInsertRowid);
    } else {
      accountId = account.id;
      db.prepare(
        `UPDATE bank_accounts
         SET sync_type = ?, consent_status = 'ACTIVE', consent_handle = COALESCE(?, consent_handle), last_synced_at = datetime('now')
         WHERE id = ? AND user_id = ?`
      ).run(syncType, consentHandle, accountId, userId);
    }

    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO transactions
        (user_id, account_id, date, description, amount, type, category, payment_method, source, tx_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const item of rows) {
      const date = String(item?.date ?? '').trim();
      const description = String(item?.description ?? '').trim();
      const amount = Number(item?.amount);
      const type = String(item?.type ?? '').trim();
      const category = String(item?.category ?? 'Other').trim();
      const paymentMethod = String(item?.payment_method ?? 'Other').trim();

      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !description ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !VALID_TYPES.has(type) ||
        !VALID_CATEGORIES.has(category) ||
        !VALID_METHODS.has(paymentMethod)
      ) {
        continue;
      }

      const txHash = computeTxHash(date, amount, description);
      const insertResult = insertStmt.run(
        userId,
        accountId,
        date,
        description,
        Number(amount.toFixed(2)),
        type,
        category,
        paymentMethod,
        syncType,
        txHash
      );

      if (insertResult.changes > 0) {
        importedCount += 1;
        if (type === 'Expense') {
          affectedMonths.add(date.slice(0, 7));
        }
      } else {
        skippedDuplicates += 1;
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to save imported transactions.',
    });
    return;
  }

  for (const month of affectedMonths) {
    evaluateBudgetAlerts(userId, month);
  }

  createNotification(
    userId,
    `${syncType} Statement Imported`,
    `Imported ${importedCount} transactions for ${bankName} (${maskedNumber})${skippedDuplicates > 0 ? ` · ${skippedDuplicates} duplicates skipped` : ''}.`,
    'success'
  );

  res.json({
    imported_count: importedCount,
    skipped_duplicates: skippedDuplicates,
  });
});

// --- Linked Bank Accounts & Revocation ---

app.get('/api/accounts', requireAuth, (req: AuthenticatedRequest, res) => {
  const accounts = db
    .prepare('SELECT * FROM bank_accounts WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.userId!);
  res.json({ accounts });
});

app.post('/api/aa/revoke/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const accountId = Number(req.params.id);
  const account = db
    .prepare('SELECT * FROM bank_accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId) as { id: number; bank_name: string; masked_number: string } | undefined;

  if (!account) {
    res.status(404).json({ error: 'Bank account not found.' });
    return;
  }

  db.prepare(
    `UPDATE bank_accounts SET consent_status = 'REVOKED' WHERE id = ? AND user_id = ?`
  ).run(accountId, userId);

  createNotification(
    userId,
    'Bank Sync Disconnected',
    `Account Aggregator consent revoked for ${account.bank_name} (${account.masked_number}). Existing records remain intact.`,
    'info'
  );

  res.json({ revoked: true });
});

app.delete('/api/accounts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const accountId = Number(req.params.id);
  const account = db
    .prepare('SELECT bank_name, masked_number FROM bank_accounts WHERE id = ? AND user_id = ?')
    .get(accountId, userId) as { bank_name: string; masked_number: string } | undefined;

  if (!account) {
    res.status(404).json({ error: 'Linked bank account was already removed.' });
    return;
  }

  db.prepare('DELETE FROM bank_accounts WHERE id = ? AND user_id = ?').run(accountId, userId);
  createNotification(
    userId,
    'Bank Account Removed',
    `Disconnected ${account.bank_name} (${account.masked_number}) from SpendWise.`,
    'info'
  );
  res.json({ deleted: true });
});

// --- Budgets ---

app.get('/api/budgets', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  const budget =
    db
      .prepare('SELECT * FROM budgets WHERE user_id = ? AND month_year = ?')
      .get(userId, monthYear) ?? null;

  const spendRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS spent
       FROM transactions
       WHERE user_id = ? AND type = 'Expense' AND substr(date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { spent: number };

  const allBudgets = db
    .prepare(
      `SELECT b.*,
        COALESCE((
          SELECT SUM(t.amount)
          FROM transactions t
          WHERE t.user_id = b.user_id AND t.type = 'Expense' AND substr(t.date, 1, 7) = b.month_year
        ), 0) AS spent_amount
       FROM budgets b
       WHERE b.user_id = ?
       ORDER BY b.month_year DESC`
    )
    .all(userId);

  const categoryBreakdown = db
    .prepare(
      `SELECT category, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense' AND substr(date, 1, 7) = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(userId, monthYear);

  res.json({
    month_year: monthYear,
    budget,
    spent: spendRow.spent,
    history: allBudgets,
    category_breakdown: categoryBreakdown,
  });
});

app.post('/api/budgets', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const monthYear = String(req.body?.month_year ?? '').trim();
  const limitAmount = Number(req.body?.limit_amount);

  if (!/^\d{4}-\d{2}$/.test(monthYear)) {
    res.status(400).json({ error: 'Valid month (YYYY-MM) is required.' });
    return;
  }
  if (!Number.isFinite(limitAmount) || limitAmount <= 0) {
    res.status(400).json({ error: 'Monthly budget limit must be greater than zero.' });
    return;
  }

  db.prepare(
    `INSERT INTO budgets (user_id, month_year, limit_amount)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id, month_year)
     DO UPDATE SET limit_amount = excluded.limit_amount, updated_at = datetime('now')`
  ).run(userId, monthYear, Number(limitAmount.toFixed(2)));

  evaluateBudgetAlerts(userId, monthYear);
  createNotification(
    userId,
    'Monthly Budget Updated',
    `Set ${monthYear} spending limit to ₹${Math.round(limitAmount).toLocaleString('en-IN')}.`,
    'info'
  );

  const saved = db
    .prepare('SELECT * FROM budgets WHERE user_id = ? AND month_year = ?')
    .get(userId, monthYear);
  res.json({ budget: saved });
});

// --- Reports & Analytics ---

app.get('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const granularity = String(req.query.granularity ?? 'monthly');
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  let seriesQuery = '';
  let seriesParams: Array<string | number> = [userId];

  if (granularity === 'daily') {
    seriesQuery = `
      SELECT date AS label,
        ROUND(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 2) AS expenses
      FROM transactions
      WHERE user_id = ? AND substr(date, 1, 7) = ?
      GROUP BY date
      ORDER BY date ASC
    `;
    seriesParams = [userId, monthYear];
  } else if (granularity === 'weekly') {
    seriesQuery = `
      SELECT strftime('%Y-W%W', date) AS label,
        ROUND(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 2) AS expenses
      FROM transactions
      WHERE user_id = ?
      GROUP BY strftime('%Y-W%W', date)
      ORDER BY label ASC
      LIMIT 12
    `;
  } else if (granularity === 'yearly') {
    seriesQuery = `
      SELECT substr(date, 1, 4) AS label,
        ROUND(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 2) AS expenses
      FROM transactions
      WHERE user_id = ?
      GROUP BY substr(date, 1, 4)
      ORDER BY label ASC
    `;
  } else {
    seriesQuery = `
      SELECT substr(date, 1, 7) AS label,
        ROUND(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 2) AS income,
        ROUND(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 2) AS expenses
      FROM transactions
      WHERE user_id = ?
      GROUP BY substr(date, 1, 7)
      ORDER BY label ASC
      LIMIT 12
    `;
  }

  const series = db.prepare(seriesQuery).all(...seriesParams);

  const byCategory = db
    .prepare(
      `SELECT category, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense'
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(userId);

  const byPaymentMethod = db
    .prepare(
      `SELECT payment_method, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Expense'
       GROUP BY payment_method
       ORDER BY total DESC`
    )
    .all(userId);

  const byIncomeSource = db
    .prepare(
      `SELECT category, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM transactions
       WHERE user_id = ? AND type = 'Income'
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(userId);

  const overall = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'Income' THEN amount ELSE 0 END), 0) AS total_income,
        COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 0) AS total_expenses
       FROM transactions
       WHERE user_id = ?`
    )
    .get(userId) as { total_income: number; total_expenses: number };

  res.json({
    granularity,
    month_year: monthYear,
    series,
    by_category: byCategory,
    by_payment_method: byPaymentMethod,
    by_income_source: byIncomeSource,
    overall,
  });
});

// --- Notifications ---

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(req.userId!);
  res.json({ notifications });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.userId!);
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifId = Number(req.params.id);
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    notifId,
    req.userId!
  );
  res.json({ ok: true });
});

// --- Profile & Settings ---

app.put('/api/settings/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const name = String(req.body?.name ?? '').trim();
  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Name must be at least 2 characters.' });
    return;
  }

  db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, userId);
  const user = db
    .prepare('SELECT id, name, email, currency, created_at FROM users WHERE id = ?')
    .get(userId);
  res.json({ user });
});

app.put('/api/settings/password', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const currentPassword = String(req.body?.current_password ?? '');
  const newPassword = String(req.body?.new_password ?? '');

  if (newPassword.length < 6) {
    res.status(400).json({ error: 'New password must be at least 6 characters.' });
    return;
  }

  const row = db
    .prepare('SELECT password_hash FROM users WHERE id = ?')
    .get(userId) as { password_hash: string };

  if (!verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
    hashPassword(newPassword),
    userId
  );
  createNotification(
    userId,
    'Password Updated',
    'Your SpendWise account password was changed successfully.',
    'info'
  );
  res.json({ ok: true });
});

// --- Server Boot & Vite Middleware ---

async function startServer(): Promise<void> {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SpendWise server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SpendWise server:', err);
  process.exit(1);
});
