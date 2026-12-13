-- Job Discovery replaces the old live-only Find Jobs and the application tracker.
-- Jobs are collected from public sources on a schedule, stored, de-duplicated and matched here.

DROP TABLE IF EXISTS job_applications;

-- Roles users pick from. Aliases are other titles that mean the same job ("MERN Developer").
CREATE TABLE job_roles (
  id serial PRIMARY KEY,
  name text NOT NULL,
  category text NOT NULL,
  aliases text[] NOT NULL DEFAULT '{}',
  skills text[] NOT NULL DEFAULT '{}',
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX job_roles_name_idx ON job_roles (lower(name));
CREATE TRIGGER job_roles_updated_at BEFORE UPDATE ON job_roles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Where jobs come from. identifier = ATS board token, company slug, feed URL or search ("what|where").
CREATE TABLE job_sources (
  id serial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('greenhouse','lever','ashby','remotive','jobicy','adzuna','rss','manual')),
  name text NOT NULL,
  identifier text NOT NULL DEFAULT '',
  company text,
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  last_count integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (kind, identifier)
);
CREATE TRIGGER job_sources_updated_at BEFORE UPDATE ON job_sources FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id integer NOT NULL REFERENCES job_sources(id) ON DELETE CASCADE,
  source_job_id text NOT NULL,
  fingerprint text NOT NULL,
  content_hash text NOT NULL,
  title text NOT NULL,
  role_id integer REFERENCES job_roles(id) ON DELETE SET NULL,
  company text NOT NULL,
  company_url text,
  description text NOT NULL DEFAULT '',
  skills text[] NOT NULL DEFAULT '{}',
  preferred_skills text[] NOT NULL DEFAULT '{}',
  location text NOT NULL DEFAULT '',
  cities text[] NOT NULL DEFAULT '{}',
  city text,
  state text,
  country text,
  lat double precision,
  lon double precision,
  work_mode text NOT NULL DEFAULT 'unknown' CHECK (work_mode IN ('onsite','remote','hybrid','unknown')),
  remote_scope text CHECK (remote_scope IN ('india','worldwide','region','restricted','unknown')),
  remote_region text,
  employment_type text NOT NULL DEFAULT 'unknown' CHECK (employment_type IN ('full_time','internship','part_time','contract','freelance','temporary','unknown')),
  exp_min integer,
  exp_max integer,
  salary_min numeric,
  salary_max numeric,
  salary_currency text,
  salary_period text,
  salary_text text,
  posted_at timestamptz,
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_checked_at timestamptz NOT NULL DEFAULT now(),
  last_updated_at timestamptz NOT NULL DEFAULT now(),
  apply_url text NOT NULL,
  source_url text NOT NULL,
  linkedin_url text,
  -- For jobs added by the admin: where the posting was seen ("Company careers page").
  source_label text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','closed','needs_review')),
  verification text NOT NULL DEFAULT 'source' CHECK (verification IN ('source','admin','unverified')),
  missed_runs integer NOT NULL DEFAULT 0,
  UNIQUE (source_id, source_job_id)
);
CREATE INDEX jobs_status_idx ON jobs (status);
CREATE INDEX jobs_fingerprint_idx ON jobs (fingerprint);
CREATE INDEX jobs_posted_idx ON jobs (posted_at DESC NULLS LAST);
CREATE INDEX jobs_seen_idx ON jobs (first_seen_at DESC);
CREATE INDEX jobs_cities_idx ON jobs USING gin (cities);

-- The same job found on a second source: one listing is shown, every source is kept.
CREATE TABLE job_source_refs (
  source_id integer NOT NULL REFERENCES job_sources(id) ON DELETE CASCADE,
  source_job_id text NOT NULL,
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  url text NOT NULL,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (source_id, source_job_id)
);
CREATE INDEX job_source_refs_job_idx ON job_source_refs (job_id);

CREATE TABLE saved_jobs (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);
CREATE INDEX saved_jobs_user_idx ON saved_jobs (user_id, created_at DESC);

CREATE TABLE discovery_runs (
  id serial PRIMARY KEY,
  trigger text NOT NULL CHECK (trigger IN ('schedule','manual','startup')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','success','partial','failed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  sources integer NOT NULL DEFAULT 0,
  new_jobs integer NOT NULL DEFAULT 0,
  updated_jobs integer NOT NULL DEFAULT 0,
  expired_jobs integer NOT NULL DEFAULT 0,
  errors integer NOT NULL DEFAULT 0
);
CREATE INDEX discovery_runs_started_idx ON discovery_runs (started_at DESC);

-- No personal data here: only which source failed and why.
CREATE TABLE discovery_errors (
  id serial PRIMARY KEY,
  run_id integer REFERENCES discovery_runs(id) ON DELETE CASCADE,
  source_id integer REFERENCES job_sources(id) ON DELETE SET NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX discovery_errors_created_idx ON discovery_errors (created_at DESC);

-- Cities found through OpenStreetMap, so each name is looked up only once.
CREATE TABLE geo_cache (
  query text PRIMARY KEY,
  name text,
  state text,
  country text,
  lat double precision,
  lon double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);
