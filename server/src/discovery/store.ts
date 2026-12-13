import type { Queryable } from '../db/pool.js';
import { looksSame, type JobRecord, type RoleDef } from './normalize.js';
import { SOURCE_PRIORITY, type SourceKind } from './connectors.js';

export type StoreResult = { added: number; updated: number; unchanged: number; merged: number; expired: number };

export async function loadRoleDefs(q: Queryable): Promise<RoleDef[]> {
  const { rows } = await q.query<RoleDef>('SELECT id, name, aliases FROM job_roles WHERE enabled ORDER BY id');
  return rows;
}

/** Columns written for every job, in this order. */
const COLS = ['title', 'role_id', 'company', 'company_url', 'description', 'skills', 'preferred_skills', 'location', 'cities', 'city', 'state', 'country', 'lat', 'lon',
  'work_mode', 'remote_scope', 'remote_region', 'employment_type', 'exp_min', 'exp_max', 'salary_min', 'salary_max', 'salary_currency', 'salary_period', 'salary_text',
  'posted_at', 'apply_url', 'source_url', 'linkedin_url', 'fingerprint', 'content_hash'] as const;

const values = (r: JobRecord) => [r.title, r.roleId, r.company, r.companyUrl, r.description, r.skills, r.preferredSkills, r.location, r.cities, r.city, r.state, r.country, r.lat, r.lon,
  r.workMode, r.remoteScope, r.remoteRegion, r.employmentType, r.expMin, r.expMax, r.salaryMin, r.salaryMax, r.salaryCurrency, r.salaryPeriod, r.salaryText,
  r.postedAt, r.applyUrl, r.sourceUrl, r.linkedinUrl, r.fingerprint, r.contentHash];

export async function insertJob(q: Queryable, sourceId: number, r: JobRecord, extra: { status?: string; verification?: string } = {}): Promise<string> {
  const v = values(r);
  const { rows } = await q.query<{ id: string }>(
    `INSERT INTO jobs (source_id, source_job_id, status, verification, source_label, ${COLS.join(', ')})
     VALUES ($1, $2, $3, $4, $5, ${COLS.map((_, i) => `$${i + 6}`).join(', ')}) RETURNING id`,
    [sourceId, r.sourceJobId, extra.status ?? 'active', extra.verification ?? 'source', r.sourceLabel ?? null, ...v],
  );
  return rows[0]!.id;
}

export async function updateJobContent(q: Queryable, id: string, r: JobRecord): Promise<void> {
  await q.query(
    `UPDATE jobs SET ${COLS.map((c, i) => `${c} = $${i + 2}`).join(', ')}, source_label = COALESCE($${COLS.length + 2}, source_label), last_updated_at = now(), last_checked_at = now(), missed_runs = 0,
       status = CASE WHEN status = 'expired' THEN 'active' ELSE status END
     WHERE id = $1`,
    [id, ...values(r), r.sourceLabel ?? null],
  );
}

/**
 * Saves one source's listings.
 *  - Known job, same text: only "last checked" moves.
 *  - Known job, changed text: updated, and "last updated" moves.
 *  - New job that another source already has (same fingerprint AND similar text): kept as a
 *    second source reference instead of a second listing. The employer's own apply link wins.
 *  - New job: inserted.
 * For a complete board, jobs missing from two successful runs in a row are marked expired.
 * A failed run never reaches this function, so a source outage expires nothing.
 */
export async function storeJobs(q: Queryable, source: { id: number; kind: SourceKind }, records: JobRecord[], complete: boolean): Promise<StoreResult> {
  const res: StoreResult = { added: 0, updated: 0, unchanged: 0, merged: 0, expired: 0 };
  const byId = new Map<string, JobRecord>();
  for (const r of records) if (!byId.has(r.sourceJobId)) byId.set(r.sourceJobId, r);
  const fresh = [...byId.values()];

  for (const r of fresh) {
    const own = await q.query<{ id: string; content_hash: string }>('SELECT id, content_hash FROM jobs WHERE source_id=$1 AND source_job_id=$2', [source.id, r.sourceJobId]);
    if (own.rows[0]) {
      if (own.rows[0].content_hash !== r.contentHash) { await updateJobContent(q, own.rows[0].id, r); res.updated++; }
      else {
        await q.query("UPDATE jobs SET last_checked_at=now(), missed_runs=0, status = CASE WHEN status='expired' THEN 'active' ELSE status END WHERE id=$1", [own.rows[0].id]);
        res.unchanged++;
      }
      continue;
    }

    const ref = await q.query<{ job_id: string }>('UPDATE job_source_refs SET seen_at=now(), url=$3 WHERE source_id=$1 AND source_job_id=$2 RETURNING job_id', [source.id, r.sourceJobId, r.sourceUrl]);
    if (ref.rows[0]) {
      // Still listed by an employer board: that keeps the shared listing open.
      await q.query(`UPDATE jobs SET last_checked_at=now()${complete ? ", missed_runs=0, status = CASE WHEN status='expired' THEN 'active' ELSE status END" : ''} WHERE id=$1`, [ref.rows[0].job_id]);
      res.unchanged++;
      continue;
    }

    const dups = await q.query<{ id: string; description: string; kind: SourceKind }>(
      `SELECT j.id, j.description, s.kind FROM jobs j JOIN job_sources s ON s.id = j.source_id
       WHERE j.fingerprint=$1 AND j.source_id<>$2 AND j.status IN ('active','needs_review') LIMIT 5`,
      [r.fingerprint, source.id],
    );
    const same = dups.rows.find((d) => looksSame(d.description, r.description));
    if (same) {
      await q.query('INSERT INTO job_source_refs (source_id, source_job_id, job_id, url) VALUES ($1,$2,$3,$4) ON CONFLICT (source_id, source_job_id) DO NOTHING', [source.id, r.sourceJobId, same.id, r.sourceUrl]);
      if (SOURCE_PRIORITY[source.kind] > SOURCE_PRIORITY[same.kind]) {
        // Prefer the employer's own application page and its fuller description.
        await q.query('UPDATE jobs SET apply_url=$2, description = CASE WHEN length($3) > length(description) THEN $3 ELSE description END, last_checked_at=now() WHERE id=$1', [same.id, r.applyUrl, r.description]);
      } else {
        await q.query('UPDATE jobs SET last_checked_at=now() WHERE id=$1', [same.id]);
      }
      res.merged++;
      continue;
    }

    await insertJob(q, source.id, r);
    res.added++;
  }

  if (complete) {
    const ids = fresh.map((r) => r.sourceJobId);
    await q.query("UPDATE jobs SET missed_runs = missed_runs + 1 WHERE source_id=$1 AND status='active' AND NOT (source_job_id = ANY($2::text[]))", [source.id, ids]);
    const ex = await q.query("UPDATE jobs SET status='expired' WHERE source_id=$1 AND status='active' AND missed_runs >= 2", [source.id]);
    res.expired = ex.rowCount ?? 0;
  }
  return res;
}

/**
 * Feeds that show only recent jobs cannot prove a job closed. Their jobs expire by age instead:
 * not seen for 14 days, or posted more than 60 days ago. A job another (employer) source
 * listed in the last two days stays open.
 */
export async function expireByAge(q: Queryable): Promise<number> {
  const r = await q.query(
    `UPDATE jobs j SET status='expired' FROM job_sources s
     WHERE s.id = j.source_id AND j.status='active' AND s.kind IN ('remotive','jobicy','rss')
       AND (j.last_checked_at < now() - interval '14 days' OR COALESCE(j.posted_at, j.first_seen_at) < now() - interval '60 days')
       AND NOT EXISTS (SELECT 1 FROM job_source_refs r WHERE r.job_id = j.id AND r.seen_at > now() - interval '2 days')`,
  );
  return r.rowCount ?? 0;
}
