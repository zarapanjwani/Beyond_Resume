import pg from 'pg';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

// Return int8 (COUNT etc.) as numbers and keep timestamptz as Date objects.
pg.types.setTypeParser(20, (v) => Number(v));

export const pool = new pg.Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000, // hosted free databases can take a moment to wake up
});

// A slow query must never hold a connection forever.
pool.on('connect', (client) => {
  client.query(`SET statement_timeout = ${Number(env.DB_STATEMENT_TIMEOUT_MS)}`).catch(() => undefined);
});
pool.on('error', (err) => logger.error({ err }, 'Unexpected PostgreSQL pool error'));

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
