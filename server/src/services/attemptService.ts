import { pool } from '../db/pool.js';

export type AttemptKind = 'login_fail' | 'reset_attempt';

/** Highest number of attempts recorded in the window across all the given keys. */
export async function countAttempts(kind: AttemptKind, keys: string[], windowMinutes: number): Promise<number> {
  const { rows } = await pool.query<{ key: string; n: number }>(
    `SELECT key, COUNT(*)::int AS n FROM auth_attempts
      WHERE kind = $1 AND key = ANY($2) AND created_at > now() - ($3 || ' minutes')::interval
      GROUP BY key`,
    [kind, keys, String(windowMinutes)],
  );
  return rows.reduce((max, r) => Math.max(max, r.n), 0);
}

export async function recordAttempt(kind: AttemptKind, keys: string[]): Promise<void> {
  await pool.query('INSERT INTO auth_attempts (kind, key) SELECT $1, k FROM unnest($2::text[]) AS k', [kind, keys]);
  // Opportunistic cleanup so the table does not grow forever.
  if (Math.random() < 0.02) {
    await pool.query("DELETE FROM auth_attempts WHERE created_at < now() - interval '1 day'");
  }
}

export async function clearAttempts(kind: AttemptKind, key: string): Promise<void> {
  await pool.query('DELETE FROM auth_attempts WHERE kind = $1 AND key = $2', [kind, key]);
}
