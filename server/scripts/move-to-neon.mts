/**
 * Copies the whole database (every table and row) from the current database to a new, empty one,
 * for example from Supabase to Neon. Run on your own computer:
 *
 *   1. In server/.env add   NEON_DIRECT_URL=postgresql://...   (Neon, connection pooling OFF)
 *   2. npm run move:neon
 *
 * From: DATABASE_URL in server/.env (or MOVE_FROM). To: NEON_DIRECT_URL (or MOVE_TO).
 * Steps: create the tables on the new database with the app's own migrations, copy all rows in ONE
 * transaction (a failure leaves the new database untouched), then compare the row count of every table.
 * It refuses to run if the new database already holds users. The old database is only read.
 * Needs pg_dump and psql (installed with PostgreSQL); set PG_BIN if they are not on the PATH.
 */
import 'dotenv/config';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const clean = (v?: string) => (v ?? '').trim().replace(/^(['"])(.*)\1$/, '$2').replace(/[&?]channel_binding=require/, '');
const FROM = clean(process.env.MOVE_FROM || process.env.DATABASE_URL);
const TO = clean(process.env.MOVE_TO || process.env.NEON_DIRECT_URL);
const hostOf = (u: string) => { try { return new URL(u).hostname; } catch { return ''; } };

function fail(msg: string): never { console.error(`\n${msg}\n`); process.exit(1); }
if (!FROM) fail('DATABASE_URL (the database to copy from) is empty in server/.env.');
if (!TO) fail('Add NEON_DIRECT_URL=postgresql://... (Neon, connection pooling OFF) to server/.env first.');
if (hostOf(FROM) === hostOf(TO)) fail('The source and the destination are the same database.');
if (/-pooler\./.test(hostOf(TO))) fail('NEON_DIRECT_URL must be the direct address (connection pooling OFF, no "-pooler" in it).');

function findBin(name: string): string {
  const exe = process.platform === 'win32' ? `${name}.exe` : name;
  const dirs = [process.env.PG_BIN, ...(process.env.PATH ?? '').split(path.delimiter)];
  if (process.platform === 'win32' && existsSync('C:/Program Files/PostgreSQL')) {
    for (const v of readdirSync('C:/Program Files/PostgreSQL').sort((a, b) => Number(b) - Number(a))) dirs.push(`C:/Program Files/PostgreSQL/${v}/bin`);
  }
  for (const d of dirs) if (d && existsSync(path.join(d, exe))) return path.join(d, exe);
  fail(`${name} was not found. Install PostgreSQL, or set PG_BIN to its bin folder.`);
}
const PG_DUMP = findBin('pg_dump');
const PSQL = findBin('psql');

const src = new pg.Client({ connectionString: FROM });
const dst = new pg.Client({ connectionString: TO });
await src.connect();
await dst.connect();
console.log(`From: ${hostOf(FROM)}\nTo:   ${hostOf(TO)}`);

const hasUsers = (await dst.query("SELECT to_regclass('public.users') IS NOT NULL AS ok")).rows[0].ok
  && (await dst.query('SELECT COUNT(*)::int AS n FROM users')).rows[0].n > 0;
if (hasUsers) fail('The destination already has users. Use a new, empty database (or delete its tables) and run again.');

// 1. Tables, made by the app's own migrations, so the destination matches the code exactly.
console.log('\n1/3 Creating the tables on the new database...');
const mig = spawnSync(process.execPath, ['--import', 'tsx', 'src/db/migrate.ts'], {
  env: { ...process.env, DATABASE_URL: TO, DATABASE_SESSION_URL: '', VERCEL: '' }, encoding: 'utf8',
});
if (mig.status !== 0) fail(`Creating the tables failed:\n${(mig.stderr || mig.stdout).replace(/postgres(ql)?:\/\/\S+/g, '[url]').slice(-1500)}`);

// 2. Rows. Tables the migrations already filled (starting data) are emptied first, inside the same transaction.
const tables: string[] = (await src.query(`SELECT table_name FROM information_schema.tables
  WHERE table_schema='public' AND table_type='BASE TABLE' AND table_name <> 'schema_migrations' ORDER BY 1`)).rows.map((r) => r.table_name);
const missing = [];
for (const t of tables) if (!(await dst.query('SELECT to_regclass($1) IS NOT NULL AS ok', [`public.${t}`])).rows[0].ok) missing.push(t);
if (missing.length) fail(`These tables exist in the old database but not in the new one: ${missing.join(', ')}. Is the old database newer than this code?`);
await dst.end();

console.log(`2/3 Copying ${tables.length} tables in one transaction...`);
const quoted = tables.map((t) => `public."${t.replace(/"/g, '""')}"`).join(', ');
const copied = await new Promise<void>((resolve, reject) => {
  const dump = spawn(PG_DUMP, ['--data-only', '--schema=public', '--exclude-table=public.schema_migrations', '--no-owner', '--no-privileges', '--dbname', FROM], { stdio: ['ignore', 'pipe', 'pipe'] });
  const load = spawn(PSQL, ['--quiet', '--no-psqlrc', '-v', 'ON_ERROR_STOP=1', '--single-transaction', '--dbname', TO], { stdio: ['pipe', 'pipe', 'pipe'] });
  let errText = '';
  dump.stderr.on('data', (b) => { const s = String(b); if (!/circular foreign-key/i.test(s)) errText += s; });
  load.stderr.on('data', (b) => { errText += String(b); });
  load.stdout.on('data', () => undefined);
  // Starting data from the migrations is replaced by the old database's rows.
  load.stdin.write(`TRUNCATE ${quoted} RESTART IDENTITY CASCADE;\n`);
  dump.stdout.pipe(load.stdin);
  let dumpCode: number | null = null;
  dump.on('close', (c) => { dumpCode = c; });
  load.on('close', (c) => (c === 0 && dumpCode === 0 ? resolve() : reject(new Error(errText.replace(/postgres(ql)?:\/\/\S+/g, '[url]').slice(-2000) || `exit ${c}`))));
}).then(() => true, (e: Error) => { console.error(`\nCopying failed, so nothing was changed on the new database:\n${e.message}`); return false; });
if (!copied) process.exit(1);

// 3. Check: every table must hold the same number of rows on both sides.
console.log('3/3 Checking every table...\n');
const check = new pg.Client({ connectionString: TO });
await check.connect();
let same = 0;
const diff: string[] = [];
for (const t of tables) {
  const a = (await src.query(`SELECT COUNT(*)::int AS n FROM public."${t}"`)).rows[0].n;
  const b = (await check.query(`SELECT COUNT(*)::int AS n FROM public."${t}"`)).rows[0].n;
  if (a === b) same++; else diff.push(`${t}: old ${a}, new ${b}`);
  console.log(`  ${a === b ? 'ok ' : 'DIFF'} ${t.padEnd(28)} ${String(a).padStart(6)} -> ${b}`);
}
const users = (await check.query('SELECT COUNT(*)::int AS n FROM users WHERE NOT is_test')).rows[0].n;
await src.end();
await check.end();
if (diff.length) fail(`Row counts differ:\n  ${diff.join('\n  ')}`);
console.log(`\nDone. All ${same} tables copied with the same row counts (${users} real users).`);
console.log('Next: point DATABASE_URL in server/.env and in Vercel to Neon (see README, "Moving to Neon").');
