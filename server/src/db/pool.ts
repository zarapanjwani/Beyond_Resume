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
 * Busy database = wait, do not fail. When every connection is in use (many visitors at once, a free
 * plan's connection limit), getting a connection is tried again with growing pauses for up to 50 s,
 * so the visitor sees a longer load instead of an error. Only errors where the query never reached
 * the database are retried, so nothing can run twice.
 */
const BUSY_CODES = new Set(['53300', '53400', '57P03', 'ECONNREFUSED', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND']);
const BUSY_TEXT = /EMAXCONN|max clients reached|too many (clients|connections)|remaining connection slots|timeout exceeded when trying to connect|the database system is starting up/i;
export function isBusyError(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  return Boolean(e && ((e.code && BUSY_CODES.has(e.code)) || BUSY_TEXT.test(String(e.message ?? ''))));
}
const RETRY_FOR_MS = 50_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
export async function whenFree<T>(fn: () => Promise<T>, budgetMs = RETRY_FOR_MS): Promise<T> {
  const until = Date.now() + budgetMs;
  for (let wait = 250; ; wait = Math.min(wait * 2, 4_000)) {
    try {
      return await fn();
    } catch (err) {
      const pause = wait + Math.floor(Math.random() * wait); // spread out, so waiting copies do not retry in step
      if (!isBusyError(err) || Date.now() + pause > until) throw err;
      logger.warn({ code: (err as { code?: string }).code }, 'Database busy, waiting');
      await sleep(pause);
    }
  }
}

/** A connection that broke while it was being opened: nothing ran on it, so trying again is safe. */
const isConnectHiccup = (err: unknown) => isBusyError(err) || ['ECONNRESET', 'EPIPE', 'ECONNABORTED'].includes(String((err as { code?: string })?.code)) || /Connection terminated|connection timeout/i.test(String((err as Error)?.message));

// Every pool.query(...) and pool.connect() in the app goes through whenFree. Getting the connection is
// retried (busy or a dropped connect); the query itself is sent once, so a write can never run twice.
/* eslint-disable @typescript-eslint/no-explicit-any */
async function connectWhenFree(connect: () => Promise<pg.PoolClient>): Promise<pg.PoolClient> {
  const until = Date.now() + RETRY_FOR_MS;
  for (let wait = 250; ; wait = Math.min(wait * 2, 4_000)) {
    try {
      return await connect();
    } catch (err) {
      const pause = wait + Math.floor(Math.random() * wait);
      if (!isConnectHiccup(err) || Date.now() + pause > until) throw err;
      logger.warn({ code: (err as { code?: string }).code }, 'Database busy, waiting');
      await sleep(pause);
    }
  }
}
function patient(p: pg.Pool) {
  const connect = p.connect.bind(p) as (...a: any[]) => any;
  (p as any).connect = (...a: any[]) => (typeof a[0] === 'function' ? connect(...a) : connectWhenFree(() => connect()));
  (p as any).query = async (...a: any[]) => {
    if (typeof a[a.length - 1] === 'function') throw new Error('Callback queries are not supported; use await.');
    const client = await connectWhenFree(() => connect());
    try {
      const result = await client.query(...(a as [any]));
      client.release();
      return result;
    } catch (err) {
      // A broken connection is thrown away instead of going back to the pool.
      client.release(isConnectHiccup(err) ? (err as Error) : undefined);
      throw err;
    }
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */
patient(pool);

/**
 * For the two places that hold a database lock while they work (setting up tables, the job collection
 * run). A lock lives on one connection, so this must be a direct or session-pooler address. When
 * DATABASE_SESSION_URL is not set, the main pool is used (fine for a direct or session-pooler URL).
 */
export const lockPool = env.DATABASE_SESSION_URL
  ? new pg.Pool({ connectionString: env.DATABASE_SESSION_URL, max: 1, idleTimeoutMillis: 1_000, allowExitOnIdle: true, connectionTimeoutMillis: 15_000 })
  : pool;
if (lockPool !== pool) {
  lockPool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL lock pool error'));
  patient(lockPool);
}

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
