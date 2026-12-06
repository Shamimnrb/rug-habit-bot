-- Each rug gets its own setting on the loom screen and in the chat picture (0 night, 1 dawn, 2 garden, 3 mountain).
ALTER TABLE habits ADD COLUMN scene INTEGER NOT NULL DEFAULT 0;
-- Existing rugs take turns, in the order each weaver started them.
UPDATE habits SET scene = (SELECT COUNT(*) FROM habits h2 WHERE h2.user_id = habits.user_id AND h2.id < habits.id) % 4;
