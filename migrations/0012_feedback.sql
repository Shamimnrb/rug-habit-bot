-- Messages people send the maker from the app. Only who and when, and which message in the owner's chat
-- carried it (so her Reply can find its way back). The words themselves are never stored.
CREATE TABLE feedback (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  at INTEGER NOT NULL,
  owner_msg_id INTEGER
);
CREATE INDEX feedback_user ON feedback (user_id, at);
CREATE INDEX feedback_owner_msg ON feedback (owner_msg_id);
