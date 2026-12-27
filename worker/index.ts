import { PRIVACY_PAGE } from './privacy';
// The Worker's front door: every event Cloudflare wakes us for arrives here.
import { checkinHooks, handleApi } from './api';
import { afterWoven, handleSetup, handleTelegram, sendRowPicture } from './bot';
import { announceFinished, runCron, tellCobwebbed, tidyReminders } from './cron';
import * as db from './db';
import appPage from '../web/dist/app.html';
import frame1 from '../web/art/frame-1.webp';
import frame2 from '../web/art/frame-2.webp';
import frame3 from '../web/art/frame-3.webp';
import type { Env } from './env';

/** The painted frames for finished rugs. They never change under the same name, so phones may keep them a long time. */
const ART: Record<string, ArrayBuffer> = { '/art/frame-1.webp': frame1, '/art/frame-2.webp': frame2, '/art/frame-3.webp': frame3 };

/** The intro films live in the (public) repository; we pass them on as mp4 for Telegram to fetch once each. */
const INTRO = /^\/intro\/raj-intro-(en|fa)\.mp4$/;
const INTRO_SOURCE = 'https://raw.githubusercontent.com/Shamimnrb/rug-habit-bot/main/public/intro/';

async function introFilm(name: string): Promise<Response> {
  const res = await fetch(INTRO_SOURCE + name, { cf: { cacheTtl: 86400, cacheEverything: true } } as RequestInit);
  if (!res.ok) return new Response('film unavailable', { status: 502 });
  return new Response(res.body, { headers: { 'content-type': 'video/mp4', 'cache-control': 'public, max-age=86400' } });
}

// A row woven in the app also sends the rug picture to the chat, so both always match.
checkinHooks.onWoven.push(async (env, userId, habit, day, now) => {
  const lang = (await db.getUser(env.DB, userId))?.lang ?? 'en';
  await sendRowPicture(env, userId, habit, day, lang);
  // The API already finished the rug if this was its last row; the chat hears about it after the row.
  if (habit.status === 'finished') {
    await announceFinished(env, habit.id, now);
    await tidyReminders(env, userId, now);
  } else if (habit.status === 'abandoned') {
    await tellCobwebbed(env, habit.id, now);
    await tidyReminders(env, userId, now);
  } else await afterWoven.run(env, userId, habit, now);
});

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) return handleApi(request, env, ctx);
    if (path === '/telegram/webhook' && request.method === 'POST') return handleTelegram(request, env, ctx);
    if (path === '/telegram/setup' && request.method === 'POST') return handleSetup(request, env);
    if (request.method === 'GET' && (path === '/' || path === '/index.html')) {
      return new Response(appPage, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' } });
    }
    if (request.method === 'GET' && path === '/privacy') {
      return new Response(PRIVACY_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
    }
    if (request.method === 'GET' && ART[path]) {
      return new Response(ART[path], { headers: { 'content-type': 'image/webp', 'cache-control': 'public, max-age=2592000' } });
    }
    if (request.method === 'GET' && INTRO.test(path)) return introFilm(path.slice('/intro/'.length));
    return new Response('not found', { status: 404 });
  },
  // Cloudflare's Cron Trigger calls this once a minute.
  async scheduled(event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runCron(env, event.scheduledTime).then((r) => console.log('cron', JSON.stringify(r))));
  },
} satisfies ExportedHandler<Env>;
