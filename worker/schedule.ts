// Works out the next moment something must happen: a reminder, the 23:00 last call, a rug finishing.
// We store these moments in the database so the clock only has to ask "what is due now?".
import { finishAt, parseSchedule } from '../shared/rules';
import { nextOccurrence } from '../shared/time';
import * as db from './db';

export const LAST_CALL_MINUTES = 23 * 60;

export function nextReminderAt(tz: string, reminderMin: number, after: number): number {
  return nextOccurrence(tz, reminderMin, after);
}

export function nextLastCallAt(tz: string, after: number): number {
  return nextOccurrence(tz, LAST_CALL_MINUTES, after);
}

export function habitFinishAt(h: Pick<db.HabitRow, 'id' | 'days' | 'start_date'> & { schedule?: string }, tz: string): number {
  return finishAt({ id: h.id, days: h.days, startDate: h.start_date, checkins: new Set(), schedule: parseSchedule(h.schedule) }, tz);
}

export async function rescheduleHabit(d: D1Database, h: db.HabitRow, tz: string, now: number): Promise<void> {
  await db.setHabitSchedule(d, h.id, nextReminderAt(tz, h.reminder_min, now), habitFinishAt(h, tz));
}

/** Recompute everything for a user after their time zone, last-call setting or blocked state changes. */
export async function rescheduleUser(d: D1Database, userId: number, now: number): Promise<void> {
  const user = await db.getUser(d, userId);
  if (!user) return;
  const active = !user.blocked;
  await db.updateUser(d, userId, { next_lastcall_at: active && user.last_call ? nextLastCallAt(user.tz, now) : null });
  for (const h of await db.listHabits(d, userId)) {
    if (h.status !== 'weaving') continue;
    if (active) await rescheduleHabit(d, h, user.tz, now);
    else await db.setHabitSchedule(d, h.id, null, habitFinishAt(h, user.tz));
  }
}
