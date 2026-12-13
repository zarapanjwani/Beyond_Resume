-- Optional live search through JSearch (Google for Jobs data). Needs JSEARCH_API_KEY; without it nothing runs.
ALTER TABLE job_sources DROP CONSTRAINT IF EXISTS job_sources_kind_check;
ALTER TABLE job_sources ADD CONSTRAINT job_sources_kind_check
  CHECK (kind IN ('greenhouse','lever','ashby','smartrecruiters','workable','remotive','jobicy','adzuna','jsearch','rss','manual'));
