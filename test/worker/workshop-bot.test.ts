import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleTelegram } from '../../worker/bot';
import { finishRug, runCron } from '../../worker/cron';
import { telegramTestHooks } from '../../worker/telegram';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { t } from '../../shared/i18n';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const at = (date: string, h = 10) => zonedTimeToUtc(TZ, date, h * 60);
const NAMES: Record<number, string> = { 1: 'Sara', 2: 'Ali', 3: 'Mina', 4: 'Reza' };
type Call = { method: string; payload: any };
let calls: Call[] = [];

async function call(who: number, method: string, path: string, body?: unknown, now = at('2026-12-08')) {
  const auth = await signInitData({ id: who, first_name: NAMES[who] }, TOKEN, Math.floor(now / 1000));
  const ctx = createExecutionContext();
  const res = await handleApi(new Request(`https://rug.example${path}`, {
    method, headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': auth }, body: body === undefined ? undefined : JSON.stringify(body),
  }), env, ctx, now);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function start(id: number, payload: string, now = at('2026-12-08')) {
  const text = `/start ${payload}`;
  const upd = { update_id: Math.floor(Math.random() * 1e9), message: { message_id: 1, date: 0, chat: { id, type: 'private' }, from: { id, is_bot: false, first_name: NAMES[id], language_code: 'en' }, text, entities: [{ type: 'bot_command', offset: 0, length: 6 }] } };
  const ctx = createExecutionContext();
  await handleTelegram(new Request('https://rug.example/telegram/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' }, body: JSON.stringify(upd),
  }), env as any, ctx, now);
  await waitOnExecutionContext(ctx);
}

const rug = { step: 'Read 10 pages', days: 21, reminder: '21:00', colorway: 'madder', kind: 'reading' };
const join = { reminder: '21:00', colorway: 'madder' };
async function shared() {
  const created = await call(1, 'POST', '/api/habits', rug, at('2026-12-01'));
  // The starter has woven every day so far (a rug left for a week would gather cobwebs).
  for (let d = 1; d <= 6; d++) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(created.id, d).run();
  const { code } = await call(1, 'POST', `/api/habits/${created.id}/workshop`);
  return { id: created.id as number, code: code as string };
}
const sentTo = (id: number) => calls.filter((c) => ['sendMessage', 'sendVideo', 'sendPhoto'].includes(c.method) && c.payload.chat_id === id);
const textOf = (c: Call) => c.payload.text ?? c.payload.caption;
const buttonUrl = (c: Call) => c.payload.reply_markup.inline_keyboard[0][0].web_app.url as string;

describe('group habits in the chat', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: ['sendPhoto', 'sendMessage', 'sendVideo'].includes(method) ? { message_id: 7 } : true } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users; DELETE FROM settings;');
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('cobwebs_launched', '1')").run(); // the launch sweep is tested in cobweb.test.ts
    for (const id of [1, 2, 3]) await env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (?, ?, ?, 1, 0)').bind(id, 'en', TZ).run();
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('a newcomer gets the invitation on the intro film', async () => {
    const { code } = await shared();
    calls = [];
    await start(4, `ws_${code}`);
    const film = sentTo(4).find((c) => c.method === 'sendVideo')!;
    expect(film.payload.caption).toBe(t('en', 'ws_invite', { name: 'Sara', step: 'Read 10 pages', days: 21, row: 8 }));
    expect(buttonUrl(film)).toMatch(new RegExp(`#/join/${code}$`));
    expect((await env.DB.prepare('SELECT invited_by FROM users WHERE id = 4').first<any>()).invited_by).toBe(1);
  });

  it('an existing weaver gets the invitation as a message', async () => {
    const { code } = await shared();
    calls = [];
    await start(2, `ws_${code}`);
    const msg = sentTo(2).find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text).toBe(t('en', 'ws_invite', { name: 'Sara', step: 'Read 10 pages', days: 21, row: 8 }));
    expect(buttonUrl(msg)).toMatch(new RegExp(`#/join/${code}$`));
  });

  it('a member opening the link again gets Open my rug', async () => {
    const { id, code } = await shared();
    calls = [];
    await start(1, `ws_${code}`);
    const msg = sentTo(1).find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text).toBe(t('en', 'ws_already', { step: 'Read 10 pages' }));
    expect(buttonUrl(msg)).toMatch(new RegExp(`#/rug/${id}$`));
  });

  it('a closed group says so', async () => {
    const { code } = await shared();
    calls = [];
    await start(2, `ws_${code}`, at('2026-12-20'));
    const msg = sentTo(2).find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text).toBe(t('en', 'ws_closed'));
    expect(buttonUrl(msg)).toMatch(/#\/new$/);
  });

  it('others hear when someone joins, the joiner does not', async () => {
    const { code } = await shared();
    await call(2, 'POST', `/api/workshops/${code}/join`, join);
    await env.DB.prepare('UPDATE users SET blocked = 1 WHERE id = 2').run();
    calls = [];
    await call(3, 'POST', `/api/workshops/${code}/join`, join);
    expect(sentTo(1).map(textOf)).toEqual([t('en', 'ws_joined', { name: 'Mina', step: 'Read 10 pages' })]);
    expect(sentTo(2)).toEqual([]);
    expect(sentTo(3)).toEqual([]);
  });

  it('the reminder tells how many of the group wove', async () => {
    const { id, code } = await shared();
    const joined = await call(2, 'POST', `/api/workshops/${code}/join`, join);
    await call(2, 'POST', `/api/habits/${joined.id}/checkins`, { day: 8 });
    const now = at('2026-12-08', 21);
    await env.DB.prepare('UPDATE habits SET next_reminder_at = ? WHERE id = ?').bind(now - 1000, id).run();
    await env.DB.prepare('UPDATE habits SET next_reminder_at = ? WHERE id = ?').bind(now + 1e9, joined.id).run();
    calls = [];
    await runCron(env as any, now);
    const msg = sentTo(1).find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text.endsWith(`\n\n${t('en', 'ws_group_wove', { n: 1 })}`)).toBe(true);
  });

  it('a late joiner\'s finished line counts own rows', async () => {
    const { code } = await shared();
    const joined = await call(2, 'POST', `/api/workshops/${code}/join`, join);
    for (let day = 8; day <= 19; day++) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(joined.id, day).run();
    calls = [];
    await finishRug(env as any, joined.id, at('2026-12-22', 13));
    const photo = sentTo(2).find((c) => c.method === 'sendPhoto')!;
    expect(photo.payload.caption).toContain(t('en', 'finished_own', { woven: 12, own: 14 }));
    expect(photo.payload.caption).toContain(t('en', 'ws_group_finished', { n: 1, m: 2 }));
  });
});
