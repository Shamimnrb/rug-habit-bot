// Every database query lives here. D1 is SQLite run by Cloudflare; we talk to it in SQL.
import { SCENE_COUNT, type Colorway, type Kind, type Lang } from '../shared/types';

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
  invite_code: string | null;
  invited_by: number | null;
  nudged_at?: number | null;
  /** When a send found the bot blocked (null while they're reachable). */
  blocked_at?: number | null;
  /** The last message that reached them: which kind ('welcome', 'reminder', 'last_call', 'nudge', 'finished') and when. */
  last_msg_kind?: string | null;
  last_msg_at?: number | null;
  /** JSON list of the reminder messages still in the chat, newest last. */
  reminder_msg_ids?: string | null;
  lastcall_msg_id?: number | null;
  /** Their Telegram first name, shown only to people weaving in the same workshop. */
  first_name?: string | null;
}

export interface HabitRow {
  id: number;
  /** Which setting the rug is shown in: 0 night, 1 dawn, 2 garden, 3 mountain. */
  scene: number;
  user_id: number;
  step: string;
  days: number;
  start_date: string;
  reminder_min: number;
  colorway: Colorway;
  kind: Kind;
  status: 'weaving' | 'finished' | 'abandoned';
  next_reminder_at: number | null;
  finish_at: number;
  created_at: number;
  finished_at: number | null;
  deleted: number;
  /** Which weekdays it's woven on, as JSON (see shared/rules parseSchedule). Empty = every day. */
  schedule: string;
  finished_msg_id?: number | null;
  /** The group habit this rug is woven in, if any. */
  workshop_id: number | null;
  /** For a late joiner: their local join date (rows dated before it are kilim). */
  joined_on: string | null;
  /** When it gathered cobwebs (see migration 0013). */
  abandoned_at?: number | null;
  /** Set once it was dusted off: misses count again from this row. */
  dusted_row?: number | null;
}

export type NewHabit = Pick<HabitRow, 'user_id' | 'step' | 'days' | 'start_date' | 'reminder_min' | 'colorway' | 'kind' | 'next_reminder_at' | 'finish_at' | 'created_at'> & { schedule?: string; workshop_id?: number | null; joined_on?: string | null };
export type HabitPatch = Partial<Pick<HabitRow, 'step' | 'reminder_min' | 'schedule' | 'next_reminder_at' | 'finish_at'>>;
export type UserPatch = Partial<Pick<User, 'lang' | 'tz' | 'tz_set' | 'last_call' | 'blocked' | 'blocked_at' | 'next_lastcall_at'>>;

export async function upsertUser(db: D1Database, id: number, lang: Lang, now: number): Promise<void> {
  // The 23:00 last call starts off: one message a day unless they turn it on in Settings.
  await db.prepare('INSERT INTO users (id, lang, created_at, last_call) VALUES (?, ?, ?, 0) ON CONFLICT(id) DO NOTHING').bind(id, lang, now).run();
}

export type MessageKind = 'welcome' | 'reminder' | 'last_call' | 'nudge' | 'finished' | 'joined' | 'cobweb';

/** A message of ours reached them: remember which kind and when, so a later block can be read against it. */
export async function noteSent(db: D1Database, id: number, kind: MessageKind, now: number): Promise<void> {
  await db.prepare('UPDATE users SET last_msg_kind = ?, last_msg_at = ? WHERE id = ?').bind(kind, now, id).run();
}

export async function getUser(db: D1Database, id: number): Promise<User | null> {
  return db.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>();
}

const CODE_CHARS = 'abcdefghijkmnpqrstuvwxyz23456789';
/** 8 random letters and digits (no look-alikes), for invite links. */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => CODE_CHARS[b % CODE_CHARS.length]).join('');

/** The weaver's invite code: 8 random letters and digits, made once and then kept. */
export async function inviteCode(db: D1Database, userId: number): Promise<string> {
  const have = await db.prepare('SELECT invite_code FROM users WHERE id = ?').bind(userId).first<{ invite_code: string | null }>();
  if (have?.invite_code) return have.invite_code;
  for (let attempt = 0; ; attempt++) {
    const code = newCode();
    try {
      await db.prepare('UPDATE users SET invite_code = ? WHERE id = ? AND invite_code IS NULL').bind(code, userId).run();
      break;
    } catch (e) {
      if (attempt >= 2) throw e; // the same code twice is very unlikely; try again a couple of times
    }
  }
  return (await db.prepare('SELECT invite_code FROM users WHERE id = ?').bind(userId).first<{ invite_code: string }>())!.invite_code;
}

export async function userByInviteCode(db: D1Database, code: string): Promise<User | null> {
  return db.prepare('SELECT * FROM users WHERE invite_code = ?').bind(code).first<User>();
}

export async function setInvitedBy(db: D1Database, userId: number, inviterId: number): Promise<void> {
  await db.prepare('UPDATE users SET invited_by = ? WHERE id = ? AND invited_by IS NULL').bind(inviterId, userId).run();
}

export async function invitedCount(db: D1Database, inviterId: number): Promise<number> {
  return (await db.prepare('SELECT count(*) AS n FROM users WHERE invited_by = ?').bind(inviterId).first<{ n: number }>())!.n;
}

export async function updateUser(db: D1Database, id: number, patch: UserPatch): Promise<void> {
  const keys = Object.keys(patch) as (keyof UserPatch)[];
  if (!keys.length) return;
  const sql = `UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`;
  await db.prepare(sql).bind(...keys.map((k) => patch[k] ?? null), id).run();
}

/** The setting the weaver's current rugs use least (lowest first on a tie), so rugs side by side look different. */
async function leastUsedScene(db: D1Database, userId: number): Promise<number> {
  const r = await db
    .prepare(`SELECT scene, COUNT(*) AS n FROM habits WHERE user_id = ? AND deleted = 0 AND status = 'weaving' GROUP BY scene`)
    .bind(userId)
    .all<{ scene: number; n: number }>();
  const used = new Map(r.results.map((x) => [x.scene, x.n]));
  let best = 0;
  for (let s = 1; s < SCENE_COUNT; s++) if ((used.get(s) ?? 0) < (used.get(best) ?? 0)) best = s;
  return best;
}

export async function insertHabit(db: D1Database, h: NewHabit): Promise<number> {
  const scene = await leastUsedScene(db, h.user_id);
  const r = await db
    .prepare(`INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, next_reminder_at, finish_at, created_at, scene, schedule, workshop_id, joined_on)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`)
    .bind(h.user_id, h.step, h.days, h.start_date, h.reminder_min, h.colorway, h.kind, h.next_reminder_at, h.finish_at, h.created_at, scene, h.schedule ?? '', h.workshop_id ?? null, h.joined_on ?? null)
    .first<{ id: number }>();
  // Someone with a rug is never invited to start one.
  await db.prepare('UPDATE users SET nudged_at = COALESCE(nudged_at, 0) WHERE id = ?').bind(h.user_id).run();
  return r!.id;
}

export async function updateHabit(db: D1Database, id: number, patch: HabitPatch): Promise<void> {
  const keys = Object.keys(patch) as (keyof HabitPatch)[];
  if (!keys.length) return;
  await db.prepare(`UPDATE habits SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => patch[k] ?? null), id).run();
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
export type CheckinSource = 'reminder' | 'app' | 'chat';

export async function addCheckin(db: D1Database, habitId: number, day: number, at: number, source: CheckinSource = 'app'): Promise<boolean> {
  const r = await db.prepare('INSERT OR IGNORE INTO checkins (habit_id, day, at, source) VALUES (?, ?, ?, ?)').bind(habitId, day, at, source).run();
  return r.meta.changes > 0;
}

/** Returns the chat picture sent for that row, if there was one, so it can be taken away too. */
export async function removeCheckin(db: D1Database, habitId: number, day: number): Promise<number | null> {
  const r = await db.prepare('DELETE FROM checkins WHERE habit_id = ? AND day = ? RETURNING msg_id').bind(habitId, day).first<{ msg_id: number | null }>();
  return r?.msg_id ?? null;
}

export async function setCheckinPicture(db: D1Database, habitId: number, day: number, msgId: number): Promise<void> {
  await db.prepare('UPDATE checkins SET msg_id = ? WHERE habit_id = ? AND day = ?').bind(msgId, habitId, day).run();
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

/** The weaver left it: cobwebs. Only from the loom; returns false if it wasn't weaving. */
export async function abandonHabit(db: D1Database, id: number, at: number): Promise<boolean> {
  const r = await db.prepare(`UPDATE habits SET status = 'abandoned', abandoned_at = ?, next_reminder_at = NULL WHERE id = ? AND status = 'weaving'`).bind(at, id).run();
  return r.meta.changes > 0;
}

/** Dusted off, once: back on the loom, with misses counted again from `fromRow`. */
export async function dustHabit(db: D1Database, id: number, fromRow: number, at: number): Promise<boolean> {
  const r = await db.prepare(`UPDATE habits SET status = 'weaving', dusted_row = ?, abandoned_at = NULL WHERE id = ? AND status = 'abandoned' AND dusted_row IS NULL`).bind(fromRow, id).run();
  void at;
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

/** People who joined at least `joinedBefore` ago, never made a rug (deleted ones count), and were never invited. Oldest first. */
export async function dueNudges(db: D1Database, joinedBefore: number, limit = 50): Promise<User[]> {
  const r = await db
    .prepare(`SELECT * FROM users u WHERE nudged_at IS NULL AND created_at <= ? AND NOT EXISTS (SELECT 1 FROM habits h WHERE h.user_id = u.id) ORDER BY created_at LIMIT ?`)
    .bind(joinedBefore, limit)
    .all<User>();
  return r.results;
}

export async function markNudged(db: D1Database, id: number, now: number): Promise<void> {
  await db.prepare('UPDATE users SET nudged_at = ? WHERE id = ?').bind(now, id).run();
}

/** Remember (or forget, with null) the last-call message now in someone's chat. */
export async function setLastCallMsg(db: D1Database, id: number, msgId: number | null): Promise<void> {
  await db.prepare('UPDATE users SET lastcall_msg_id = ? WHERE id = ?').bind(msgId, id).run();
}

export const reminderMsgIds = (u: Pick<User, 'reminder_msg_ids'>): number[] => {
  try { const v = JSON.parse(u.reminder_msg_ids ?? '[]'); return Array.isArray(v) ? v.filter((x) => Number.isInteger(x)) : []; } catch { return []; }
};

/** Add a reminder to the ones still in someone's chat (only the newest 5 are kept: older ones Telegram won't delete anyway). */
export async function addReminderMsg(db: D1Database, id: number, msgId: number): Promise<void> {
  const u = await db.prepare('SELECT reminder_msg_ids FROM users WHERE id = ?').bind(id).first<Pick<User, 'reminder_msg_ids'>>();
  const list = [...(u ? reminderMsgIds(u) : []), msgId].slice(-5);
  await db.prepare('UPDATE users SET reminder_msg_ids = ? WHERE id = ?').bind(JSON.stringify(list), id).run();
}

export async function clearReminderMsgs(db: D1Database, id: number): Promise<void> {
  await db.prepare('UPDATE users SET reminder_msg_ids = NULL WHERE id = ?').bind(id).run();
}

export async function setFinishedMsg(db: D1Database, habitId: number, msgId: number): Promise<void> {
  await db.prepare('UPDATE habits SET finished_msg_id = ? WHERE id = ?').bind(msgId, habitId).run();
}

/** Hands out a finished rug's message id once: whoever takes it is the only one who may change that message. */
export async function takeFinishedMsg(db: D1Database, habitId: number): Promise<number | null> {
  const row = await db.prepare('SELECT finished_msg_id f FROM habits WHERE id = ?').bind(habitId).first<{ f: number | null }>();
  if (!row?.f) return null;
  const r = await db.prepare('UPDATE habits SET finished_msg_id = NULL WHERE id = ? AND finished_msg_id = ?').bind(habitId, row.f).run();
  return r.meta.changes > 0 ? row.f : null;
}

export async function dueLastCalls(db: D1Database, now: number, limit = 200): Promise<User[]> {
  const r = await db
    .prepare(`SELECT * FROM users WHERE blocked = 0 AND last_call = 1 AND next_lastcall_at <= ? ORDER BY next_lastcall_at LIMIT ?`)
    .bind(now, limit)
    .all<User>();
  return r.results;
}

/** The app was opened: remember when, and that this day was one of the days it was used. */
export async function touchUser(db: D1Database, userId: number, at: number, date: string): Promise<void> {
  await db.batch([
    db.prepare('UPDATE users SET last_seen_at = ? WHERE id = ?').bind(at, userId),
    db.prepare('INSERT OR IGNORE INTO visits (user_id, date) VALUES (?, ?)').bind(userId, date),
  ]);
}

export type EventKind = 'share' | 'invite';
export async function addEvent(db: D1Database, userId: number, kind: EventKind, at: number): Promise<void> {
  await db.prepare('INSERT INTO events (user_id, kind, at) VALUES (?, ?, ?)').bind(userId, kind, at).run();
}

export async function getSetting(db: D1Database, key: string): Promise<string | null> {
  return (await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>())?.value ?? null;
}

export async function setSetting(db: D1Database, key: string, value: string | null): Promise<void> {
  if (value === null) await db.prepare('DELETE FROM settings WHERE key = ?').bind(key).run();
  else await db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, value).run();
}

export interface Workshop { id: number; code: string; created_by: number; created_at: number }

/** Makes a workshop around a rug: the rug becomes its first member. */
export async function createWorkshop(db: D1Database, createdBy: number, habitId: number, now: number): Promise<{ id: number; code: string }> {
  for (let attempt = 0; ; attempt++) {
    const code = newCode();
    try {
      const r = await db.prepare('INSERT INTO workshops (code, created_by, created_at) VALUES (?, ?, ?) RETURNING id').bind(code, createdBy, now).first<{ id: number }>();
      await db.prepare('UPDATE habits SET workshop_id = ? WHERE id = ?').bind(r!.id, habitId).run();
      return { id: r!.id, code };
    } catch (e) {
      if (attempt >= 2) throw e; // a repeated code is very unlikely; try again a couple of times
    }
  }
}

export async function workshopByCode(db: D1Database, code: string): Promise<Workshop | null> {
  return db.prepare('SELECT * FROM workshops WHERE code = ?').bind(code).first<Workshop>();
}

export async function workshopOf(db: D1Database, workshopId: number): Promise<Workshop | null> {
  return db.prepare('SELECT * FROM workshops WHERE id = ?').bind(workshopId).first<Workshop>();
}

export type Member = HabitRow & { tz: string; first_name: string | null; blocked: number; lang: Lang };

/** The live rugs woven in a workshop, oldest first, with what is needed to show each weaver's day. */
export async function workshopMembers(db: D1Database, workshopId: number): Promise<Member[]> {
  const r = await db
    .prepare(`SELECT h.*, u.tz, u.first_name, u.blocked, u.lang FROM habits h JOIN users u ON u.id = h.user_id
              WHERE h.workshop_id = ? AND h.deleted = 0 AND h.status != 'abandoned' ORDER BY h.id`)
    .bind(workshopId)
    .all<Member>();
  return r.results;
}

/** The rug stays as it is, kilim and all; it just stops being part of the group. */
export async function leaveWorkshop(db: D1Database, habitId: number): Promise<void> {
  await db.prepare('UPDATE habits SET workshop_id = NULL WHERE id = ?').bind(habitId).run();
}

export async function setFirstName(db: D1Database, userId: number, name: string): Promise<void> {
  const clean = Array.from(name.trim()).slice(0, 32).join('');
  if (!clean) return;
  await db.prepare('UPDATE users SET first_name = ? WHERE id = ?').bind(clean, userId).run();
}
