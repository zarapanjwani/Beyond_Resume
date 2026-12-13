-- Tracker gets two more stages; notifications are derived from activities, so we only store when the user last looked.
ALTER TABLE job_applications DROP CONSTRAINT IF EXISTS job_applications_status_check;
ALTER TABLE job_applications ADD CONSTRAINT job_applications_status_check
  CHECK (status IN ('wishlist','applied','test','interview','offer','rejected'));
ALTER TABLE users ADD COLUMN IF NOT EXISTS notifications_read_at timestamptz NOT NULL DEFAULT now();
