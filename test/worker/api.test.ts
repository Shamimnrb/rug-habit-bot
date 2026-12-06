import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { signInitData, TOKEN } from './helpers';
import { telegramTestHooks } from '../../worker/telegram';

const TZ = 'Asia/Tehran';
const NOW = zonedTimeToUtc(TZ, '2026-12-05', 10 * 60);
let auth1 = '';
let auth2 = '';

async function call(method: string, path: string, body?: unknown, who = auth1, now = NOW) {
  const ctx = createExecutionContext();
  const req = new Request(`https://rug.example${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(who ? { 'X-Telegram-Init-Data': who } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handleApi(req, env, ctx, now);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const valid = { step: 'Read 10 pages', days: 30, reminder: '08:00', colorway: 'madder', kind: 'reading' };

describe('Mini App API', () => {
  beforeEach(async () => {
    telegramTestHooks.transformers = [async () => ({ ok: true, result: { message_id: 1 } }) as any];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
    auth1 = await signInitData({ id: 1, language_code: 'fa' }, TOKEN, Math.floor(NOW / 1000));
    auth2 = await signInitData({ id: 2 }, TOKEN, Math.floor(NOW / 1000));
    await env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (1, ?, ?, 1, ?)').bind('fa', TZ, NOW).run();
  });

  it('refuses requests without Telegram initData', async () => {
    expect((await call('GET', '/api/me', undefined, '')).status).toBe(401);
  });

  it('creates the user on first visit with their Telegram language', async () => {
    const r = await call('GET', '/api/me', undefined, auth2);
    expect(r.status).toBe(200);
    expect(r.json.user).toMatchObject({ lang: 'en', tzSet: false, lastCall: true });
    expect(r.json.habits).toEqual([]);
  });

  it('creates a habit starting today with its rows', async () => {
    const r = await call('POST', '/api/habits', valid);
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ step: 'Read 10 pages', days: 30, startDate: '2026-12-05', reminder: '08:00', today: 1, status: 'weaving', woven: 0, toGo: 30 });
    expect(r.json.rows[0]).toBe('open');
    expect(r.json.checkable).toEqual([1]);
  });

  it('gives each new rug the setting its weaver uses least, so rugs side by side look different', async () => {
    const scenes = [];
    for (let i = 0; i < 5; i++) scenes.push((await call('POST', '/api/habits', valid)).json.scene);
    expect(scenes).toEqual([0, 1, 2, 3, 0]);
    const first = (await call('GET', '/api/me')).json.habits[0];
    await call('DELETE', `/api/habits/${first.id}`);
    expect((await call('POST', '/api/habits', valid)).json.scene).toBe(0);
    expect((await call('POST', '/api/habits', valid, auth2)).json.scene).toBe(0);
  });

  it('rejects lengths outside 7–90 days', async () => {
    expect((await call('POST', '/api/habits', { ...valid, days: 6 })).status).toBe(400);
    expect((await call('POST', '/api/habits', { ...valid, days: 91 })).status).toBe(400);
  });

  it('rejects a step longer than 80 characters with a clear error', async () => {
    const r = await call('POST', '/api/habits', { ...valid, step: 'x'.repeat(81) });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe('step_too_long');
  });

  it('keeps Persian step text as written, trimmed', async () => {
    const r = await call('POST', '/api/habits', { ...valid, step: '  خواندن ۱۰ صفحه  ' });
    expect(r.status).toBe(201);
    expect(r.json.step).toBe('خواندن ۱۰ صفحه');
  });

  it('weaves today once, idempotently', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    const a = await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 });
    expect(a.status).toBe(200);
    expect(a.json.newlyWoven).toBe(true);
    expect(a.json.habit.rows[0]).toBe('done');
    const b = await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 });
    expect(b.status).toBe(200);
    expect(b.json.newlyWoven).toBe(false);
  });

  it('refuses a day whose loom has closed', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    const later = zonedTimeToUtc(TZ, '2026-12-09', 15 * 60); // day 5, afternoon
    const freshAuth = await signInitData({ id: 1, language_code: 'fa' }, TOKEN, Math.floor(later / 1000));
    const r = await call('POST', `/api/habits/${h.id}/checkins`, { day: 2 }, freshAuth, later);
    expect(r.status).toBe(409);
    expect(r.json.error).toBe('day_closed');
  });

  it('undoes a check-in the same day', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 });
    const r = await call('DELETE', `/api/habits/${h.id}/checkins/1`);
    expect(r.status).toBe(200);
    expect(r.json.rows[0]).toBe('open');
  });

  it("hides another user's habits", async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    await call('GET', '/api/me', undefined, auth2);
    expect((await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 }, auth2)).status).toBe(404);
    expect((await call('DELETE', `/api/habits/${h.id}`, undefined, auth2)).status).toBe(404);
  });

  it('updates settings and rejects an unknown time zone', async () => {
    expect((await call('PATCH', '/api/me', { tz: 'Mars/Base' })).status).toBe(400);
    const r = await call('PATCH', '/api/me', { tz: 'Europe/Berlin', lang: 'en', lastCall: false });
    expect(r.json).toMatchObject({ tz: 'Europe/Berlin', tzSet: true, lang: 'en', lastCall: false });
  });

  it('deletes a habit', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    expect((await call('DELETE', `/api/habits/${h.id}`)).status).toBe(204);
    expect((await call('GET', '/api/me')).json.habits).toEqual([]);
  });
});
