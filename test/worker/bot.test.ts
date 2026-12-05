import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { InputFile } from 'grammy';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../../worker/index';
import { handleTelegram } from '../../worker/bot';
import { telegramTestHooks } from '../../worker/telegram';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { MESSAGES } from '../../shared/i18n';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const NOW = zonedTimeToUtc(TZ, '2026-12-05', 9 * 60);
type Call = { method: string; payload: any };
let calls: Call[] = [];

function update(extra: object) {
  return { update_id: Math.floor(Math.random() * 1e9), ...extra };
}
async function send(upd: object, now = NOW, secret = 'test-secret') {
  const ctx = createExecutionContext();
  const req = new Request('https://rug.example/telegram/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret }, body: JSON.stringify(upd),
  });
  const res = await handleTelegram(req, env as any, ctx, now);
  await waitOnExecutionContext(ctx);
  return res;
}
const from = (id: number, language_code = 'en') => ({ id, is_bot: false, first_name: 'Shirin', language_code });
const callback = (userId: number, data: string) =>
  update({ callback_query: { id: String(Math.random()), from: from(userId), chat_instance: '1', data, message: { message_id: 5, date: 0, chat: { id: userId, type: 'private' } } } });

async function makeHabit(userId = 1) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  const req = new Request('https://rug.example/api/habits', {
    method: 'POST', headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' },
    body: JSON.stringify({ step: 'Read 10 pages', days: 30, reminder: '08:00', colorway: 'madder', kind: 'reading' }),
  });
  return { habit: await (await handleApi(req, env as any, createExecutionContext(), NOW)).json<any>(), auth };
}

describe('bot', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: method === 'sendPhoto' || method === 'sendMessage' ? { message_id: 1 } : true } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (1, 'en', ?, 1, 0)").bind(TZ).run();
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('welcomes a Persian speaker in Persian and remembers them', async () => {
    await send(update({ message: { message_id: 1, date: 0, chat: { id: 7, type: 'private' }, from: from(7, 'fa'), text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] } }));
    const msg = calls.find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text).toBe(MESSAGES.fa.welcome);
    expect(JSON.stringify(msg.payload.reply_markup)).toContain('web_app');
    expect((await env.DB.prepare('SELECT lang FROM users WHERE id = 7').first<any>()).lang).toBe('fa');
  });

  it('weaves today from the Done button and sends the rug picture', async () => {
    const { habit } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    const photos = calls.filter((c) => c.method === 'sendPhoto');
    expect(photos).toHaveLength(1);
    expect(photos[0].payload.caption).toBe('Row 1 woven.');
    const file = photos[0].payload.photo as InputFile;
    const bytes = new Uint8Array(await new Response((file as any).fileData).arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(await env.DB.prepare('SELECT count(*) AS n FROM checkins').first<any>()).toEqual({ n: 1 });
  });

  it('ignores a double tap: one picture only', async () => {
    const { habit } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    await send(callback(1, `c:${habit.id}:1`));
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(1);
  });

  it('answers a stale button gently, without a picture', async () => {
    const { habit } = await makeHabit();
    const later = zonedTimeToUtc(TZ, '2026-12-09', 15 * 60);
    const res = await send(callback(1, `c:${habit.id}:1`), later);
    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(0);
    expect(calls.find((c) => c.method === 'answerCallbackQuery')!.payload.text).toBe(MESSAGES.en.day_closed);
  });

  it('sends the picture when a row is woven in the app too', async () => {
    expect(worker).toBeDefined(); // importing the Worker registers the picture hook
    const { habit, auth } = await makeHabit();
    const ctx = createExecutionContext();
    const req = new Request(`https://rug.example/api/habits/${habit.id}/checkins`, {
      method: 'POST', headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' }, body: JSON.stringify({ day: 1 }),
    });
    await handleApi(req, env as any, ctx, NOW);
    await waitOnExecutionContext(ctx);
    const photos = calls.filter((c) => c.method === 'sendPhoto');
    expect(photos).toHaveLength(1);
    expect(photos[0].payload.chat_id).toBe(1);
  });

  it('refuses webhook calls without the secret', async () => {
    const res = await send(update({}), NOW, 'wrong');
    expect(res.status).toBe(403);
  });
});
