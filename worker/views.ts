// Turns a database row into what the screens and the bot need: the rug's rows and counts, worked out for "now".
import { checkableDays, currentEvery, firstOwnRow, currentWeekdays, parseSchedule, rowPlace, rowStatuses, summary } from '../shared/rules';
import type { HabitView, UserView } from '../shared/views';
import type { HabitRow, User } from './db';

export type { HabitView, UserView };

export const minutesToHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function toHabitView(row: HabitRow, checkins: Set<number>, tz: string, now: number): HabitView {
  const schedule = parseSchedule(row.schedule);
  const core = { id: row.id, days: row.days, startDate: row.start_date, checkins, schedule, joinedOn: row.joined_on ?? undefined };
  const rows = rowStatuses(core, tz, now);
  const place = rowPlace(core, tz, now);
  const finished = row.status === 'finished';
  return {
    id: row.id, step: row.step, days: row.days, startDate: row.start_date, reminder: minutesToHHMM(row.reminder_min),
    colorway: row.colorway, kind: row.kind, status: row.status,
    today: place.reached, todayRow: place.todayRow, yesterdayRow: place.yesterdayRow, weekdays: currentWeekdays(schedule), every: currentEvery(schedule),
    rows: finished ? rows.map((r) => (r === 'done' || r === 'kilim' ? r : 'gap')) : rows,
    checkable: finished ? [] : checkableDays(core, tz, now),
    ...summary(finished ? rows.map((r) => (r === 'done' || r === 'kilim' ? r : 'gap')) : rows),
    finishedAt: row.finished_at,
    scene: row.scene ?? 0,
    joinedRow: firstOwnRow(rows),
  };
}

export function toUserView(u: User): UserView {
  return { lang: u.lang, tz: u.tz, tzSet: !!u.tz_set, lastCall: !!u.last_call };
}
