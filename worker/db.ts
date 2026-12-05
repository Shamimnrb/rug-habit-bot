// Every database query lives here. D1 is SQLite run by Cloudflare; we talk to it in SQL.
import type { Colorway, Kind, Lang } from '../shared/types';

export interface User {
  id: number;
  lang: Lang;
  tz: string;
  tz_set: number;
  last_call: number;
  blocked: number;
  next_lastcall_at: number | null;
  stars: number;
  created_at: number;
}

export interface HabitRow {
  id: number;
  user_id: number;
  step: string;
  days: number;
  start_date: string;
  reminder_min: number;
  colorway: Colorway;
  kind: Kind;
  status: 'weaving' | 'finished';
  next_reminder_at: number | null;
  finish_at: number;
  created_at: number;
  finished_at: number | null;
  deleted: number;
}

export type NewHabit = Pick<HabitRow, 'user_id' | 'step' | 'days' | 'start_date' | 'reminder_min' | 'colorway' | 'kind' | 'next_reminder_at' | 'finish_at' | 'created_at'>;
export type UserPatch = Partial<Pick<User, 'lang' | 'tz' | 'tz_set' | 'last_call' | 'blocked' | 'next_lastcall_at'>>;

export async function upsertUser(db: D1Database, id: number, lang: Lang, now: number): Promise<void> {
  await db.prepare('INSERT INTO users (id, lang, created_at) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING').bind(id, lang, now).run();
}

export async function getUser(db: D1Database, id: number): Promise<User | null> {
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>();
}

export async function updateUser(db: D1Database, id: number, patch: UserPatch): Promise<void> {
  const keys = Object.keys(patch) as (keyof UserPatch)[];
  if (!keys.length) return;
  const sql = `UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
  await db.prepare(sql).bind(...keys.map((k) => patch[k] ?? null), id).run();
}

export async function insertHabit(db: D1Database, h: NewHabit): Promise<number> {
  const r = await db
    .prepare(`INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, next_reminder_at, finish_at, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(h.user_id, h.step, h.days, h.start_date, h.reminder_min, h.colorway, h.kind, h.next_reminder_at, h.finish_at, h.created_at)
    .first<{ id: number }>();
  return r!.id;
}

export async function getHabit(db: D1Database, id: number): Promise<HabitRow | null> {
  return db.prepare('SELECT * FROM habits WHERE id = ? AND deleted = 0').bind(id).first<HabitRow>();
}

export async function listHabits(db: D1Database, userId: number): Promise<HabitRow[]> {
  const r = await db
    .prepare(`SELECT * FROM habits WHERE user_id = ? AND deleted = 0
              ORDER BY status = 'finished', finished_at DESC, id`)
    .bind(userId)
    .all<HabitRow>();
  return r.results;
}

export async function getCheckins(db: D1Database, habitIds: number[]): Promise<Map<number, Set<number>>> {
  const map = new Map<number, Set<number>>(habitIds.map((id) => [id, new Set<number>()]));
  if (!habitIds.length) return map;
  const r = await db
    .prepare(`SELECT habit_id, day FROM checkins WHERE habit_id IN (${habitIds.map(() => '?').join(',')})`)
    .bind(...habitIds)
    .all<{ habit_id: number; day: number }>();
  for (const row of r.results) map.get(row.habit_id)!.add(row.day);
  return map;
}

/** Returns false when that day was already checked in. */
export async function addCheckin(db: D1Database, habitId: number, day: number, at: number): Promise<boolean> {
  const r = await db.prepare('INSERT OR IGNORE INTO checkins (habit_id, day, at) VALUES (?, ?, ?)').bind(habitId, day, at).run();
  return r.meta.changes > 0;
}

export async function removeCheckin(db: D1Database, habitId: number, day: number): Promise<void> {
  await db.prepare('DELETE FROM checkins WHERE habit_id = ? AND day = ?').bind(habitId, day).run();
}

export async function setHabitSchedule(db: D1Database, id: number, nextReminderAt: number | null, finishAt: number): Promise<void> {
  await db.prepare('UPDATE habits SET next_reminder_at = ?, finish_at = ? WHERE id = ?').bind(nextReminderAt, finishAt, id).run();
}

/** Marks a habit finished. Returns false if it already was (so the finishing message is sent once). */
export async function finishHabit(db: D1Database, id: number, at: number): Promise<boolean> {
  const r = await db
    .prepare(`UPDATE habits SET status = 'finished', finished_at = ?, next_reminder_at = NULL WHERE id = ? AND status = 'weaving'`)
    .bind(at, id)
    .run();
  return r.meta.changes > 0;
}

export async function softDeleteHabit(db: D1Database, id: number): Promise<void> {
  await db.prepare('UPDATE habits SET deleted = 1, next_reminder_at = NULL WHERE id = ?').bind(id).run();
}

export async function dueReminders(db: D1Database, now: number, limit = 200): Promise<HabitRow[]> {
  const r = await db
    .prepare(`SELECT * FROM habits WHERE status = 'weaving' AND deleted = 0 AND next_reminder_at <= ? ORDER BY next_reminder_at LIMIT ?`)
    .bind(now, limit)
    .all<HabitRow>();
  return r.results;
}

export async function dueFinishes(db: D1Database, now: number, limit = 200): Promise<HabitRow[]> {
  const r = await db
    .prepare(`SELECT * FROM habits WHERE status = 'weaving' AND deleted = 0 AND finish_at <= ? ORDER BY finish_at LIMIT ?`)
    .bind(now, limit)
    .all<HabitRow>();
  return r.results;
}

export async function dueLastCalls(db: D1Database, now: number, limit = 200): Promise<User[]> {
  const r = await db
    .prepare(`SELECT * FROM users WHERE blocked = 0 AND last_call = 1 AND next_lastcall_at <= ? ORDER BY next_lastcall_at LIMIT ?`)
    .bind(now, limit)
    .all<User>();
  return r.results;
}
