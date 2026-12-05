// Connects the deployed Worker to Telegram: asks the Worker to register its own webhook, menu button and commands.
// Usage: WORKER_URL=https://rug-habit-bot.<you>.workers.dev WEBHOOK_SECRET=... node scripts/set-webhook.mjs
const url = process.env.WORKER_URL?.replace(/\/$/, '');
const secret = process.env.WEBHOOK_SECRET;
if (!url || !secret) {
  console.error('Set WORKER_URL and WEBHOOK_SECRET first (see docs/deploy.md).');
  process.exit(1);
}
const res = await fetch(`${url}/telegram/setup`, { method: 'POST', headers: { 'X-Setup-Secret': secret } });
console.log(res.status, await res.text());
process.exit(res.ok ? 0 : 1);
