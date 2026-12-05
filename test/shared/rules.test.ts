import { describe, expect, it } from 'vitest';
import { checkableDays, finishAt, isFinished, rowStatuses, summary, type HabitCore } from '../../shared/rules';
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
