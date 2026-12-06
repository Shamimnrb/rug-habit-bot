-- Remembers which chat picture belongs to each woven row, so undoing the row can take its picture away.
ALTER TABLE checkins ADD COLUMN msg_id INTEGER;
