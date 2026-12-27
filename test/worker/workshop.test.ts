import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { signInitData, TOKEN } from './helpers';
import { telegramTestHooks } from '../../worker/telegram';

const TZ = 'Asia/Tehran';
const at = (date: string, h = 10) => zonedTimeToUtc(TZ, date, h * 60);
const NAMES: Record<number, string> = { 1: 'Sara', 2: 'Ali', 3: 'Mina' };

async function call(who: number, method: string, path: string, body?: unknown, now = at('2026-12-08')) {
  const auth = await signInitData({ id: who, first_name: NAMES[who] }, TOKEN, Math.floor(now / 1000));
  const ctx = createExecutionContext();
  const req = new Request(`https://rug.example${path}`, {
    method,
    headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': auth },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await handleApi(req, env, ctx, now);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

const rug = { step: 'Read 10 pages', days: 21, reminder: '08:00', colorway: 'madder', kind: 'reading' };
const join = { reminder: '21:00', colorway: 'madder' };

/** User 1 starts a 21-row rug on 12-01 and shares it on 12-08. */
async function shared(): Promise<{ id: number; code: string }> {
  const created = await call(1, 'POST', '/api/habits', rug, at('2026-12-01'));
  // The starter has woven every day so far (a rug left for a week would gather cobwebs).
  for (let d = 1; d <= 6; d++) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(created.json.id, d).run();
  const r = await call(1, 'POST', `/api/habits/${created.json.id}/workshop`);
  expect(r.status).toBe(201);
  return { id: created.json.id, code: r.json.code };
}
const myHabit = async (who: number, now = at('2026-12-08')) => (await call(who, 'GET', '/api/me', undefined, now)).json.habits[0];

describe('group habits', () => {
  beforeEach(async () => {
    telegramTestHooks.transformers = [async () => ({ ok: true, result: { message_id: 1 } }) as any];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users;');
    for (const id of [1, 2, 3]) await env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (?, ?, ?, 1, 0)').bind(id, 'en', TZ).run();
  });

  it('share a rug and read the invitation', async () => {
    const { code } = await shared();
    const r = await call(2, 'GET', `/api/workshops/${code}`);
    expect(r.json).toMatchObject({ step: 'Read 10 pages', days: 21, joinRow: 8, members: 1, canJoin: true, inviter: 'Sara' });
    expect((await call(2, 'GET', '/api/workshops/zzzzzzzz')).status).toBe(404);
  });

  it('join starts at the group\'s row', async () => {
    const { code } = await shared();
    const r = await call(2, 'POST', `/api/workshops/${code}/join`, join);
    expect(r.status).toBe(201);
    expect(r.json.rows.slice(0, 7)).toEqual(Array(7).fill('kilim'));
    expect(r.json.rows[7]).toBe('open');
    expect(r.json).toMatchObject({ step: 'Read 10 pages', startDate: '2026-12-01', joinedRow: 8, woven: 0, toGo: 14 });
    const mine = await myHabit(1);
    expect(mine.workshop.members).toHaveLength(2);
    expect(mine.workshop.wove).toBe(0);
    expect(mine.workshop.members[0]).toMatchObject({ name: 'Sara', mine: true });
    expect(mine.workshop.members[1]).toMatchObject({ name: 'Ali', mine: false });
  });

  it('wove counts today\'s woven rows', async () => {
    const { code } = await shared();
    const joined = (await call(2, 'POST', `/api/workshops/${code}/join`, join)).json;
    await call(2, 'POST', `/api/habits/${joined.id}/checkins`, { day: 8 });
    expect((await myHabit(1)).workshop.wove).toBe(1);
    expect((await myHabit(1)).workshop.members[1].wovenToday).toBe(true);
  });

  it('already a member', async () => {
    const { id, code } = await shared();
    const joined = (await call(2, 'POST', `/api/workshops/${code}/join`, join)).json;
    const again = await call(2, 'POST', `/api/workshops/${code}/join`, join);
    expect(again.status).toBe(409);
    expect(again.json).toEqual({ error: 'already_member', habit: joined.id });
    expect((await call(2, 'GET', `/api/workshops/${code}`)).json.mine).toBe(joined.id);
    expect((await call(1, 'GET', `/api/workshops/${code}`)).json.mine).toBe(id);
  });

  it('join across time zones', async () => {
    const { code } = await shared();
    await env.DB.prepare('UPDATE users SET tz = ? WHERE id = 2').bind('America/Los_Angeles').run();
    const now = at('2026-12-08', 1); // still 12-07 in Los Angeles
    expect((await call(2, 'GET', `/api/workshops/${code}`, undefined, now)).json.joinRow).toBe(7);
    const r = await call(2, 'POST', `/api/workshops/${code}/join`, join, now);
    expect(r.json.rows.slice(0, 7)).toEqual([...Array(6).fill('kilim'), 'open']);
  });

  it('closed near the end', async () => {
    const { code } = await shared();
    const now = at('2026-12-20');
    expect((await call(2, 'GET', `/api/workshops/${code}`, undefined, now)).json).toMatchObject({ canJoin: false, closed: 'nearly_done' });
    expect((await call(2, 'POST', `/api/workshops/${code}/join`, join, now)).json.error).toBe('closed');
  });

  it('closed when nobody is left', async () => {
    const { id, code } = await shared();
    await call(1, 'DELETE', `/api/habits/${id}`);
    expect((await call(2, 'GET', `/api/workshops/${code}`)).json).toMatchObject({ canJoin: false, closed: 'empty' });
  });

  it('shared fields lock', async () => {
    const { id, code } = await shared();
    expect((await call(1, 'PATCH', `/api/habits/${id}`, { step: 'Before anyone joins' })).status).toBe(200);
    await call(2, 'POST', `/api/workshops/${code}/join`, join);
    expect((await call(1, 'PATCH', `/api/habits/${id}`, { step: 'x' })).json.error).toBe('shared_locked');
    expect((await call(1, 'PATCH', `/api/habits/${id}`, { weekdays: 3 })).json.error).toBe('shared_locked');
    expect((await call(1, 'PATCH', `/api/habits/${id}`, { reminder: '07:00' })).status).toBe(200);
  });

  it('leave keeps the rug', async () => {
    const { code } = await shared();
    const joined = (await call(2, 'POST', `/api/workshops/${code}/join`, join)).json;
    const left = await call(2, 'POST', `/api/habits/${joined.id}/leave`);
    expect(left.json.workshop).toBeUndefined();
    expect(left.json.rows[0]).toBe('kilim');
    expect((await myHabit(1)).workshop.members).toHaveLength(1);
  });

  it('cannot share twice or share a finished rug', async () => {
    const { id } = await shared();
    expect((await call(1, 'POST', `/api/habits/${id}/workshop`)).json.error).toBe('already_shared');
    await env.DB.prepare("UPDATE habits SET status = 'finished' WHERE id = ?").bind(id).run();
    await env.DB.prepare('UPDATE habits SET workshop_id = NULL WHERE id = ?').bind(id).run();
    expect((await call(1, 'POST', `/api/habits/${id}/workshop`)).json.error).toBe('finished');
  });
});
