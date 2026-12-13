-- Find Jobs tracker, tailored resumes, error log, admin audit, last-seen.

ALTER TABLE users ADD COLUMN last_login_at timestamptz;
ALTER TABLE users ADD COLUMN last_seen_at timestamptz;
CREATE INDEX users_last_seen_idx ON users (last_seen_at);
CREATE INDEX users_created_idx ON users (created_at);

-- A tailored resume is a separate copy. It never becomes the "latest" resume on its own.
ALTER TABLE resumes ADD COLUMN is_tailored boolean NOT NULL DEFAULT false;
ALTER TABLE resume_builder_drafts ADD COLUMN jd_match_id uuid REFERENCES jd_matches(id) ON DELETE SET NULL;

CREATE TABLE job_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company text NOT NULL,
  role text NOT NULL,
  site text NOT NULL DEFAULT 'other' CHECK (site IN ('linkedin','naukri','internshala','other')),
  job_url text,
  status text NOT NULL DEFAULT 'applied' CHECK (status IN ('applied','interview','offer','rejected')),
  applied_on date NOT NULL DEFAULT CURRENT_DATE,
  notes text,
  jd_match_id uuid REFERENCES jd_matches(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX job_applications_user_idx ON job_applications (user_id, created_at DESC);
CREATE TRIGGER job_applications_updated_at BEFORE UPDATE ON job_applications FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Problems seen by users. No personal data: only a code, a short message and a route pattern.
CREATE TABLE error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL CHECK (source IN ('server','client')),
  code text NOT NULL,
  status integer,
  route text NOT NULL,
  message text NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX error_logs_created_idx ON error_logs (created_at DESC);
CREATE INDEX error_logs_group_idx ON error_logs (route, code);

-- Admin sign-in attempts and actions.
CREATE TABLE admin_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event text NOT NULL,
  ip text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_created_idx ON admin_audit (created_at DESC);
