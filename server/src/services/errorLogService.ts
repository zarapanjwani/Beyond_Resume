import { pool } from '../db/pool.js';
import { logger } from '../config/logger.js';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** "/api/v1/jd-matches/3f2…?x=1" becomes "/jd-matches/:id". No ids, no query strings. */
export function normalizeRoute(raw: string): string {
  const path = raw.split('?')[0]!.split('#')[0]!;
  return path.replace(/^\/api\/v1/, '').replace(UUID, ':id').replace(/\/\d+(?=\/|$)/g, '/:n').slice(0, 120) || '/';
}

/** Keep messages short and strip anything that looks like an email or a long number. */
export function cleanMessage(raw: string): string {
  return raw.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]').replace(/\d{7,}/g, '[number]').replace(/\s+/g, ' ').trim().slice(0, 200);
}

export async function logError(e: { source: 'server' | 'client'; code: string; status?: number; route: string; message: string; userId?: string | null }): Promise<void> {
  try {
    await pool.query('INSERT INTO error_logs (source, code, status, route, message, user_id) VALUES ($1,$2,$3,$4,$5,$6)', [
      e.source,
      e.code.slice(0, 40),
      e.status ?? null,
      normalizeRoute(e.route),
      cleanMessage(e.message),
      e.userId ?? null,
    ]);
  } catch (err) {
    logger.warn({ err }, 'Could not store error log');
  }
}
