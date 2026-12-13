import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../worker/db';
import { nextLastCallAt, nextReminderAt, rescheduleUser } from '../../worker/schedule';
import { rowStatuses } from '../../shared/rules';
import { zonedTimeToUtc } from '../../shared/time';

const TEH = 'Asia/Tehran';

describe('scheduling', () => {
  beforeEach(async () => {
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
  });

  it('schedules the reminder today if its time has not come, otherwise tomorrow', () => {
    expect(nextReminderAt(TEH, 480, zonedTimeToUtc(TEH, '2026-12-05', 479))).toBe(zonedTimeToUtc(TEH, '2026-12-05', 480));
    expect(nextReminderAt(TEH, 480, zonedTimeToUtc(TEH, '2026-12-05', 480))).toBe(zonedTimeToUtc(TEH, '2026-12-06', 480));
  });

  it('schedules the last call at 23:00 local', () => {
    expect(nextLastCallAt(TEH, zonedTimeToUtc(TEH, '2026-12-05', 600))).toBe(zonedTimeToUtc(TEH, '2026-12-05', 1380));
  });

  it('keeps check-ins and moves reminders when the user changes time zone', async () => {
    const now = zonedTimeToUtc(TEH, '2026-12-03', 120);
    await db.upsertUser(env.DB, 1, 'en', now);
    await db.updateUser(env.DB, 1, { tz: TEH, tz_set: 1, last_call: 1 }); // they turned the 23:00 last call on
    const id = await db.insertHabit(env.DB, {
      user_id: 1, step: 'Walk', days: 30, start_date: '2026-12-01', reminder_min: 480, colorway: 'ivory', kind: 'movement',
      next_reminder_at: 0, finish_at: 0, created_at: now,
    });
    await db.addCheckin(env.DB, id, 1, now);
    await db.addCheckin(env.DB, id, 2, now);

    await db.updateUser(env.DB, 1, { tz: 'America/Toronto' });
    await rescheduleUser(env.DB, 1, now);

    const h = (await db.getHabit(env.DB, id))!;
    const checkins = (await db.getCheckins(env.DB, [id])).get(id)!;
    expect(checkins).toEqual(new Set([1, 2]));
    expect(h.next_reminder_at).toBe(zonedTimeToUtc('America/Toronto', '2026-12-03', 480));
    const rows = rowStatuses({ id, days: 30, startDate: h.start_date, checkins }, 'America/Toronto', now);
    rows.forEach((r, i) => { if (r === 'done') expect(checkins.has(i + 1)).toBe(true); });
    expect((await db.getUser(env.DB, 1))!.next_lastcall_at).toBe(zonedTimeToUtc('America/Toronto', '2026-12-02', 1380));
  });

  it('clears all schedules for a blocked user', async () => {
    const now = Date.UTC(2026, 11, 5);
    await db.upsertUser(env.DB, 2, 'en', now);
    const id = await db.insertHabit(env.DB, {
      user_id: 2, step: 'x', days: 7, start_date: '2026-12-05', reminder_min: 480, colorway: 'ivory', kind: 'other',
      next_reminder_at: now, finish_at: now + 1e9, created_at: now,
    });
    await db.updateUser(env.DB, 2, { blocked: 1 });
    await rescheduleUser(env.DB, 2, now);
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).toBeNull();
    expect((await db.getUser(env.DB, 2))!.next_lastcall_at).toBeNull();
  });
});
