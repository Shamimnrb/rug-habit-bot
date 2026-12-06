// The rug's rules: which rows are woven, which are gaps, what can still be checked in, and when a rug is finished.
import { addDays, localDate, localMinutes, zonedTimeToUtc, type LocalDate } from './time';

export type RowStatus = 'done' | 'gap' | 'open' | 'future';

/** Which weekdays a rug is woven on, as bits: Sunday is bit 0 … Saturday bit 6 (JavaScript's day numbers). */
export const DAILY = 127;

/** From `from` on, rows fall on the weekdays in `mask`. A rug's schedule is a list of these, oldest first. */
export interface ScheduleSegment { from: LocalDate; mask: number }

export interface HabitCore {
  id: number;
  /** How many rows the rug has. */
  days: number;
  startDate: LocalDate;
  /** Row numbers that are woven. */
  checkins: Set<number>;
  /** Missing or empty means every day. */
  schedule?: ScheduleSegment[];
}

/** Yesterday stays checkable until this many minutes after local midnight (12:00). */
export const GRACE_MINUTES = 12 * 60;

export const weekdayOf = (date: LocalDate) => new Date(`${date}T00:00:00Z`).getUTCDay();

function maskOn(schedule: ScheduleSegment[] | undefined, date: LocalDate): number {
  let mask = DAILY;
  for (const seg of schedule ?? []) if (seg.from <= date) mask = seg.mask;
  return mask & DAILY || DAILY;
}

/** Reads a rug's stored schedule; anything empty or unreadable means every day. */
export function parseSchedule(text: string | null | undefined): ScheduleSegment[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    return Array.isArray(v) ? v.filter((s) => typeof s?.from === 'string' && Number.isInteger(s?.mask) && s.mask > 0 && s.mask <= DAILY) : [];
  } catch {
    return [];
  }
}

/** The weekdays a rug is woven on now (its latest schedule). */
export const currentWeekdays = (schedule: ScheduleSegment[]) => schedule.at(-1)?.mask ?? DAILY;

/** New weekdays from `from` on: earlier rows keep their days, later plans are replaced. */
export function changeWeekdays(schedule: ScheduleSegment[], startDate: LocalDate, from: LocalDate, mask: number): ScheduleSegment[] {
  const kept = (schedule.length ? schedule : [{ from: startDate, mask: DAILY }]).filter((s) => s.from < from);
  return [...kept, { from, mask }];
}

export const isWeekdayMask = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= DAILY;

const datesCache = new WeakMap<HabitCore, LocalDate[]>();

/** The calendar date of every row: row 1 is the first chosen weekday on or after the start, and so on. */
export function rowDates(h: HabitCore): LocalDate[] {
  const cached = datesCache.get(h);
  if (cached) return cached;
  const dates: LocalDate[] = [];
  for (let d = h.startDate; dates.length < h.days; d = addDays(d, 1)) {
    if (maskOn(h.schedule, d) & (1 << weekdayOf(d))) dates.push(d);
  }
  datesCache.set(h, dates);
  return dates;
}

/** Where today falls: how many rows have reached their day, and which row (if any) is today's or yesterday's. */
export function rowPlace(h: HabitCore, tz: string, at: number): { reached: number; todayRow: number; yesterdayRow: number } {
  const today = localDate(tz, at), yesterday = addDays(today, -1);
  const dates = rowDates(h);
  return {
    reached: dates.filter((d) => d <= today).length,
    todayRow: dates.indexOf(today) + 1,
    yesterdayRow: dates.indexOf(yesterday) + 1,
  };
}

export function rowStatuses(h: HabitCore, tz: string, at: number): RowStatus[] {
  const today = localDate(tz, at), yesterday = addDays(today, -1);
  const grace = localMinutes(tz, at) < GRACE_MINUTES;
  return rowDates(h).map((date, i) => {
    if (date > today) return 'future';
    if (h.checkins.has(i + 1)) return 'done';
    if (date === today || (date === yesterday && grace)) return 'open';
    return 'gap';
  });
}

/** Rows that can be woven or undone now: today's, and yesterday's until noon. */
export function checkableDays(h: HabitCore, tz: string, at: number): number[] {
  const { todayRow, yesterdayRow } = rowPlace(h, tz, at);
  const rows: number[] = [];
  if (yesterdayRow && localMinutes(tz, at) < GRACE_MINUTES) rows.push(yesterdayRow);
  if (todayRow) rows.push(todayRow);
  return rows;
}

/** Noon the day after the last row: by then even its grace has closed. */
export function finishAt(h: HabitCore, tz: string): number {
  return zonedTimeToUtc(tz, addDays(rowDates(h).at(-1)!, 1), GRACE_MINUTES);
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

/**
 * Whether weaving `day` is the moment the rug passes its middle: the first woven row in the second half
 * (so a missed middle row doesn't steal the moment). The last row belongs to the finish instead.
 */
export function isHalfwayRow(h: { days: number; rows: readonly string[] }, day: number): boolean {
  const half = Math.ceil(h.days / 2);
  if (day < half || day >= h.days || h.rows[day - 1] !== 'done') return false;
  for (let r = half; r <= h.days; r++) if (r !== day && h.rows[r - 1] === 'done') return false;
  return true;
}
