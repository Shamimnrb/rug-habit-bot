import { env, createExecutionContext } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const at = (date: string, hour: number) => zonedTimeToUtc(TZ, date, hour * 60);
const NOW = at('2026-12-10', 12);

async function get(path: string, userId: number) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  return handleApi(new Request(`https://rug.example${path}`, { headers: { 'X-Telegram-Init-Data': auth } }), env as any, createExecutionContext(), NOW);
}

async function seed() {
  await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
  const user = (id: number, joined: number, lang = 'en', invitedBy: number | null = null) =>
    env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at, invited_by) VALUES (?, ?, ?, 1, ?, ?)').bind(id, lang, TZ, joined, invitedBy).run();
  await user(1, at('2026-12-01', 9));
  await user(2, at('2026-12-09', 9), 'fa', 1);
  await user(3, at('2026-12-10', 8), 'en', 1);
  const habit = async (userId: number, status = 'weaving', deleted = 0) => (await env.DB.prepare(
    `INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, status, finish_at, created_at, deleted)
     VALUES (?, 'Secret habit text', 30, '2026-12-01', 480, 'madder', 'reading', ?, 0, 0, ?) RETURNING id`).bind(userId, status, deleted).first<{ id: number }>())!.id;
  const h1 = await habit(1);
  await habit(1, 'finished');
  await habit(1, 'weaving', 1); // deleted: not counted as a rug
  const h2 = await habit(2);
  const row = (h: number, day: number, when: number) => env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, ?)').bind(h, day, when).run();
  await row(h1, 1, at('2026-12-01', 20));
  await row(h1, 9, at('2026-12-09', 20));
  await row(h1, 10, at('2026-12-10', 9));
  await row(h2, 2, at('2026-12-10', 10));
}

describe('the owner dashboard', () => {
  beforeEach(seed);

  it('is only for the owner', async () => {
    expect((await get('/api/admin', 2)).status).toBe(403);
    expect((await (await get('/api/me', 2)).json<any>()).user.admin).toBe(false);
    expect((await (await get('/api/me', 1)).json<any>()).user.admin).toBe(true);
  });

  it('counts people, rugs and rows, with days in the owner\'s time zone', async () => {
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.totals).toEqual({ users: 3, newToday: 1, activeToday: 2, active7: 2, weaving: 2, finished: 1, rows: 4, rowsToday: 2, rows7: 3, invited: 2 });
    expect(s.days).toHaveLength(14);
    expect(s.days[13]).toEqual({ date: '2026-12-10', newUsers: 1, rows: 2, active: 2 });
    expect(s.days[12]).toEqual({ date: '2026-12-09', newUsers: 1, rows: 1, active: 1 });
    expect(s.days[0].date).toBe('2026-11-27');
  });

  it('lists each person by number, never by name, ID or habit text', async () => {
    const res = await get('/api/admin', 1);
    const text = await res.clone().text();
    expect(text).not.toContain('Secret habit text');
    const s = await res.json<any>();
    expect(s.people).toMatchObject([
      { n: 3, joined: '2026-12-10', lang: 'en', rugs: 0, rows: 0, lastWoven: null, invited: true, blocked: false },
      { n: 2, joined: '2026-12-09', lang: 'fa', rugs: 1, rows: 1, lastWoven: '2026-12-10', invited: true, blocked: false },
      { n: 1, joined: '2026-12-01', lang: 'en', rugs: 2, rows: 3, lastWoven: '2026-12-10', invited: false, blocked: false },
    ]);
    expect(JSON.stringify(s.people)).not.toMatch(/"id"/);
  });
});

async function call(method: string, path: string, userId: number, body?: unknown, when = NOW) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(when / 1000));
  return handleApi(new Request(`https://rug.example${path}`, { method, headers: { 'X-Telegram-Init-Data': auth, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env as any, createExecutionContext(), when);
}

describe('what the app remembers about how it is used', () => {
  beforeEach(async () => { await seed(); await env.DB.exec('DELETE FROM visits; DELETE FROM events;'); });

  it('notes when someone last opened the app, and on how many different days', async () => {
    await call('GET', '/api/me', 2, undefined, at('2026-12-09', 21));
    await call('GET', '/api/me', 2, undefined, at('2026-12-10', 8));
    await call('GET', '/api/me', 2, undefined, at('2026-12-10', 11));
    const s = await (await get('/api/admin', 1)).json<any>();
    const p2 = s.people.find((p: any) => p.n === 2);
    expect(p2.lastSeen).toBe('2026-12-10 11:00');
    expect(p2.daysSeen).toBe(2);
    expect(s.people.find((p: any) => p.n === 3).lastSeen).toBeNull();
  });

  it('notes how each row was woven: from the reminder, in the app, or in the chat', async () => {
    const h = (await (await call('POST', '/api/habits', 3, { step: 'x', days: 21, reminder: '08:00', colorway: 'madder', kind: 'movement' }, at('2026-12-10', 7))).json<any>());
    await call('POST', `/api/habits/${h.id}/checkins`, 3, { day: 1, source: 'reminder' }, at('2026-12-10', 8.5));
    const row = await env.DB.prepare('SELECT source FROM checkins WHERE habit_id = ?').bind(h.id).first<any>();
    expect(row.source).toBe('reminder');
    await call('DELETE', `/api/habits/${h.id}/checkins/1`, 3, undefined, at('2026-12-10', 8.6));
    await call('POST', `/api/habits/${h.id}/checkins`, 3, { day: 1, source: 'nonsense' }, at('2026-12-10', 8.7));
    expect((await env.DB.prepare('SELECT source FROM checkins WHERE habit_id = ?').bind(h.id).first<any>()).source).toBe('app');
  });

  it('counts invites tapped, and accepts no other kind of note', async () => {
    expect((await call('POST', '/api/events', 2, { kind: 'invite' })).status).toBe(204);
    expect((await call('POST', '/api/events', 2, { kind: 'anything' })).status).toBe(400);
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.people.find((p: any) => p.n === 2)).toMatchObject({ invites: 1, shares: 0 });
  });
});

describe('the detailed dashboard', () => {
  beforeEach(async () => { await seed(); await env.DB.exec('DELETE FROM visits; DELETE FROM events;'); });

  it("shows each rug's category, settings and row-by-row pattern, never its text", async () => {
    const res = await get('/api/admin', 1);
    expect(await res.clone().text()).not.toContain('Secret habit text');
    const s = await res.json<any>();
    const p1 = s.people.find((p: any) => p.n === 1);
    expect(p1.rugList).toHaveLength(3); // the deleted rug is shown too, marked as deleted
    const rug = p1.rugList.find((r: any) => r.status === 'weaving');
    expect(rug).toMatchObject({ kind: 'reading', days: 30, weekdays: 127, reminder: '08:00', started: '2026-12-01', woven: 3, streak: 2, longest: 2 });
    // Rows 1, 9 and 10 woven; 2–8 missed; today is row 10.
    expect(rug.strip.slice(0, 11)).toEqual(['done', 'gap', 'gap', 'gap', 'gap', 'gap', 'gap', 'gap', 'done', 'done', 'future']);
    // Reminder at 08:00; woven at 20:00, 20:00 and 09:00: the middle is 12 hours after.
    expect(rug.minutesAfterReminder).toBe(720);
    expect(rug.from).toEqual({ reminder: 0, app: 0, chat: 0, unknown: 3 });
    expect(p1.rugList.map((r: any) => r.status).sort()).toEqual(['deleted', 'finished', 'weaving']);
    expect(JSON.stringify(s)).not.toMatch(/"step"|"id"/);
  });
});
