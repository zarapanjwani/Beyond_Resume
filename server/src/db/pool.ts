import pg from 'pg';
import { env, isServerless, isTransactionPooler } from '../config/env.js';
import { logger } from '../config/logger.js';

// Return int8 (COUNT etc.) as numbers and keep timestamptz as Date objects.
pg.types.setTypeParser(20, (v) => Number(v));

/**
 * A transaction pooler (Supabase port 6543) lets hundreds of users share a few database connections,
 * but each query may run on a different one: a "SET" would not stick, so a time limit is set per
 * client instead (query_timeout), and locks use lockPool below.
 */
const transactionMode = isTransactionPooler(env.DATABASE_URL);

// On Vercel many short-lived copies of the server run at once, so a copy gives a connection back
// after 2 seconds idle instead of keeping it.
export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: isServerless ? 2_000 : 30_000,
  allowExitOnIdle: isServerless,
  connectionTimeoutMillis: 10_000, // hosted free databases can take a moment to wake up
  ...(transactionMode ? { query_timeout: Number(env.DB_STATEMENT_TIMEOUT_MS) + 5_000 } : {}),
});

// A slow query must never hold a connection forever.
if (!transactionMode) {
  pool.on('connect', (client) => {
    client.query(`SET statement_timeout = ${Number(env.DB_STATEMENT_TIMEOUT_MS)}`).catch(() => undefined);
  });
}
pool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL pool error'));

/**
 * For the two places that hold a database lock while they work (setting up tables, the job collection
 * run). A lock lives on one connection, so this must be a direct or session-pooler address. When
 * DATABASE_SESSION_URL is not set, the main pool is used (fine for a direct or session-pooler URL).
 */
export const lockPool = env.DATABASE_SESSION_URL
  ? new pg.Pool({ connectionString: env.DATABASE_SESSION_URL, max: 1, idleTimeoutMillis: 1_000, allowExitOnIdle: true, connectionTimeoutMillis: 15_000 })
  : pool;
if (lockPool !== pool) lockPool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL lock pool error'));

export type Queryable = Pick<pg.Pool | pg.PoolClient, 'query'>;

/** Run a function inside a transaction. Rolls back on any error. */
export async function withTransaction<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function checkDatabase(): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}
