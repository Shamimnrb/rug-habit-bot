// Turns a database row into what the screens and the bot need: the rug's rows and counts, worked out for "now".
import { canReach80, rowsToReach80, checkableDays, currentEvery, firstOwnRow, currentWeekdays, parseSchedule, rowPlace, rowStatuses, summary } from '../shared/rules';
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
  // A cobwebbed rug stands still: nothing can be woven, today's row shows as missed. Finished rugs keep only woven and missed.
  const shown = finished ? rows.map((r) => (r === 'done' || r === 'kilim' ? r : 'gap'))
    : row.status === 'abandoned' ? rows.map((r) => (r === 'open' ? 'gap' : r)) : rows;
  const dustable = row.status === 'abandoned' && row.dusted_row == null && rows.some((r) => r === 'open' || r === 'future') && canReach80(rows);
  return {
    id: row.id, step: row.step, days: row.days, startDate: row.start_date, reminder: minutesToHHMM(row.reminder_min),
    colorway: row.colorway, kind: row.kind, status: row.status,
    today: place.reached, todayRow: place.todayRow, yesterdayRow: place.yesterdayRow, weekdays: currentWeekdays(schedule), every: currentEvery(schedule),
    rows: shown,
    checkable: row.status === 'weaving' ? checkableDays(core, tz, now) : [],
    ...summary(shown),
    dustable,
    dustLeft: dustable ? rowsToReach80(rows) : 0,
    finishedAt: row.finished_at,
    scene: row.scene ?? 0,
    joinedRow: firstOwnRow(rows),
  };
}

export function toUserView(u: User): UserView {
  return { lang: u.lang, tz: u.tz, tzSet: !!u.tz_set, lastCall: !!u.last_call };
}
