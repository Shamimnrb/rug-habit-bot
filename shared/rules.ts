// The rug's rules: which rows are woven, which are gaps, what can still be checked in, and when a rug is finished.
import { addDays, daysBetween, localDate, localMinutes, zonedTimeToUtc, type LocalDate } from './time';

/** 'kilim': a row dated before its weaver joined a group habit late, woven as a plain flat band (not a gap). */
export type RowStatus = 'done' | 'gap' | 'open' | 'future' | 'kilim';

/** Which weekdays a rug is woven on, as bits: Sunday is bit 0 … Saturday bit 6 (JavaScript's day numbers). */
export const DAILY = 127;

/** From `from` on, rows fall on the weekdays in `mask` — or, with `every: 2`, on every other day counted from `from`.
 * A rug's schedule is a list of these, oldest first. */
export interface ScheduleSegment { from: LocalDate; mask: number; every?: number }

/** How often a rug can be woven: every day (1) or every other day (2). */
export const EVERY = [1, 2] as const;
export const isEvery = (v: unknown): v is number => EVERY.includes(v as 1 | 2);

export interface HabitCore {
  id: number;
  /** How many rows the rug has. */
  days: number;
  startDate: LocalDate;
  /** Row numbers that are woven. */
  checkins: Set<number>;
  /** Missing or empty means every day. */
  schedule?: ScheduleSegment[];
  /** When its weaver joined a group habit after it began: rows dated before this are kilim. */
  joinedOn?: LocalDate;
}

/** Yesterday stays checkable until this many minutes after local midnight (12:00). */
export const GRACE_MINUTES = 12 * 60;

export const weekdayOf = (date: LocalDate) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** Is `date` a weaving day under the schedule in force on it? */
function weavesOn(schedule: ScheduleSegment[] | undefined, date: LocalDate): boolean {
  let seg: ScheduleSegment | undefined;
  for (const s of schedule ?? []) if (s.from <= date) seg = s;
  if (!seg) return true;
  if ((seg.every ?? 1) > 1 && daysBetween(seg.from, date) % seg.every! !== 0) return false;
  return !!((seg.mask & DAILY || DAILY) & (1 << weekdayOf(date)));
}

/** Reads a rug's stored schedule; anything empty or unreadable means every day. */
export function parseSchedule(text: string | null | undefined): ScheduleSegment[] {
  if (!text) return [];
  try {
    const v = JSON.parse(text);
    if (!Array.isArray(v)) return [];
    return v.filter((s) => typeof s?.from === 'string' && Number.isInteger(s?.mask) && s.mask > 0 && s.mask <= DAILY)
      .map((s) => (isEvery(s.every) && s.every > 1 ? { from: s.from, mask: s.mask, every: s.every } : { from: s.from, mask: s.mask }));
  } catch {
    return [];
  }
}

/** The weekdays a rug is woven on now (its latest schedule). */
export const currentWeekdays = (schedule: ScheduleSegment[]) => schedule.at(-1)?.mask ?? DAILY;
/** How often it's woven now: 1 every day (or on its weekdays), 2 every other day. */
export const currentEvery = (schedule: ScheduleSegment[]) => schedule.at(-1)?.every ?? 1;

/** New weekdays from `from` on: earlier rows keep their days, later plans are replaced. */
export function changeWeekdays(schedule: ScheduleSegment[], startDate: LocalDate, from: LocalDate, mask: number, every = 1): ScheduleSegment[] {
  const kept = (schedule.length ? schedule : [{ from: startDate, mask: DAILY }]).filter((s) => s.from < from);
  return [...kept, every > 1 ? { from, mask, every } : { from, mask }];
}

export const isWeekdayMask = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= DAILY;

const datesCache = new WeakMap<HabitCore, LocalDate[]>();

/** The calendar date of every row: row 1 is the first chosen weekday on or after the start, and so on. */
export function rowDates(h: HabitCore): LocalDate[] {
  const cached = datesCache.get(h);
  if (cached) return cached;
  const dates: LocalDate[] = [];
  for (let d = h.startDate; dates.length < h.days; d = addDays(d, 1)) {
    if (weavesOn(h.schedule, d)) dates.push(d);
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
    if (h.joinedOn && date < h.joinedOn) return 'kilim';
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
  const dates = rowDates(h);
  return h.joinedOn ? rows.filter((r) => dates[r - 1] >= h.joinedOn!) : rows;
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
    else if (r !== 'kilim') toGo++;
  }
  return { woven, gaps, toGo };
}

/**
 * Whether weaving `day` is the moment the rug passes its middle: the first woven row in the second half
 * (so a missed middle row doesn't steal the moment). The last row belongs to the finish instead.
 */
export function isHalfwayRow(h: { days: number; rows: readonly string[] }, day: number): boolean {
  let kilim = 0;
  while (kilim < h.days && h.rows[kilim] === 'kilim') kilim++;
  const half = kilim + Math.ceil((h.days - kilim) / 2);
  if (day < half || day >= h.days || h.rows[day - 1] !== 'done') return false;
  for (let r = half; r <= h.days; r++) if (r !== day && h.rows[r - 1] === 'done') return false;
  return true;
}

/** How many rows are the weaver's own: all but the kilim of a late join. */
export const ownRows = (rows: readonly string[]) => rows.filter((r) => r !== 'kilim').length;
/** The first row the weaver weaves themselves (1 when they were there from the start). */
export function firstOwnRow(rows: readonly string[]): number {
  const i = rows.findIndex((r) => r !== 'kilim');
  return i < 0 ? 1 : i + 1;
}

// ---- Cobwebs: when a rug has been left, and whether it can still become a rug. ----------------------------

/** How many missed rows in a row mean the rug was left: one per 7 of the weaver's own rows, at least 3. */
export const missRunLimit = (rows: readonly RowStatus[]) => Math.max(3, Math.round(ownRows(rows) / 7));

/** The misses since the last woven row (rows still open or to come are skipped; kilim and `fromRow` end the run). */
export function currentMissRun(rows: readonly RowStatus[], fromRow = 1): number {
  let i = rows.length - 1;
  while (i >= 0 && (rows[i] === 'future' || rows[i] === 'open')) i--;
  let run = 0;
  for (; i >= fromRow - 1 && rows[i] === 'gap'; i--) run++;
  return run;
}

/** Rows a rug needs woven to count as a real rug: 80% of the weaver's own. */
export const needed80 = (rows: readonly RowStatus[]) => Math.ceil(0.8 * ownRows(rows));
const count = (rows: readonly RowStatus[], ...s: RowStatus[]) => rows.filter((r) => s.includes(r)).length;
export const secured80 = (rows: readonly RowStatus[]) => count(rows, 'done') >= needed80(rows);
export const canReach80 = (rows: readonly RowStatus[]) => count(rows, 'done', 'open', 'future') >= needed80(rows);
/** How many more rows can go by unwoven before the rug can no longer reach 80% (counting the one in hand; 0 = it can't now). */
export const rowsToReach80 = (rows: readonly RowStatus[]) => Math.max(0, count(rows, 'done', 'open', 'future') - needed80(rows) + 1);

/** Left: a run of misses long enough, on a rug that hasn't already secured its 80%. */
export const shouldCobweb = (rows: readonly RowStatus[], fromRow = 1) => !secured80(rows) && currentMissRun(rows, fromRow) >= missRunLimit(rows);
