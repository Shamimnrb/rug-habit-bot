import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../../worker/index';
import { telegramTestHooks } from '../../worker/telegram';

let calls: { method: string; payload: any }[] = [];

async function post(path: string, secret?: string) {
  const ctx = createExecutionContext();
  const res = await worker.fetch(new Request(`https://rug.example${path}`, { method: 'POST', headers: secret ? { 'X-Setup-Secret': secret } : {} }), env as any, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

describe('connecting the bot to Telegram', () => {
  beforeEach(() => {
    calls = [];
    telegramTestHooks.transformers = [async (_p, method, payload: any) => { calls.push({ method, payload }); return { ok: true, result: true } as any; }];
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('refuses anyone without the secret', async () => {
    expect((await post('/telegram/setup')).status).toBe(403);
    expect((await post('/telegram/setup', 'wrong')).status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('registers the webhook, the menu button and /start', async () => {
    const res = await post('/telegram/setup', 'test-secret');
    expect(res.status).toBe(200);
    const by = Object.fromEntries(calls.map((c) => [c.method, c.payload]));
    expect(by.setWebhook).toMatchObject({ url: 'https://rug.example/telegram/webhook', secret_token: 'test-secret', allowed_updates: ['message', 'callback_query'] });
    expect(by.setChatMenuButton.menu_button).toMatchObject({ type: 'web_app', web_app: { url: 'https://rug.example/#/rugs' } });
    expect(calls.find((c) => c.method === 'setMyCommands')!.payload.commands.map((c: any) => c.command)).toEqual(['start', 'new']);
  });

  it("writes the bot's description and short description, for every language", async () => {
    await post('/telegram/setup', 'test-secret');
    const desc = calls.filter((c) => c.method === 'setMyDescription');
    // Persian Telegram gets the Persian text; every other language gets English by default.
    const main = desc.find((c) => c.payload.language_code === 'fa')!.payload.description;
    expect(main.startsWith('عادت‌هات رو رج به رج بباف 🧶')).toBe(true);
    expect(main).toContain('یه روز جا موند؟ قالی ادامه داره، زندگی هم همینطور.');
    expect(main).toContain('کوچیک انجامش بده، ولی هر روز.');
    expect(main).not.toContain('@');
    expect(main).toContain('پیام به سازنده‌ی رج');
    expect(main).toContain('کمکت کنه');
    expect(main.length).toBeLessThanOrEqual(512);
    const en = desc.find((c) => !c.payload.language_code)!.payload.description;
    expect(en.startsWith('Weave your habits, row by row 🧶')).toBe(true);
    expect(en).toContain('Missed a day? The rug goes on. So does life.');
    expect(en).toContain('(A raj is one row of knots in a Persian rug.)');
    expect(en).not.toContain('@');
    expect(en).toContain('Message the maker');
    expect(en).not.toMatch(/[\u0600-\u06FF]/);
    expect(en.length).toBeLessThanOrEqual(512);
    // An older English-only text is cleared, so English Telegram sees the default too.
    expect(desc.find((c) => c.payload.language_code === 'en')!.payload.description).toBe('');
    const shortEn = calls.find((c) => c.method === 'setMyShortDescription' && !c.payload.language_code)!.payload.short_description;
    expect(shortEn.length).toBeLessThanOrEqual(120);
    expect(shortEn).not.toMatch(/[\u0600-\u06FF]/);
    const short = calls.find((c) => c.method === 'setMyShortDescription' && c.payload.language_code === 'fa')!.payload.short_description;
    expect(short).toBe('عادت‌هات رو رج به رج بباف. هر روز که انجامش بدی، یه رج به قالیت اضافه می‌شه 🧶');
    expect(shortEn).toBe('Weave your habits, row by row. Each day you do it, one row is added to your rug 🧶');
    expect(short.length).toBeLessThanOrEqual(120);
  });
});
