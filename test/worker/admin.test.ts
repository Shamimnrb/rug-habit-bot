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
    expect(s.people).toEqual([
      { n: 3, joined: '2026-12-10', lang: 'en', rugs: 0, rows: 0, lastWoven: null, invited: true, blocked: false },
      { n: 2, joined: '2026-12-09', lang: 'fa', rugs: 1, rows: 1, lastWoven: '2026-12-10', invited: true, blocked: false },
      { n: 1, joined: '2026-12-01', lang: 'en', rugs: 2, rows: 3, lastWoven: '2026-12-10', invited: false, blocked: false },
    ]);
    expect(JSON.stringify(s.people)).not.toMatch(/"id"/);
  });
});
