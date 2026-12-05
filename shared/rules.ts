// The rug's rules: which rows are woven, which are gaps, what can still be checked in, and when a rug is finished.
import { addDays, dayNumber, localDate, localMinutes, zonedTimeToUtc, type LocalDate } from './time';

export type RowStatus = 'done' | 'gap' | 'open' | 'future';

export interface HabitCore {
  id: number;
  days: number;
  startDate: LocalDate;
  checkins: Set<number>;
}

/** Yesterday stays checkable until this many minutes after local midnight (12:00). */
export const GRACE_MINUTES = 12 * 60;

function clock(h: HabitCore, tz: string, at: number) {
  return { today: dayNumber(h.startDate, localDate(tz, at)), minutes: localMinutes(tz, at) };
}

export function rowStatuses(h: HabitCore, tz: string, at: number): RowStatus[] {
  const { today, minutes } = clock(h, tz, at);
  const rows: RowStatus[] = [];
  for (let d = 1; d <= h.days; d++) {
    if (d > today) rows.push('future');
    else if (h.checkins.has(d)) rows.push('done');
    else if (d === today || (d === today - 1 && minutes < GRACE_MINUTES)) rows.push('open');
    else rows.push('gap');
  }
  return rows;
}

export function checkableDays(h: HabitCore, tz: string, at: number): number[] {
  const { today, minutes } = clock(h, tz, at);
  const days: number[] = [];
  if (minutes < GRACE_MINUTES) days.push(today - 1);
  days.push(today);
  return days.filter((d) => d >= 1 && d <= h.days);
}

export function finishAt(h: HabitCore, tz: string): number {
  return zonedTimeToUtc(tz, addDays(h.startDate, h.days), GRACE_MINUTES);
}

export function isFinished(h: HabitCore, tz: string, at: number): boolean {
  return h.checkins.has(h.days) || at >= finishAt(h, tz);
}

export function summary(rows: RowStatus[]): { woven: number; gaps: number; toGo: number } {
  let woven = 0, gaps = 0, toGo = 0;
  for (const r of rows) {
    if (r === 'done') woven++;
    else if (r === 'gap') gaps++;
    else toGo++;
  }
  return { woven, gaps, toGo };
}
