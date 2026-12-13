import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { handleTelegram } from '../../worker/bot';
import { telegramTestHooks } from '../../worker/telegram';
import { MESSAGES } from '../../shared/i18n';
import { signInitData, TOKEN } from './helpers';

const NOW = Date.UTC(2026, 11, 5, 6);
let calls: { method: string; payload: any }[] = [];

async function me(userId: number) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  const res = await handleApi(new Request('https://rug.example/api/me', { headers: { 'X-Telegram-Init-Data': auth } }), env as any, createExecutionContext(), NOW);
  return (await res.json<any>()).user;
}

async function start(userId: number, payload: string, name = 'Sara', language_code = 'en') {
  const text = payload ? `/start ${payload}` : '/start';
  const ctx = createExecutionContext();
  await handleTelegram(new Request('https://rug.example/telegram/webhook', {
    method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' },
    body: JSON.stringify({ update_id: Math.floor(Math.random() * 1e9), message: { message_id: 1, date: 0, chat: { id: userId, type: 'private' },
      from: { id: userId, is_bot: false, first_name: name, language_code }, text, entities: [{ type: 'bot_command', offset: 0, length: 6 }] } }),
  }), env as any, ctx, NOW);
  await waitOnExecutionContext(ctx);
}

const toInviter = (id: number) => calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === id);
const welcomed = (id: number) => calls.filter((c) => c.method === 'sendVideo' && c.payload.chat_id === id).map((c) => c.payload.caption);

describe('inviting a friend', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_p, method, payload) => { calls.push({ method, payload }); return { ok: true, result: method === 'sendMessage' ? { message_id: 1 } : true } as any; }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('gives each weaver their own invite code, the same every time, and no count yet', async () => {
    const first = await me(1);
    expect(first.invite).toMatch(/^[a-z0-9]{8}$/);
    expect((await me(1)).invite).toBe(first.invite);
    expect((await me(2)).invite).not.toBe(first.invite);
    expect(first.invited).toBe(0);
  });

  it('thanks the inviter by the friend\'s name when a new friend arrives through their link', async () => {
    const code = (await me(1)).invite;
    await start(9, `inv_${code}`, 'Sara');
    expect(toInviter(1).map((c) => c.payload.text)).toEqual(['Sara started weaving with Raj because of you 🧶']);
    expect(welcomed(9)).toEqual([MESSAGES.en.welcome]);
    expect((await me(1)).invited).toBe(1);
  });

  it('thanks a Persian inviter in Persian', async () => {
    const code = (await me(1)).invite;
    await env.DB.prepare("UPDATE users SET lang = 'fa' WHERE id = 1").run();
    await start(9, `inv_${code}`, 'سارا', 'fa');
    expect(toInviter(1)[0].payload.text).toBe('سارا با دعوتت بافتن با «رج» رو شروع کرد 🧶');
  });

  it('counts only people who are new to the bot', async () => {
    const code = (await me(1)).invite;
    await start(9, '');
    calls = [];
    await start(9, `inv_${code}`);
    expect(toInviter(1)).toHaveLength(0);
    expect((await me(1)).invited).toBe(0);
  });

  it('ignores your own link and codes that do not exist', async () => {
    const code = (await me(1)).invite;
    await start(1, `inv_${code}`);
    await start(9, 'inv_zzzzzzzz');
    await start(10, 'inv_<script>');
    expect(calls.filter((c) => c.method === 'sendMessage')).toHaveLength(0);
    expect([1, 9, 10].flatMap(welcomed)).toEqual([MESSAGES.en.welcome, MESSAGES.en.welcome, MESSAGES.en.welcome]);
    expect((await me(1)).invited).toBe(0);
  });

  it('still welcomes the friend if the inviter has blocked the bot, without messaging the inviter', async () => {
    const code = (await me(1)).invite;
    await env.DB.prepare('UPDATE users SET blocked = 1 WHERE id = 1').run();
    await start(9, `inv_${code}`);
    expect(toInviter(1)).toHaveLength(0);
    expect(welcomed(9)).toHaveLength(1);
    expect((await me(1)).invited).toBe(1);
  });
});
