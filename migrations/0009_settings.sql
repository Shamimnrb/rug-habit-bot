-- Small bot-wide values, such as Telegram's file id for each intro film once it has been sent (so it is not re-uploaded).
CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
