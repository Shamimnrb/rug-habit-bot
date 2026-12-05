// Time-zone math using only the built-in Intl API.
// "at" values are epoch milliseconds (UTC instants); LocalDate is 'YYYY-MM-DD' on a user's wall calendar.

export type LocalDate = string;

const DAY_MS = 86_400_000;
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formatters.set(tz, f);
  }
  return f;
}

/** The wall-clock reading in `tz` at instant `at`, expressed as if it were UTC. */
function wallClockAsUtc(tz: string, at: number): number {
  const parts: Record<string, number> = {};
  for (const p of formatter(tz).formatToParts(at)) if (p.type !== 'literal') parts[p.type] = Number(p.value);
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

function offset(tz: string, at: number): number {
  const flooredAt = Math.floor(at / 1000) * 1000;
  return wallClockAsUtc(tz, flooredAt) - flooredAt;
}

function toLocalDate(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

function parseLocalDate(d: LocalDate): number {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
}

export function isValidTimeZone(tz: string): boolean {
  try {
    formatter(tz);
    return true;
  } catch {
    return false;
  }
}

export function localDate(tz: string, at: number): LocalDate {
  return toLocalDate(wallClockAsUtc(tz, at));
}

export function localMinutes(tz: string, at: number): number {
  const w = wallClockAsUtc(tz, at);
  return Math.floor((w % DAY_MS) / 60_000);
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return toLocalDate(parseLocalDate(d) + n * DAY_MS);
}

export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((parseLocalDate(b) - parseLocalDate(a)) / DAY_MS);
}

export function dayNumber(start: LocalDate, today: LocalDate): number {
  return daysBetween(start, today) + 1;
}

/**
 * The UTC instant at which the wall clock in `tz` reads `minutes` on `date`.
 * Inside a DST gap (the time doesn't exist) → the instant the clock jumps to.
 * Inside a DST overlap (the time happens twice) → the first occurrence.
 */
export function zonedTimeToUtc(tz: string, date: LocalDate, minutes: number): number {
  const wall = parseLocalDate(date) + minutes * 60_000;
  const candidates = [wall - offset(tz, wall - 12 * 3_600_000), wall - offset(tz, wall + 12 * 3_600_000)];
  const matching = candidates.filter((t) => wallClockAsUtc(tz, t) === wall);
  if (matching.length) return Math.min(...matching);
  // Gap: binary-search the transition between the two candidates (minute precision).
  let lo = Math.min(...candidates);
  let hi = Math.max(...candidates);
  const before = offset(tz, lo);
  while (hi - lo > 60_000) {
    const mid = lo + Math.floor((hi - lo) / 120_000) * 60_000;
    if (offset(tz, mid) === before) lo = mid; else hi = mid;
  }
  return hi;
}

/** The first instant strictly after `after` at which the local clock in `tz` reads `minutes`. */
export function nextOccurrence(tz: string, minutes: number, after: number): number {
  const today = localDate(tz, after);
  for (let k = 0; k < 3; k++) {
    const t = zonedTimeToUtc(tz, addDays(today, k), minutes);
    if (t > after) return t;
  }
  throw new Error('nextOccurrence: no occurrence found');
}
