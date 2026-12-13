-- Jobs come only from company career pages and free public boards. The optional keyed sources
-- (Adzuna and JSearch) are removed with the jobs they brought in.
DELETE FROM jobs WHERE source_id IN (SELECT id FROM job_sources WHERE kind IN ('adzuna', 'jsearch'));
DELETE FROM job_sources WHERE kind IN ('adzuna', 'jsearch');
ALTER TABLE job_sources DROP CONSTRAINT IF EXISTS job_sources_kind_check;
ALTER TABLE job_sources ADD CONSTRAINT job_sources_kind_check
  CHECK (kind IN ('greenhouse','lever','ashby','smartrecruiters','workable','remotive','jobicy','rss','manual'));
