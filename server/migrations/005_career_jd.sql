-- Resume deletion is a soft delete, so history rows keep a label and a small snapshot.
CREATE TABLE career_recommendations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  resume_label text NOT NULL,
  roles jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX career_recommendations_user_idx ON career_recommendations (user_id, created_at DESC);
CREATE TRIGGER career_recommendations_updated_at BEFORE UPDATE ON career_recommendations FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE custom_role_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  input text NOT NULL,
  input_key text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX custom_role_checks_key_idx ON custom_role_checks (input_key, created_at DESC);
CREATE INDEX custom_role_checks_user_idx ON custom_role_checks (user_id, created_at DESC);
CREATE TRIGGER custom_role_checks_updated_at BEFORE UPDATE ON custom_role_checks FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE gap_analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  resume_label text NOT NULL,
  resume_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  role text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX gap_analyses_user_idx ON gap_analyses (user_id, created_at DESC);
CREATE TRIGGER gap_analyses_updated_at BEFORE UPDATE ON gap_analyses FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE roadmaps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  resume_label text NOT NULL,
  resume_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  role text NOT NULL,
  gap_analysis_id uuid REFERENCES gap_analyses(id) ON DELETE SET NULL,
  roadmap jsonb NOT NULL,
  projects jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX roadmaps_user_idx ON roadmaps (user_id, created_at DESC);
CREATE TRIGGER roadmaps_updated_at BEFORE UPDATE ON roadmaps FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE jd_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  resume_label text NOT NULL,
  resume_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  input_type text NOT NULL CHECK (input_type IN ('text','pdf')),
  jd_title text,
  jd_text text NOT NULL,
  match_score integer,
  result jsonb,
  charge_tx_id uuid REFERENCES credit_transactions(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed','failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX jd_matches_user_idx ON jd_matches (user_id, created_at DESC);
CREATE TRIGGER jd_matches_updated_at BEFORE UPDATE ON jd_matches FOR EACH ROW EXECUTE FUNCTION set_updated_at();
