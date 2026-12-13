-- Foundation: extensions and shared helpers used by every later table.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Keeps updated_at correct on every table that attaches this trigger.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
