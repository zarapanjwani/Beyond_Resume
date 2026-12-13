CREATE TABLE resumes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source text NOT NULL CHECK (source IN ('uploaded','built')),
  label text NOT NULL,
  original_filename text,
  status text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','ready','failed')),
  skills jsonb NOT NULL DEFAULT '[]'::jsonb,
  projects jsonb NOT NULL DEFAULT '[]'::jsonb,
  private_contact jsonb,
  extraction_confidence text,
  confirmed_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX resumes_user_status_idx ON resumes (user_id, status, created_at DESC);
CREATE TRIGGER resumes_updated_at BEFORE UPDATE ON resumes FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE resume_files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resume_id uuid NOT NULL REFERENCES resumes(id) ON DELETE CASCADE,
  mime text NOT NULL,
  size integer NOT NULL,
  data bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX resume_files_resume_key ON resume_files (resume_id);
CREATE TRIGGER resume_files_updated_at BEFORE UPDATE ON resume_files FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE resume_builder_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('ai','manual')),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  ai_result jsonb,
  ai_runs integer NOT NULL DEFAULT 0,
  step integer NOT NULL DEFAULT 0,
  template text NOT NULL DEFAULT 'modern' CHECK (template IN ('classic','creative','modern','professional')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','generating','ready','finalized')),
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX resume_builder_drafts_user_idx ON resume_builder_drafts (user_id, created_at DESC);
CREATE TRIGGER resume_builder_drafts_updated_at BEFORE UPDATE ON resume_builder_drafts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
