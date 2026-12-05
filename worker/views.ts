// Turns a database row into what the screens and the bot need: the rug's rows and counts, worked out for "now".
import { checkableDays, rowStatuses, summary, type RowStatus } from '../shared/rules';
import { dayNumber, localDate } from '../shared/time';
import type { Colorway, Kind, Lang } from '../shared/types';
import type { HabitRow, User } from './db';

export interface HabitView {
  id: number; step: string; days: number; startDate: string; reminder: string; colorway: Colorway; kind: Kind;
  status: 'weaving' | 'finished'; today: number; rows: RowStatus[]; checkable: number[];
  woven: number; gaps: number; toGo: number; finishedAt: number | null;
}

export interface UserView { lang: Lang; tz: string; tzSet: boolean; lastCall: boolean }

export const minutesToHHMM = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function toHabitView(row: HabitRow, checkins: Set<number>, tz: string, now: number): HabitView {
  const core = { id: row.id, days: row.days, startDate: row.start_date, checkins };
  const rows = rowStatuses(core, tz, now);
  const finished = row.status === 'finished';
  return {
    id: row.id, step: row.step, days: row.days, startDate: row.start_date, reminder: minutesToHHMM(row.reminder_min),
    colorway: row.colorway, kind: row.kind, status: row.status,
    today: dayNumber(row.start_date, localDate(tz, now)),
    rows: finished ? rows.map((r) => (r === 'done' ? 'done' : 'gap')) : rows,
    checkable: finished ? [] : checkableDays(core, tz, now),
    ...summary(finished ? rows.map((r) => (r === 'done' ? 'done' : 'gap')) : rows),
    finishedAt: row.finished_at,
  };
}

export function toUserView(u: User): UserView {
  return { lang: u.lang, tz: u.tz, tzSet: !!u.tz_set, lastCall: !!u.last_call };
}
