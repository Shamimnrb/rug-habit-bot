import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../worker/db';

const NOW = Date.UTC(2026, 11, 5, 8, 0);
const newHabit = (over: Partial<db.NewHabit> = {}): db.NewHabit => ({
  user_id: 1, step: 'Read 10 pages', days: 30, start_date: '2026-12-01', reminder_min: 480,
  colorway: 'madder', kind: 'reading', next_reminder_at: NOW, finish_at: NOW + 1e9, created_at: NOW, ...over,
});

describe('database', () => {
  beforeEach(async () => {
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
    await db.upsertUser(env.DB, 1, 'fa', NOW);
  });

  it('creates a user once and keeps their settings', async () => {
    await db.upsertUser(env.DB, 1, 'en', NOW);
    const u = await db.getUser(env.DB, 1);
    expect(u?.lang).toBe('fa');
    await db.updateUser(env.DB, 1, { tz: 'Europe/Berlin', tz_set: 1 });
    expect((await db.getUser(env.DB, 1))?.tz).toBe('Europe/Berlin');
  });

  it('records a check-in only once', async () => {
    const id = await db.insertHabit(env.DB, newHabit());
    expect(await db.addCheckin(env.DB, id, 3, NOW)).toBe(true);
    expect(await db.addCheckin(env.DB, id, 3, NOW)).toBe(false);
    await db.addCheckin(env.DB, id, 4, NOW);
    await db.removeCheckin(env.DB, id, 4);
    expect((await db.getCheckins(env.DB, [id])).get(id)).toEqual(new Set([3]));
  });

  it('finds only weaving, non-deleted habits whose reminder is due', async () => {
    const due = await db.insertHabit(env.DB, newHabit());
    await db.insertHabit(env.DB, newHabit({ next_reminder_at: NOW + 60_000 }));
    const done = await db.insertHabit(env.DB, newHabit());
    await db.finishHabit(env.DB, done, NOW);
    const gone = await db.insertHabit(env.DB, newHabit());
    await db.softDeleteHabit(env.DB, gone);
    expect((await db.dueReminders(env.DB, NOW)).map((h) => h.id)).toEqual([due]);
  });

  it('lists weaving habits first, then finished ones newest first', async () => {
    const a = await db.insertHabit(env.DB, newHabit());
    const b = await db.insertHabit(env.DB, newHabit());
    const c = await db.insertHabit(env.DB, newHabit());
    await db.finishHabit(env.DB, a, NOW);
    await db.finishHabit(env.DB, c, NOW + 5);
    expect((await db.listHabits(env.DB, 1)).map((h) => h.id)).toEqual([b, c, a]);
  });

  it('rejects a habit longer than 90 days', async () => {
    await expect(db.insertHabit(env.DB, newHabit({ days: 91 }))).rejects.toThrow();
  });

  it('finds users whose last call is due, skipping blocked ones', async () => {
    await db.upsertUser(env.DB, 2, 'en', NOW);
    await db.updateUser(env.DB, 1, { next_lastcall_at: NOW, last_call: 1 });
    await db.updateUser(env.DB, 2, { next_lastcall_at: NOW, last_call: 1, blocked: 1 });
    expect((await db.dueLastCalls(env.DB, NOW)).map((u) => u.id)).toEqual([1]);
  });
});

describe('workshops', () => {
  beforeEach(async () => {
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users;');
    await db.upsertUser(env.DB, 1, 'fa', NOW);
    await db.upsertUser(env.DB, 2, 'en', NOW);
  });

  it('creates a workshop around a rug and finds it by code', async () => {
    const h = await db.insertHabit(env.DB, newHabit());
    const w = await db.createWorkshop(env.DB, 1, h, NOW);
    expect(w.code).toMatch(/^[a-z0-9]{8}$/);
    expect((await db.getHabit(env.DB, h))?.workshop_id).toBe(w.id);
    expect((await db.workshopByCode(env.DB, w.code))?.created_by).toBe(1);
    expect((await db.workshopOf(env.DB, w.id))?.code).toBe(w.code);
  });

  it('lists live members with their time zone and first name', async () => {
    await db.setFirstName(env.DB, 2, 'Sara');
    await db.updateUser(env.DB, 2, { tz: 'Europe/Berlin', tz_set: 1 });
    const a = await db.insertHabit(env.DB, newHabit());
    const w = await db.createWorkshop(env.DB, 1, a, NOW);
    const b = await db.insertHabit(env.DB, newHabit({ user_id: 2, workshop_id: w.id, joined_on: '2026-12-04' }));
    const c = await db.insertHabit(env.DB, newHabit({ user_id: 2, workshop_id: w.id }));
    await db.softDeleteHabit(env.DB, c);
    const members = await db.workshopMembers(env.DB, w.id);
    expect(members.map((m) => m.id)).toEqual([a, b]);
    expect(members[1]).toMatchObject({ tz: 'Europe/Berlin', first_name: 'Sara', joined_on: '2026-12-04' });
  });

  it('leaving keeps the kilim', async () => {
    const a = await db.insertHabit(env.DB, newHabit());
    const w = await db.createWorkshop(env.DB, 1, a, NOW);
    const b = await db.insertHabit(env.DB, newHabit({ user_id: 2, workshop_id: w.id, joined_on: '2026-12-04' }));
    await db.leaveWorkshop(env.DB, b);
    expect(await db.getHabit(env.DB, b)).toMatchObject({ workshop_id: null, joined_on: '2026-12-04' });
  });

  it('keeps a first name short', async () => {
    await db.setFirstName(env.DB, 1, '  Sara  ');
    expect((await db.getUser(env.DB, 1))?.first_name).toBe('Sara');
    await db.setFirstName(env.DB, 1, 'x'.repeat(40));
    expect((await db.getUser(env.DB, 1))?.first_name).toHaveLength(32);
  });
});
