-- Level-by-level progress on a roadmap: which practice tasks and checklist items the user ticked.
ALTER TABLE roadmaps ADD COLUMN progress jsonb NOT NULL DEFAULT '{"done": []}'::jsonb;
