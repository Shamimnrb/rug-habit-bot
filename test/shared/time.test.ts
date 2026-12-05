import { describe, expect, it } from 'vitest';
import { dayNumber, daysBetween, isValidTimeZone, localDate, localMinutes, nextOccurrence, zonedTimeToUtc } from '../../shared/time';

describe('time-zone math', () => {
  it('reads the local date in the user zone', () => {
    expect(localDate('Asia/Tehran', Date.UTC(2026, 11, 5, 21, 0))).toBe('2026-12-06'); // 00:30 Tehran
  });
  it('reads local minutes since midnight', () => {
    expect(localMinutes('Asia/Tehran', Date.UTC(2026, 11, 5, 4, 30))).toBe(8 * 60);
  });
  it('counts day numbers from the start date', () => {
    expect(dayNumber('2026-12-01', '2026-12-01')).toBe(1);
    expect(dayNumber('2026-11-30', '2026-12-02')).toBe(3);
    expect(daysBetween('2026-12-31', '2027-01-02')).toBe(2);
  });
  it('maps a time inside a DST gap to the instant the clock jumps to', () => {
    expect(new Date(zonedTimeToUtc('Europe/Berlin', '2026-03-29', 150)).toISOString()).toBe('2026-03-29T01:00:00.000Z');
  });
  it('maps a normal local time to UTC', () => {
    expect(new Date(zonedTimeToUtc('Asia/Tehran', '2026-12-05', 480)).toISOString()).toBe('2026-12-05T04:30:00.000Z');
  });
  it('finds the next occurrence of a local clock time across a DST jump', () => {
    const a = nextOccurrence('Europe/Berlin', 150, Date.UTC(2026, 2, 28, 2, 0));
    const b = nextOccurrence('Europe/Berlin', 150, a);
    expect(new Date(a).toISOString()).toBe('2026-03-29T01:00:00.000Z');
    expect(new Date(b).toISOString()).toBe('2026-03-30T00:30:00.000Z');
  });
  it('never returns the same instant it was given', () => {
    const at = zonedTimeToUtc('Asia/Tehran', '2026-12-05', 480);
    expect(nextOccurrence('Asia/Tehran', 480, at)).toBe(at + 86400000);
  });
  it('validates time-zone names', () => {
    expect(isValidTimeZone('Mars/Base')).toBe(false);
    expect(isValidTimeZone('Europe/Berlin')).toBe(true);
  });
});
