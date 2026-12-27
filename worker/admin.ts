// The owner's dashboard and data files: how many people use the bot and how they weave.
// People appear only as numbers (1 = the first to join); no names, Telegram IDs or habit text leave this file.
// The owner's own account is left out of everything: their weaving is testing, not use.
import { InputFile } from 'grammy';
import { parseSchedule, rowDates, type HabitCore } from '../shared/rules';
import { addDays, localDate, localMinutes, zonedTimeToUtc } from '../shared/time';
import type { HabitRow } from './db';
import type { Env } from './env';
import { getApi } from './telegram';
import { minutesToHHMM, toHabitView } from './views';

/** The headline numbers and signals the app shows. The details are in the data files (adminDetails). */
export interface AdminStats {
  totals: { users: number; newToday: number; activeToday: number; active7: number; weaving: number; finished: number; cobwebbed: number; rows: number; rowsToday: number; rows7: number; invited: number; blocked: number };
  /** People counts: made at least one rug / never did / wove in the last 3 days / have a rug on the loom but no row in 3 days / opened the app today /
   *  brought in someone who joined / ever pressed Invite. */
  signals: { startedRug: number; noRug: number; wove3: number; quiet: number; openedToday: number; invitedSomeone: number; pressedInvite: number; wove1: number; rows3: number; finishedRug: number };
  /** Per day: people who joined (and how many of them have started a rug since), rugs started (and how many were someone's first), rows, people who wove. */
  days: { date: string; newUsers: number; newUsersWithRug: number; newRugs: number; firstRugs: number; rows: number; active: number }[];
  /** Rugs made (not deleted), by the habit category their design pictures and by design: most chosen first. */
  categories: { category: string; rugs: number }[];
  designs: { design: string; rugs: number }[];
  /** Group habits with at least two live weavers (the owner left out): how many, how many people in them, the biggest. */
  groups: { groups: number; people: number; largest: number };
}

/** Counts by a key, most first; ties keep the order first seen. */
function tally<K extends string>(values: string[], key: K): ({ [P in K]: string } & { rugs: number })[] {
  const m = new Map<string, number>();
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).map(([v, n]) => ({ [key]: v, rugs: n }) as { [P in K]: string } & { rugs: number });
}

export const DASHBOARD_DAYS = 14;

export function isAdmin(env: Env, userId: number): boolean {
  return !!env.ADMIN_ID && String(userId) === env.ADMIN_ID.trim();
}

export async function adminStats(env: Env, tz: string, now: number): Promise<AdminStats> {
  const notOwner = (r: { user_id: number }) => !isAdmin(env, r.user_id);
  const everyone = (await env.DB.prepare('SELECT id, created_at, invited_by, blocked FROM users ORDER BY created_at, id').all<any>()).results.filter((u) => !isAdmin(env, u.id));
  // People who blocked the bot are counted apart: they're out of reach, so they leave the people count and the funnel.
  const users = everyone.filter((u) => !u.blocked);
  const reachable = new Set(users.map((u) => u.id));
  const allHabits = (await env.DB.prepare('SELECT user_id, status, deleted, kind, colorway, created_at, workshop_id FROM habits ORDER BY id').all<any>()).results.filter(notOwner);
  const habits = allHabits.filter((h) => !h.deleted);
  const rows = (await env.DB.prepare('SELECT h.user_id, c.habit_id, c.at FROM checkins c JOIN habits h ON h.id = c.habit_id').all<any>()).results.filter(notOwner);

  const today = localDate(tz, now);
  const weekStart = addDays(today, -6);
  const dates = Array.from({ length: DASHBOARD_DAYS }, (_, i) => addDays(today, i - (DASHBOARD_DAYS - 1)));
  const days = new Map(dates.map((date) => [date, { date, newUsers: 0, newUsersWithRug: 0, newRugs: 0, firstRugs: 0, rows: 0, active: new Set<number>() }]));

  const active7 = new Set<number>();
  let rows7 = 0;
  for (const r of rows) {
    const date = localDate(tz, r.at);
    const d = days.get(date);
    if (d) { d.rows++; d.active.add(r.user_id); }
    if (date >= weekStart && date <= today) { rows7++; active7.add(r.user_id); }
  }
  // Every rug started counts on its day, even one deleted later: someone still tried. Rugs come in order, so a
  // person's first one is the first seen for them.
  const hasRug = new Set<number>();
  for (const h of allHabits) {
    const d = days.get(localDate(tz, h.created_at));
    if (d) { d.newRugs++; if (!hasRug.has(h.user_id)) d.firstRugs++; }
    hasRug.add(h.user_id);
  }
  for (const u of everyone) { const d = days.get(localDate(tz, u.created_at)); if (d) { d.newUsers++; if (hasRug.has(u.id)) d.newUsersWithRug++; } }

  // Signals: counts of people, over the last 3 days (today and the two before).
  const recentFrom = addDays(today, -2);
  const wove3 = new Set(rows.filter((r) => localDate(tz, r.at) >= recentFrom).map((r) => r.user_id));
  const madeRug = new Set(allHabits.map((h) => h.user_id).filter((id) => reachable.has(id)));
  const onLoom = new Set(habits.filter((h) => h.status === 'weaving').map((h) => h.user_id));
  const openedToday = (await env.DB.prepare('SELECT user_id FROM visits WHERE date = ?').bind(today).all<{ user_id: number }>()).results.filter(notOwner).length;

  const inviters = new Set(users.map((u) => u.invited_by).filter((id) => id != null && !isAdmin(env, id)));
  const pressedInvite = (await env.DB.prepare(`SELECT DISTINCT user_id FROM events WHERE kind = 'invite'`).all<{ user_id: number }>()).results.filter(notOwner).length;

  // The funnel: each step counts people (ever), so every number is at most the one before it.
  const perRug = new Map<number, { user: number; n: number }>();
  for (const r of rows) { const e = perRug.get(r.habit_id) ?? { user: r.user_id, n: 0 }; e.n++; perRug.set(r.habit_id, e); }
  const wove1 = new Set(rows.map((r) => r.user_id).filter((id) => reachable.has(id))).size;
  const rows3 = new Set([...perRug.values()].filter((e) => e.n >= 3 && reachable.has(e.user)).map((e) => e.user)).size;
  const finishedRug = new Set(allHabits.filter((h) => h.status === 'finished' && reachable.has(h.user_id)).map((h) => h.user_id)).size;

  const byGroup = new Map<number, Set<number>>();
  for (const h of habits) if (h.workshop_id != null) byGroup.set(h.workshop_id, (byGroup.get(h.workshop_id) ?? new Set()).add(h.user_id));
  const groups = [...byGroup.values()].filter((g) => g.size >= 2);

  const todayStats = days.get(today)!;
  return {
    totals: {
      users: users.length, newToday: todayStats.newUsers, activeToday: todayStats.active.size, active7: active7.size,
      weaving: habits.filter((h) => h.status === 'weaving').length, finished: habits.filter((h) => h.status === 'finished').length,
      cobwebbed: habits.filter((h) => h.status === 'abandoned').length,
      rows: rows.length, rowsToday: todayStats.rows, rows7, invited: everyone.filter((u) => u.invited_by != null).length, blocked: everyone.length - users.length,
    },
    categories: tally(habits.map((h) => h.kind), 'category'),
    designs: tally(habits.map((h) => h.colorway), 'design'),
    groups: { groups: groups.length, people: new Set(groups.flatMap((g) => [...g])).size, largest: Math.max(0, ...groups.map((g) => g.size)) },
    days: dates.map((date) => { const d = days.get(date)!; return { date, newUsers: d.newUsers, newUsersWithRug: d.newUsersWithRug, newRugs: d.newRugs, firstRugs: d.firstRugs, rows: d.rows, active: d.active.size }; }),
    signals: {
      startedRug: madeRug.size, noRug: users.filter((u) => !madeRug.has(u.id)).length, wove3: wove3.size,
      quiet: [...onLoom].filter((u) => !wove3.has(u)).length, openedToday,
      invitedSomeone: inviters.size, pressedInvite, wove1, rows3, finishedRug,
    },
  };
}

// ---- The data files: one row per person, per rug, per woven row. Flat and plain, for a spreadsheet. ----------

type Cell = string | number;
export interface PersonLine { person: number; joined: string; language: string; time_zone: string; invited_by: Cell; blocked: string; blocked_found: string; last_message: string; last_message_at: string; last_seen: string; days_opened: number; invite_taps: number; shares: number; rugs: number; rows_woven: number; last_woven: string }
export interface RugLine {
  rug: number; person: number; group: Cell; category: string; design: string; rows: number; weekdays: string; reminder: string; started: string; status: string; finished_on: string;
  woven: number; missed: number; streak: number; best_streak: number; minutes_after_reminder: Cell;
  from_reminder: number; from_app: number; from_chat: number; from_unknown: number;
  /** One letter per row: W woven, x missed, o today (not woven yet), . still to come. */
  pattern: string;
}
export interface RowLine { rug: number; person: number; row: number; row_date: string; woven_on: string; woven_at: string; minutes_after_reminder: number; from: string }

const WEEKDAY_NAMES: [number, string][] = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']];
const weekdayText = (mask: number) => (mask === 127 ? 'every day' : WEEKDAY_NAMES.filter(([bit]) => mask & (1 << bit)).map(([, d]) => d).join(' '));
const LETTER = { done: 'W', gap: 'x', open: 'o', future: '.', kilim: 'k' } as const;
const stamp = (tz: string, at: number) => `${localDate(tz, at)} ${minutesToHHMM(localMinutes(tz, at))}`;

/** Dates about people are in the owner's time zone; the times rows were woven are in the weaver's own. */
export async function adminDetails(env: Env, tz: string, now: number): Promise<{ people: PersonLine[]; rugs: RugLine[]; rows: RowLine[] }> {
  // The owner's own weaving is left out: it's testing, not use.
  const users = (await env.DB.prepare('SELECT id, lang, tz, created_at, invited_by, blocked, blocked_at, last_msg_kind, last_msg_at, last_seen_at FROM users ORDER BY created_at, id').all<any>()).results.filter((u) => !isAdmin(env, u.id));
  const habits = (await env.DB.prepare('SELECT * FROM habits ORDER BY id').all<HabitRow>()).results.filter((h) => !isAdmin(env, h.user_id));
  const checkins = (await env.DB.prepare('SELECT habit_id, day, at, source FROM checkins ORDER BY habit_id, day').all<any>()).results;
  const visits = new Map((await env.DB.prepare('SELECT user_id, COUNT(*) AS n FROM visits GROUP BY user_id').all<any>()).results.map((v) => [v.user_id, v.n as number]));
  const events = (await env.DB.prepare('SELECT user_id, kind, COUNT(*) AS n FROM events GROUP BY user_id, kind').all<any>()).results;
  const eventCount = (u: number, kind: string) => events.find((e) => e.user_id === u && e.kind === kind)?.n ?? 0;

  const num = new Map<number, number>(users.map((u, i) => [u.id, i + 1]));
  const tzOf = new Map<number, string>(users.map((u) => [u.id, u.tz]));
  const byHabit = new Map<number, any[]>();
  for (const c of checkins) { if (!byHabit.has(c.habit_id)) byHabit.set(c.habit_id, []); byHabit.get(c.habit_id)!.push(c); }

  const rugs: RugLine[] = [];
  const rows: RowLine[] = [];
  habits.forEach((h, i) => {
    const person = num.get(h.user_id) ?? 0;
    const utz = tzOf.get(h.user_id) ?? tz;
    const woven = byHabit.get(h.id) ?? [];
    const view = toHabitView(h, new Set(woven.map((c) => c.day)), utz, now);
    const reached = view.rows.filter((r) => r !== 'future');
    let best = 0, run = 0;
    for (const r of reached) { run = r === 'done' ? run + 1 : r === 'open' ? run : 0; best = Math.max(best, run); }
    let streak = 0;
    for (let j = reached.length - 1; j >= 0; j--) { if (reached[j] === 'open' && j === reached.length - 1) continue; if (reached[j] !== 'done') break; streak++; }
    const core: HabitCore = { id: h.id, days: h.days, startDate: h.start_date, checkins: new Set(), schedule: parseSchedule(h.schedule) };
    const dates = rowDates(core);
    const from = { reminder: 0, app: 0, chat: 0, unknown: 0 };
    const delays: number[] = [];
    for (const c of woven) {
      const after = Math.round((c.at - zonedTimeToUtc(utz, dates[c.day - 1], h.reminder_min)) / 60000);
      delays.push(after);
      const src = (c.source ?? 'unknown') as keyof typeof from;
      from[src]++;
      rows.push({ rug: i + 1, person, row: c.day, row_date: dates[c.day - 1], woven_on: localDate(utz, c.at), woven_at: minutesToHHMM(localMinutes(utz, c.at)), minutes_after_reminder: after, from: src });
    }
    delays.sort((a, b) => a - b);
    rugs.push({
      rug: i + 1, person, group: h.workshop_id ?? '', category: h.kind, design: h.colorway, rows: h.days, weekdays: view.every > 1 ? 'every other day' : weekdayText(view.weekdays), reminder: minutesToHHMM(h.reminder_min),
      started: h.start_date, status: h.deleted ? 'deleted' : h.status, finished_on: h.finished_at ? localDate(utz, h.finished_at) : '',
      woven: view.woven, missed: view.gaps, streak, best_streak: best, minutes_after_reminder: delays.length ? delays[Math.floor((delays.length - 1) / 2)] : '',
      from_reminder: from.reminder, from_app: from.app, from_chat: from.chat, from_unknown: from.unknown,
      pattern: view.rows.map((r) => LETTER[r]).join(''),
    });
  });

  const people: PersonLine[] = users.map((u, i) => {
    const mine = rows.filter((r) => r.person === i + 1);
    return {
      person: i + 1, joined: localDate(tz, u.created_at), language: u.lang, time_zone: u.tz, invited_by: u.invited_by == null ? '' : isAdmin(env, u.invited_by) ? 'you' : num.get(u.invited_by) ?? '',
      blocked: u.blocked ? 'yes' : '', blocked_found: u.blocked && u.blocked_at ? stamp(tz, u.blocked_at) : '',
      // The last message that reached them; next to "blocked", it is the one they saw last before blocking.
      last_message: u.last_msg_kind ?? '', last_message_at: u.last_msg_at ? stamp(tz, u.last_msg_at) : '',
      last_seen: u.last_seen_at ? stamp(tz, u.last_seen_at) : '', days_opened: visits.get(u.id) ?? 0,
      invite_taps: eventCount(u.id, 'invite'), shares: eventCount(u.id, 'share'),
      rugs: habits.filter((h) => h.user_id === u.id && !h.deleted).length, rows_woven: mine.length,
      last_woven: mine.reduce((d, r) => (r.woven_on > d ? r.woven_on : d), ''),
    };
  });
  return { people, rugs, rows };
}

/** A table as CSV, which Excel, Numbers and Google Sheets all open. Cells with commas, quotes or line breaks are quoted. */
export function toCsv(lines: Record<string, Cell>[]): string {
  if (!lines.length) return '';
  const cell = (v: Cell) => { const t = String(v); return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const keys = Object.keys(lines[0]);
  return [keys.join(','), ...lines.map((l) => keys.map((k) => cell(l[k])).join(','))].join('\r\n') + '\r\n';
}

/** Sends the three data files to the owner's own chat with the bot. */
export async function sendDataFiles(env: Env, chatId: number, tz: string, now: number): Promise<void> {
  const { people, rugs, rows } = await adminDetails(env, tz, now);
  const date = localDate(tz, now);
  const api = getApi(env);
  const files: [string, Record<string, Cell>[], string][] = [
    ['people', people as any, `People: ${people.length}. One line each, numbered in the order they joined.`],
    ['rugs', rugs as any, `Rugs: ${rugs.length}. Pattern: W woven, x missed, o today, . to come.`],
    ['rows', rows as any, `Woven rows: ${rows.length}. Times are in each weaver's own time zone.`],
  ];
  for (const [name, lines, caption] of files) {
    await api.sendDocument(chatId, new InputFile(new TextEncoder().encode('\ufeff' + toCsv(lines)), `raj-${name}-${date}.csv`), { caption, disable_notification: true });
  }
}

/** Tell the owner that someone else's rug was just finished: their number, the category and the rows. Never names, ids or habit text. */
export async function tellOwnerRugFinished(env: Env, habit: { user_id: number; kind: string; days: number }, woven: number): Promise<void> {
  if (!env.ADMIN_ID || isAdmin(env, habit.user_id)) return;
  const users = (await env.DB.prepare('SELECT id FROM users ORDER BY created_at, id').all<any>()).results.filter((u) => !isAdmin(env, u.id));
  const person = users.findIndex((u) => u.id === habit.user_id) + 1;
  const finished = (await env.DB.prepare(`SELECT user_id FROM habits WHERE status = 'finished' AND deleted = 0`).all<any>()).results.filter((h) => !isAdmin(env, h.user_id)).length;
  await getApi(env).sendMessage(Number(env.ADMIN_ID.trim()),
    `🎉 A rug was just finished!\nPerson #${person} · ${habit.kind} · ${woven} of ${habit.days} rows woven.\nFinished rugs so far: ${finished}.`);
}
