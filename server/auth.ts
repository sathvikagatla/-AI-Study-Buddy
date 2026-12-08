import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, safeJsonParse } from './db.ts';

export const SESSION_COOKIE_NAME = 'asb_session';
export const DEMO_EMAIL = 'demo@aistudybuddy.edu';

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  academicLevel: string;
  preferredSubjects: string[];
  avatarUrl: string;
  theme: 'light' | 'dark';
  notificationsEnabled: boolean;
  studyRemindersEnabled: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface AuthedRequest extends Request {
  user?: SafeUser;
  authToken?: string;
}

export interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  password_salt: string;
  academic_level: string;
  preferred_subjects: string;
  avatar_url: string;
  theme: string;
  notifications_enabled: number;
  study_reminders_enabled: number;
  reset_code: string | null;
  reset_code_expires: number | null;
  created_at: string;
  updated_at: string;
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash: derived, salt };
}

export function verifyPassword(password: string, hash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function toSafeUser(row: UserRow): SafeUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    academicLevel: row.academic_level,
    preferredSubjects: safeJsonParse<string[]>(row.preferred_subjects, []),
    avatarUrl: row.avatar_url || '',
    theme: row.theme === 'dark' ? 'dark' : 'light',
    notificationsEnabled: Boolean(row.notifications_enabled),
    studyRemindersEnabled: Boolean(row.study_reminders_enabled),
    isDemo: row.email.toLowerCase() === DEMO_EMAIL,
    createdAt: row.created_at,
  };
}

export function createSession(userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare(
    'INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(token, userId, expiresAt, now);
  return token;
}

export function revokeSession(token: string): void {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export function getUserByToken(token: string): SafeUser | null {
  const session = db
    .prepare('SELECT token, user_id, expires_at FROM sessions WHERE token = ?')
    .get(token) as { token: string; user_id: string; expires_at: number } | undefined;

  if (!session) return null;
  if (session.expires_at < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as
    | UserRow
    | undefined;
  if (!user) return null;
  return toSafeUser(user);
}

function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

export function setSessionCookie(req: Request, res: Response, token: string): void {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const parts = [`${SESSION_COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

export function extractAuthToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    if (token.length > 0) return { token, source: 'bearer' };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken && cookieToken.length > 0) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

function passesCsrfCheck(req: Request): boolean {
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, source } = extractAuthToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // Enforce CSRF check on mutating requests authenticated via cookie
  const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  if (source === 'cookie' && isMutating && !passesCsrfCheck(req)) {
    res.status(403).json({ error: 'Cross-site request blocked. Please refresh and try again.' });
    return;
  }

  const user = getUserByToken(token);
  if (!user) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  req.user = user;
  req.authToken = token;
  next();
}
