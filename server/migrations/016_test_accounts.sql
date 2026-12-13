-- Test accounts are kept apart from real users in the admin panel.
-- Real sign-ups always get is_test = false (the default). There is no API that sets it:
-- only test scripts with direct database access mark their own accounts.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

-- Most admin reports scan real users only, so a partial index on the (few) test rows keeps the split cheap.
CREATE INDEX IF NOT EXISTS users_is_test_idx ON users (is_test) WHERE is_test;

-- Backfill: accounts our own scripts created before this column existed. All use example.com,
-- a domain reserved for examples (RFC 2606), so no real person can sign up with these addresses.
--   e2e_<digits>, e2e6_<digits>, e2e7_<digits>, e2e8_<digits> ...  scripts/e2e.mts
--   smoke_<digits>, smoke_<word>_<digits>                           scripts/auth-smoke.mts and one-off API checks
--   ui<digits>, tour<digits>, walk<digits>, dup<digits>             browser (Playwright) test runs
UPDATE users SET is_test = true
WHERE NOT is_test
  AND lower(email) ~ '^(e2e[0-9]*_[0-9]+|smoke(_[a-z]+)?_[0-9]+|(ui|tour|walk|dup)[0-9]+)@example\.com$';
