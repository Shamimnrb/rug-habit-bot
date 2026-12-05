// The Worker's front door: every event Cloudflare wakes us for arrives here.
import { t } from '../shared/i18n';
import { checkinHooks, handleApi } from './api';
import { afterWoven, handleSetup, handleTelegram, sendRugPicture } from './bot';
import { runCron } from './cron';
import * as db from './db';
import appPage from '../web/dist/app.html';
import type { Env } from './env';

// A row woven in the app also sends the rug picture to the chat, so both always match.
checkinHooks.onWoven.push(async (env, userId, habit, day, now) => {
  const lang = (await db.getUser(env.DB, userId))?.lang ?? 'en';
  await sendRugPicture(env, userId, habit, t(lang, 'row_woven', { day }), lang);
  await afterWoven.run(env, userId, habit, now);
});

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) return handleApi(request, env, ctx);
    if (path === '/telegram/webhook' && request.method === 'POST') return handleTelegram(request, env, ctx);
    if (path === '/telegram/setup' && request.method === 'POST') return handleSetup(request, env);
    if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
      return new Response(appPage, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300' } });
    }
    return new Response('not found', { status: 404 });
  },
  // Cloudflare's Cron Trigger calls this once a minute.
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCron(env, event.scheduledTime).then((r) => console.log('cron', JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;
