-- One experience scale for the whole app: Fresher, 0-1, 1-3, 3-5 years.
-- Students and interns are freshers; "experienced" becomes 1-3 years (the user can change it on Profile).
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_experience_level_check;
UPDATE users SET experience_level = 'fresher' WHERE experience_level = 'intern';
UPDATE users SET experience_level = '1-3' WHERE experience_level = 'experienced';
ALTER TABLE users ADD CONSTRAINT users_experience_level_check
  CHECK (experience_level IN ('fresher', '0-1', '1-3', '3-5'));
