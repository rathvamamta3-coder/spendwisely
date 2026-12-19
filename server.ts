import 'dotenv/config';
import fs from 'node:fs';
import type http from 'node:http';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import {
  checkAuthRateLimit,
  clearAuthFailures,
  createSessionToken,
  listActiveSessions,
  recordAuthFailure,
  requireAuth,
  revokeAllUserSessions,
  revokeSessionByJti,
  validatePasswordStrength,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import {
  createNotification,
  db,
  evaluateBudgetAlerts,
  getPublicUserById,
  hashPassword,
  PUBLIC_USER_SELECT,
  verifyPassword,
} from './server/db.ts';
import {
  createOtpChallenge,
  normalizeEmailAddress,
  resendOtpChallenge,
  verifyOtpChallenge,
} from './server/otp.ts';

const DEFAULT_PORT = 5173;

function parsePortValue(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === '') return null;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) return null;
  return parsed;
}

function resolvePort(): number {
  const args = process.argv.slice(2);
  let cliRaw: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === '--port' || arg === '-p') && i + 1 < args.length) {
      cliRaw = args[i + 1];
      break;
    }
    if (arg.startsWith('--port=')) {
      cliRaw = arg.slice('--port='.length);
      break;
    }
    if (arg.startsWith('-p=')) {
      cliRaw = arg.slice('-p='.length);
      break;
    }
  }

  if (cliRaw !== undefined) {
    const cliPort = parsePortValue(cliRaw);
    if (cliPort !== null) return cliPort;
    console.warn(`Invalid --port value "${cliRaw}". Falling back to default port ${DEFAULT_PORT}.`);
  }

  const envRaw = process.env.PORT;
  if (envRaw !== undefined && envRaw.trim() !== '') {
    const envPort = parsePortValue(envRaw);
    if (envPort !== null) return envPort;
    console.warn(`Invalid PORT env value "${envRaw}". Falling back to default port ${DEFAULT_PORT}.`);
  }

  return DEFAULT_PORT;
}

const PORT = resolvePort();
const MAX_AMOUNT = 100_000_000;
const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (req.path.startsWith('/api')) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

const VALID_CATEGORIES = new Set([
  'Food',
  'Shopping',
  'Transportation',
  'Education',
  'Entertainment',
  'Bills',
  'Healthcare',
  'Other',
]);

const VALID_PAYMENT_METHODS = new Set([
  'Google Pay',
  'PhonePe',
  'Paytm',
  'Cash',
  'Debit Card',
  'Credit Card',
  'Net Banking',
  'UPI',
  'Other',
]);

// --- 01 & 02: Registration, Google Sign-In, 2-Step Gmail OTP & Session Security Modules ---

app.post('/api/auth/register', async (req, res) => {
  const rateKey = `reg:${req.ip || 'unknown'}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({ error: `Too many registration attempts. Try again in ${limit.retryAfterSec}s.` });
    return;
  }

  const name = String(req.body?.name ?? '').trim();
  const email = normalizeEmailAddress(String(req.body?.email ?? ''));
  const password = String(req.body?.password ?? '');
  const enable2fa = req.body?.enable_2fa === undefined ? true : Boolean(req.body.enable_2fa);
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;

  if (!name || name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Please enter your full name (2 to 80 characters).' });
    return;
  }
  if (!email) {
    res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
    return;
  }
  const pwErr = validatePasswordStrength(password);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const existing = db
    .prepare('SELECT id, email_verified FROM USERS WHERE email = ?')
    .get(email) as { id: number; email_verified: number } | undefined;

  if (existing && existing.email_verified === 1) {
    recordAuthFailure(rateKey);
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  clearAuthFailures(rateKey);
  const hashedPassword = hashPassword(password);
  let userId: number;

  if (existing && existing.email_verified === 0) {
    userId = existing.id;
    db.prepare(
      `UPDATE USERS
       SET name = ?, password = ?, auth_provider = 'password', two_factor_enabled = 0
       WHERE id = ?`
    ).run(name, hashedPassword, userId);
  } else {
    const result = db
      .prepare(
        `INSERT INTO USERS (name, email, password, email_verified, auth_provider, two_factor_enabled)
         VALUES (?, ?, ?, 0, 'password', 0)`
      )
      .run(name, email, hashedPassword);
    userId = Number(result.lastInsertRowid);
    createNotification(
      userId,
      'Welcome to SpendWise',
      'Complete Gmail OTP verification to activate 2-step sign-in protection.',
      'info'
    );
  }

  const challenge = await createOtpChallenge({
    userId,
    purpose: 'register_verify',
    targetEmail: email,
    gmailAccessToken,
    payload: {
      enable_2fa: enable2fa,
    },
  });

  res.status(201).json({
    requires_otp: true,
    purpose: 'register_verify',
    ...challenge,
  });
});

function sanitizeGoogleAvatarUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return '';
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Ignore malformed avatar URL
  }
  return '';
}

async function fetchGoogleProfileDetails(accessToken: string): Promise<
  | {
      ok: true;
      email: string;
      name: string;
      given_name: string;
      family_name: string;
      avatar_url: string;
      google_sub: string;
    }
  | { ok: false; status: number; error: string }
> {
  let profile: {
    sub?: string;
    email?: string;
    email_verified?: boolean;
    name?: string;
    given_name?: string;
    family_name?: string;
    picture?: string;
  };
  try {
    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(8000),
    });
    if (!userInfoRes.ok) {
      return { ok: false, status: 401, error: 'Unable to verify Google account. Please sign in again.' };
    }
    profile = (await userInfoRes.json()) as typeof profile;
  } catch {
    return {
      ok: false,
      status: 502,
      error: 'Could not reach Google verification service. Please try again.',
    };
  }

  const email = normalizeEmailAddress(String(profile.email ?? ''));
  if (!email || profile.email_verified === false) {
    return { ok: false, status: 401, error: 'A verified Google email address is required.' };
  }

  const rawName = String(profile.name ?? email.split('@')[0] ?? 'SpendWise User').trim();
  const safeName = rawName.slice(0, 80) || 'SpendWise User';
  const givenName = String(profile.given_name ?? '').trim().slice(0, 60);
  const familyName = String(profile.family_name ?? '').trim().slice(0, 60);
  const avatarUrl = sanitizeGoogleAvatarUrl(profile.picture);
  const googleSub = String(profile.sub ?? '').trim().slice(0, 128);

  return {
    ok: true,
    email,
    name: safeName,
    given_name: givenName,
    family_name: familyName,
    avatar_url: avatarUrl,
    google_sub: googleSub,
  };
}

app.post('/api/auth/google', async (req, res) => {
  const rateKey = `google:${req.ip || 'unknown'}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many sign-in attempts. Please wait ${limit.retryAfterSec}s before trying again.`,
    });
    return;
  }

  const accessToken = String(req.body?.access_token ?? '').replace(/[\r\n]/g, '').trim();
  if (!accessToken) {
    res.status(400).json({ error: 'Google access token is required.' });
    return;
  }

  const fetched = await fetchGoogleProfileDetails(accessToken);
  if (!fetched.ok) {
    if (fetched.status === 401) recordAuthFailure(rateKey);
    res.status(fetched.status).json({ error: fetched.error });
    return;
  }

  clearAuthFailures(rateKey);

  const existing = db
    .prepare('SELECT id FROM USERS WHERE email = ?')
    .get(fetched.email) as { id: number } | undefined;

  let userId: number;
  if (existing) {
    userId = existing.id;
    db.prepare(
      `UPDATE USERS
       SET name = ?,
           email_verified = 1,
           auth_provider = 'google',
           avatar_url = CASE WHEN ? != '' THEN ? ELSE avatar_url END,
           given_name = CASE WHEN ? != '' THEN ? ELSE given_name END,
           family_name = CASE WHEN ? != '' THEN ? ELSE family_name END,
           google_sub = CASE WHEN ? != '' THEN ? ELSE google_sub END,
           last_google_sync = datetime('now')
       WHERE id = ?`
    ).run(
      fetched.name,
      fetched.avatar_url,
      fetched.avatar_url,
      fetched.given_name,
      fetched.given_name,
      fetched.family_name,
      fetched.family_name,
      fetched.google_sub,
      fetched.google_sub,
      userId
    );
  } else {
    const placeholderHash = hashPassword(
      `GAuth_${Date.now()}_${Math.random().toString(36).slice(2)}_${fetched.email}`
    );
    const result = db
      .prepare(
        `INSERT INTO USERS (
           name, email, password, email_verified, auth_provider,
           avatar_url, given_name, family_name, google_sub, last_google_sync, two_factor_enabled
         )
         VALUES (?, ?, ?, 1, 'google', ?, ?, ?, ?, datetime('now'), 1)`
      )
      .run(
        fetched.name,
        fetched.email,
        placeholderHash,
        fetched.avatar_url,
        fetched.given_name,
        fetched.family_name,
        fetched.google_sub
      );
    userId = Number(result.lastInsertRowid);
    createNotification(
      userId,
      'Welcome to SpendWise',
      `Signed in with Google (${fetched.name} · ${fetched.email}). Your Google profile details were synced.`,
      'success'
    );
  }

  const token = createSessionToken(userId, fetched.email, String(req.headers['user-agent'] ?? ''));
  const user = getPublicUserById(userId);
  res.json({ requires_otp: false, token, user });
});

app.post('/api/auth/login', async (req, res) => {
  const email = normalizeEmailAddress(String(req.body?.email ?? '')) ?? '';
  const password = String(req.body?.password ?? '');
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;
  const rateKey = `login:${req.ip || 'unknown'}:${email}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({
      error: `Too many failed sign-in attempts. Please wait ${limit.retryAfterSec}s before trying again.`,
    });
    return;
  }

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, name, email, password, email_verified, auth_provider, two_factor_enabled
       FROM USERS WHERE email = ?`
    )
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        password: string;
        email_verified: number;
        auth_provider: string;
        two_factor_enabled: number;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password)) {
    recordAuthFailure(rateKey);
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  clearAuthFailures(rateKey);

  if (row.two_factor_enabled === 1 || row.email_verified === 0) {
    const purpose = row.email_verified === 0 ? 'register_verify' : 'login_2fa';
    const challenge = await createOtpChallenge({
      userId: row.id,
      purpose,
      targetEmail: row.email,
      gmailAccessToken,
      payload: purpose === 'register_verify' ? { enable_2fa: true } : undefined,
    });
    res.json({
      requires_otp: true,
      purpose,
      ...challenge,
    });
    return;
  }

  const token = createSessionToken(row.id, row.email, String(req.headers['user-agent'] ?? ''));
  const user = getPublicUserById(row.id);
  res.json({ requires_otp: false, token, user });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const challengeToken = String(req.body?.challenge_token ?? '').trim();
  const otp = String(req.body?.otp ?? '').trim();
  if (!challengeToken || !otp) {
    res.status(400).json({ error: 'Verification token and 6-digit OTP are required.' });
    return;
  }

  const verified = verifyOtpChallenge({
    challengeToken,
    otp,
    allowedPurposes: ['register_verify', 'login_2fa'],
    rateKey: `otp:${req.ip || 'unknown'}:${challengeToken.slice(0, 12)}`,
  });

  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }

  const userRow = db
    .prepare('SELECT id, email FROM USERS WHERE id = ?')
    .get(verified.userId) as { id: number; email: string } | undefined;

  if (!userRow) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  if (verified.purpose === 'register_verify') {
    const enable2fa = verified.payload.enable_2fa === false ? 0 : 1;

    db.prepare(
      `UPDATE USERS
       SET email_verified = 1,
           two_factor_enabled = ?
       WHERE id = ?`
    ).run(enable2fa, userRow.id);

    createNotification(
      userRow.id,
      'Gmail Address Verified',
      'Your Gmail / email address has been verified via 6-digit OTP.',
      'success'
    );
  }

  const token = createSessionToken(userRow.id, userRow.email, String(req.headers['user-agent'] ?? ''));
  const user = getPublicUserById(userRow.id);
  res.json({ token, user });
});

app.post('/api/auth/resend-otp', async (req, res) => {
  const challengeToken = String(req.body?.challenge_token ?? '').trim();
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;
  if (!challengeToken) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }

  const rateKey = `resend:${req.ip || 'unknown'}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({ error: `Too many OTP resend requests. Wait ${limit.retryAfterSec}s.` });
    return;
  }

  const resent = await resendOtpChallenge(challengeToken, undefined, gmailAccessToken);
  if (!resent.ok) {
    if (resent.status === 429) recordAuthFailure(rateKey);
    res.status(resent.status).json({ error: resent.error });
    return;
  }

  res.json(resent);
});

app.post('/api/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.sessionJti && req.userId) {
    revokeSessionByJti(req.sessionJti, req.userId);
  }
  res.json({ ok: true });
});

app.post('/api/auth/logout-all', requireAuth, (req: AuthenticatedRequest, res) => {
  revokeAllUserSessions(req.userId!);
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = getPublicUserById(req.userId!);
  res.json({ user });
});

// --- 03: Dashboard Module ---

app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  const totalIncRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total_income FROM INCOMES WHERE user_id = ?')
    .get(userId) as { total_income: number };

  const totalExpRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM EXPENSES WHERE user_id = ?')
    .get(userId) as { total_expenses: number };

  const monthIncRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS month_income
       FROM INCOMES
       WHERE user_id = ? AND substr(income_date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { month_income: number };

  const monthExpRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS month_expenses
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { month_expenses: number };

  const budget =
    (db
      .prepare('SELECT * FROM BUDGETS WHERE user_id = ? AND month_year = ?')
      .get(userId, monthYear) as
      | {
          id: number;
          user_id: number;
          month_year: string;
          limit_amount: number;
          created_at: string;
          updated_at: string;
        }
      | undefined) ?? null;

  const budgetPercent = budget
    ? Math.round((monthExpRow.month_expenses / budget.limit_amount) * 100)
    : 0;
  let budgetStatus: 'none' | 'normal' | 'warning' | 'exceeded' = 'none';
  if (budget) {
    if (budgetPercent >= 100) budgetStatus = 'exceeded';
    else if (budgetPercent >= 80) budgetStatus = 'warning';
    else budgetStatus = 'normal';
  }

  const categoryBreakdown = db
    .prepare(
      `SELECT category, ROUND(SUM(amount), 2) AS total
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?
       GROUP BY category
       ORDER BY total DESC`
    )
    .all(userId, monthYear);

  const paymentMethodBreakdown = db
    .prepare(
      `SELECT payment_method, ROUND(SUM(amount), 2) AS total
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?
       GROUP BY payment_method
       ORDER BY total DESC`
    )
    .all(userId, monthYear);

  const incomeMonths = db
    .prepare(
      `SELECT substr(income_date, 1, 7) AS month, ROUND(SUM(amount), 2) AS income
       FROM INCOMES WHERE user_id = ? GROUP BY substr(income_date, 1, 7)`
    )
    .all(userId) as Array<{ month: string; income: number }>;

  const expenseMonths = db
    .prepare(
      `SELECT substr(expense_date, 1, 7) AS month, ROUND(SUM(amount), 2) AS expenses
       FROM EXPENSES WHERE user_id = ? GROUP BY substr(expense_date, 1, 7)`
    )
    .all(userId) as Array<{ month: string; expenses: number }>;

  const trendMap = new Map<string, { month: string; income: number; expenses: number }>();
  for (const row of incomeMonths) {
    trendMap.set(row.month, { month: row.month, income: row.income, expenses: 0 });
  }
  for (const row of expenseMonths) {
    const existing = trendMap.get(row.month) ?? { month: row.month, income: 0, expenses: 0 };
    existing.expenses = row.expenses;
    trendMap.set(row.month, existing);
  }
  const monthlyTrend = Array.from(trendMap.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-6);

  const recentIncomes = db
    .prepare('SELECT * FROM INCOMES WHERE user_id = ? ORDER BY income_date DESC, id DESC LIMIT 5')
    .all(userId);

  const recentExpenses = db
    .prepare('SELECT * FROM EXPENSES WHERE user_id = ? ORDER BY expense_date DESC, id DESC LIMIT 5')
    .all(userId);

  const unreadRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM NOTIFICATIONS WHERE user_id = ? AND is_read = 0')
    .get(userId) as { cnt: number };

  res.json({
    month_year: monthYear,
    total_income: totalIncRow.total_income,
    total_expenses: totalExpRow.total_expenses,
    available_balance: totalIncRow.total_income - totalExpRow.total_expenses,
    month_income: monthIncRow.month_income,
    month_expenses: monthExpRow.month_expenses,
    budget,
    budget_percent: budgetPercent,
    budget_status: budgetStatus,
    category_breakdown: categoryBreakdown,
    payment_method_breakdown: paymentMethodBreakdown,
    monthly_trend: monthlyTrend,
    recent_incomes: recentIncomes,
    recent_expenses: recentExpenses,
    unread_notifications: unreadRow.cnt,
  });
});

// --- 04: Income Management Module (INCOMES table) ---

app.get('/api/incomes', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const conditions = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  const source = String(req.query.source ?? '').trim();
  if (source && source !== 'All') {
    conditions.push('source = ?');
    params.push(source);
  }

  const fromDate = String(req.query.from ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    conditions.push('income_date >= ?');
    params.push(fromDate);
  }

  const toDate = String(req.query.to ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    conditions.push('income_date <= ?');
    params.push(toDate);
  }

  const q = String(req.query.q ?? '').trim();
  if (q) {
    conditions.push('LOWER(source) LIKE ?');
    params.push(`%${q.toLowerCase()}%`);
  }

  const rows = db
    .prepare(
      `SELECT * FROM INCOMES WHERE ${conditions.join(' AND ')} ORDER BY income_date DESC, id DESC`
    )
    .all(...params);
  res.json({ incomes: rows });
});

app.post('/api/incomes', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const source = String(req.body?.source ?? '').trim();
  const amount = Number(req.body?.amount);
  const incomeDate = String(req.body?.income_date ?? '').trim();

  if (!source || source.length < 2 || source.length > 80) {
    res.status(400).json({ error: 'Please enter a valid income source (2 to 80 characters).' });
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    res.status(400).json({ error: 'Income amount must be between ₹0.01 and ₹10,00,00,000.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(incomeDate)) {
    res.status(400).json({ error: 'Please select a valid income date (YYYY-MM-DD).' });
    return;
  }

  const result = db
    .prepare('INSERT INTO INCOMES (user_id, source, amount, income_date) VALUES (?, ?, ?, ?)')
    .run(userId, source, Number(amount.toFixed(2)), incomeDate);

  createNotification(
    userId,
    'Income Recorded',
    `+₹${amount.toLocaleString('en-IN')} from ${source} on ${incomeDate}`,
    'success'
  );

  const created = db
    .prepare('SELECT * FROM INCOMES WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ income: created });
});

app.put('/api/incomes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const incomeId = Number(req.params.id);
  if (!Number.isInteger(incomeId) || incomeId <= 0) {
    res.status(400).json({ error: 'Invalid income ID.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM INCOMES WHERE id = ? AND user_id = ?')
    .get(incomeId, userId);

  if (!existing) {
    res.status(404).json({ error: 'Income record not found.' });
    return;
  }

  const source = String(req.body?.source ?? '').trim();
  const amount = Number(req.body?.amount);
  const incomeDate = String(req.body?.income_date ?? '').trim();

  if (
    !source ||
    source.length > 80 ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > MAX_AMOUNT ||
    !/^\d{4}-\d{2}-\d{2}$/.test(incomeDate)
  ) {
    res.status(400).json({ error: 'Please enter valid source, amount, and date.' });
    return;
  }

  db.prepare(
    'UPDATE INCOMES SET source = ?, amount = ?, income_date = ? WHERE id = ? AND user_id = ?'
  ).run(source, Number(amount.toFixed(2)), incomeDate, incomeId, userId);

  const updated = db
    .prepare('SELECT * FROM INCOMES WHERE id = ? AND user_id = ?')
    .get(incomeId, userId);
  res.json({ income: updated });
});

app.delete('/api/incomes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const incomeId = Number(req.params.id);
  if (!Number.isInteger(incomeId) || incomeId <= 0) {
    res.status(400).json({ error: 'Invalid income ID.' });
    return;
  }
  const result = db
    .prepare('DELETE FROM INCOMES WHERE id = ? AND user_id = ?')
    .run(incomeId, userId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Income record not found.' });
    return;
  }
  res.json({ deleted: true });
});

// --- 05 & 06: Expense Management & Manage Expenses Modules (EXPENSES table) ---

app.get('/api/expenses', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const conditions = ['user_id = ?'];
  const params: Array<string | number> = [userId];

  const category = String(req.query.category ?? '').trim();
  if (category && category !== 'All') {
    conditions.push('category = ?');
    params.push(category);
  }

  const paymentMethod = String(req.query.payment_method ?? '').trim();
  if (paymentMethod && paymentMethod !== 'All') {
    conditions.push('payment_method = ?');
    params.push(paymentMethod);
  }

  const fromDate = String(req.query.from ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    conditions.push('expense_date >= ?');
    params.push(fromDate);
  }

  const toDate = String(req.query.to ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    conditions.push('expense_date <= ?');
    params.push(toDate);
  }

  const q = String(req.query.q ?? '').trim();
  if (q) {
    conditions.push('(LOWER(title) LIKE ? OR LOWER(category) LIKE ?)');
    const pattern = `%${q.toLowerCase()}%`;
    params.push(pattern, pattern);
  }

  const rows = db
    .prepare(
      `SELECT * FROM EXPENSES WHERE ${conditions.join(' AND ')} ORDER BY expense_date DESC, id DESC`
    )
    .all(...params);
  res.json({ expenses: rows });
});

app.post('/api/expenses', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const title = String(req.body?.title ?? '').trim();
  const amount = Number(req.body?.amount);
  const category = String(req.body?.category ?? 'Other').trim();
  const paymentMethod = String(req.body?.payment_method ?? 'Cash').trim();
  const expenseDate = String(req.body?.expense_date ?? '').trim();

  if (!title || title.length < 2 || title.length > 120) {
    res.status(400).json({ error: 'Please enter an expense title (2 to 120 characters).' });
    return;
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    res.status(400).json({ error: 'Expense amount must be between ₹0.01 and ₹10,00,00,000.' });
    return;
  }
  if (!VALID_CATEGORIES.has(category)) {
    res.status(400).json({ error: 'Please select a valid category.' });
    return;
  }
  if (!VALID_PAYMENT_METHODS.has(paymentMethod)) {
    res.status(400).json({ error: 'Please select a valid payment method.' });
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)) {
    res.status(400).json({ error: 'Please provide a valid expense date (YYYY-MM-DD).' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO EXPENSES (user_id, title, amount, category, payment_method, expense_date)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(userId, title, Number(amount.toFixed(2)), category, paymentMethod, expenseDate);

  createNotification(
    userId,
    'Expense Recorded',
    `-₹${amount.toLocaleString('en-IN')} for ${title} (${category} · ${paymentMethod})`,
    'info'
  );
  evaluateBudgetAlerts(userId, expenseDate.slice(0, 7));

  const created = db
    .prepare('SELECT * FROM EXPENSES WHERE id = ?')
    .get(Number(result.lastInsertRowid));
  res.status(201).json({ expense: created });
});

app.put('/api/expenses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const expenseId = Number(req.params.id);
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    res.status(400).json({ error: 'Invalid expense ID.' });
    return;
  }
  const existing = db
    .prepare('SELECT id FROM EXPENSES WHERE id = ? AND user_id = ?')
    .get(expenseId, userId);

  if (!existing) {
    res.status(404).json({ error: 'Expense record not found.' });
    return;
  }

  const title = String(req.body?.title ?? '').trim();
  const amount = Number(req.body?.amount);
  const category = String(req.body?.category ?? 'Other').trim();
  const paymentMethod = String(req.body?.payment_method ?? 'Cash').trim();
  const expenseDate = String(req.body?.expense_date ?? '').trim();

  if (
    !title ||
    title.length > 120 ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > MAX_AMOUNT ||
    !VALID_CATEGORIES.has(category) ||
    !VALID_PAYMENT_METHODS.has(paymentMethod) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate)
  ) {
    res.status(400).json({ error: 'Invalid expense update details.' });
    return;
  }

  db.prepare(
    `UPDATE EXPENSES
     SET title = ?, amount = ?, category = ?, payment_method = ?, expense_date = ?
     WHERE id = ? AND user_id = ?`
  ).run(title, Number(amount.toFixed(2)), category, paymentMethod, expenseDate, expenseId, userId);

  evaluateBudgetAlerts(userId, expenseDate.slice(0, 7));

  const updated = db
    .prepare('SELECT * FROM EXPENSES WHERE id = ? AND user_id = ?')
    .get(expenseId, userId);
  res.json({ expense: updated });
});

app.delete('/api/expenses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const expenseId = Number(req.params.id);
  if (!Number.isInteger(expenseId) || expenseId <= 0) {
    res.status(400).json({ error: 'Invalid expense ID.' });
    return;
  }
  const result = db
    .prepare('DELETE FROM EXPENSES WHERE id = ? AND user_id = ?')
    .run(expenseId, userId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Expense record not found.' });
    return;
  }
  res.json({ deleted: true });
});

// --- 07: Reports Module ---

app.get('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const granularity = String(req.query.granularity ?? 'monthly');
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  let incomeRows: Array<{ label: string; total: number }> = [];
  let expenseRows: Array<{ label: string; total: number }> = [];

  if (granularity === 'daily') {
    incomeRows = db
      .prepare(
        `SELECT income_date AS label, ROUND(SUM(amount), 2) AS total
         FROM INCOMES WHERE user_id = ? AND substr(income_date, 1, 7) = ?
         GROUP BY income_date ORDER BY label ASC`
      )
      .all(userId, monthYear) as Array<{ label: string; total: number }>;

    expenseRows = db
      .prepare(
        `SELECT expense_date AS label, ROUND(SUM(amount), 2) AS total
         FROM EXPENSES WHERE user_id = ? AND substr(expense_date, 1, 7) = ?
         GROUP BY expense_date ORDER BY label ASC`
      )
      .all(userId, monthYear) as Array<{ label: string; total: number }>;
  } else if (granularity === 'weekly') {
    incomeRows = db
      .prepare(
        `SELECT strftime('%Y-W%W', income_date) AS label, ROUND(SUM(amount), 2) AS total
         FROM INCOMES WHERE user_id = ?
         GROUP BY strftime('%Y-W%W', income_date) ORDER BY label ASC LIMIT 12`
      )
      .all(userId) as Array<{ label: string; total: number }>;

    expenseRows = db
      .prepare(
        `SELECT strftime('%Y-W%W', expense_date) AS label, ROUND(SUM(amount), 2) AS total
         FROM EXPENSES WHERE user_id = ?
         GROUP BY strftime('%Y-W%W', expense_date) ORDER BY label ASC LIMIT 12`
      )
      .all(userId) as Array<{ label: string; total: number }>;
  } else if (granularity === 'yearly') {
    incomeRows = db
      .prepare(
        `SELECT substr(income_date, 1, 4) AS label, ROUND(SUM(amount), 2) AS total
         FROM INCOMES WHERE user_id = ?
         GROUP BY substr(income_date, 1, 4) ORDER BY label ASC`
      )
      .all(userId) as Array<{ label: string; total: number }>;

    expenseRows = db
      .prepare(
        `SELECT substr(expense_date, 1, 4) AS label, ROUND(SUM(amount), 2) AS total
         FROM EXPENSES WHERE user_id = ?
         GROUP BY substr(expense_date, 1, 4) ORDER BY label ASC`
      )
      .all(userId) as Array<{ label: string; total: number }>;
  } else {
    incomeRows = db
      .prepare(
        `SELECT substr(income_date, 1, 7) AS label, ROUND(SUM(amount), 2) AS total
         FROM INCOMES WHERE user_id = ?
         GROUP BY substr(income_date, 1, 7) ORDER BY label ASC LIMIT 12`
      )
      .all(userId) as Array<{ label: string; total: number }>;

    expenseRows = db
      .prepare(
        `SELECT substr(expense_date, 1, 7) AS label, ROUND(SUM(amount), 2) AS total
         FROM EXPENSES WHERE user_id = ?
         GROUP BY substr(expense_date, 1, 7) ORDER BY label ASC LIMIT 12`
      )
      .all(userId) as Array<{ label: string; total: number }>;
  }

  const seriesMap = new Map<string, { label: string; income: number; expenses: number }>();
  for (const r of incomeRows) {
    seriesMap.set(r.label, { label: r.label, income: r.total, expenses: 0 });
  }
  for (const r of expenseRows) {
    const entry = seriesMap.get(r.label) ?? { label: r.label, income: 0, expenses: 0 };
    entry.expenses = r.total;
    seriesMap.set(r.label, entry);
  }
  const series = Array.from(seriesMap.values()).sort((a, b) => a.label.localeCompare(b.label));

  const byCategory = db
    .prepare(
      `SELECT category, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM EXPENSES WHERE user_id = ? GROUP BY category ORDER BY total DESC`
    )
    .all(userId);

  const byPaymentMethod = db
    .prepare(
      `SELECT payment_method, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM EXPENSES WHERE user_id = ? GROUP BY payment_method ORDER BY total DESC`
    )
    .all(userId);

  const byIncomeSource = db
    .prepare(
      `SELECT source, COUNT(*) AS count, ROUND(SUM(amount), 2) AS total
       FROM INCOMES WHERE user_id = ? GROUP BY source ORDER BY total DESC`
    )
    .all(userId);

  const totalIncRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total_income FROM INCOMES WHERE user_id = ?')
    .get(userId) as { total_income: number };
  const totalExpRow = db
    .prepare('SELECT COALESCE(SUM(amount), 0) AS total_expenses FROM EXPENSES WHERE user_id = ?')
    .get(userId) as { total_expenses: number };

  res.json({
    granularity,
    month_year: monthYear,
    series,
    by_category: byCategory,
    by_payment_method: byPaymentMethod,
    by_income_source: byIncomeSource,
    overall: {
      total_income: totalIncRow.total_income,
      total_expenses: totalExpRow.total_expenses,
    },
  });
});

// --- Budgets (Future Scope Extension) ---

app.get('/api/budgets', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const monthYear = /^\d{4}-\d{2}$/.test(String(req.query.month ?? ''))
    ? String(req.query.month)
    : defaultMonth;

  const budget =
    db
      .prepare('SELECT * FROM BUDGETS WHERE user_id = ? AND month_year = ?')
      .get(userId, monthYear) ?? null;

  const spendRow = db
    .prepare(
      `SELECT COALESCE(SUM(amount), 0) AS spent
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?`
    )
    .get(userId, monthYear) as { spent: number };

  const allBudgets = db
    .prepare(
      `SELECT b.*,
        COALESCE((
          SELECT SUM(e.amount)
          FROM EXPENSES e
          WHERE e.user_id = b.user_id AND substr(e.expense_date, 1, 7) = b.month_year
        ), 0) AS spent_amount
       FROM BUDGETS b
       WHERE b.user_id = ?
       ORDER BY b.month_year DESC`
    )
    .all(userId);

  const categoryBreakdown = db
    .prepare(
      `SELECT category, ROUND(SUM(amount), 2) AS total
       FROM EXPENSES
       WHERE user_id = ? AND substr(expense_date, 1, 7) = ?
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
    `INSERT INTO BUDGETS (user_id, month_year, limit_amount)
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
    .prepare('SELECT * FROM BUDGETS WHERE user_id = ? AND month_year = ?')
    .get(userId, monthYear);
  res.json({ budget: saved });
});

// --- Notifications ---

app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifications = db
    .prepare('SELECT * FROM NOTIFICATIONS WHERE user_id = ? ORDER BY id DESC LIMIT 50')
    .all(req.userId!);
  res.json({ notifications });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  db.prepare('UPDATE NOTIFICATIONS SET is_read = 1 WHERE user_id = ?').run(req.userId!);
  res.json({ ok: true });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const notifId = Number(req.params.id);
  db.prepare('UPDATE NOTIFICATIONS SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    notifId,
    req.userId!
  );
  res.json({ ok: true });
});

// --- Profile (2-Step Gmail OTP Verification), Password, Active Sessions & SQLite Backup Export ---

app.post('/api/settings/profile/request-otp', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const rateKey = `prof_otp:${userId}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({ error: `Too many verification requests. Try again in ${limit.retryAfterSec}s.` });
    return;
  }

  const name = String(req.body?.name ?? '').trim();
  const requestedEmail = normalizeEmailAddress(String(req.body?.email ?? ''));
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;

  if (!name || name.length < 2 || name.length > 80) {
    res.status(400).json({ error: 'Full name must be between 2 and 80 characters.' });
    return;
  }

  const currentUser = db
    .prepare('SELECT email, auth_provider FROM USERS WHERE id = ?')
    .get(userId) as { email: string; auth_provider: string } | undefined;

  if (!currentUser) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const targetEmail =
    currentUser.auth_provider === 'google'
      ? currentUser.email
      : requestedEmail ?? currentUser.email;

  if (!targetEmail) {
    res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
    return;
  }

  if (targetEmail !== currentUser.email) {
    const taken = db
      .prepare('SELECT id FROM USERS WHERE email = ? AND id != ?')
      .get(targetEmail, userId);
    if (taken) {
      res.status(409).json({ error: 'Another account already uses this email address.' });
      return;
    }
  }

  const challenge = await createOtpChallenge({
    userId,
    purpose: 'profile_update',
    targetEmail,
    gmailAccessToken,
    payload: {
      name,
      email: targetEmail,
    },
  });

  res.json({
    requires_otp: true,
    purpose: 'profile_update',
    ...challenge,
  });
});

app.post('/api/settings/profile/verify-otp', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const challengeToken = String(req.body?.challenge_token ?? '').trim();
  const otp = String(req.body?.otp ?? '').trim();

  if (!challengeToken || !otp) {
    res.status(400).json({ error: 'Verification token and 6-digit OTP are required.' });
    return;
  }

  const verified = verifyOtpChallenge({
    challengeToken,
    otp,
    allowedPurposes: ['profile_update'],
    expectedUserId: userId,
    rateKey: `prof_verify:${userId}`,
  });

  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }

  const name = String(verified.payload.name ?? '').trim();
  const nextEmail = normalizeEmailAddress(String(verified.payload.email ?? ''));

  if (!name || !nextEmail) {
    res.status(400).json({ error: 'Pending profile verification details are invalid.' });
    return;
  }

  const currentUser = db
    .prepare('SELECT email, auth_provider FROM USERS WHERE id = ?')
    .get(userId) as { email: string; auth_provider: string } | undefined;

  if (!currentUser) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const finalEmail = currentUser.auth_provider === 'google' ? currentUser.email : nextEmail;

  db.prepare(
    `UPDATE USERS
     SET name = ?,
         email = ?,
         email_verified = 1
     WHERE id = ?`
  ).run(name, finalEmail, userId);

  createNotification(
    userId,
    'Profile Verified & Updated',
    `Updated profile (${name}, ${finalEmail}) via Gmail OTP verification.`,
    'success'
  );

  const user = getPublicUserById(userId);
  res.json({ user });
});

app.post('/api/settings/google-sync', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const accessToken = String(req.body?.access_token ?? '').replace(/[\r\n]/g, '').trim();
  if (!accessToken) {
    res.status(400).json({ error: 'Google access token is required to fetch Google details.' });
    return;
  }

  const currentUser = db
    .prepare('SELECT email FROM USERS WHERE id = ?')
    .get(userId) as { email: string } | undefined;

  if (!currentUser) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  const fetched = await fetchGoogleProfileDetails(accessToken);
  if (!fetched.ok) {
    res.status(fetched.status).json({ error: fetched.error });
    return;
  }

  if (fetched.email !== currentUser.email) {
    res.status(403).json({
      error: `Selected Google account (${fetched.email}) does not match your signed-in account (${currentUser.email}).`,
    });
    return;
  }

  db.prepare(
    `UPDATE USERS
     SET name = ?,
         email_verified = 1,
         avatar_url = CASE WHEN ? != '' THEN ? ELSE avatar_url END,
         given_name = CASE WHEN ? != '' THEN ? ELSE given_name END,
         family_name = CASE WHEN ? != '' THEN ? ELSE family_name END,
         google_sub = CASE WHEN ? != '' THEN ? ELSE google_sub END,
         last_google_sync = datetime('now')
     WHERE id = ?`
  ).run(
    fetched.name,
    fetched.avatar_url,
    fetched.avatar_url,
    fetched.given_name,
    fetched.given_name,
    fetched.family_name,
    fetched.family_name,
    fetched.google_sub,
    fetched.google_sub,
    userId
  );

  createNotification(
    userId,
    'Google Profile Synced',
    `Fetched latest name and profile photo from Google (${fetched.email}).`,
    'success'
  );

  const user = getPublicUserById(userId);
  res.json({ user });
});

app.patch('/api/settings/phone', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const rawPhone = String(req.body?.phone ?? '').trim();

  if (rawPhone) {
    const cleaned = rawPhone.replace(/[\s()-]/g, '');
    if (!/^\+?[0-9]{7,15}$/.test(cleaned)) {
      res.status(400).json({
        error: 'Please enter a valid contact phone number (7 to 15 digits, optional + prefix).',
      });
      return;
    }
    if (rawPhone.length > 24) {
      res.status(400).json({ error: 'Contact phone number is too long.' });
      return;
    }
  }

  db.prepare('UPDATE USERS SET phone = ? WHERE id = ?').run(rawPhone, userId);
  const user = getPublicUserById(userId);
  res.json({ user });
});

app.post('/api/settings/profile/resend-otp', requireAuth, async (req: AuthenticatedRequest, res) => {
  const challengeToken = String(req.body?.challenge_token ?? '').trim();
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;
  if (!challengeToken) {
    res.status(400).json({ error: 'Verification token is required.' });
    return;
  }

  const resent = await resendOtpChallenge(challengeToken, req.userId!, gmailAccessToken);
  if (!resent.ok) {
    res.status(resent.status).json({ error: resent.error });
    return;
  }
  res.json(resent);
});

app.post('/api/settings/2fa/request-otp', requireAuth, async (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const enable = Boolean(req.body?.enable);
  const gmailAccessToken =
    typeof req.body?.gmail_access_token === 'string' ? req.body.gmail_access_token : undefined;
  const row = db
    .prepare('SELECT email, email_verified FROM USERS WHERE id = ?')
    .get(userId) as { email: string; email_verified: number } | undefined;

  if (!row || !row.email) {
    res.status(400).json({
      error: 'A valid Gmail or email address is required before changing 2-Step Verification.',
    });
    return;
  }

  const challenge = await createOtpChallenge({
    userId,
    purpose: 'toggle_2fa',
    targetEmail: row.email,
    gmailAccessToken,
    payload: { enable },
  });

  res.json({
    requires_otp: true,
    purpose: 'toggle_2fa',
    ...challenge,
  });
});

app.post('/api/settings/2fa/verify-otp', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const challengeToken = String(req.body?.challenge_token ?? '').trim();
  const otp = String(req.body?.otp ?? '').trim();

  if (!challengeToken || !otp) {
    res.status(400).json({ error: 'Verification token and 6-digit OTP are required.' });
    return;
  }

  const verified = verifyOtpChallenge({
    challengeToken,
    otp,
    allowedPurposes: ['toggle_2fa'],
    expectedUserId: userId,
    rateKey: `tfa_verify:${userId}`,
  });

  if (!verified.ok) {
    res.status(verified.status).json({ error: verified.error });
    return;
  }

  const nextState = verified.payload.enable ? 1 : 0;
  db.prepare('UPDATE USERS SET two_factor_enabled = ?, email_verified = 1 WHERE id = ?').run(
    nextState,
    userId
  );

  createNotification(
    userId,
    nextState ? '2-Step Gmail Verification Enabled' : '2-Step Gmail Verification Disabled',
    nextState
      ? 'Sign-in now requires password plus a 6-digit OTP sent to your verified Gmail address.'
      : '2-Step Gmail OTP verification on password sign-in was turned off.',
    'info'
  );

  const user = getPublicUserById(userId);
  res.json({ user });
});

app.put('/api/settings/password', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const rateKey = `pw:${userId}`;
  const limit = checkAuthRateLimit(rateKey);
  if (!limit.allowed) {
    res.status(429).json({ error: `Too many password attempts. Try again in ${limit.retryAfterSec}s.` });
    return;
  }

  const currentPassword = String(req.body?.current_password ?? '');
  const newPassword = String(req.body?.new_password ?? '');

  const pwErr = validatePasswordStrength(newPassword);
  if (pwErr) {
    res.status(400).json({ error: pwErr });
    return;
  }

  const row = db
    .prepare('SELECT email, password FROM USERS WHERE id = ?')
    .get(userId) as { email: string; password: string };

  if (!verifyPassword(currentPassword, row.password)) {
    recordAuthFailure(rateKey);
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  clearAuthFailures(rateKey);
  db.prepare('UPDATE USERS SET password = ? WHERE id = ?').run(
    hashPassword(newPassword),
    userId
  );
  revokeAllUserSessions(userId);
  const newToken = createSessionToken(
    userId,
    row.email,
    String(req.headers['user-agent'] ?? '')
  );

  createNotification(
    userId,
    'Password Updated',
    'Your SpendWise password was changed and all other sessions were signed out.',
    'info'
  );
  res.json({ ok: true, token: newToken });
});

app.get('/api/settings/sessions', requireAuth, (req: AuthenticatedRequest, res) => {
  const sessions = listActiveSessions(req.userId!).map((s) => ({
    id: s.id,
    user_agent: s.user_agent || 'Web browser session',
    created_at: s.created_at,
    expires_at: s.expires_at,
    is_current: s.jti === req.sessionJti,
  }));
  res.json({ sessions });
});

app.delete('/api/settings/account', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const password = String(req.body?.password ?? '');
  const confirmText = String(req.body?.confirm_text ?? '').trim();
  const row = db
    .prepare('SELECT email, password, auth_provider FROM USERS WHERE id = ?')
    .get(userId) as { email: string; password: string; auth_provider: string } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }
  if (row.email === 'demo@spendwise.in') {
    res.status(400).json({ error: 'The shared demo account cannot be deleted.' });
    return;
  }
  if (row.auth_provider === 'google') {
    if (confirmText !== 'DELETE') {
      res.status(400).json({ error: 'Please type DELETE to confirm removing your account.' });
      return;
    }
  } else if (!verifyPassword(password, row.password)) {
    res.status(401).json({ error: 'Password confirmation is incorrect.' });
    return;
  }

  revokeAllUserSessions(userId);
  db.prepare('DELETE FROM USERS WHERE id = ?').run(userId);
  res.json({ deleted: true });
});

app.get('/api/backup', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.userId!;
  const user = db
    .prepare(`SELECT ${PUBLIC_USER_SELECT} FROM USERS WHERE id = ?`)
    .get(userId);
  const incomes = db
    .prepare('SELECT id, source, amount, income_date, created_at FROM INCOMES WHERE user_id = ?')
    .all(userId);
  const expenses = db
    .prepare(
      'SELECT id, title, amount, category, payment_method, expense_date, created_at FROM EXPENSES WHERE user_id = ?'
    )
    .all(userId);
  const budgets = db
    .prepare('SELECT id, month_year, limit_amount, created_at FROM BUDGETS WHERE user_id = ?')
    .all(userId);

  const payload = {
    exported_at: new Date().toISOString(),
    database_engine: 'SQLite',
    schema: ['USERS', 'INCOMES', 'EXPENSES', 'BUDGETS'],
    user,
    incomes,
    expenses,
    budgets,
  };

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="spendwise-backup-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(JSON.stringify(payload, null, 2));
});

app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const isSyntaxJsonError =
      err instanceof SyntaxError &&
      'status' in err &&
      err.status === 400 &&
      'body' in err;
    if (isSyntaxJsonError) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    console.error('Unhandled server error:', err);
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Unexpected server error. Please try again.' });
      return;
    }
    next(err);
  }
);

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

  const { port: activePort } = await listenWithFallback(PORT);
  console.log(`SpendWise server running on http://localhost:${activePort} (http://0.0.0.0:${activePort})`);
}

function listenWithFallback(
  initialPort: number,
  maxRetries = 10
): Promise<{ server: http.Server; port: number }> {
  return new Promise((resolve, reject) => {
    const attempt = (targetPort: number, remaining: number) => {
      const server = app.listen(targetPort, '0.0.0.0');

      const onError = (err: NodeJS.ErrnoException) => {
        server.removeListener('listening', onListening);
        if (err.code === 'EADDRINUSE' && remaining > 0) {
          const nextPort = targetPort === 0 || targetPort >= 65535 ? 0 : targetPort + 1;
          console.warn(
            `Port ${targetPort} is already in use. Trying ${
              nextPort === 0 ? 'an available port' : `port ${nextPort}`
            }...`
          );
          attempt(nextPort, remaining - 1);
          return;
        }
        reject(err);
      };

      const onListening = () => {
        server.removeListener('error', onError);
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr !== null ? addr.port : targetPort;
        resolve({ server, port: actualPort });
      };

      server.once('error', onError);
      server.once('listening', onListening);
    };

    attempt(initialPort, maxRetries);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SpendWise server:', err);
  process.exit(1);
});
