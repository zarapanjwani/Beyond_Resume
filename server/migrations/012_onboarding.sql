-- Onboarding and the guided tour are per account, not per browser, so a user
-- who signs in on a second device is not asked again.
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarded_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS tour_done_at timestamptz;
