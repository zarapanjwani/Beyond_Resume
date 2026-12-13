-- Job discovery: two more public employer job APIs (SmartRecruiters, Workable),
-- and more employer boards that hire in India.

ALTER TABLE job_sources DROP CONSTRAINT IF EXISTS job_sources_kind_check;
ALTER TABLE job_sources ADD CONSTRAINT job_sources_kind_check
  CHECK (kind IN ('greenhouse','lever','ashby','smartrecruiters','workable','remotive','jobicy','adzuna','rss','manual'));

-- Only for databases that already have their sources. A new database gets these from the
-- first-start list in src/discovery/connectors.ts (NEW_SOURCES_014), which must match this list.
INSERT INTO job_sources (kind, name, identifier, company)
SELECT v.kind, v.name, v.identifier, v.company
FROM (VALUES
  ('smartrecruiters', 'Swiggy', 'Swiggy', 'Swiggy'),
  ('smartrecruiters', 'Bosch', 'BoschGroup', 'Bosch'),
  ('smartrecruiters', 'Sutherland', 'Sutherland', 'Sutherland'),
  ('smartrecruiters', 'Wabtec', 'Wabtec', 'Wabtec'),
  ('smartrecruiters', 'Experian', 'Experian', 'Experian'),
  ('smartrecruiters', 'Freshworks', 'Freshworks', 'Freshworks'),
  ('smartrecruiters', 'Continental', 'Continental', 'Continental'),
  ('greenhouse', 'Databricks', 'databricks', 'Databricks'),
  ('greenhouse', 'Zeta Global', 'zetaglobal', 'Zeta Global'),
  ('greenhouse', 'slice', 'slice', 'slice'),
  ('ashby', 'Composio', 'composio', 'Composio'),
  ('ashby', 'Bolna', 'bolna', 'Bolna'),
  ('lever', 'Pocket FM', 'pocketfm', 'Pocket FM')
) AS v(kind, name, identifier, company)
WHERE EXISTS (SELECT 1 FROM job_sources WHERE kind NOT IN ('manual', 'adzuna'))
ON CONFLICT (kind, identifier) DO NOTHING;
