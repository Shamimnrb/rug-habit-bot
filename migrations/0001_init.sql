CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'en',
  tz TEXT NOT NULL DEFAULT 'Asia/Tehran',
  tz_set INTEGER NOT NULL DEFAULT 0,
  last_call INTEGER NOT NULL DEFAULT 1,
  blocked INTEGER NOT NULL DEFAULT 0,
  next_lastcall_at INTEGER,
  stars INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id),
  step TEXT NOT NULL,
  days INTEGER NOT NULL CHECK (days BETWEEN 7 AND 90),
  start_date TEXT NOT NULL,
  reminder_min INTEGER NOT NULL CHECK (reminder_min BETWEEN 0 AND 1439),
  colorway TEXT NOT NULL,
  kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'weaving',
  next_reminder_at INTEGER,
  finish_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  finished_at INTEGER,
  deleted INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE checkins (
  habit_id INTEGER NOT NULL REFERENCES habits(id),
  day INTEGER NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (habit_id, day)
);
CREATE INDEX habits_due ON habits(next_reminder_at) WHERE status = 'weaving' AND deleted = 0;
CREATE INDEX habits_finish ON habits(finish_at) WHERE status = 'weaving' AND deleted = 0;
CREATE INDEX habits_user ON habits(user_id);
CREATE INDEX users_lastcall ON users(next_lastcall_at) WHERE blocked = 0 AND last_call = 1;
