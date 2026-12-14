import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lockPool, pool } from './pool.js';
import { logger } from '../config/logger.js';

const migrationsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

/**
 * Minimal, dependency-free migration runner.
 * Applies numbered .sql files in order, each inside its own transaction,
 * and records them in schema_migrations so they only ever run once.
 */
export async function runMigrations(): Promise<string[]> {
  // Nearly every start finds nothing to do: then no lock (and no extra connection) is needed at all.
  if (!(await hasPending())) return [];
  // Two servers (or two Vercel instances) starting together must not apply the same file twice.
  const lock = await lockPool.connect();
  try {
    await lock.query('SELECT pg_advisory_lock(7253001)');
    return await applyPending();
  } finally {
    await lock.query('SELECT pg_advisory_unlock(7253001)').catch(() => undefined);
    lock.release();
  }
}

async function hasPending(): Promise<boolean> {
  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql'));
  const t = await pool.query<{ ok: boolean }>("SELECT to_regclass('public.schema_migrations') IS NOT NULL AS ok");
  if (!t.rows[0]?.ok) return true;
  const { rows } = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  return files.some((f) => !done.has(f));
}

async function applyPending(): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);

  const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
  const { rows } = await pool.query<{ name: string }>('SELECT name FROM schema_migrations');
  const done = new Set(rows.map((r) => r.name));
  const applied: string[] = [];

  for (const file of files) {
    if (done.has(file)) continue;
    const sql = await readFile(path.join(migrationsDir, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      applied.push(file);
      logger.info(`Migration applied: ${file}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      logger.error({ err }, `Migration failed: ${file}`);
      throw err;
    } finally {
      client.release();
    }
  }
  return applied;
}

// Allow `npm run migrate`
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  runMigrations()
    .then((applied) => {
      logger.info(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is up to date.');
      return pool.end();
    })
    .catch(async () => {
      await pool.end().catch(() => undefined);
      process.exit(1);
    });
}
