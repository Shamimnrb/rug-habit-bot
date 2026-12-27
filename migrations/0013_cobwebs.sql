-- Cobwebbed rugs: a rug its weaver left (a run of misses, or its days over with under 80% woven).
-- abandoned_at: when it gathered cobwebs. dusted_row: the row from which misses count again after it was
-- dusted off (null = never dusted; it can be dusted only once).
ALTER TABLE habits ADD COLUMN abandoned_at INTEGER;
ALTER TABLE habits ADD COLUMN dusted_row INTEGER;
-- Rugs that "finished" only because their days ran out, with under 80% woven, were never really finished.
-- Late joiners (with kilim rows) are left as they are: their share is counted from their own first row.
UPDATE habits SET status = 'abandoned', abandoned_at = finished_at, finished_msg_id = NULL WHERE status = 'finished' AND joined_on IS NULL AND (SELECT COUNT(*) FROM checkins c WHERE c.habit_id = habits.id) * 5 < days * 4;
