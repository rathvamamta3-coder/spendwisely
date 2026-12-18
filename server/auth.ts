import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_AUTH_ATTEMPTS = 12;
const authAttempts = new Map<string, { count: number; resetAt: number }>();

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  '12345678',
  '123456789',
  'qwerty123',
  'spendwise',
  'admin123',
]);

export interface AuthenticatedRequest extends Request {
  userId?: number;
  sessionJti?: string;
}

interface TokenPayload {
  uid: number;
  email: string;
  jti: string;
  sv: number;
  exp: number;
}

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function validatePasswordStrength(password: string): string | null {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (password.length > 128) {
    return 'Password is too long.';
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  if (COMMON_WEAK_PASSWORDS.has(password.toLowerCase())) {
    return 'Please choose a stronger, less common password.';
  }
  return null;
}

export function checkAuthRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= MAX_AUTH_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordAuthFailure(key: string): void {
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    authAttempts.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export function clearAuthFailures(key: string): void {
  authAttempts.delete(key);
}

export function createSessionToken(
  userId: number,
  email: string,
  userAgent = ''
): string {
  const userRow = db
    .prepare('SELECT session_version FROM USERS WHERE id = ?')
    .get(userId) as { session_version: number } | undefined;
  const sv = userRow?.session_version ?? 1;
  const jti = crypto.randomBytes(16).toString('hex');
  const exp = Date.now() + TOKEN_TTL_MS;

  db.prepare(
    `INSERT INTO USER_SESSIONS (user_id, jti, user_agent, expires_at)
     VALUES (?, ?, ?, ?)`
  ).run(userId, jti, userAgent.slice(0, 180), exp);

  const payload: TokenPayload = { uid: userId, email, jti, sv, exp };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, providedSig] = parts;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  const sigA = Buffer.from(providedSig, 'utf8');
  const sigB = Buffer.from(expectedSig, 'utf8');
  if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
    return null;
  }

  try {
    const parsed = JSON.parse(base64UrlDecode(encodedPayload)) as TokenPayload;
    if (!parsed.uid || !parsed.jti || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionByJti(jti: string, userId: number): void {
  db.prepare(
    `UPDATE USER_SESSIONS SET revoked_at = datetime('now')
     WHERE jti = ? AND user_id = ? AND revoked_at IS NULL`
  ).run(jti, userId);
}

export function revokeAllUserSessions(userId: number): void {
  db.prepare(
    `UPDATE USER_SESSIONS SET revoked_at = datetime('now')
     WHERE user_id = ? AND revoked_at IS NULL`
  ).run(userId);
  db.prepare('UPDATE USERS SET session_version = session_version + 1 WHERE id = ?').run(userId);
}

export function listActiveSessions(userId: number) {
  const now = Date.now();
  return db
    .prepare(
      `SELECT id, jti, user_agent, created_at, expires_at
       FROM USER_SESSIONS
       WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
       ORDER BY id DESC
       LIMIT 10`
    )
    .all(userId, now) as Array<{
    id: number;
    jti: string;
    user_agent: string;
    created_at: string;
    expires_at: number;
  }>;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.', code: 'SESSION_INVALID' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.', code: 'SESSION_INVALID' });
    return;
  }

  const user = db
    .prepare('SELECT id, session_version FROM USERS WHERE id = ?')
    .get(payload.uid) as { id: number; session_version: number } | undefined;
  if (!user || user.session_version !== payload.sv) {
    res.status(401).json({ error: 'Session no longer active. Please sign in again.', code: 'SESSION_INVALID' });
    return;
  }

  const session = db
    .prepare(
      `SELECT id FROM USER_SESSIONS
       WHERE jti = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > ?`
    )
    .get(payload.jti, user.id, Date.now()) as { id: number } | undefined;
  if (!session) {
    res.status(401).json({ error: 'Session was signed out. Please sign in again.', code: 'SESSION_INVALID' });
    return;
  }

  req.userId = user.id;
  req.sessionJti = payload.jti;
  next();
}
