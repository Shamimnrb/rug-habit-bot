-- When we sent the one invitation to someone who joined but never started a rug (null = not yet).
-- People who already made a rug are marked 0: they will never be invited, so the minute scan skips them.
ALTER TABLE users ADD COLUMN nudged_at INTEGER;
UPDATE users SET nudged_at = 0 WHERE EXISTS (SELECT 1 FROM habits WHERE habits.user_id = users.id);
CREATE INDEX users_nudge ON users(created_at) WHERE nudged_at IS NULL;
