-- Rugs can be woven on chosen weekdays instead of every day. The schedule is a JSON list of
-- {"from": "YYYY-MM-DD", "mask": weekday bits}, oldest first, so changing the days later keeps past rows in place.
-- Empty means every day, which is what every existing rug has been.
ALTER TABLE habits ADD COLUMN schedule TEXT NOT NULL DEFAULT '';
