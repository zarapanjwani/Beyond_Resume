import { pool, withTransaction } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { accountCounts, ownerScope, userScope } from './audience.js';

/**
 * Read-only reporting for the founder. Only counts and account basics:
 * resume text, chat messages and interview answers are never selected here.
 */

const FEATURE_TYPES = ['RESUME_UPLOADED', 'RESUME_BUILT', 'ROLES_GENERATED', 'JD_MATCH_DONE', 'RESUME_TAILORED', 'JOB_SEARCH', 'ROADMAP_CREATED', 'INTERVIEW_STARTED', 'INTERVIEW_COMPLETED', 'INTERVIEW_ENDED_EARLY', 'CHAT_STARTED'];

export async function overview(includeTest = false) {
  const users = userScope(includeTest, 'users.is_test');
  const uu = userScope(includeTest, 'u.is_test');
  const act = ownerScope(includeTest, 'activities.user_id');
  const ct = ownerScope(includeTest, 'credit_transactions.user_id');
  const [accounts, totals, daily, features, credits, refunds, interviews] = await Promise.all([
    pool.query<{ is_test: boolean; n: number }>('SELECT is_test, COUNT(*)::int AS n FROM users GROUP BY is_test'),
    pool.query<{ total: number; new7: number; new30: number; active1: number; active7: number; active30: number; never: number }>(`
      SELECT COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new7,
        COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS new30,
        COUNT(*) FILTER (WHERE last_seen_at > now() - interval '1 day')::int AS active1,
        COUNT(*) FILTER (WHERE last_seen_at > now() - interval '7 days')::int AS active7,
        COUNT(*) FILTER (WHERE last_seen_at > now() - interval '30 days')::int AS active30,
        COUNT(*) FILTER (WHERE last_login_at IS NULL)::int AS never
      FROM users WHERE ${users}`),
    pool.query<{ day: string; signups: number; active: number }>(`
      WITH days AS (SELECT generate_series((now() AT TIME ZONE 'UTC')::date - 29, (now() AT TIME ZONE 'UTC')::date, interval '1 day')::date AS day)
      SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
        (SELECT COUNT(*)::int FROM users u WHERE (u.created_at AT TIME ZONE 'UTC')::date = d.day AND ${uu}) AS signups,
        (SELECT COUNT(DISTINCT activities.user_id)::int FROM activities WHERE (activities.created_at AT TIME ZONE 'UTC')::date = d.day AND activities.type <> 'ACCOUNT_CREATED' AND ${act}) AS active
      FROM days d ORDER BY d.day`),
    pool.query<{ type: string; total: number; last30: number; users30: number }>(
      `SELECT type, COUNT(*)::int AS total,
        COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS last30,
        COUNT(DISTINCT user_id) FILTER (WHERE created_at > now() - interval '30 days')::int AS users30
       FROM activities WHERE type = ANY($1) AND ${act} GROUP BY type ORDER BY last30 DESC, total DESC`,
      [FEATURE_TYPES],
    ),
    pool.query<{ action: string; spent: number; uses: number }>(
      `SELECT action, (-SUM(amount))::int AS spent, COUNT(*)::int AS uses FROM credit_transactions
       WHERE type='CHARGE' AND action IS NOT NULL AND created_at > now() - interval '30 days' AND ${ct} GROUP BY action ORDER BY spent DESC`,
    ),
    pool.query<{ reason: string; n: number }>(
      `SELECT COALESCE(reason_code,'UNKNOWN') AS reason, COUNT(*)::int AS n FROM credit_transactions
       WHERE type='REFUND' AND created_at > now() - interval '30 days' AND ${ct} GROUP BY 1 ORDER BY n DESC`,
    ),
    pool.query<{ round: string | null; started: number; completed: number }>(
      `SELECT NULL::text AS round,
        COUNT(*) FILTER (WHERE type='INTERVIEW_STARTED')::int AS started,
        COUNT(*) FILTER (WHERE type='INTERVIEW_COMPLETED')::int AS completed
       FROM activities WHERE created_at > now() - interval '30 days' AND ${act}`,
    ),
  ]);
  return {
    accounts: accountCounts(accounts.rows),
    includeTest,
    totals: totals.rows[0]!,
    daily: daily.rows,
    features: features.rows,
    creditsByAction: credits.rows,
    refundsByReason: refunds.rows,
    interviews30: { started: interviews.rows[0]!.started, completed: interviews.rows[0]!.completed },
  };
}

const escLike = (s: string) => s.replace(/[\\%_]/g, '\\$&');

/** Real users and test users are listed separately and never mixed. */
export async function listUsers(page: number, limit: number, q: string, kind: 'real' | 'test' = 'real') {
  const like = q ? `%${escLike(q.toLowerCase())}%` : null;
  const params: unknown[] = [limit, (page - 1) * limit, kind === 'test'];
  if (like) params.push(like);
  const where = `WHERE u.is_test = $3${like ? " AND (lower(u.email) LIKE $4 ESCAPE '\\' OR lower(u.name) LIKE $4 ESCAPE '\\')" : ''}`;
  const count = await pool.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM users u WHERE u.is_test = $1${like ? " AND (lower(u.email) LIKE $2 ESCAPE '\\' OR lower(u.name) LIKE $2 ESCAPE '\\')" : ''}`,
    like ? [kind === 'test', like] : [kind === 'test'],
  );
  const { rows } = await pool.query(
    `SELECT u.id, u.name, u.email, u.created_at, u.last_login_at, u.last_seen_at, u.credits_balance, u.experience_level, u.target_role,
       COALESCE(a.counts, '{}'::jsonb) AS usage
     FROM users u
     LEFT JOIN LATERAL (
       SELECT jsonb_object_agg(type, n) AS counts FROM (
         SELECT type, COUNT(*)::int AS n FROM activities WHERE user_id = u.id AND type = ANY(ARRAY['JD_MATCH_DONE','RESUME_BUILT','RESUME_UPLOADED','RESUME_TAILORED','ROADMAP_CREATED','INTERVIEW_STARTED','INTERVIEW_COMPLETED','CHAT_STARTED','JOB_SEARCH']) GROUP BY type
       ) t
     ) a ON true
     ${where}
     ORDER BY ${kind === 'test' ? 'u.created_at DESC' : 'COALESCE(u.last_seen_at, u.created_at) DESC'}
     LIMIT $1 OFFSET $2`,
    params,
  );
  return { total: count.rows[0]!.n, page, limit, kind, items: rows };
}

/**
 * Deletes every test account and, through the existing foreign-key cascades, everything they own.
 * `expected` must equal the current number of test accounts, so a stale screen cannot delete more than it showed.
 * Only rows with is_test = true are touched.
 */
export async function deleteTestUsers(expected: number): Promise<{ deleted: number }> {
  return withTransaction(async (c) => {
    const now = await c.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM users WHERE is_test');
    if (now.rows[0]!.n !== expected) {
      throw new AppError('CONFLICT', `The number of test accounts changed to ${now.rows[0]!.n}. Reload and try again.`);
    }
    const r = await c.query('DELETE FROM users WHERE is_test = true');
    return { deleted: r.rowCount ?? 0 };
  });
}

export async function errorReport(includeTest = false) {
  const own = ownerScope(includeTest, 'error_logs.user_id');
  const [byRoute, perDay, recent] = await Promise.all([
    pool.query(
      `SELECT route, code, source, COUNT(*)::int AS n, COUNT(DISTINCT user_id)::int AS users, MAX(created_at) AS last_at,
        (array_agg(message ORDER BY created_at DESC))[1] AS sample
       FROM error_logs WHERE created_at > now() - interval '7 days' AND ${own}
       GROUP BY route, code, source ORDER BY n DESC LIMIT 25`,
    ),
    pool.query<{ day: string; n: number }>(
      `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day, COUNT(*)::int AS n FROM error_logs
       WHERE created_at > now() - interval '14 days' AND ${own} GROUP BY 1 ORDER BY 1`,
    ),
    pool.query(`SELECT source, code, status, route, message, created_at FROM error_logs WHERE ${own} ORDER BY created_at DESC LIMIT 30`),
  ]);
  return { byRoute: byRoute.rows, perDay: perDay.rows, recent: recent.rows };
}

export async function auditTrail() {
  const { rows } = await pool.query('SELECT event, ip, detail, created_at FROM admin_audit ORDER BY created_at DESC LIMIT 40');
  return rows;
}
