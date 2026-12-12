-- The chat messages we may tidy later: today's reminder and last call (taken away once today's rows are woven),
-- and a finished rug's picture (swapped for the share card the first time it is made).
-- reminder_msg_ids: a JSON list of today's reminders (newest last, at most 5), since two rugs can remind at different hours.
ALTER TABLE users ADD COLUMN reminder_msg_ids TEXT;
ALTER TABLE users ADD COLUMN lastcall_msg_id INTEGER;
ALTER TABLE habits ADD COLUMN finished_msg_id INTEGER;
