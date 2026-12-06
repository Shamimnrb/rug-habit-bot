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
    const main = desc.find((c) => !c.payload.language_code)!.payload.description;
    expect(main).toContain('Raj by Raj. Do it small. Do it every day.');
    expect(main).toContain('رج به رج.');
    expect(main).toContain('@shamimnrb');
    expect(main).toContain('یک رج به قالیت اضافه می‌شه');
    expect(main).toContain('کمکت کنه');
    expect(main.length).toBeLessThanOrEqual(512);
    // English Telegram gets English; Persian falls back to the main text, with no older Persian-only text hiding it.
    const en = desc.find((c) => c.payload.language_code === 'en')!.payload.description;
    expect(en).toContain('Every day you do your small thing, one row is added to your rug.');
    expect(en).toContain('@shamimnrb');
    expect(en).not.toMatch(/[\u0600-\u06FF]/);
    expect(en.length).toBeLessThanOrEqual(512);
    expect(desc.find((c) => c.payload.language_code === 'fa')!.payload.description).toBe('');
    const shortEn = calls.find((c) => c.method === 'setMyShortDescription' && c.payload.language_code === 'en')!.payload.short_description;
    expect(shortEn.length).toBeLessThanOrEqual(120);
    expect(shortEn).not.toMatch(/[\u0600-\u06FF]/);
    const short = calls.find((c) => c.method === 'setMyShortDescription' && !c.payload.language_code)!.payload.short_description;
    expect(short).toContain('Raj by Raj.');
    expect(short.length).toBeLessThanOrEqual(120);
  });
});
