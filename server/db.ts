import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BindParams, SqlValue } from 'sql.js';

interface SqliteRunResult {
  changes: number | bigint;
  lastInsertRowid: number | bigint;
}

interface SqliteStatement {
  get: (...params: unknown[]) => unknown;
  all: (...params: unknown[]) => unknown[];
  run: (...params: unknown[]) => SqliteRunResult;
}

interface SqliteDatabase {
  exec: (sql: string) => void;
  prepare: (sql: string) => SqliteStatement;
}

const dbPath = path.resolve(process.cwd(), 'spendwise.db');

function normalizeParams(params: unknown[]): SqlValue[] {
  return params.map((value) => {
    if (value === undefined || value === null) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (typeof value === 'bigint') return Number(value);
    if (value instanceof Uint8Array) return value;
    return value as string | number;
  });
}

async function openDatabase(): Promise<SqliteDatabase> {
  // Prefer native built-in node:sqlite on Node.js 22.5+, and gracefully fall back
  // to pure-WASM sql.js on older runtimes such as Node.js 20.x (CodeSandbox).
  const [major = 0, minor = 0] = process.versions.node.split('.').map((n) => Number(n));
  const supportsNodeSqlite = major > 22 || (major === 22 && minor >= 5);

  if (supportsNodeSqlite) {
    try {
      const builtinName = 'node:sqlite';
      const sqliteModule = (await import(/* @vite-ignore */ builtinName)) as typeof import('node:sqlite');
      const nativeDb = new sqliteModule.DatabaseSync(dbPath);
      nativeDb.exec('PRAGMA busy_timeout = 5000;');
      const currentJournal = nativeDb.prepare('PRAGMA journal_mode;').get() as
        | { journal_mode?: string }
        | undefined;
      if (currentJournal?.journal_mode?.toLowerCase() === 'wal') {
        nativeDb.exec('PRAGMA wal_checkpoint(TRUNCATE);');
        nativeDb.exec('PRAGMA journal_mode = DELETE;');
      }
      nativeDb.exec('PRAGMA foreign_keys = ON;');
      return nativeDb as unknown as SqliteDatabase;
    } catch {
      console.warn('Native node:sqlite could not be loaded; falling back to sql.js.');
    }
  } else {
    console.log(`Node.js v${process.versions.node} detected; using sql.js SQLite engine.`);
  }

  return createSqlJsDatabase(dbPath);
}

async function createSqlJsDatabase(filePath: string): Promise<SqliteDatabase> {
  const sqlJsModule = await import('sql.js');
  const initSqlJs =
    typeof sqlJsModule.default === 'function'
      ? sqlJsModule.default
      : (sqlJsModule as unknown as () => ReturnType<typeof sqlJsModule.default>);

  const SQL = await initSqlJs({
    locateFile: (file: string) => path.resolve(process.cwd(), 'node_modules/sql.js/dist', file),
  });

  const existingBytes = fs.existsSync(filePath) ? fs.readFileSync(filePath) : undefined;
  const wasmDb = existingBytes && existingBytes.length > 0 ? new SQL.Database(existingBytes) : new SQL.Database();
  wasmDb.exec('PRAGMA foreign_keys = ON;');

  const persist = () => {
    const data = wasmDb.export();
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, filePath);
  };

  if (!existingBytes || existingBytes.length === 0) {
    persist();
  }

  return {
    exec(sql: string): void {
      wasmDb.exec(sql);
      if (/\b(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|REPLACE|VACUUM)\b/i.test(sql)) {
        persist();
      }
    },
    prepare(sql: string): SqliteStatement {
      return {
        get(...params: unknown[]): unknown {
          const stmt = wasmDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(normalizeParams(params) as BindParams);
            }
            if (!stmt.step()) return undefined;
            return stmt.getAsObject();
          } finally {
            stmt.free();
          }
        },
        all(...params: unknown[]): unknown[] {
          const stmt = wasmDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(normalizeParams(params) as BindParams);
            }
            const rows: unknown[] = [];
            while (stmt.step()) {
              rows.push(stmt.getAsObject());
            }
            return rows;
          } finally {
            stmt.free();
          }
        },
        run(...params: unknown[]): SqliteRunResult {
          const stmt = wasmDb.prepare(sql);
          try {
            if (params.length > 0) {
              stmt.bind(normalizeParams(params) as BindParams);
            }
            stmt.step();
          } finally {
            stmt.free();
          }
          const changes = wasmDb.getRowsModified();
          const rowIdRes = wasmDb.exec('SELECT last_insert_rowid() AS id;');
          const lastInsertRowid = Number(rowIdRes[0]?.values?.[0]?.[0] ?? 0);
          persist();
          return { changes, lastInsertRowid };
        },
      };
    },
  };
}

export const db: SqliteDatabase = await openDatabase();

// Ensure the database uses the exact Synopsis schema: USERS, INCOMES, EXPENSES (+ BUDGETS & NOTIFICATIONS).
function ensureSynopsisSchema(): void {
  const userCols = db
    .prepare(`SELECT name FROM pragma_table_info('USERS')`)
    .all() as Array<{ name: string }>;
  const hasSynopsisUsers = userCols.some((c) => c.name === 'password');

  const incomeCols = db
    .prepare(`SELECT name FROM pragma_table_info('INCOMES')`)
    .all() as Array<{ name: string }>;
  const hasSynopsisIncomes = incomeCols.some((c) => c.name === 'income_date');

  if (userCols.length > 0 && (!hasSynopsisUsers || !hasSynopsisIncomes)) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      DROP TABLE IF EXISTS transactions;
      DROP TABLE IF EXISTS bank_accounts;
      DROP TABLE IF EXISTS notifications;
      DROP TABLE IF EXISTS budgets;
      DROP TABLE IF EXISTS EXPENSES;
      DROP TABLE IF EXISTS INCOMES;
      DROP TABLE IF EXISTS users;
      PRAGMA foreign_keys = ON;
    `);
  }

  const otpCols = db
    .prepare(`SELECT name FROM pragma_table_info('OTP_CHALLENGES')`)
    .all() as Array<{ name: string }>;
  const hasOldPhoneOtp =
    otpCols.length > 0 &&
    (otpCols.some((c) => c.name === 'target_phone') || !otpCols.some((c) => c.name === 'target_email'));
  if (hasOldPhoneOtp) {
    db.exec('DROP TABLE IF EXISTS OTP_CHALLENGES;');
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS USERS (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      auth_provider TEXT NOT NULL DEFAULT 'password',
      avatar_url TEXT NOT NULL DEFAULT '',
      given_name TEXT NOT NULL DEFAULT '',
      family_name TEXT NOT NULL DEFAULT '',
      google_sub TEXT NOT NULL DEFAULT '',
      last_google_sync TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      two_factor_enabled INTEGER NOT NULL DEFAULT 0,
      session_version INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS USER_SESSIONS (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      jti TEXT NOT NULL UNIQUE,
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at INTEGER NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_user_sessions_user ON USER_SESSIONS (user_id, revoked_at);

    CREATE TABLE IF NOT EXISTS OTP_CHALLENGES (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      challenge_token TEXT NOT NULL UNIQUE,
      user_id INTEGER NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('register_verify', 'login_2fa', 'profile_update', 'toggle_2fa')),
      target_email TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '',
      attempts INTEGER NOT NULL DEFAULT 0,
      max_attempts INTEGER NOT NULL DEFAULT 5,
      expires_at INTEGER NOT NULL,
      last_sent_at INTEGER NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_otp_challenges_user ON OTP_CHALLENGES (user_id, purpose, consumed_at);

    CREATE TABLE IF NOT EXISTS INCOMES (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      source TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      income_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS EXPENSES (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      category TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      expense_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_incomes_user_date ON INCOMES (user_id, income_date DESC);
    CREATE INDEX IF NOT EXISTS idx_expenses_user_date ON EXPENSES (user_id, expense_date DESC);

    CREATE TABLE IF NOT EXISTS BUDGETS (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      month_year TEXT NOT NULL,
      limit_amount REAL NOT NULL CHECK (limit_amount > 0),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (user_id, month_year),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS NOTIFICATIONS (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      level TEXT NOT NULL DEFAULT 'info' CHECK (level IN ('info', 'success', 'warning', 'alert')),
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES USERS(id) ON DELETE CASCADE
    );
  `);

  const updatedUserCols = db
    .prepare(`SELECT name FROM pragma_table_info('USERS')`)
    .all() as Array<{ name: string }>;
  const existingCols = new Set(updatedUserCols.map((c) => c.name));
  if (!existingCols.has('session_version')) {
    db.exec('ALTER TABLE USERS ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1;');
  }
  if (!existingCols.has('email_verified')) {
    db.exec('ALTER TABLE USERS ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0;');
  }
  if (!existingCols.has('auth_provider')) {
    db.exec("ALTER TABLE USERS ADD COLUMN auth_provider TEXT NOT NULL DEFAULT 'password';");
  }
  if (!existingCols.has('avatar_url')) {
    db.exec("ALTER TABLE USERS ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('given_name')) {
    db.exec("ALTER TABLE USERS ADD COLUMN given_name TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('family_name')) {
    db.exec("ALTER TABLE USERS ADD COLUMN family_name TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('google_sub')) {
    db.exec("ALTER TABLE USERS ADD COLUMN google_sub TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('last_google_sync')) {
    db.exec("ALTER TABLE USERS ADD COLUMN last_google_sync TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('phone')) {
    db.exec("ALTER TABLE USERS ADD COLUMN phone TEXT NOT NULL DEFAULT '';");
  }
  if (!existingCols.has('two_factor_enabled')) {
    db.exec('ALTER TABLE USERS ADD COLUMN two_factor_enabled INTEGER NOT NULL DEFAULT 0;');
  }
}

ensureSynopsisSchema();

export const PUBLIC_USER_SELECT = `
  id,
  name,
  email,
  email_verified,
  auth_provider,
  avatar_url,
  given_name,
  family_name,
  google_sub,
  last_google_sync,
  phone,
  two_factor_enabled,
  created_at
`;

export function getPublicUserById(userId: number) {
  return db
    .prepare(`SELECT ${PUBLIC_USER_SELECT} FROM USERS WHERE id = ?`)
    .get(userId);
}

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

export function createNotification(
  userId: number,
  title: string,
  message: string,
  level: 'info' | 'success' | 'warning' | 'alert' = 'info'
): void {
  db.prepare(
    'INSERT INTO NOTIFICATIONS (user_id, title, message, level) VALUES (?, ?, ?, ?)'
  ).run(userId, title, message, level);
}

export function evaluateBudgetAlerts(userId: number, monthYear: string): void {
  const budgetRow = db
    .prepare('SELECT limit_amount FROM BUDGETS WHERE user_id = ? AND month_year = ?')
    .get(userId, monthYear) as { limit_amount: number } | undefined;

  if (!budgetRow) return;

  const spendRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS total
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { total: number };

  const pct = (spendRow.total / budgetRow.limit_amount) * 100;

  if (pct >= 100) {
    const title = `Budget Exceeded (${monthYear})`;
    const existing = db
      .prepare('SELECT id FROM NOTIFICATIONS WHERE user_id = ? AND title = ? LIMIT 1')
      .get(userId, title);
    if (!existing) {
      createNotification(
        userId,
        title,
        `Monthly expenses reached ₹${Math.round(spendRow.total).toLocaleString('en-IN')}, exceeding your ₹${Math.round(budgetRow.limit_amount).toLocaleString('en-IN')} budget (${Math.round(pct)}%).`,
        'alert'
      );
    }
  } else if (pct >= 80) {
    const title = `Budget Approaching Limit (${monthYear})`;
    const existing = db
      .prepare('SELECT id FROM NOTIFICATIONS WHERE user_id = ? AND title = ? LIMIT 1')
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
    .prepare('SELECT id FROM USERS WHERE email = ?')
    .get('demo@spendwise.in') as { id: number } | undefined;

  if (existing) return existing.id;

  const demoSecret = crypto.randomBytes(24).toString('hex');
  const insertUser = db
    .prepare('INSERT INTO USERS (name, email, password) VALUES (?, ?, ?)')
    .run('Aarav Patel', 'demo@spendwise.in', hashPassword(demoSecret));

  const userId = Number(insertUser.lastInsertRowid);

  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;
  const twoMonthsDate = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const twoMonthsAgo = `${twoMonthsDate.getFullYear()}-${String(twoMonthsDate.getMonth() + 1).padStart(2, '0')}`;

  const seedIncomes = [
    { source: 'Salary', amount: 30000, income_date: `${currentMonth}-01` },
    { source: 'Freelancing', amount: 8500, income_date: `${currentMonth}-07` },
    { source: 'Allowance', amount: 4000, income_date: `${currentMonth}-10` },
    { source: 'Salary', amount: 30000, income_date: `${prevMonth}-01` },
    { source: 'Investments', amount: 2500, income_date: `${prevMonth}-14` },
    { source: 'Salary', amount: 28000, income_date: `${twoMonthsAgo}-01` },
  ];

  const insertIncome = db.prepare(
    'INSERT INTO INCOMES (user_id, source, amount, income_date) VALUES (?, ?, ?, ?)'
  );
  for (const inc of seedIncomes) {
    insertIncome.run(userId, inc.source, inc.amount, inc.income_date);
  }

  const seedExpenses = [
    {
      title: 'Hostel & Mess Tiffin',
      amount: 3200,
      category: 'Food',
      payment_method: 'Google Pay',
      expense_date: `${currentMonth}-03`,
    },
    {
      title: 'University Bus Pass & Metro',
      amount: 950,
      category: 'Transportation',
      payment_method: 'PhonePe',
      expense_date: `${currentMonth}-05`,
    },
    {
      title: 'Reference Books & Lab Printouts',
      amount: 1450,
      category: 'Education',
      payment_method: 'Cash',
      expense_date: `${currentMonth}-08`,
    },
    {
      title: 'Mobile & Wi-Fi Recharge',
      amount: 799,
      category: 'Bills',
      payment_method: 'Paytm',
      expense_date: `${currentMonth}-11`,
    },
    {
      title: 'Campus Canteen & Snacks',
      amount: 640,
      category: 'Food',
      payment_method: 'Google Pay',
      expense_date: `${currentMonth}-13`,
    },
    {
      title: 'Online Clothing Order',
      amount: 1899,
      category: 'Shopping',
      payment_method: 'Debit Card',
      expense_date: `${currentMonth}-14`,
    },
    {
      title: 'Weekend Movie & Music Plan',
      amount: 550,
      category: 'Entertainment',
      payment_method: 'UPI',
      expense_date: `${currentMonth}-16`,
    },
    {
      title: 'Monthly Groceries & Meals',
      amount: 4100,
      category: 'Food',
      payment_method: 'Google Pay',
      expense_date: `${prevMonth}-06`,
    },
    {
      title: 'Train Ticket Home Visit',
      amount: 1280,
      category: 'Transportation',
      payment_method: 'Net Banking',
      expense_date: `${prevMonth}-15`,
    },
    {
      title: 'Semester Project Stationery',
      amount: 1150,
      category: 'Education',
      payment_method: 'Cash',
      expense_date: `${prevMonth}-20`,
    },
    {
      title: 'Electricity & Hostel Utilities',
      amount: 1400,
      category: 'Bills',
      payment_method: 'PhonePe',
      expense_date: `${twoMonthsAgo}-08`,
    },
    {
      title: 'Backpack & Desk Accessories',
      amount: 2100,
      category: 'Shopping',
      payment_method: 'Credit Card',
      expense_date: `${twoMonthsAgo}-18`,
    },
  ];

  const insertExpense = db.prepare(
    'INSERT INTO EXPENSES (user_id, title, amount, category, payment_method, expense_date) VALUES (?, ?, ?, ?, ?, ?)'
  );
  for (const exp of seedExpenses) {
    insertExpense.run(
      userId,
      exp.title,
      exp.amount,
      exp.category,
      exp.payment_method,
      exp.expense_date
    );
  }

  db.prepare(
    'INSERT OR IGNORE INTO BUDGETS (user_id, month_year, limit_amount) VALUES (?, ?, ?)'
  ).run(userId, currentMonth, 12000);

  db.prepare(
    'INSERT OR IGNORE INTO BUDGETS (user_id, month_year, limit_amount) VALUES (?, ?, ?)'
  ).run(userId, prevMonth, 10000);

  createNotification(
    userId,
    'SpendWise Ledger Active',
    'Your personal income and expense records are organized by user ID in SQLite.',
    'success'
  );
  evaluateBudgetAlerts(userId, currentMonth);

  return userId;
}
