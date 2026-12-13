import jwt from 'jsonwebtoken';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import type { Response, CookieOptions } from 'express';
import { env, isProd } from '../config/env.js';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';
const REFRESH_PATH = '/api/v1/auth';

export type AccessPayload = { sub: string; sv: number };

export function signAccessToken(userId: string, sessionVersion: number): string {
  return jwt.sign({ sv: sessionVersion }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string): AccessPayload | null {
  try {
    const p = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] });
    if (typeof p === 'string' || typeof p.sub !== 'string' || typeof p['sv'] !== 'number') return null;
    return { sub: p.sub, sv: p['sv'] as number };
  } catch {
    return null;
  }
}

/** Opaque random refresh token. Only a keyed hash of it is stored in the database. */
export const newRefreshToken = (): string => randomBytes(48).toString('base64url');

export const hashSecret = (value: string): string => createHmac('sha256', env.JWT_REFRESH_SECRET).update(value).digest('hex');

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const baseCookie: CookieOptions = { httpOnly: true, sameSite: 'lax', secure: isProd };

export function setAuthCookies(res: Response, access: string, refresh: string): void {
  res.cookie(ACCESS_COOKIE, access, { ...baseCookie, path: '/', maxAge: env.ACCESS_TOKEN_TTL_MIN * 60_000 });
  res.cookie(REFRESH_COOKIE, refresh, { ...baseCookie, path: REFRESH_PATH, maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000 });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, { ...baseCookie, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...baseCookie, path: REFRESH_PATH });
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** One-time recovery codes, format XXXXX-XXXXX-XXXXX-XXXXX (about 100 bits each), from a secure random source. */
/** Every account gets this many recovery codes, each this many characters long (shown in groups of 5). */
export const RECOVERY_CODE_COUNT = 2;
export const RECOVERY_CODE_LENGTH = 20;

export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: RECOVERY_CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
    return chars.match(/.{1,5}/g)!.join('-');
  });
}

export const normalizeRecoveryCode = (code: string): string => code.toUpperCase().replace(/[^A-Z0-9]/g, '');
