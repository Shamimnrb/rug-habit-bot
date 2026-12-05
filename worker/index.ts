// The Worker's front door: every event Cloudflare wakes us for arrives here.
import { t } from '../shared/i18n';
import { checkinHooks, handleApi } from './api';
import { afterWoven, handleTelegram, sendRugPicture } from './bot';
import * as db from './db';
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
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
