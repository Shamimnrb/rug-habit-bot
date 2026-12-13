-- When we found out someone had blocked the bot (Telegram only says so when we try to send),
-- and the last message that did reach them before that: which kind, and when.
ALTER TABLE users ADD COLUMN blocked_at INTEGER;
ALTER TABLE users ADD COLUMN last_msg_kind TEXT;
ALTER TABLE users ADD COLUMN last_msg_at INTEGER;
