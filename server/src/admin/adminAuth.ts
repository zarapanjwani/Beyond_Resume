import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { createHash, randomUUID } from 'node:crypto';
import type { Request, RequestHandler, Response } from 'express';
import { adminEnabled, env, isProd } from '../config/env.js';
import { pool } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { safeEqual } from '../utils/tokens.js';

/**
 * Admin sign-in is separate from user sign-in:
 *  - the admin is NOT a database user and there is no sign-up for it. Email and password hash live in
 *    server settings only, so a database leak or SQL injection cannot create, change or become an admin;
 *  - the password is stored only as a slow bcrypt hash (cost 13), never in plain text;
 *  - own signing secret, own cookie (HttpOnly, SameSite=Strict), short life, tied to the browser;
 *  - lockouts against password guessing, constant-time checks, audit trail, optional IP allow-list.
 */
export const ADMIN_COOKIE = 'admin_session';
const COOKIE_PATH = '/api/v1/admin';
const IDLE_MIN = 30;
const ABSOLUTE_HOURS = 8;
const IP_FAIL_LIMIT = 5;
const IP_WINDOW_MIN = 15;
const GLOBAL_FAIL_LIMIT = 15;
const GLOBAL_WINDOW_MIN = 60;
// Same cost as the real hash, so a wrong email takes as long as a right one.
const DUMMY_HASH = adminEnabled ? bcrypt.hashSync('not-the-admin-password', Math.min(14, Math.max(10, bcrypt.getRounds(env.ADMIN_PASSWORD_HASH)))) : '';

const uaHash = (req: Request) => createHash('sha256').update(req.get('user-agent') ?? '').digest('hex').slice(0, 16);

export async function audit(event: string, ip: string | undefined, detail?: string): Promise<void> {
  try {
    await pool.query('INSERT INTO admin_audit (event, ip, detail) VALUES ($1,$2,$3)', [event, ip ?? null, detail ? detail.slice(0, 200) : null]);
  } catch {
    /* auditing must not break the request */
  }
}

const allowlist = env.ADMIN_IP_ALLOWLIST.split(',').map((s) => s.trim()).filter(Boolean);
export const ipAllowed = (ip: string | undefined) => allowlist.length === 0 || (ip !== undefined && allowlist.includes(ip));

/** Everything under /admin behaves as if it does not exist unless admin is configured (and the IP is allowed). */
export const adminGate: RequestHandler = (req, _res, next) => {
  if (!adminEnabled || !ipAllowed(req.ip)) return next(notFound('Route not found.'));
  next();
};

async function failCount(key: string, minutes: number): Promise<number> {
  const { rows } = await pool.query<{ n: number }>(
    "SELECT COUNT(*)::int AS n FROM auth_attempts WHERE kind='admin_fail' AND key=$1 AND created_at > now() - ($2 || ' minutes')::interval",
    [key, String(minutes)],
  );
  return rows[0]!.n;
}
const recordFail = (key: string) => pool.query("INSERT INTO auth_attempts (kind, key) VALUES ('admin_fail', $1)", [key]);

function sign(req: Request, originalIat: number): string {
  return jwt.sign({ adm: 1, oiat: originalIat, ua: uaHash(req) }, env.ADMIN_JWT_SECRET, { algorithm: 'HS256', expiresIn: IDLE_MIN * 60, jwtid: randomUUID(), issuer: 'beyondresume-admin' });
}

function setCookie(res: Response, token: string) {
  res.cookie(ADMIN_COOKIE, token, { httpOnly: true, secure: isProd, sameSite: 'strict', path: COOKIE_PATH, maxAge: IDLE_MIN * 60_000 });
}

export function clearAdminCookie(res: Response) {
  res.clearCookie(ADMIN_COOKIE, { httpOnly: true, secure: isProd, sameSite: 'strict', path: COOKIE_PATH });
}

const GENERIC = 'Sign-in failed.';

export async function adminLogin(req: Request, res: Response, input: { email: string; password: string }) {
  const ip = req.ip ?? 'unknown';
  if ((await failCount(`ip:${ip}`, IP_WINDOW_MIN)) >= IP_FAIL_LIMIT || (await failCount('global', GLOBAL_WINDOW_MIN)) >= GLOBAL_FAIL_LIMIT) {
    await audit('login_locked', ip);
    throw new AppError('RATE_LIMITED', 'Too many attempts. Try again later.');
  }
  // Both checks always run, and a wrong email is checked against a dummy hash, so timing does not reveal which one failed.
  const emailOk = safeEqual(input.email.trim().toLowerCase(), env.ADMIN_EMAIL);
  const passOk = await bcrypt.compare(input.password, emailOk ? env.ADMIN_PASSWORD_HASH : DUMMY_HASH);
  if (!emailOk || !passOk) {
    await Promise.all([recordFail(`ip:${ip}`), recordFail('global')]);
    await audit('login_fail', ip);
    throw new AppError('UNAUTHENTICATED', GENERIC);
  }
  await audit('login_ok', ip);
  setCookie(res, sign(req, Math.floor(Date.now() / 1000)));
}

/** Guards every admin data route. Unauthenticated callers get 403 (not 401, so the normal user session logic is untouched). */
export const requireAdmin: RequestHandler = async (req, res, next) => {
  try {
    const token = req.cookies?.[ADMIN_COOKIE] as string | undefined;
    if (!token) throw new AppError('FORBIDDEN', 'Admin sign-in required.');
    let payload: jwt.JwtPayload;
    try {
      const p = jwt.verify(token, env.ADMIN_JWT_SECRET, { algorithms: ['HS256'], issuer: 'beyondresume-admin' });
      if (typeof p === 'string') throw new Error('bad');
      payload = p;
    } catch {
      throw new AppError('FORBIDDEN', 'Admin sign-in required.');
    }
    const oiat = Number(payload['oiat']);
    if (payload['adm'] !== 1 || !Number.isFinite(oiat) || payload['ua'] !== uaHash(req) || Date.now() / 1000 - oiat > ABSOLUTE_HOURS * 3600) {
      clearAdminCookie(res);
      throw new AppError('FORBIDDEN', 'Admin sign-in required.');
    }
    setCookie(res, sign(req, oiat)); // sliding idle timeout, capped by the absolute limit
    next();
  } catch (err) {
    next(err);
  }
};
