-- When we sent the one invitation to someone who joined but never started a rug (null = not yet).
ALTER TABLE users ADD COLUMN nudged_at INTEGER;
