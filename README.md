# The Weaver's Workshop: a rug habit bot for Telegram

Each habit becomes a pixel-art Persian rug. Every day you do your small step, one row is woven; a missed day leaves a gentle gap of bare threads. English and Persian (right to left).

- **Bot:** reminders at your time, a last call at 23:00, one-tap "Done ✓", and the rug picture after every row.
- **Mini App:** your rugs in the bazaar, the loom with the weaving animation, new rugs and settings.

## How it fits together

One Cloudflare Worker (`worker/`) answers Telegram (webhook), the app's API, serves the screens (`web/`) and runs a clock every minute. Data lives in Cloudflare D1 (`migrations/`). The rug engine in `shared/` draws the same rug in the app and in the chat.

Learn the architecture in plain words: [docs/learning-journal.md](docs/learning-journal.md). Deploy: [docs/deploy.md](docs/deploy.md).

## Develop

```bash
npm install
npm test
npm run build:web
```
