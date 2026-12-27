import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../worker/db';
import { toHabitView } from '../../worker/views';
import { addDays } from '../../shared/time';
import { zonedTimeToUtc } from '../../shared/time';

const TZ = 'UTC';
const DAY0 = '2026-12-01';
const at = (date: string, h = 10) => zonedTimeToUtc(TZ, date, h * 60);

/** A 21-row daily rug started on DAY0 by user 2, with the given rows woven. */
async function rug(woven: number[], extra: Partial<db.HabitRow> = {}) {
  const id = (await env.DB.prepare(
    `INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, finish_at, created_at)
     VALUES (2, 'Read', 21, ?, 1260, 'madder', 'reading', 0, 0) RETURNING id`).bind(DAY0).first<{ id: number }>())!.id;
  for (const d of woven) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(id, d).run();
  const sets = Object.entries(extra);
  if (sets.length) await env.DB.prepare(`UPDATE habits SET ${sets.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...sets.map(([, v]) => v as any), id).run();
  return id;
}
const view = async (id: number, now: number) => toHabitView((await db.getHabit(env.DB, id))!, (await db.getCheckins(env.DB, [id])).get(id)!, TZ, now);

describe('a cobwebbed rug', () => {
  beforeEach(async () => {
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (2, 'en', 'UTC', 1, 0), (3, 'en', 'UTC', 1, 0)").run();
  });

  it('can be dusted off while it can still reach 80% and has days left, once', async () => {
    const id = await rug([1, 2]);
    const now = at(addDays(DAY0, 5)); // rows 3–5 missed, row 6 open today
    expect(await db.abandonHabit(env.DB, id, now)).toBe(true);
    expect(await db.abandonHabit(env.DB, id, now)).toBe(false);
    const v = await view(id, now);
    expect(v.status).toBe('abandoned');
    expect(v.checkable).toEqual([]);
    expect(v.rows[5]).toBe('gap');
    expect(v.dustable).toBe(true);
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).toBeNull();

    expect(await db.dustHabit(env.DB, id, 6, now)).toBe(true);
    expect((await view(id, now)).status).toBe('weaving');
    await db.abandonHabit(env.DB, id, now);
    expect((await view(id, now)).dustable).toBe(false); // already dusted once
    expect(await db.dustHabit(env.DB, id, 6, now)).toBe(false);
  });

  it('cannot be dusted once its days are over or 80% is out of reach', async () => {
    const over = await rug([1, 2], { status: 'abandoned' } as any);
    expect((await view(over, at(addDays(DAY0, 30)))).dustable).toBe(false);
    const short = await rug([1, 2], { status: 'abandoned', days: 7 } as any);
    expect((await view(short, at(addDays(DAY0, 5)))).dustable).toBe(false);
    const weaving = await rug([1, 2]);
    expect((await view(weaving, at(addDays(DAY0, 5)))).dustable).toBe(false);
  });

  it('leaves its group', async () => {
    const ws = await db.createWorkshop(env.DB, 2, await rug([1]), 0);
    const other = await rug([1], { user_id: 3, workshop_id: ws.id } as any);
    expect(await db.workshopMembers(env.DB, ws.id)).toHaveLength(2);
    await db.abandonHabit(env.DB, other, 0);
    expect((await db.workshopMembers(env.DB, ws.id)).map((m) => m.id)).not.toContain(other);
  });

  it('turns finished rugs under 80% into cobwebbed ones, and leaves real ones', async () => {
    const real = await rug(Array.from({ length: 17 }, (_, i) => i + 1), { status: 'finished', finished_at: 5 } as any);
    const left = await rug([1, 2], { status: 'finished', finished_at: 6, finished_msg_id: 9 } as any);
    const fix = (await import('../../migrations/0013_cobwebs.sql?raw')).default.split(';').map((s: string) => s.replace(/^--.*$/gm, '').trim()).filter((s: string) => s.startsWith('UPDATE'));
    for (const s of fix) await env.DB.prepare(s).run();
    expect((await db.getHabit(env.DB, real))!.status).toBe('finished');
    expect(await db.getHabit(env.DB, left)).toMatchObject({ status: 'abandoned', abandoned_at: 6, finished_msg_id: null });
  });
});
