-- Group habits: a workshop ties together the rugs of people weaving the same habit side by side.
CREATE TABLE workshops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  created_by INTEGER NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
);
ALTER TABLE habits ADD COLUMN workshop_id INTEGER;
-- A late joiner's local join date: their rows dated before it are woven as kilim.
ALTER TABLE habits ADD COLUMN joined_on TEXT;
-- Shown only to the people weaving in the same workshop.
ALTER TABLE users ADD COLUMN first_name TEXT;
CREATE INDEX habits_workshop ON habits(workshop_id) WHERE deleted = 0;
