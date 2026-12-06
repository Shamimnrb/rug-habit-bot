// The owner's dashboard: how many people use the bot and how much they weave.
// People appear only as numbers (1 = the first to join); no names, Telegram IDs or habit text leave this file.
import { addDays, localDate } from '../shared/time';
import type { Env } from './env';

export interface AdminStats {
  totals: { users: number; newToday: number; activeToday: number; active7: number; weaving: number; finished: number; rows: number; rowsToday: number; rows7: number; invited: number };
  days: { date: string; newUsers: number; rows: number; active: number }[];
  people: { n: number; joined: string; lang: string; rugs: number; rows: number; lastWoven: string | null; invited: boolean; blocked: boolean }[];
}

export const DASHBOARD_DAYS = 14;

export function isAdmin(env: Env, userId: number): boolean {
  return !!env.ADMIN_ID && String(userId) === env.ADMIN_ID.trim();
}

export async function adminStats(env: Env, tz: string, now: number): Promise<AdminStats> {
  const users = (await env.DB.prepare('SELECT id, lang, created_at, invited_by, blocked FROM users ORDER BY created_at, id').all<any>()).results;
  const habits = (await env.DB.prepare('SELECT user_id, status FROM habits WHERE deleted = 0').all<any>()).results;
  const rows = (await env.DB.prepare('SELECT h.user_id, c.at FROM checkins c JOIN habits h ON h.id = c.habit_id').all<any>()).results;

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

  const todayStats = days.get(today)!;
  return {
    totals: {
      users: users.length, newToday: todayStats.newUsers, activeToday: todayStats.active.size, active7: active7.size,
      weaving: habits.filter((h) => h.status === 'weaving').length, finished: habits.filter((h) => h.status === 'finished').length,
      rows: rows.length, rowsToday: todayStats.rows, rows7, invited: users.filter((u) => u.invited_by != null).length,
    },
    days: dates.map((date) => { const d = days.get(date)!; return { date, newUsers: d.newUsers, rows: d.rows, active: d.active.size }; }),
    people: users.map((u, i) => ({ n: i + 1, joined: localDate(tz, u.created_at), lang: u.lang, ...person.get(u.id)!, invited: u.invited_by != null, blocked: !!u.blocked })).reverse(),
  };
}
