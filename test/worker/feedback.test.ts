import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleTelegram } from '../../worker/bot';
import { handleApi } from '../../worker/api';
import { telegramTestHooks } from '../../worker/telegram';
import { signInitData, TOKEN } from './helpers';

const NOW = Date.UTC(2026, 11, 20, 10);
type Call = { method: string; payload: any };
let calls: Call[] = [];
let blocked = new Set<number>();
let nextId = 100;

async function feedback(who: number, text: unknown, now = NOW) {
  const auth = await signInitData({ id: who, first_name: who === 2 ? 'Sara' : 'Ali' }, TOKEN, Math.floor(now / 1000));
  const ctx = createExecutionContext();
  const res = await handleApi(new Request('https://rug.example/api/feedback', {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': auth }, body: JSON.stringify({ text }),
  }), env as any, ctx, now);
  await waitOnExecutionContext(ctx);
  return res;
}

async function message(from: number, text: string, replyTo?: number, type = 'private') {
  const upd = { update_id: Math.floor(Math.random() * 1e9), message: {
    message_id: 5, date: 0, chat: { id: type === 'private' ? from : -5, type }, from: { id: from, is_bot: false, first_name: 'X' }, text,
    ...(replyTo ? { reply_to_message: { message_id: replyTo, date: 0, chat: { id: from, type: 'private' }, text: 'q' } } : {}),
  } };
  const ctx = createExecutionContext();
  await handleTelegram(new Request('https://rug.example/telegram/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' }, body: JSON.stringify(upd),
  }), env as any, ctx, NOW);
  await waitOnExecutionContext(ctx);
}

const to = (id: number) => calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === id);

describe('messages to the maker', () => {
  beforeEach(async () => {
    calls = []; blocked = new Set(); nextId = 100;
    telegramTestHooks.transformers = [async (_p, method, payload: any) => {
      calls.push({ method, payload });
      if (method === 'sendMessage' && blocked.has(payload.chat_id)) return { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' } as any;
      return { ok: true, result: method === 'sendMessage' ? { message_id: nextId++, date: 0, chat: { id: payload.chat_id, type: 'private' } } : true } as any;
    }];
    await env.DB.exec('DELETE FROM feedback; DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (1, 'en', 'UTC', 1, 0), (2, 'en', 'UTC', 1, 1), (3, 'fa', 'UTC', 1, 2)").run();
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('reaches the owner as plain text, with a first name and a number, never a username or id', async () => {
    expect((await feedback(2, '  I love <b>it</b>  ')).status).toBe(204);
    const [msg] = to(1);
    expect(msg.payload.text).toContain('Sara');
    expect(msg.payload.text).toContain('#1');
    expect(msg.payload.text).toContain('I love <b>it</b>');
    expect(msg.payload.parse_mode).toBeUndefined();
    // Only who and when are kept, never the words.
    const cols = (await env.DB.prepare('PRAGMA table_info(feedback)').all<any>()).results.map((c) => c.name);
    expect(cols).not.toContain('text');
  });

  it('refuses an empty or too-long message, and more than five a day', async () => {
    expect((await feedback(2, '   ')).status).toBe(400);
    expect((await feedback(2, 'x'.repeat(1001))).status).toBe(400);
    expect((await feedback(2, 42)).status).toBe(400);
    for (let i = 0; i < 5; i++) expect((await feedback(2, `note ${i}`)).status).toBe(204);
    expect((await feedback(2, 'one more')).status).toBe(429);
    expect((await feedback(2, 'next day', NOW + 24 * 3600_000 + 1)).status).toBe(204);
  });

  it("sends the owner's Reply to the person from Raj, with a button to write back, and tells her it went", async () => {
    await feedback(3, 'سلام');
    const ownerMsg = to(1)[0];
    calls = [];
    await message(1, 'Thanks, fixing it!', 100);
    const [answer] = to(3);
    expect(answer.payload.text).toContain('Thanks, fixing it!');
    expect(answer.payload.parse_mode).toBeUndefined();
    expect(answer.payload.reply_markup.inline_keyboard[0][0].web_app.url).toContain('feedback');
    expect(to(1)[0].payload.text).toContain('✓');
    expect(ownerMsg.payload.text).toContain('سلام');
  });

  it('ignores Replies to other messages, and Replies from anyone but the owner', async () => {
    await feedback(2, 'hi');
    calls = [];
    await message(1, 'hello?', 999);
    await message(3, 'let me in', 100);
    expect(calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id !== 1)).toHaveLength(0);
  });

  it('tells the owner when her answer is too long to send', async () => {
    await feedback(2, 'hi');
    calls = [];
    await message(1, 'x'.repeat(4090), 100);
    expect(to(2)).toHaveLength(0);
    expect(to(1)[0].payload.text).toMatch(/too long/i);
  });

  it('relays only from her private chat with the bot', async () => {
    await feedback(2, 'hi');
    calls = [];
    await message(1, 'in a group', 100, 'group');
    expect(to(2)).toHaveLength(0);
  });

  it('tells the owner when the person has blocked the bot', async () => {
    await feedback(2, 'hi');
    blocked.add(2);
    calls = [];
    await message(1, 'answer', 100);
    expect(to(1)[0].payload.text).toMatch(/blocked/i);
    expect((await env.DB.prepare('SELECT blocked FROM users WHERE id = 2').first<any>()).blocked).toBe(1);
  });

  it('says so when the owner has not been set up', async () => {
    const res = await handleApi(new Request('https://rug.example/api/feedback', {
      method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': await signInitData({ id: 2 }, TOKEN, Math.floor(NOW / 1000)) }, body: JSON.stringify({ text: 'hi' }),
    }), { ...env, ADMIN_ID: '' } as any, createExecutionContext(), NOW);
    expect(res.status).toBe(503);
  });
});
