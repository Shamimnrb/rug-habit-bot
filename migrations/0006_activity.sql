-- How the app is used, for the owner's dashboard. Only times and counts: nothing a person writes.
ALTER TABLE users ADD COLUMN last_seen_at INTEGER;
-- One line per person per day they opened the app.
CREATE TABLE visits (
  user_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  PRIMARY KEY (user_id, date)
);
-- How a row was woven: 'reminder' (the Done button), 'app', or 'chat'. Older rows stay empty (unknown).
ALTER TABLE checkins ADD COLUMN source TEXT;
-- Small moments worth counting: 'share' (sent a finished rug), 'invite' (tapped Invite a friend).
CREATE TABLE events (
  user_id INTEGER NOT NULL,
  kind TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX events_user ON events(user_id);
