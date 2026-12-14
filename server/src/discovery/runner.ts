import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { lockPool, pool, withTransaction } from '../db/pool.js';
import { CONNECTORS, DEFAULT_SOURCES, type SourceRow } from './connectors.js';
import { clip, normalizeJob, type JobRecord } from './normalize.js';
import { expireByAge, loadRoleDefs, storeJobs } from './store.js';
import { ROLE_SEEDS } from './roles.js';
import type { Fetcher } from './http.js';

export type RunTrigger = 'schedule' | 'manual' | 'startup';
export type SourceOutcome = { sourceId: number; name: string; status: 'ok' | 'skipped' | 'failed'; found: number; added: number; updated: number; merged: number; expired: number; message?: string };
export type RunSummary = { runId: number; status: 'success' | 'partial' | 'failed'; sources: SourceOutcome[]; newJobs: number; updatedJobs: number; expiredJobs: number; errors: number };

const LOCK_KEY = 74_201_633; // any fixed number: one discovery run at a time, even across processes
const CONCURRENCY = 3;
let current: Promise<RunSummary> | null = null;
let currentStarted: Date | null = null;

export const runningSince = () => currentStarted;

/* ------------------------------------------------------------------ seed */

/** First start only: the role catalogue and the starting sources. Afterwards the admin owns both. */
export async function seedDiscovery(): Promise<void> {
  const roles = await pool.query<{ n: number }>('SELECT COUNT(*)::int AS n FROM job_roles');
  if (roles.rows[0]!.n === 0) {
    for (const r of ROLE_SEEDS) {
      await pool.query('INSERT INTO job_roles (name, category, aliases, skills) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING', [r.name, r.category, r.aliases ?? [], r.skills ?? []]);
    }
    logger.info(`Job roles seeded: ${ROLE_SEEDS.length}`);
  }
  const sources = await pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM job_sources WHERE kind <> 'manual'");
  if (sources.rows[0]!.n === 0) {
    for (const s of DEFAULT_SOURCES) {
      await pool.query('INSERT INTO job_sources (kind, name, identifier, company) VALUES ($1,$2,$3,$4) ON CONFLICT (kind, identifier) DO NOTHING', [s.kind, s.name, s.identifier, s.company]);
    }
    logger.info(`Job sources seeded: ${DEFAULT_SOURCES.length}`);
  }
  // Fixed row: jobs the admin types in.
  await pool.query("INSERT INTO job_sources (kind, name, identifier) VALUES ('manual', 'Added by admin', '') ON CONFLICT (kind, identifier) DO NOTHING");
}

/* ------------------------------------------------------------------ one source */

export async function fetchAndNormalize(s: SourceRow, f: Fetcher): Promise<{ found: number; records: JobRecord[] }> {
  const raw = await CONNECTORS[s.kind].fetch(s, f);
  const roles = await loadRoleDefs(pool);
  return { found: raw.length, records: raw.map((r) => normalizeJob(r, roles)).filter((x): x is JobRecord => x !== null) };
}

async function runSource(s: SourceRow, runId: number, f: Fetcher, force: boolean): Promise<SourceOutcome> {
  const base = { sourceId: s.id, name: s.name, found: 0, added: 0, updated: 0, merged: 0, expired: 0 };
  const c = CONNECTORS[s.kind];
  const unavailable = c.unavailable();
  if (unavailable) return { ...base, status: 'skipped', message: unavailable };
  if (!force && c.minIntervalHours > 0 && s.last_success_at && Date.now() - s.last_success_at.getTime() < c.minIntervalHours * 3_600_000) {
    return { ...base, status: 'skipped', message: `Fetched less than ${c.minIntervalHours} hours ago (source fair-use limit).` };
  }
  try {
    const { found, records } = await fetchAndNormalize(s, f);
    const r = await withTransaction((client) => storeJobs(client, s, records, c.complete));
    await pool.query('UPDATE job_sources SET last_run_at=now(), last_success_at=now(), last_error=NULL, last_count=$2 WHERE id=$1', [s.id, records.length]);
    return { ...base, status: 'ok', found, added: r.added, updated: r.updated, merged: r.merged, expired: r.expired };
  } catch (err) {
    const message = clip(err instanceof Error ? err.message : 'Failed', 300);
    await pool.query('UPDATE job_sources SET last_run_at=now(), last_error=$2 WHERE id=$1', [s.id, message]).catch(() => undefined);
    await pool.query('INSERT INTO discovery_errors (run_id, source_id, message) VALUES ($1,$2,$3)', [runId, s.id, message]).catch(() => undefined);
    logger.warn({ source: s.name, err: message }, 'Job source failed');
    return { ...base, status: 'failed', message };
  }
}

/* ------------------------------------------------------------------ a whole run */

async function doRun(trigger: RunTrigger, f: Fetcher, onlySourceId?: number): Promise<RunSummary> {
  // The lock lives on its own connection (lockPool), which a transaction pooler could not keep.
  const lock = await lockPool.connect();
  try {
    const got = await lock.query<{ ok: boolean }>('SELECT pg_try_advisory_lock($1) AS ok', [LOCK_KEY]);
    if (!got.rows[0]!.ok) throw new Error('Another discovery run is in progress.');
    const run = await pool.query<{ id: number }>('INSERT INTO discovery_runs (trigger) VALUES ($1) RETURNING id', [trigger]);
    const runId = run.rows[0]!.id;
    const { rows: sources } = await pool.query<SourceRow>(
      `SELECT id, kind, name, identifier, company, enabled, last_success_at FROM job_sources WHERE enabled AND kind <> 'manual' ${onlySourceId ? 'AND id = $1' : ''} ORDER BY id`,
      onlySourceId ? [onlySourceId] : [],
    );
    const outcomes: SourceOutcome[] = [];
    let next = 0;
    // Manual runs are explicit admin requests, so they skip the fair-use wait only for a single chosen source.
    const force = Boolean(onlySourceId);
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, sources.length) }, async () => {
      while (next < sources.length) {
        const s = sources[next++]!;
        outcomes.push(await runSource(s, runId, f, force));
      }
    }));
    const ageExpired = onlySourceId ? 0 : await expireByAge(pool);
    const tried = outcomes.filter((o) => o.status !== 'skipped');
    const failed = tried.filter((o) => o.status === 'failed').length;
    const status: RunSummary['status'] = tried.length > 0 && failed === tried.length ? 'failed' : failed > 0 ? 'partial' : 'success';
    const sum = (k: 'added' | 'updated' | 'expired') => outcomes.reduce((n, o) => n + o[k], 0);
    const summary: RunSummary = { runId, status, sources: outcomes, newJobs: sum('added'), updatedJobs: sum('updated'), expiredJobs: sum('expired') + ageExpired, errors: failed };
    await pool.query('UPDATE discovery_runs SET status=$2, finished_at=now(), sources=$3, new_jobs=$4, updated_jobs=$5, expired_jobs=$6, errors=$7 WHERE id=$1',
      [runId, status, tried.length, summary.newJobs, summary.updatedJobs, summary.expiredJobs, failed]);
    logger.info({ trigger, status, sources: tried.length, new: summary.newJobs, updated: summary.updatedJobs, expired: summary.expiredJobs, errors: failed }, 'Job discovery finished');
    return summary;
  } finally {
    await lock.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]).catch(() => undefined);
    lock.release();
  }
}

/** Starts a run unless one is already going. Returns the running promise either way. */
export function runDiscovery(trigger: RunTrigger, opts: { f?: Fetcher; sourceId?: number } = {}): { started: boolean; done: Promise<RunSummary> } {
  if (current) return { started: false, done: current };
  currentStarted = new Date();
  const done = doRun(trigger, opts.f ?? fetch, opts.sourceId).finally(() => { current = null; currentStarted = null; });
  current = done;
  return { started: true, done };
}

/** Stops runs left "running" by a crash or restart, so the admin page shows the truth. */
export async function closeStaleRuns(olderThanMinutes = 0): Promise<void> {
  // On serverless, another instance may be running a job right now: only close runs older than a function can live.
  await pool.query("UPDATE discovery_runs SET status='failed', finished_at=now() WHERE status='running' AND started_at < now() - make_interval(mins => $1)", [olderThanMinutes]);
}

/* ------------------------------------------------------------------ schedule */

/** Wall-clock parts of a moment in a time zone. */
function wall(d: Date, tz: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(d).filter((p) => p.type !== 'literal').map((p) => [p.type, Number(p.value)]));
  return parts as { year: number; month: number; day: number; hour: number; minute: number; second: number };
}

/** The next moment after `now` that is one of the times ("08:00,20:00") in the time zone. */
export function nextRunAfter(now: Date, times: string[], tz: string): Date {
  const w = wall(now, tz);
  const offsetMs = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(now.getTime() / 1000) * 1000;
  let best: number | null = null;
  for (let day = 0; day <= 1; day++) {
    for (const t of times) {
      const [h, m] = t.split(':').map(Number) as [number, number];
      const at = Date.UTC(w.year, w.month - 1, w.day + day, h, m, 0) - offsetMs;
      if (at > now.getTime() && (best === null || at < best)) best = at;
    }
  }
  return new Date(best ?? now.getTime() + 12 * 3_600_000);
}

const scheduleTimes = () => env.DISCOVERY_TIMES.split(',').map((s) => s.trim()).filter((s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s));
let timer: NodeJS.Timeout | null = null;
let nextAt: Date | null = null;
export const nextScheduledRun = () => nextAt;
export const schedulerEnabled = () => env.DISCOVERY_ENABLED;

function scheduleNext() {
  const times = scheduleTimes();
  if (times.length === 0) { logger.warn('DISCOVERY_TIMES has no valid HH:MM times. Scheduled job discovery is off.'); return; }
  nextAt = nextRunAfter(new Date(), times, env.DISCOVERY_TIMEZONE);
  timer = setTimeout(() => {
    runDiscovery('schedule').done.catch((err) => logger.error({ err: err instanceof Error ? err.message : err }, 'Scheduled job discovery failed')).finally(scheduleNext);
  }, Math.max(1000, nextAt.getTime() - Date.now()));
  timer.unref();
}

/**
 * Runs with the server; the website does not need to be open. On start it seeds the catalogue,
 * then collects at once if the last good run is older than 12 hours, then follows the schedule.
 */
export async function startDiscovery(): Promise<void> {
  await seedDiscovery();
  await closeStaleRuns();
  if (!env.DISCOVERY_ENABLED) { logger.info('Job discovery schedule is off (DISCOVERY_ENABLED=false).'); return; }
  scheduleNext();
  const last = await pool.query<{ at: Date | null }>("SELECT max(finished_at) AS at FROM discovery_runs WHERE status IN ('success','partial')");
  const at = last.rows[0]?.at;
  if (!at || Date.now() - at.getTime() > 12 * 3_600_000) {
    setTimeout(() => { runDiscovery('startup').done.catch((err) => logger.error({ err: err instanceof Error ? err.message : err }, 'Startup job discovery failed')); }, 5_000).unref();
  }
  logger.info(`Job discovery scheduled at ${scheduleTimes().join(', ')} (${env.DISCOVERY_TIMEZONE}). Next: ${nextAt?.toISOString() ?? 'none'}`);
}

export function stopDiscovery() {
  if (timer) clearTimeout(timer);
  timer = null;
}
