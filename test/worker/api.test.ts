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
    expect(r.json.user).toMatchObject({ lang: 'en', tzSet: false, lastCall: false }); // one message a day unless they turn the 23:00 last call on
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

  it('accepts one of the new designs and files the rug under its category', async () => {
    const r = await call('POST', '/api/habits', { ...valid, colorway: 'savar', kind: 'other' });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ colorway: 'savar', kind: 'movement' });
  });

  it('keeps the chosen kind for a classic rug and refuses an unknown design', async () => {
    expect((await call('POST', '/api/habits', { ...valid, colorway: 'indigo', kind: 'other' })).json).toMatchObject({ colorway: 'indigo', kind: 'other' });
    const r = await call('POST', '/api/habits', { ...valid, colorway: 'nope' });
    expect(r.status).toBe(400);
    expect(r.json.error).toBe('colorway_invalid');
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

  // 5 December 2026 is a Saturday. Weekday bits: Sunday 0 … Saturday 6.
  const MON = 1 << 1, WED = 1 << 3;

  it('creates a rug woven on chosen weekdays, with nothing to weave on a rest day', async () => {
    const r = await call('POST', '/api/habits', { ...valid, weekdays: MON | WED });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ weekdays: MON | WED, todayRow: 0, yesterdayRow: 0, today: 0, checkable: [], woven: 0, gaps: 0 });
    expect((await call('POST', `/api/habits/${r.json.id}/checkins`, { day: 1 })).status).toBe(409);
    expect((await call('POST', '/api/habits', valid)).json).toMatchObject({ weekdays: 127, todayRow: 1, today: 1 });
  });

  it('creates a rug woven every other day: today, then the day after tomorrow', async () => {
    const r = await call('POST', '/api/habits', { ...valid, every: 2 });
    expect(r.status).toBe(201);
    expect(r.json).toMatchObject({ every: 2, weekdays: 127, todayRow: 1 });
    // 30 rows, one every other day from Saturday 5 December: the last on 1 February, finished at noon the day after.
    const row = await env.DB.prepare('SELECT finish_at FROM habits WHERE id = ?').bind(r.json.id).first<any>();
    expect(row.finish_at).toBe(zonedTimeToUtc(TZ, '2027-02-02', 12 * 60));
    expect((await call('POST', '/api/habits', valid)).json).toMatchObject({ every: 1 });
    for (const every of [0, 3, 'x']) expect((await call('POST', '/api/habits', { ...valid, every })).json.error).toBe('every_invalid');
  });

  it('switches a rug to every other day from today', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    const r = await call('PATCH', `/api/habits/${h.id}`, { weekdays: 127, every: 2 });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ every: 2, weekdays: 127, todayRow: 1 });
  });

  it('refuses a rug with no weekdays or nonsense days', async () => {
    for (const weekdays of [0, 128, 'mon', 1.5]) {
      const r = await call('POST', '/api/habits', { ...valid, weekdays });
      expect(r.status).toBe(400);
      expect(r.json.error).toBe('weekdays_invalid');
    }
  });

  it('renames a rug and moves its reminder', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    const r = await call('PATCH', `/api/habits/${h.id}`, { step: '  Read 20 pages ', reminder: '21:30' });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ step: 'Read 20 pages', reminder: '21:30' });
    const row = await env.DB.prepare('SELECT next_reminder_at FROM habits WHERE id = ?').bind(h.id).first<any>();
    expect(row.next_reminder_at).toBe(zonedTimeToUtc(TZ, '2026-12-05', 21 * 60 + 30));
  });

  it('changes the weekdays from tomorrow on, keeping the rows already woven', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 });
    const r = await call('PATCH', `/api/habits/${h.id}`, { weekdays: MON });
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ weekdays: MON, woven: 1, todayRow: 1, rows: expect.arrayContaining(['done']) });
    expect(r.json.rows[0]).toBe('done');
    // Row 1 stays today (Saturday); rows 2–30 fall on the 29 Mondays from 7 December, the last on 21 June 2027.
    const row = await env.DB.prepare('SELECT finish_at FROM habits WHERE id = ?').bind(h.id).first<any>();
    expect(row.finish_at).toBe(zonedTimeToUtc(TZ, '2027-06-22', 12 * 60));
  });

  it("changes the weekdays from today when today's row isn't woven yet", async () => {
    // Made on a rest day, then switched to every day: today becomes a weaving day straight away.
    const h = (await call('POST', '/api/habits', { ...valid, weekdays: MON | WED })).json;
    expect(h.todayRow).toBe(0);
    const r = await call('PATCH', `/api/habits/${h.id}`, { weekdays: 127 });
    expect(r.json).toMatchObject({ weekdays: 127, todayRow: 1, today: 1, checkable: [1] });
    expect((await call('POST', `/api/habits/${h.id}/checkins`, { day: 1 })).status).toBe(200);
    // And the other way: an unwoven row today simply goes when today stops being a weaving day.
    const d = (await call('POST', '/api/habits', valid)).json;
    expect((await call('PATCH', `/api/habits/${d.id}`, { weekdays: MON })).json).toMatchObject({ todayRow: 0, checkable: [] });
  });

  it('checks every edit and only lets the owner make it', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    expect((await call('PATCH', `/api/habits/${h.id}`, { step: '   ' })).json.error).toBe('step_required');
    expect((await call('PATCH', `/api/habits/${h.id}`, { step: 'x'.repeat(81) })).json.error).toBe('step_too_long');
    expect((await call('PATCH', `/api/habits/${h.id}`, { reminder: '25:00' })).json.error).toBe('reminder_invalid');
    expect((await call('PATCH', `/api/habits/${h.id}`, { weekdays: 0 })).json.error).toBe('weekdays_invalid');
    expect((await call('PATCH', `/api/habits/${h.id}`, { step: 'Mine now' }, auth2)).status).toBe(404);
    expect((await call('GET', '/api/me')).json.habits[0].step).toBe('Read 10 pages');
  });

  it('lets a finished rug be renamed, but not rescheduled', async () => {
    const h = (await call('POST', '/api/habits', valid)).json;
    await env.DB.prepare("UPDATE habits SET status = 'finished', finished_at = 1 WHERE id = ?").bind(h.id).run();
    expect((await call('PATCH', `/api/habits/${h.id}`, { step: 'Read, done' })).status).toBe(200);
    expect((await call('PATCH', `/api/habits/${h.id}`, { weekdays: MON })).json.error).toBe('finished');
  });
});

describe('views of a late joiner', () => {
  it('a finished rug keeps its kilim', async () => {
    const { toHabitView } = await import('../../worker/views');
    const row = { id: 9, user_id: 1, step: 's', days: 7, start_date: '2026-12-01', reminder_min: 600, colorway: 'madder', kind: 'other', status: 'finished',
      next_reminder_at: null, finish_at: 0, created_at: 0, finished_at: 1, deleted: 0, schedule: '', scene: 0, workshop_id: 1, joined_on: '2026-12-03' } as any;
    const view = toHabitView(row, new Set([3, 4]), TZ, NOW);
    expect(view.rows.slice(0, 3)).toEqual(['kilim', 'kilim', 'done']);
  });
});
