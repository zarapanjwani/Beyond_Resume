import type { RequestHandler } from 'express';
import { pool } from '../db/pool.js';
import { ACCESS_COOKIE, verifyAccessToken } from '../utils/tokens.js';
import { unauthenticated } from '../utils/errors.js';

/**
 * Requires a valid access cookie. The user is re-read from the database on every
 * request so that password changes and "log out everywhere" take effect immediately.
 */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token = req.cookies?.[ACCESS_COOKIE] as string | undefined;
    const payload = token ? verifyAccessToken(token) : null;
    if (!payload) return next(unauthenticated());
    const { rows } = await pool.query<{ id: string; name: string; email: string; session_version: number }>(
      'SELECT id, name, email, session_version FROM users WHERE id = $1',
      [payload.sub],
    );
    const u = rows[0];
    if (!u || u.session_version !== payload.sv) return next(unauthenticated());
    req.user = { id: u.id, name: u.name, email: u.email };
    next();
  } catch (err) {
    next(err);
  }
};

/** Convenience for controllers: the authenticated user is always present after requireAuth. */
export function authUser(req: Express.Request) {
  if (!req.user) throw unauthenticated();
  return req.user;
}
