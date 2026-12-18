import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { db } from './db.ts';
import { checkAuthRateLimit, clearAuthFailures, recordAuthFailure } from './auth.ts';

const OTP_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const OTP_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;

export type OtpPurpose = 'register_verify' | 'login_2fa' | 'profile_update' | 'toggle_2fa';
export type OtpDeliveryMode = 'gmail_api' | 'smtp' | 'preview';

export function normalizeEmailAddress(raw: string): string | null {
  const cleaned = raw.replace(/[\r\n\0]/g, '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) return null;
  return cleaned;
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '••••@gmail.com';
  if (local.length <= 2) return `${local[0] ?? '•'}•••@${domain}`;
  return `${local.slice(0, 2)}${'•'.repeat(Math.min(5, Math.max(2, local.length - 3)))}${local.slice(-1)}@${domain}`;
}

function hashOtpCode(challengeToken: string, otp: string): string {
  return crypto.createHmac('sha256', OTP_SECRET).update(`${challengeToken}:${otp}`).digest('hex');
}

function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

function purposeSubject(purpose: OtpPurpose): string {
  switch (purpose) {
    case 'register_verify':
      return 'SpendWise Account Verification Code';
    case 'login_2fa':
      return 'SpendWise 2-Step Sign-In OTP';
    case 'profile_update':
      return 'SpendWise Profile Update Verification OTP';
    case 'toggle_2fa':
      return 'SpendWise 2-Step Security Change OTP';
  }
}

export async function sendEmailOtp(params: {
  targetEmail: string;
  otp: string;
  purpose: OtpPurpose;
  gmailAccessToken?: string;
}): Promise<OtpDeliveryMode> {
  const safeTo = normalizeEmailAddress(params.targetEmail);
  if (!safeTo) return 'preview';

  const subject = purposeSubject(params.purpose);
  const textBody = [
    `Your SpendWise verification code is: ${params.otp}`,
    '',
    'This 6-digit code is valid for 5 minutes.',
    'If you did not request this code, please ignore this email and sign out of active sessions.',
  ].join('\n');

  // 1. Send directly via Gmail API when the user has a verified Google Workspace access token
  const token = params.gmailAccessToken?.replace(/[\r\n]/g, '').trim();
  if (token) {
    try {
      const rawMime = [
        `To: ${safeTo}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset="UTF-8"',
        '',
        textBody,
      ].join('\r\n');

      const encodedRaw = Buffer.from(rawMime, 'utf8').toString('base64url');
      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: encodedRaw }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return 'gmail_api';
    } catch {
      // Fall back to SMTP or preview mode if Gmail API fails
    }
  }

  // 2. Optional server-side Gmail SMTP via App Password
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();
  if (gmailUser && gmailPass) {
    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });
      await transporter.sendMail({
        from: `SpendWise <${gmailUser}>`,
        to: safeTo,
        subject,
        text: textBody,
      });
      return 'smtp';
    } catch {
      // Fall back to local preview mode if SMTP fails
    }
  }

  return 'preview';
}

export async function createOtpChallenge(params: {
  userId: number;
  purpose: OtpPurpose;
  targetEmail: string;
  gmailAccessToken?: string;
  payload?: Record<string, unknown>;
}) {
  const now = Date.now();
  const expiresAt = now + OTP_TTL_MS;
  const challengeToken = crypto.randomBytes(24).toString('hex');
  const otp = generateSixDigitOtp();
  const otpHash = hashOtpCode(challengeToken, otp);
  const payloadJson = params.payload ? JSON.stringify(params.payload) : '';

  db.prepare(
    `UPDATE OTP_CHALLENGES
     SET consumed_at = datetime('now')
     WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL`
  ).run(params.userId, params.purpose);

  db.prepare(
    `INSERT INTO OTP_CHALLENGES
      (challenge_token, user_id, purpose, target_email, otp_hash, payload_json, expires_at, last_sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    challengeToken,
    params.userId,
    params.purpose,
    params.targetEmail,
    otpHash,
    payloadJson,
    expiresAt,
    now
  );

  const deliveryMode = await sendEmailOtp({
    targetEmail: params.targetEmail,
    otp,
    purpose: params.purpose,
    gmailAccessToken: params.gmailAccessToken,
  });

  return {
    challenge_token: challengeToken,
    masked_email: maskEmailAddress(params.targetEmail),
    expires_in_sec: Math.floor(OTP_TTL_MS / 1000),
    delivery_mode: deliveryMode,
    ...(deliveryMode === 'preview' ? { preview_otp: otp } : {}),
  };
}

export async function resendOtpChallenge(
  challengeToken: string,
  expectedUserId?: number,
  gmailAccessToken?: string
): Promise<
  | {
      ok: true;
      challenge_token: string;
      masked_email: string;
      expires_in_sec: number;
      delivery_mode: OtpDeliveryMode;
      preview_otp?: string;
    }
  | { ok: false; status: number; error: string }
> {
  const row = db
    .prepare(
      `SELECT id, user_id, purpose, target_email, last_sent_at, consumed_at
       FROM OTP_CHALLENGES
       WHERE challenge_token = ?`
    )
    .get(challengeToken) as
    | {
        id: number;
        user_id: number;
        purpose: OtpPurpose;
        target_email: string;
        last_sent_at: number;
        consumed_at: string | null;
      }
    | undefined;

  if (!row || row.consumed_at) {
    return {
      ok: false,
      status: 400,
      error: 'Verification session expired. Please restart the verification step.',
    };
  }
  if (expectedUserId !== undefined && row.user_id !== expectedUserId) {
    return { ok: false, status: 403, error: 'Verification session does not belong to your account.' };
  }

  const now = Date.now();
  const elapsed = now - row.last_sent_at;
  if (elapsed < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${waitSec}s before requesting another OTP.`,
    };
  }

  const otp = generateSixDigitOtp();
  const otpHash = hashOtpCode(challengeToken, otp);
  const expiresAt = now + OTP_TTL_MS;

  db.prepare(
    `UPDATE OTP_CHALLENGES
     SET otp_hash = ?, attempts = 0, expires_at = ?, last_sent_at = ?
     WHERE id = ?`
  ).run(otpHash, expiresAt, now, row.id);

  const deliveryMode = await sendEmailOtp({
    targetEmail: row.target_email,
    otp,
    purpose: row.purpose,
    gmailAccessToken,
  });

  return {
    ok: true,
    challenge_token: challengeToken,
    masked_email: maskEmailAddress(row.target_email),
    expires_in_sec: Math.floor(OTP_TTL_MS / 1000),
    delivery_mode: deliveryMode,
    ...(deliveryMode === 'preview' ? { preview_otp: otp } : {}),
  };
}

export function verifyOtpChallenge(params: {
  challengeToken: string;
  otp: string;
  allowedPurposes: OtpPurpose[];
  expectedUserId?: number;
  rateKey: string;
}):
  | {
      ok: true;
      userId: number;
      purpose: OtpPurpose;
      targetEmail: string;
      payload: Record<string, unknown>;
    }
  | { ok: false; status: number; error: string } {
  const limit = checkAuthRateLimit(params.rateKey);
  if (!limit.allowed) {
    return {
      ok: false,
      status: 429,
      error: `Too many OTP verification attempts. Please wait ${limit.retryAfterSec}s.`,
    };
  }

  const cleanOtp = params.otp.trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return { ok: false, status: 400, error: 'Please enter the 6-digit OTP code.' };
  }

  const row = db
    .prepare(
      `SELECT id, user_id, purpose, target_email, otp_hash, payload_json, attempts, max_attempts, expires_at, consumed_at
       FROM OTP_CHALLENGES
       WHERE challenge_token = ?`
    )
    .get(params.challengeToken) as
    | {
        id: number;
        user_id: number;
        purpose: OtpPurpose;
        target_email: string;
        otp_hash: string;
        payload_json: string;
        attempts: number;
        max_attempts: number;
        expires_at: number;
        consumed_at: string | null;
      }
    | undefined;

  if (!row || !params.allowedPurposes.includes(row.purpose)) {
    recordAuthFailure(params.rateKey);
    return { ok: false, status: 400, error: 'Invalid or expired OTP verification request.' };
  }

  if (params.expectedUserId !== undefined && row.user_id !== params.expectedUserId) {
    recordAuthFailure(params.rateKey);
    return { ok: false, status: 403, error: 'Verification request does not match signed-in user.' };
  }

  if (row.consumed_at) {
    return {
      ok: false,
      status: 400,
      error: 'This OTP code has already been used. Please request a new OTP.',
    };
  }

  if (row.expires_at < Date.now()) {
    return {
      ok: false,
      status: 400,
      error: 'This OTP code has expired. Please request a new OTP.',
    };
  }

  if (row.attempts >= row.max_attempts) {
    return {
      ok: false,
      status: 429,
      error: 'Maximum OTP attempts exceeded. Please request a fresh OTP.',
    };
  }

  const providedHash = hashOtpCode(params.challengeToken, cleanOtp);
  const bufA = Buffer.from(providedHash, 'hex');
  const bufB = Buffer.from(row.otp_hash, 'hex');
  const matched = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);

  if (!matched) {
    recordAuthFailure(params.rateKey);
    const nextAttempts = row.attempts + 1;
    db.prepare('UPDATE OTP_CHALLENGES SET attempts = ? WHERE id = ?').run(nextAttempts, row.id);
    const remaining = Math.max(0, row.max_attempts - nextAttempts);
    if (remaining === 0) {
      db.prepare(`UPDATE OTP_CHALLENGES SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);
      return {
        ok: false,
        status: 429,
        error: 'Incorrect OTP entered too many times. Please request a new OTP.',
      };
    }
    return {
      ok: false,
      status: 401,
      error: `Incorrect OTP code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
    };
  }

  clearAuthFailures(params.rateKey);
  db.prepare(`UPDATE OTP_CHALLENGES SET consumed_at = datetime('now') WHERE id = ?`).run(row.id);

  let payload: Record<string, unknown> = {};
  if (row.payload_json) {
    try {
      payload = JSON.parse(row.payload_json) as Record<string, unknown>;
    } catch {
      payload = {};
    }
  }

  return {
    ok: true,
    userId: row.user_id,
    purpose: row.purpose,
    targetEmail: row.target_email,
    payload,
  };
}
