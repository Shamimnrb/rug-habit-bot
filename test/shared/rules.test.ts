import { describe, expect, it } from 'vitest';
import { checkableDays, DAILY, parseSchedule, isHalfwayRow, finishAt, isFinished, rowDates, rowPlace, rowStatuses, summary, ownRows, firstOwnRow, missRunLimit, currentMissRun, needed80, secured80, canReach80, shouldCobweb, type HabitCore, type RowStatus } from '../../shared/rules';
import { zonedTimeToUtc } from '../../shared/time';

const TZ = 'Asia/Tehran';
const at = (date: string, h: number, m = 0) => zonedTimeToUtc(TZ, date, h * 60 + m);
const habit = (checkins: number[], days = 30): HabitCore => ({ id: 1, days, startDate: '2026-12-01', checkins: new Set(checkins) });

describe('rug rules', () => {
  it('marks done, gap, open and future rows on a morning before noon', () => {
    const rows = rowStatuses(habit([1, 2, 4]), TZ, at('2026-12-05', 10));
    expect(rows.slice(0, 6)).toEqual(['done', 'done', 'gap', 'done', 'open', 'future']);
    expect(rows).toHaveLength(30);
  });
  it('lets yesterday be checked or undone until noon', () => {
    expect(checkableDays(habit([1, 2, 4]), TZ, at('2026-12-05', 10))).toEqual([4, 5]);
    expect(checkableDays(habit([1, 2, 4]), TZ, at('2026-12-05', 13))).toEqual([5]);
  });
  it('keeps an unchecked yesterday open until 11:59 and turns it into a gap at 12:00', () => {
    expect(rowStatuses(habit([1, 2, 3, 4]), TZ, at('2026-12-06', 11, 59))[4]).toBe('open');
    expect(rowStatuses(habit([1, 2, 3, 4]), TZ, at('2026-12-06', 12, 0))[4]).toBe('gap');
  });
  it('shows only future rows before day 1', () => {
    const h = habit([]);
    expect(rowStatuses(h, TZ, at('2026-11-30', 20)).every((r) => r === 'future')).toBe(true);
    expect(checkableDays(h, TZ, at('2026-11-30', 20))).toEqual([]);
  });
  it('allows nothing beyond the last day', () => {
    expect(checkableDays(habit([], 7), TZ, at('2026-12-08', 9))).toEqual([7]);
    expect(checkableDays(habit([], 7), TZ, at('2026-12-08', 13))).toEqual([]);
  });
  it('finishes when the last day is woven or at noon the day after', () => {
    expect(isFinished(habit([]), TZ, at('2026-12-30', 20))).toBe(false);
    expect(isFinished(habit([30]), TZ, at('2026-12-30', 20))).toBe(true);
    expect(finishAt(habit([]), TZ)).toBe(at('2026-12-31', 12));
    expect(isFinished(habit([]), TZ, at('2026-12-31', 12))).toBe(true);
  });
  it('summarises woven, gaps and rows to go', () => {
    expect(summary(['done', 'gap', 'open', 'future'])).toEqual({ woven: 1, gaps: 1, toGo: 2 });
  });
});

// Weekday bits follow JavaScript's day numbers: Sunday 0 … Saturday 6. 1 December 2026 is a Tuesday.
const SAT = 1 << 6, MON = 1 << 1, WED = 1 << 3;
const weekly = (checkins: number[], days = 7, schedule = [{ from: '2026-12-01', mask: SAT | MON | WED }]): HabitCore =>
  ({ ...habit(checkins, days), schedule });

describe('rugs that are not woven every day', () => {
  it('puts one row on each chosen weekday, starting from the first one on or after the start', () => {
    expect(rowDates(weekly([])).slice(0, 4)).toEqual(['2026-12-02', '2026-12-05', '2026-12-07', '2026-12-09']);
    expect(rowDates(weekly([]))).toHaveLength(7);
  });

  it('puts a row every other day, counted from the start, on whatever weekday that falls', () => {
    const h = weekly([], 4, [{ from: '2026-12-01', mask: DAILY, every: 2 }] as any);
    expect(rowDates(h)).toEqual(['2026-12-01', '2026-12-03', '2026-12-05', '2026-12-07']);
  });

  it('reads every-other-day from the stored schedule and ignores nonsense', () => {
    expect(parseSchedule(JSON.stringify([{ from: '2026-12-01', mask: 127, every: 2 }]))).toEqual([{ from: '2026-12-01', mask: 127, every: 2 }]);
    expect(parseSchedule(JSON.stringify([{ from: '2026-12-01', mask: 127, every: 'x' }]))).toEqual([{ from: '2026-12-01', mask: 127 }]);
  });

  it('treats a rug with no schedule as every day', () => {
    expect(rowDates(habit([], 3))).toEqual(['2026-12-01', '2026-12-02', '2026-12-03']);
    expect(DAILY).toBe(127);
  });

  it('has nothing to weave on a rest day, except yesterday\'s row until noon', () => {
    const thuMorning = at('2026-12-03', 10);
    expect(checkableDays(weekly([]), TZ, thuMorning)).toEqual([1]);
    expect(rowPlace(weekly([]), TZ, thuMorning)).toEqual({ reached: 1, todayRow: 0, yesterdayRow: 1 });
    expect(checkableDays(weekly([]), TZ, at('2026-12-03', 13))).toEqual([]);
    expect(rowStatuses(weekly([]), TZ, at('2026-12-03', 13)).slice(0, 2)).toEqual(['gap', 'future']);
  });

  it('opens the row on its own day and never counts rest days as gaps', () => {
    const sat = at('2026-12-05', 9);
    expect(rowPlace(weekly([1]), TZ, sat)).toEqual({ reached: 2, todayRow: 2, yesterdayRow: 0 });
    expect(checkableDays(weekly([1]), TZ, sat)).toEqual([2]);
    expect(summary(rowStatuses(weekly([1]), TZ, sat))).toEqual({ woven: 1, gaps: 0, toGo: 6 });
  });

  it('knows how far along it is before the first row', () => {
    expect(rowPlace(weekly([]), TZ, at('2026-12-01', 9))).toEqual({ reached: 0, todayRow: 0, yesterdayRow: 0 });
  });

  it('finishes at noon the day after its last row', () => {
    const last = rowDates(weekly([])).at(-1)!;
    expect(last).toBe('2026-12-16');
    expect(finishAt(weekly([]), TZ)).toBe(at('2026-12-17', 12));
  });

  it('keeps past rows where they were when the days change, and follows the new days after', () => {
    const changed = weekly([], 5, [{ from: '2026-12-01', mask: SAT | MON | WED }, { from: '2026-12-06', mask: DAILY }]);
    expect(rowDates(changed)).toEqual(['2026-12-02', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
  });
});

describe('the halfway moment', () => {
  const rug = (days: number, done: number[]) => ({ days, rows: Array.from({ length: days }, (_, i) => (done.includes(i + 1) ? 'done' : i + 1 < Math.max(...done) ? 'gap' : 'future')) as any });
  const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  it('comes with the row that starts the second half of the rug', () => {
    expect(isHalfwayRow(rug(30, upTo(15)), 15)).toBe(true);
    expect(isHalfwayRow(rug(30, upTo(14)), 14)).toBe(false);
    expect(isHalfwayRow(rug(30, upTo(16)), 16)).toBe(false); // it already happened at 15
    expect(isHalfwayRow(rug(7, upTo(4)), 4)).toBe(true); // an odd length: the middle row counts
  });

  it('still comes if the middle row itself was missed', () => {
    expect(isHalfwayRow(rug(30, [...upTo(14), 16]), 16)).toBe(true);
  });

  it('gives way to the finish on the last row', () => {
    expect(isHalfwayRow(rug(7, [1, 7]), 7)).toBe(false);
  });

  it('is not claimed by a row that was not woven', () => {
    expect(isHalfwayRow(rug(30, upTo(14)), 15)).toBe(false);
  });
});

describe('kilim', () => {
  const late = (checkins: number[] = []): HabitCore => ({ id: 1, days: 21, startDate: '2026-12-01', checkins: new Set(checkins), joinedOn: '2026-12-08' });
  it('rows dated before joinedOn are kilim', () => {
    const rows = rowStatuses(late(), TZ, at('2026-12-08', 10));
    expect(rows.slice(0, 7)).toEqual(Array(7).fill('kilim'));
    expect(rows[7]).toBe('open');
  });
  it('kilim is never checkable', () => {
    expect(checkableDays(late(), TZ, at('2026-12-08', 9))).toEqual([8]);
  });
  it('summary skips kilim', () => {
    expect(summary(['kilim', 'kilim', 'done', 'gap', 'open'])).toEqual({ woven: 1, gaps: 1, toGo: 1 });
  });
  it('halfway counts own rows', () => {
    const rows = (done: number[]) => Array.from({ length: 21 }, (_, i) => (i < 7 ? 'kilim' : done.includes(i + 1) ? 'done' : 'future'));
    expect(isHalfwayRow({ days: 21, rows: rows([8, 9, 10, 11, 12, 13, 14]) }, 14)).toBe(true);
    expect(isHalfwayRow({ days: 21, rows: rows([8, 9, 10, 11]) }, 11)).toBe(false);
  });
  it('kilim on a rest day', () => {
    const h: HabitCore = { id: 1, days: 12, startDate: '2026-12-07', checkins: new Set(), joinedOn: '2026-12-10', schedule: [{ from: '2026-12-07', mask: 0b0101010 }] };
    const rows = rowStatuses(h, TZ, at('2026-12-10', 10));
    expect(rows.slice(0, 3)).toEqual(['kilim', 'kilim', 'future']);
  });
  it('no joinedOn means no kilim', () => {
    expect(rowStatuses(habit([1]), TZ, at('2026-12-08', 10))).not.toContain('kilim');
  });
  it('ownRows and firstOwnRow', () => {
    expect(ownRows(['kilim', 'kilim', 'done'])).toBe(1);
    expect(firstOwnRow(['kilim', 'kilim', 'done'])).toBe(3);
    expect(firstOwnRow(['done'])).toBe(1);
  });
});

describe('cobwebs', () => {
  const r = (spec: Record<string, number>[]): RowStatus[] => spec.flatMap((o) => Object.entries(o).flatMap(([k, n]) => Array(n).fill(k)));
  it('allows a run of one miss per 7 own rows, at least 3', () => {
    expect([7, 21, 30, 66].map((n) => missRunLimit(Array(n).fill('future')))).toEqual([3, 3, 4, 9]);
    expect(missRunLimit(r([{ kilim: 9 }, { future: 12 }]))).toBe(3);
  });
  it('counts only the current run of misses', () => {
    expect(currentMissRun(['done', 'gap', 'gap', 'gap', 'open', 'future'])).toBe(3);
    expect(currentMissRun(['gap', 'gap', 'done', 'gap', 'open'])).toBe(1);
    expect(currentMissRun(['gap', 'gap', 'gap', 'done'])).toBe(0);
    expect(currentMissRun(['done', 'gap', 'gap', 'gap', 'future'], 3)).toBe(2);
    expect(currentMissRun(['kilim', 'gap', 'gap'])).toBe(2);
    expect(currentMissRun(['gap', 'kilim', 'gap'])).toBe(1);
  });
  it('never cobwebs a rug that has secured 80%, and knows when 80% is out of reach', () => {
    const secured = r([{ done: 18 }, { gap: 3 }]);
    expect(needed80(secured)).toBe(17);
    expect(secured80(secured)).toBe(true);
    expect(shouldCobweb(secured)).toBe(false);
    const left = r([{ done: 2 }, { gap: 3 }, { future: 16 }]);
    expect(shouldCobweb(left)).toBe(true);
    expect(canReach80(left)).toBe(true);
    expect(canReach80(r([{ done: 3 }, { gap: 3 }, { future: 4 }]))).toBe(false);
    expect(shouldCobweb(r([{ done: 2 }, { gap: 2 }, { open: 1 }, { future: 16 }]))).toBe(false);
  });
});
