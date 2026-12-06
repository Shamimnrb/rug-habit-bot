-- Invite links: each weaver gets a short private code (made the first time it's needed),
-- and a new weaver remembers whose link brought them, so the inviter can be thanked and see the count.
ALTER TABLE users ADD COLUMN invite_code TEXT;
ALTER TABLE users ADD COLUMN invited_by INTEGER;
CREATE UNIQUE INDEX users_invite_code ON users(invite_code);
CREATE INDEX users_invited_by ON users(invited_by);
