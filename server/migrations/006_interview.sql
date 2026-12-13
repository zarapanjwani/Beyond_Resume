CREATE TABLE interview_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  resume_label text NOT NULL,
  role text NOT NULL,
  role_category text NOT NULL DEFAULT 'technical' CHECK (role_category IN ('technical','non_technical')),
  difficulty text NOT NULL CHECK (difficulty IN ('beginner','intermediate','advanced')),
  candidate_level text NOT NULL CHECK (candidate_level IN ('fresher','intern','experienced')),
  selected_rounds text[] NOT NULL,
  status text NOT NULL DEFAULT 'initializing' CHECK (status IN ('initializing','in_progress','completed','incomplete','abandoned','cancelled')),
  resume_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  duration_sec integer,
  overall_score numeric(5,2),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX interview_sessions_user_idx ON interview_sessions (user_id, created_at DESC);
CREATE INDEX interview_sessions_user_status_idx ON interview_sessions (user_id, status);
CREATE TRIGGER interview_sessions_updated_at BEFORE UPDATE ON interview_sessions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE interview_rounds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('aptitude','technical','hr')),
  order_no integer NOT NULL,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','completed','incomplete','not_attempted','failed_system')),
  score numeric(5,2),
  score_mode text,
  charge_tx_id uuid REFERENCES credit_transactions(id) ON DELETE SET NULL,
  started_at timestamptz,
  ended_at timestamptz,
  summary_json jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (session_id, type)
);
CREATE INDEX interview_rounds_session_idx ON interview_rounds (session_id, order_no);
CREATE TRIGGER interview_rounds_updated_at BEFORE UPDATE ON interview_rounds FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE interview_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  round_id uuid NOT NULL REFERENCES interview_rounds(id) ON DELETE CASCADE,
  order_no integer NOT NULL,
  kind text NOT NULL CHECK (kind IN ('mcq','open')),
  category text,
  topic text,
  parent_question_id uuid REFERENCES interview_questions(id) ON DELETE SET NULL,
  text text NOT NULL,
  options_json jsonb,
  correct_index integer,
  explanation text,
  key_concepts text[] NOT NULL DEFAULT '{}',
  expected_points text[] NOT NULL DEFAULT '{}',
  complexity text NOT NULL DEFAULT 'medium' CHECK (complexity IN ('short','medium','complex')),
  duration_sec integer NOT NULL DEFAULT 40,
  is_fallback boolean NOT NULL DEFAULT false,
  fallback_ref text,
  timer_started_at timestamptz,
  deadline_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','answered','timed_out','skipped')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (round_id, order_no)
);
CREATE INDEX interview_questions_round_idx ON interview_questions (round_id, order_no);
CREATE TRIGGER interview_questions_updated_at BEFORE UPDATE ON interview_questions FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE interview_answers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id uuid NOT NULL UNIQUE REFERENCES interview_questions(id) ON DELETE CASCADE,
  answer_text_original text,
  answer_text_normalized text,
  selected_index integer,
  input_mode text CHECK (input_mode IN ('text','voice')),
  draft_text text,
  draft_index integer,
  draft_updated_at timestamptz,
  submitted_at timestamptz,
  submitted_by text CHECK (submitted_by IN ('user','timeout','system')),
  score numeric(5,2),
  max_score numeric(5,2),
  evaluation_json jsonb,
  evaluation_mode text CHECK (evaluation_mode IN ('ai','basic','insufficient','deterministic')),
  provider text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER interview_answers_updated_at BEFORE UPDATE ON interview_answers FOR EACH ROW EXECUTE FUNCTION set_updated_at();
