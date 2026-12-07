// The owner's dashboard: how many people use the bot and how much they weave.
// People appear only as numbers (1 = the first to join); no names, Telegram IDs or habit text leave this file.
import { parseSchedule, rowDates, type HabitCore, type RowStatus } from '../shared/rules';
import { addDays, localDate, localMinutes, zonedTimeToUtc } from '../shared/time';
import type { HabitRow } from './db';
import type { Env } from './env';
import { minutesToHHMM, toHabitView } from './views';

type Sources = { reminder: number; app: number; chat: number; unknown: number };

/** One rug, seen from the outside: what kind, how it's set up, and the shape of its weaving. Never its text. */
export interface RugDetail {
  kind: string; days: number; weekdays: number; reminder: string; started: string;
  status: 'weaving' | 'finished' | 'deleted';
  strip: RowStatus[]; woven: number; gaps: number; streak: number; longest: number;
  /** The middle (median) of how many minutes after the reminder its rows were woven; negative = before. */
  minutesAfterReminder: number | null;
  from: Sources;
}

export interface AdminStats {
  totals: { users: number; newToday: number; activeToday: number; active7: number; weaving: number; finished: number; rows: number; rowsToday: number; rows7: number; invited: number };
  days: { date: string; newUsers: number; rows: number; active: number }[];
  people: {
    n: number; joined: string; lang: string; rugs: number; rows: number; lastWoven: string | null; invited: boolean; blocked: boolean;
    lastSeen: string | null; daysSeen: number; shares: number; invites: number; rugList: RugDetail[];
  }[];
}

export const DASHBOARD_DAYS = 14;

export function isAdmin(env: Env, userId: number): boolean {
  return !!env.ADMIN_ID && String(userId) === env.ADMIN_ID.trim();
}

export async function adminStats(env: Env, tz: string, now: number): Promise<AdminStats> {
  const users = (await env.DB.prepare('SELECT id, lang, tz, created_at, invited_by, blocked, last_seen_at FROM users ORDER BY created_at, id').all<any>()).results;
  const allHabits = (await env.DB.prepare('SELECT * FROM habits ORDER BY id').all<HabitRow>()).results;
  const habits = allHabits.filter((h) => !h.deleted);
  const rows = (await env.DB.prepare('SELECT h.user_id, c.habit_id, c.day, c.at, c.source FROM checkins c JOIN habits h ON h.id = c.habit_id').all<any>()).results;
  const visits = (await env.DB.prepare('SELECT user_id, COUNT(*) AS n FROM visits GROUP BY user_id').all<any>()).results;
  const events = (await env.DB.prepare('SELECT user_id, kind, COUNT(*) AS n FROM events GROUP BY user_id, kind').all<any>()).results;

  const today = localDate(tz, now);
  const weekStart = addDays(today, -6);
  const dates = Array.from({ length: DASHBOARD_DAYS }, (_, i) => addDays(today, i - (DASHBOARD_DAYS - 1)));
  const days = new Map(dates.map((date) => [date, { date, newUsers: 0, rows: 0, active: new Set<number>() }]));

  const person = new Map<number, { rugs: number; rows: number; lastWoven: string | null }>();
  for (const u of users) person.set(u.id, { rugs: 0, rows: 0, lastWoven: null });
  for (const h of habits) { const p = person.get(h.user_id); if (p) p.rugs++; }

  const active7 = new Set<number>();
  let rows7 = 0;
  for (const r of rows) {
    const date = localDate(tz, r.at);
    const p = person.get(r.user_id);
    if (p) { p.rows++; if (!p.lastWoven || date > p.lastWoven) p.lastWoven = date; }
    const d = days.get(date);
    if (d) { d.rows++; d.active.add(r.user_id); }
    if (date >= weekStart && date <= today) { rows7++; active7.add(r.user_id); }
  }
  for (const u of users) { const d = days.get(localDate(tz, u.created_at)); if (d) d.newUsers++; }

  // Each rug in detail.
  const byHabit = new Map<number, any[]>();
  for (const r of rows) { if (!byHabit.has(r.habit_id)) byHabit.set(r.habit_id, []); byHabit.get(r.habit_id)!.push(r); }
  const tzOf = new Map<number, string>(users.map((u) => [u.id, u.tz]));
  const rugsOf = new Map<number, RugDetail[]>();
  for (const h of allHabits) {
    const utz = tzOf.get(h.user_id) ?? tz;
    const woven = byHabit.get(h.id) ?? [];
    const view = toHabitView(h, new Set(woven.map((r) => r.day)), utz, now);
    const strip = view.rows;
    const reached = strip.filter((r) => r === 'done' || r === 'gap' || r === 'open');
    let longest = 0, run = 0;
    for (const r of reached) { run = r === 'done' ? run + 1 : r === 'open' ? run : 0; longest = Math.max(longest, run); }
    let streak = 0;
    for (let i = reached.length - 1; i >= 0; i--) { if (reached[i] === 'open' && i === reached.length - 1) continue; if (reached[i] !== 'done') break; streak++; }
    const core: HabitCore = { id: h.id, days: h.days, startDate: h.start_date, checkins: new Set(), schedule: parseSchedule(h.schedule) };
    const dates = rowDates(core);
    const delays = woven.map((r) => Math.round((r.at - zonedTimeToUtc(utz, dates[r.day - 1], h.reminder_min)) / 60000)).sort((a, b) => a - b);
    const from: Sources = { reminder: 0, app: 0, chat: 0, unknown: 0 };
    for (const r of woven) from[(r.source as keyof Sources) ?? 'unknown'] = (from[(r.source as keyof Sources) ?? 'unknown'] ?? 0) + 1;
    const detail = {
      kind: h.kind, days: h.days, weekdays: view.weekdays, reminder: minutesToHHMM(h.reminder_min), started: h.start_date,
      status: (h.deleted ? 'deleted' : h.status) as RugDetail['status'],
      strip, woven: view.woven, gaps: view.gaps, streak, longest,
      minutesAfterReminder: delays.length ? delays[Math.floor((delays.length - 1) / 2)] : null,
      from,
    };
    if (!rugsOf.has(h.user_id)) rugsOf.set(h.user_id, []);
    rugsOf.get(h.user_id)!.push(detail);
  }

  const seenDays = new Map<number, number>(visits.map((v) => [v.user_id, v.n]));
  const eventCount = (u: number, kind: string) => events.find((e) => e.user_id === u && e.kind === kind)?.n ?? 0;
  const seenAt = (u: any) => (u.last_seen_at ? `${localDate(tz, u.last_seen_at)} ${minutesToHHMM(localMinutes(tz, u.last_seen_at))}` : null);

  const todayStats = days.get(today)!;
  return {
    totals: {
      users: users.length, newToday: todayStats.newUsers, activeToday: todayStats.active.size, active7: active7.size,
      weaving: habits.filter((h) => h.status === 'weaving').length, finished: habits.filter((h) => h.status === 'finished').length,
      rows: rows.length, rowsToday: todayStats.rows, rows7, invited: users.filter((u) => u.invited_by != null).length,
    },
    days: dates.map((date) => { const d = days.get(date)!; return { date, newUsers: d.newUsers, rows: d.rows, active: d.active.size }; }),
    people: users.map((u, i) => ({
      n: i + 1, joined: localDate(tz, u.created_at), lang: u.lang, ...person.get(u.id)!, invited: u.invited_by != null, blocked: !!u.blocked,
      lastSeen: seenAt(u), daysSeen: seenDays.get(u.id) ?? 0, shares: eventCount(u.id, 'share'), invites: eventCount(u.id, 'invite'),
      rugList: rugsOf.get(u.id) ?? [],
    })).reverse(),
  };
}
