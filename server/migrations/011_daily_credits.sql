-- Daily credit allowance: 50 per IST day, never carried over to the next day.
-- Only the running total for the current day is stored; it resets when the date changes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_spent integer NOT NULL DEFAULT 0 CHECK (daily_spent >= 0);
ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_spent_date text;
