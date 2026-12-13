import { randomUUID } from 'node:crypto';
import { keepAlive } from '../utils/keepAlive.js';
import { z } from 'zod';
import { pool, withTransaction } from '../db/pool.js';
import { AppError, notFound } from '../utils/errors.js';
import { dedupeSkills } from '../data/technologies.js';
import { CONNECTORS, SOURCE_KINDS, type SourceRow } from './connectors.js';
import { EMPLOYMENT_TYPES, WORK_MODES, fingerprintOf, formatSalary, normalizeJob, safeUrl, type JobRecord } from './normalize.js';
import { fetchAndNormalize, nextScheduledRun, runDiscovery, runningSince } from './runner.js';
import { insertJob, loadRoleDefs } from './store.js';
import type { Fetcher } from './http.js';

/* ------------------------------------------------------------------ dashboard */

export async function dashboard() {
  const [status, fresh, runs, errors, last] = await Promise.all([
    pool.query<{ status: string; n: number }>('SELECT status, COUNT(*)::int AS n FROM jobs GROUP BY status'),
    pool.query<{ n: number }>("SELECT COUNT(*)::int AS n FROM jobs WHERE first_seen_at > now() - interval '24 hours'"),
    pool.query('SELECT id, trigger, status, started_at, finished_at, sources, new_jobs, updated_jobs, expired_jobs, errors FROM discovery_runs ORDER BY started_at DESC LIMIT 20'),
    pool.query(`SELECT e.created_at, e.message, s.name AS source FROM discovery_errors e LEFT JOIN job_sources s ON s.id = e.source_id ORDER BY e.created_at DESC LIMIT 30`),
    pool.query<{ at: Date | null }>("SELECT max(finished_at) AS at FROM discovery_runs WHERE status IN ('success','partial')"),
  ]);
  const by = Object.fromEntries(status.rows.map((r) => [r.status, r.n]));
  return {
    counts: { active: by['active'] ?? 0, expired: by['expired'] ?? 0, closed: by['closed'] ?? 0, needsReview: by['needs_review'] ?? 0, new24h: fresh.rows[0]!.n },
    lastRefreshAt: last.rows[0]?.at ?? null,
    nextRefreshAt: nextScheduledRun(),
    runningSince: runningSince(),
    runs: runs.rows,
    errors: errors.rows,
  };
}

/** Starts a run in the background. The admin page polls the dashboard for the result. */
export function startRun(sourceId?: number) {
  const r = runDiscovery('manual', { sourceId });
  keepAlive(r.done); // serverless: keep running after the reply
  return { started: r.started, message: r.started ? 'Discovery started.' : 'A run is already in progress.' };
}

/* ------------------------------------------------------------------ sources */

export const sourceSchema = z.object({
  kind: z.enum(SOURCE_KINDS).refine((k) => k !== 'manual', 'Manual jobs are added in the Jobs tab.'),
  name: z.string().trim().min(2, 'Enter a name.').max(80),
  identifier: z.string().trim().max(300).default(''),
  company: z.string().trim().max(120).nullable().default(null),
  enabled: z.boolean().default(true),
}).strict().superRefine((v, ctx) => {
  const msg = CONNECTORS[v.kind].checkIdentifier(v.identifier);
  if (msg) ctx.addIssue({ code: 'custom', path: ['identifier'], message: msg });
});
export const sourcePatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  identifier: z.string().trim().max(300).optional(),
  company: z.string().trim().max(120).nullable().optional(),
  enabled: z.boolean().optional(),
}).strict();

export async function listSources() {
  const { rows } = await pool.query(
    `SELECT s.id, s.kind, s.name, s.identifier, s.company, s.enabled, s.last_run_at, s.last_success_at, s.last_error, s.last_count,
            (SELECT COUNT(*)::int FROM jobs j WHERE j.source_id = s.id AND j.status='active') AS active_jobs
     FROM job_sources s ORDER BY s.kind, s.name`,
  );
  return {
    items: rows.map((r) => ({ ...r, unavailable: CONNECTORS[r.kind as keyof typeof CONNECTORS].unavailable(), fixed: r.kind === 'manual' })),
    kinds: SOURCE_KINDS.filter((k) => k !== 'manual').map((k) => ({ kind: k, label: CONNECTORS[k].label, hint: CONNECTORS[k].identifierHint, unavailable: CONNECTORS[k].unavailable() })),
  };
}

const uniqueErr = (e: unknown) => (e as { code?: string }).code === '23505';

export async function createSource(input: z.infer<typeof sourceSchema>) {
  try {
    const { rows } = await pool.query('INSERT INTO job_sources (kind, name, identifier, company, enabled) VALUES ($1,$2,$3,$4,$5) RETURNING id', [input.kind, input.name, input.identifier, input.company || null, input.enabled]);
    return { id: rows[0].id as number };
  } catch (e) {
    if (uniqueErr(e)) throw new AppError('CONFLICT', 'This source is already in the list.');
    throw e;
  }
}

async function sourceRow(id: number): Promise<SourceRow> {
  const r = await pool.query<SourceRow>('SELECT id, kind, name, identifier, company, enabled, last_success_at FROM job_sources WHERE id=$1', [id]);
  if (!r.rows[0]) throw notFound('Source not found.');
  return r.rows[0];
}
const isFixed = (s: SourceRow) => s.kind === 'manual';

export async function updateSource(id: number, patch: z.infer<typeof sourcePatchSchema>) {
  const s = await sourceRow(id);
  if (patch.identifier !== undefined && patch.identifier !== s.identifier) {
    if (isFixed(s)) throw new AppError('VALIDATION_ERROR', 'This built-in source cannot be changed.');
    const msg = CONNECTORS[s.kind].checkIdentifier(patch.identifier);
    if (msg) throw new AppError('VALIDATION_ERROR', msg, { fields: { identifier: msg } });
  }
  try {
    await pool.query('UPDATE job_sources SET name=COALESCE($2,name), identifier=COALESCE($3,identifier), company=CASE WHEN $4::boolean THEN $5 ELSE company END, enabled=COALESCE($6,enabled) WHERE id=$1',
      [id, patch.name ?? null, patch.identifier ?? null, patch.company !== undefined, patch.company || null, patch.enabled ?? null]);
  } catch (e) {
    if (uniqueErr(e)) throw new AppError('CONFLICT', 'Another source already uses this identifier.');
    throw e;
  }
  return { ok: true };
}

/** Deleting a source deletes the jobs collected from it (saved copies included). Disable it instead to keep them. */
export async function deleteSource(id: number) {
  const s = await sourceRow(id);
  if (isFixed(s)) throw new AppError('VALIDATION_ERROR', 'This built-in source cannot be deleted. Disable it instead.');
  await pool.query('DELETE FROM job_sources WHERE id=$1', [id]);
  return { ok: true };
}

/** Fetches once without saving anything, so a new board can be checked before it is trusted. */
export async function testSource(id: number, f: Fetcher = fetch) {
  const s = await sourceRow(id);
  const unavailable = CONNECTORS[s.kind].unavailable() ?? (isFixed(s) ? 'This source is used for live searches only.' : null);
  if (unavailable) return { ok: false, message: unavailable, found: 0, valid: 0, sample: [] };
  try {
    const { found, records } = await fetchAndNormalize(s, f);
    const india = records.filter((r) => r.country === 'India' || r.remoteScope === 'india' || r.remoteScope === 'worldwide').length;
    return {
      ok: true,
      message: found === 0 ? 'The source answered but lists no jobs right now.' : `${records.length} jobs read (${india} in India or open to India).`,
      found, valid: records.length,
      sample: records.slice(0, 5).map((r) => ({ title: r.title, company: r.company, location: r.location, workMode: r.workMode, skills: r.skills.slice(0, 5) })),
    };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : 'Failed', found: 0, valid: 0, sample: [] };
  }
}

/* ------------------------------------------------------------------ jobs */

export const jobListQuery = z.object({
  q: z.string().trim().max(100).default(''),
  status: z.enum(['all', 'active', 'expired', 'closed', 'needs_review']).default('all'),
  sourceId: z.coerce.number().int().positive().optional(),
  duplicates: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});

export async function listJobs(q: z.infer<typeof jobListQuery>) {
  const where: string[] = [];
  const args: unknown[] = [];
  if (q.q) { args.push(`%${q.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`); where.push(`(j.title ILIKE $${args.length} OR j.company ILIKE $${args.length} OR j.location ILIKE $${args.length})`); }
  if (q.status !== 'all') { args.push(q.status); where.push(`j.status = $${args.length}`); }
  if (q.sourceId) { args.push(q.sourceId); where.push(`j.source_id = $${args.length}`); }
  // Possible duplicates: two open listings with the same fingerprint that were not merged (their texts differed).
  if (q.duplicates) where.push("j.status IN ('active','needs_review') AND EXISTS (SELECT 1 FROM jobs d WHERE d.fingerprint = j.fingerprint AND d.id <> j.id AND d.status IN ('active','needs_review'))");
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = 25;
  const [rows, total] = await Promise.all([
    pool.query(
      `SELECT j.id, j.title, j.company, j.location, j.work_mode, j.employment_type, j.status, j.verification, j.posted_at, j.first_seen_at, j.last_checked_at, j.apply_url, j.fingerprint,
              s.name AS source_name, s.kind AS source_kind, (SELECT COUNT(*)::int FROM job_source_refs r WHERE r.job_id = j.id) AS refs
       FROM jobs j JOIN job_sources s ON s.id = j.source_id ${w}
       ORDER BY ${q.duplicates ? 'j.fingerprint, ' : ''}j.first_seen_at DESC LIMIT ${limit} OFFSET ${(q.page - 1) * limit}`, args),
    pool.query<{ n: number }>(`SELECT COUNT(*)::int AS n FROM jobs j ${w}`, args),
  ]);
  return { items: rows.rows, total: total.rows[0]!.n, limit };
}

export async function getJob(id: string) {
  const r = await pool.query(
    `SELECT j.*, s.name AS source_name, s.kind AS source_kind, r.name AS role_name FROM jobs j JOIN job_sources s ON s.id=j.source_id LEFT JOIN job_roles r ON r.id=j.role_id WHERE j.id=$1`, [id]);
  if (!r.rows[0]) throw notFound('Job not found.');
  const refs = await pool.query('SELECT r.source_id, r.source_job_id, r.url, r.seen_at, s.name FROM job_source_refs r JOIN job_sources s ON s.id=r.source_id WHERE r.job_id=$1', [id]);
  return { ...r.rows[0], refs: refs.rows };
}

const httpsUrl = z.string().trim().max(1000).refine((u) => Boolean(safeUrl(u)), 'Enter a full http(s):// link.');
const optUrl = z.union([httpsUrl, z.literal('')]).default('');
export const manualJobSchema = z.object({
  title: z.string().trim().min(2, 'Enter the job title.').max(200),
  company: z.string().trim().min(1, 'Enter the company.').max(120),
  description: z.string().trim().min(30, 'Add the job description (at least 30 characters).').max(20_000),
  roleId: z.number().int().positive().nullable().default(null),
  location: z.string().trim().max(200).default(''),
  workMode: z.enum(WORK_MODES).default('unknown'),
  remoteRegion: z.string().trim().max(120).default(''),
  employmentType: z.enum(EMPLOYMENT_TYPES).default('unknown'),
  expMin: z.number().int().min(0).max(40).nullable().default(null),
  expMax: z.number().int().min(0).max(40).nullable().default(null),
  skills: z.array(z.string().trim().min(1).max(60)).max(40).default([]),
  salaryMin: z.number().min(0).max(1e9).nullable().default(null),
  salaryMax: z.number().min(0).max(1e9).nullable().default(null),
  salaryCurrency: z.string().trim().max(8).default('INR'),
  salaryPeriod: z.string().trim().max(20).default('year'),
  postedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.').nullable().default(null),
  applyUrl: httpsUrl,
  sourceUrl: optUrl,
  sourceLabel: z.string().trim().max(80).default(''),
  linkedinUrl: z.union([z.string().trim().max(500).regex(/^https:\/\/([a-z]+\.)?linkedin\.com\/jobs\/view\//i, 'Use a linkedin.com/jobs/view/ link.'), z.literal('')]).default(''),
  status: z.enum(['active', 'needs_review', 'closed', 'expired']).default('active'),
}).strict().refine((v) => v.expMin === null || v.expMax === null || v.expMax >= v.expMin, { path: ['expMax'], message: 'Must be at least the minimum.' });
export type ManualJob = z.infer<typeof manualJobSchema>;

/** The record a manual job becomes: normal parsing first, then what the admin entered explicitly wins. */
async function manualRecord(input: ManualJob, sourceJobId: string): Promise<JobRecord> {
  const roles = await loadRoleDefs(pool);
  const rec = normalizeJob({
    sourceJobId,
    title: input.title,
    company: input.company,
    descriptionText: input.description,
    location: input.location,
    workMode: input.workMode,
    remoteRegion: input.remoteRegion || null,
    employmentType: input.employmentType === 'unknown' ? null : input.employmentType,
    salary: { min: input.salaryMin, max: input.salaryMax, currency: input.salaryCurrency || null, period: input.salaryPeriod || null },
    postedAt: input.postedAt,
    applyUrl: input.applyUrl,
    sourceUrl: input.sourceUrl || input.applyUrl,
    linkedinUrl: input.linkedinUrl || null,
  }, roles);
  if (!rec) throw new AppError('VALIDATION_ERROR', 'Check the title and the apply link.');
  if (input.roleId) rec.roleId = input.roleId;
  if (input.employmentType !== 'unknown') rec.employmentType = input.employmentType;
  if (input.expMin !== null) { rec.expMin = input.expMin; rec.expMax = input.expMax; }
  if (input.skills.length) rec.skills = dedupeSkills(input.skills);
  rec.salaryText = formatSalary(rec.salaryMin, rec.salaryMax, rec.salaryCurrency, rec.salaryPeriod);
  rec.fingerprint = fingerprintOf(rec);
  return rec;
}

export async function createManualJob(input: ManualJob) {
  const src = await pool.query<{ id: number }>("SELECT id FROM job_sources WHERE kind='manual' AND identifier=''");
  if (!src.rows[0]) throw new AppError('INTERNAL', 'Manual source missing. Restart the server.');
  const rec = await manualRecord(input, `manual:${randomUUID()}`);
  // The admin entered and checked it, so it counts as verified.
  const id = await insertJob(pool, src.rows[0].id, rec, { status: input.status, verification: 'admin' });
  await pool.query('UPDATE jobs SET source_label=$2 WHERE id=$1', [id, input.sourceLabel || null]);
  return { id };
}

export const jobPatchSchema = z.object({
  status: z.enum(['active', 'needs_review', 'closed', 'expired']).optional(),
  verification: z.enum(['source', 'admin', 'unverified']).optional(),
  linkedinUrl: z.union([z.string().trim().max(500).regex(/^https:\/\/([a-z]+\.)?linkedin\.com\/jobs\/view\//i, 'Use a linkedin.com/jobs/view/ link.'), z.literal('')]).optional(),
  manual: manualJobSchema.optional(),
}).strict();

/**
 * Collected jobs: only status, verification and the LinkedIn link can change (the source owns the rest
 * and would overwrite it). Manual jobs can be edited in full.
 */
export async function updateJob(id: string, patch: z.infer<typeof jobPatchSchema>) {
  const j = await pool.query<{ kind: string; source_job_id: string }>('SELECT s.kind, j.source_job_id FROM jobs j JOIN job_sources s ON s.id=j.source_id WHERE j.id=$1', [id]);
  if (!j.rows[0]) throw notFound('Job not found.');
  if (patch.manual) {
    if (j.rows[0].kind !== 'manual') throw new AppError('VALIDATION_ERROR', 'Only jobs added by admin can be edited in full.');
    const rec = await manualRecord(patch.manual, j.rows[0].source_job_id);
    await pool.query(
      `UPDATE jobs SET title=$2, role_id=$3, company=$4, description=$5, skills=$6, preferred_skills=$7, location=$8, cities=$9, city=$10, state=$11, country=$12, lat=$13, lon=$14,
         work_mode=$15, remote_scope=$16, remote_region=$17, employment_type=$18, exp_min=$19, exp_max=$20, salary_min=$21, salary_max=$22, salary_currency=$23, salary_period=$24, salary_text=$25,
         posted_at=$26, apply_url=$27, source_url=$28, linkedin_url=$29, fingerprint=$30, content_hash=$31, source_label=$32, status=$33, last_updated_at=now() WHERE id=$1`,
      [id, rec.title, rec.roleId, rec.company, rec.description, rec.skills, rec.preferredSkills, rec.location, rec.cities, rec.city, rec.state, rec.country, rec.lat, rec.lon,
        rec.workMode, rec.remoteScope, rec.remoteRegion, rec.employmentType, rec.expMin, rec.expMax, rec.salaryMin, rec.salaryMax, rec.salaryCurrency, rec.salaryPeriod, rec.salaryText,
        rec.postedAt, rec.applyUrl, rec.sourceUrl, rec.linkedinUrl, rec.fingerprint, rec.contentHash, patch.manual.sourceLabel || null, patch.manual.status],
    );
  }
  await pool.query(
    `UPDATE jobs SET status=COALESCE($2,status), verification=COALESCE($3,verification),
       linkedin_url = CASE WHEN $4::text IS NULL THEN linkedin_url WHEN $4 = '' THEN NULL ELSE $4 END WHERE id=$1`,
    [id, patch.status ?? null, patch.verification ?? null, patch.linkedinUrl ?? null],
  );
  return { ok: true };
}

export async function deleteJob(id: string) {
  const r = await pool.query('DELETE FROM jobs WHERE id=$1', [id]);
  if (!r.rowCount) throw notFound('Job not found.');
  return { ok: true };
}

/** Two listings that are really one: the second becomes a source reference of the first, saves move over. */
export async function mergeJobs(keepId: string, dropId: string) {
  if (keepId === dropId) throw new AppError('VALIDATION_ERROR', 'Pick two different jobs.');
  return withTransaction(async (c) => {
    const drop = await c.query<{ source_id: number; source_job_id: string; source_url: string }>('SELECT source_id, source_job_id, source_url FROM jobs WHERE id=$1 FOR UPDATE', [dropId]);
    const keep = await c.query('SELECT 1 FROM jobs WHERE id=$1 FOR UPDATE', [keepId]);
    if (!drop.rows[0] || !keep.rowCount) throw notFound('Job not found.');
    const d = drop.rows[0];
    await c.query('UPDATE job_source_refs SET job_id=$1 WHERE job_id=$2', [keepId, dropId]);
    await c.query('INSERT INTO saved_jobs (user_id, job_id, created_at) SELECT user_id, $1, created_at FROM saved_jobs WHERE job_id=$2 ON CONFLICT DO NOTHING', [keepId, dropId]);
    await c.query('DELETE FROM jobs WHERE id=$1', [dropId]);
    await c.query('INSERT INTO job_source_refs (source_id, source_job_id, job_id, url) VALUES ($1,$2,$3,$4) ON CONFLICT (source_id, source_job_id) DO UPDATE SET job_id=EXCLUDED.job_id', [d.source_id, d.source_job_id, keepId, d.source_url]);
    return { ok: true };
  });
}

/** Undo a wrong merge: the reference is removed, and the next run lists that source's job on its own again. */
export async function splitRef(jobId: string, sourceId: number, sourceJobId: string) {
  const r = await pool.query('DELETE FROM job_source_refs WHERE job_id=$1 AND source_id=$2 AND source_job_id=$3', [jobId, sourceId, sourceJobId]);
  if (!r.rowCount) throw notFound('Reference not found.');
  // The fingerprint would merge it straight back, so the pair is remembered as different by changing this job's fingerprint slightly.
  await pool.query("UPDATE jobs SET fingerprint = fingerprint || ':kept' WHERE id=$1 AND fingerprint NOT LIKE '%:kept'", [jobId]);
  return { ok: true };
}

/* ------------------------------------------------------------------ roles */

const nameList = z.array(z.string().trim().min(2).max(80)).max(40);
export const roleSchema = z.object({
  name: z.string().trim().min(2, 'Enter a role name.').max(80),
  category: z.string().trim().min(2, 'Enter a category.').max(60),
  aliases: nameList.default([]),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  enabled: z.boolean().default(true),
}).strict();
export const rolePatchSchema = roleSchema.partial().strict();

export async function listRoles() {
  const { rows } = await pool.query(
    `SELECT r.id, r.name, r.category, r.aliases, r.skills, r.enabled, (SELECT COUNT(*)::int FROM jobs j WHERE j.role_id=r.id AND j.status='active') AS active_jobs
     FROM job_roles r ORDER BY r.category, r.name`);
  return { items: rows };
}

export async function createRole(input: z.infer<typeof roleSchema>) {
  try {
    const { rows } = await pool.query('INSERT INTO job_roles (name, category, aliases, skills, enabled) VALUES ($1,$2,$3,$4,$5) RETURNING id',
      [input.name, input.category, [...new Set(input.aliases)], dedupeSkills(input.skills), input.enabled]);
    return { id: rows[0].id as number };
  } catch (e) {
    if (uniqueErr(e)) throw new AppError('CONFLICT', 'A role with this name already exists.');
    throw e;
  }
}

export async function updateRole(id: number, p: z.infer<typeof rolePatchSchema>) {
  try {
    const r = await pool.query(
      'UPDATE job_roles SET name=COALESCE($2,name), category=COALESCE($3,category), aliases=COALESCE($4,aliases), skills=COALESCE($5,skills), enabled=COALESCE($6,enabled) WHERE id=$1',
      [id, p.name ?? null, p.category ?? null, p.aliases ? [...new Set(p.aliases)] : null, p.skills ? dedupeSkills(p.skills) : null, p.enabled ?? null]);
    if (!r.rowCount) throw notFound('Role not found.');
  } catch (e) {
    if (uniqueErr(e)) throw new AppError('CONFLICT', 'A role with this name already exists.');
    throw e;
  }
  return { ok: true };
}

export async function deleteRole(id: number) {
  const r = await pool.query('DELETE FROM job_roles WHERE id=$1', [id]);
  if (!r.rowCount) throw notFound('Role not found.');
  return { ok: true };
}
