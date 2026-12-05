# Deploying the Weaver's Workshop

Everything runs on Cloudflare's free plan: one Worker (bot + API + screens + clock) and one D1 database.

## First time

1. **Telegram bot:** in Telegram, talk to @BotFather → `/newbot` → choose a name and username. Keep the token secret.
2. **Cloudflare:** create a free account. Create an API token (My Profile → API Tokens → "Edit Cloudflare Workers" template, add *Account → D1 → Edit*).
3. **Database:**
   ```bash
   npx wrangler d1 create rug-habit-bot
   ```
   Copy the printed `database_id` into `wrangler.toml`, then:
   ```bash
   npx wrangler d1 migrations apply rug-habit-bot --remote
   ```
4. **Secrets:**
   - `WEBHOOK_SECRET` is a long random password:
     ```bash
     openssl rand -hex 32 | npx wrangler secret put WEBHOOK_SECRET
     ```
   - `BOT_TOKEN`: in the Cloudflare dashboard → Workers & Pages → rug-habit-bot → Settings → Variables and Secrets → Add → type *Secret*, name `BOT_TOKEN`, paste the BotFather token. (Or run `npx wrangler secret put BOT_TOKEN` on your own computer.)
5. **Deploy:**
   ```bash
   npm run deploy
   ```
   Put the printed `https://rug-habit-bot.<you>.workers.dev` address into `APP_URL` in `wrangler.toml` and deploy once more.
6. **Connect Telegram:**
   ```bash
   WORKER_URL=https://rug-habit-bot.<you>.workers.dev WEBHOOK_SECRET=<the secret> node scripts/set-webhook.mjs
   ```
   This asks the Worker to register its webhook, the "Open my rugs" menu button and the `/start` and `/new` commands.

## Every change after that

```bash
npm test
npm run deploy
```

New database changes go in a new file in `migrations/` (never edit an old one), then:

```bash
npx wrangler d1 migrations apply rug-habit-bot --remote
```

## Watching it live

```bash
npx wrangler tail --format pretty
```

Shows each wake-up (webhook, API call, the clock every minute) with its CPU time. The free plan allows 10 ms of CPU per wake-up; a check-in with its picture uses about 3 ms.

## Backups (weekly)

```bash
npx wrangler d1 export rug-habit-bot --remote --output backup-$(date +%F).sql
```

Keep the file somewhere safe (it holds everyone's habits). D1 also keeps 30 days of "Time Travel" history: `npx wrangler d1 time-travel restore rug-habit-bot --timestamp=<time>`.

## Free-plan limits, day to day

- 100,000 Worker wake-ups a day. The clock alone uses 1,440 (one a minute); each tap is one more.
- 10 ms CPU per wake-up. If pictures ever go over, the $5/month plan raises it; we never remove the picture.
- D1: 5 GB storage, 5 million reads and 100,000 writes a day.
