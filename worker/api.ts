// The API: the addresses the in-app screen calls to read and change your rugs.
import { changeWeekdays, DAILY, isEvery, isWeekdayMask, parseSchedule } from '../shared/rules';
import { addDays, localDate, isValidTimeZone } from '../shared/time';
import { KINDS, type Kind, type Lang } from '../shared/types';
import { designOf, isDesign } from '../shared/designs';
import { validateInitData } from './auth';
import * as db from './db';
import { adminStats, isAdmin, sendDataFiles } from './admin';
import { isShareCard, prepareRugShare } from './share';
import { getApi } from './telegram';
import type { Env } from './env';
import { habitFinishAt, nextReminderAt, rescheduleUser } from './schedule';
import { toHabitView, toUserView, type HabitView } from './views';

export const MAX_STEP_CHARS = 80;
const json = (data: unknown, status = 200) => Response.json(data, { status });
const error = (status: number, code: string) => json({ error: code }, status);

export function langFromCode(code?: string): Lang {
  return code?.toLowerCase().startsWith('fa') ? 'fa' : 'en';
}

async function userView(env: Env, user: db.User) {
  return { ...toUserView(user), invite: await db.inviteCode(env.DB, user.id), invited: await db.invitedCount(env.DB, user.id), admin: isAdmin(env, user.id) };
}

export async function habitView(env: Env, habitId: number, tz: string, now: number): Promise<HabitView | null> {
  const row = await db.getHabit(env.DB, habitId);
  if (!row) return null;
  const checkins = (await db.getCheckins(env.DB, [row.id])).get(row.id)!;
  return toHabitView(row, checkins, tz, now);
}

/** Hooks the bot and the clock attach to check-ins made in the app (set by later modules). */
export const checkinHooks: { onWoven: ((env: Env, userId: number, habit: HabitView, day: number, now: number) => Promise<void>)[] } = { onWoven: [] };

/** Shared by the app and the chat: weave (or undo) a day if its loom is still open. */
export async function setCheckin(env: Env, userId: number, habitId: number, day: number, woven: boolean, now: number, source: db.CheckinSource = 'app'):
  Promise<{ ok: true; habit: HabitView; newlyWoven: boolean; pictureMsgId?: number | null } | { ok: false; status: number; code: string }> {
  const user = await db.getUser(env.DB, userId);
  const row = await db.getHabit(env.DB, habitId);
  if (!user || !row || row.user_id !== userId) return { ok: false, status: 404, code: 'not_found' };
  const before = toHabitView(row, (await db.getCheckins(env.DB, [habitId])).get(habitId)!, user.tz, now);
  if (!Number.isInteger(day) || !before.checkable.includes(day)) return { ok: false, status: 409, code: 'day_closed' };
  let newlyWoven = false;
  let pictureMsgId: number | null = null;
  if (woven) newlyWoven = await db.addCheckin(env.DB, habitId, day, now, source);
  else pictureMsgId = await db.removeCheckin(env.DB, habitId, day);
  return { ok: true, habit: (await habitView(env, habitId, user.tz, now))!, newlyWoven, pictureMsgId };
}

/** Every row is woven or missed: nothing open today and nothing still to come. */
export function isComplete(h: HabitView): boolean {
  return h.status === 'weaving' && !h.rows.some((r) => r === 'open' || r === 'future');
}

type Parsed<T> = { ok: true; v: T } | { ok: false; code: string };

function parseStep(v: unknown): Parsed<string> {
  const step = typeof v === 'string' ? v.trim() : '';
  if (!step) return { ok: false, code: 'step_required' };
  if (Array.from(step).length > MAX_STEP_CHARS) return { ok: false, code: 'step_too_long' };
  return { ok: true, v: step };
}

function parseReminder(v: unknown): Parsed<number> {
  const m = typeof v === 'string' ? /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v) : null;
  return m ? { ok: true, v: Number(m[1]) * 60 + Number(m[2]) } : { ok: false, code: 'reminder_invalid' };
}

/** A new design files the rug under its category; a classic colourway keeps the kind the app sent. */
function kindFor(design: string, sent: Kind): Kind {
  const c = designOf(design).category;
  return c === 'classic' ? sent : c;
}

function parseNewHabit(b: any): Parsed<{ step: string; days: number; reminderMin: number; colorway: any; kind: any; weekdays: number; every: number }> {
  const step = parseStep(b?.step);
  if (!step.ok) return step;
  if (!Number.isInteger(b.days) || b.days < 7 || b.days > 90) return { ok: false, code: 'days_out_of_range' };
  const reminder = parseReminder(b.reminder);
  if (!reminder.ok) return reminder;
  if (!isDesign(b.colorway)) return { ok: false, code: 'colorway_invalid' };
  if (!KINDS.includes(b.kind)) return { ok: false, code: 'kind_invalid' };
  const weekdays = b.weekdays === undefined ? DAILY : b.weekdays;
  if (!isWeekdayMask(weekdays)) return { ok: false, code: 'weekdays_invalid' };
  const every = b.every === undefined ? 1 : b.every;
  if (!isEvery(every)) return { ok: false, code: 'every_invalid' };
  return { ok: true, v: { step: step.v, days: b.days, reminderMin: reminder.v, colorway: b.colorway, kind: kindFor(b.colorway, b.kind), weekdays, every } };
}

export async function handleApi(request: Request, env: Env, ctx: ExecutionContext, now = Date.now()): Promise<Response> {
  const who = await validateInitData(request.headers.get('X-Telegram-Init-Data') ?? '', env.BOT_TOKEN, now);
  if (!who) return error(401, 'unauthorized');
  await db.upsertUser(env.DB, who.userId, langFromCode(who.languageCode), now);
  const user = (await db.getUser(env.DB, who.userId))!;
  await db.touchUser(env.DB, user.id, now, localDate(user.tz, now));
  const url = new URL(request.url);
  const parts = url.pathname.split('/').filter(Boolean).slice(1); // drop "api"
  const method = request.method;
  // A share card arrives as a picture; everything else as JSON.
  const type = request.headers.get('content-type') ?? '';
  const isPicture = type.startsWith('image/png') || type.startsWith('image/jpeg');
  const picture = isPicture && method === 'POST' ? new Uint8Array(await request.arrayBuffer()) : null;
  const body = !isPicture && (method === 'POST' || method === 'PATCH') ? ((await request.json().catch(() => null)) as any) : null;

  // Small moments the app reports for the owner's dashboard: "tapped Invite a friend" and "tapped Send my rug".
  if (parts[0] === 'events' && parts.length === 1 && method === 'POST') {
    if (body?.kind !== 'invite' && body?.kind !== 'share') return error(400, 'kind_invalid');
    await db.addEvent(env.DB, user.id, body.kind, now);
    return new Response(null, { status: 204 });
  }

  if (parts[0] === 'me' && parts.length === 1) {
    if (method === 'GET') {
      const rows = await db.listHabits(env.DB, user.id);
      const checkins = await db.getCheckins(env.DB, rows.map((r) => r.id));
      return json({ user: await userView(env, user), habits: rows.map((r) => toHabitView(r, checkins.get(r.id)!, user.tz, now)) });
    }
    if (method === 'PATCH') {
      const patch: db.UserPatch = {};
      if (body?.lang !== undefined) { if (body.lang !== 'en' && body.lang !== 'fa') return error(400, 'lang_invalid'); patch.lang = body.lang; }
      if (body?.tz !== undefined) { if (typeof body.tz !== 'string' || !isValidTimeZone(body.tz)) return error(400, 'tz_invalid'); patch.tz = body.tz; patch.tz_set = 1; }
      if (body?.lastCall !== undefined) { if (typeof body.lastCall !== 'boolean') return error(400, 'last_call_invalid'); patch.last_call = body.lastCall ? 1 : 0; }
      await db.updateUser(env.DB, user.id, patch);
      if (patch.tz !== undefined || patch.last_call !== undefined) await rescheduleUser(env.DB, user.id, now);
      return json(await userView(env, (await db.getUser(env.DB, user.id))!));
    }
  }

  if (parts[0] === 'admin' && parts.length === 1 && method === 'GET') {
    if (!isAdmin(env, user.id)) return error(403, 'forbidden');
    return json(await adminStats(env, user.tz, now));
  }
  // The owner's data files, sent by the bot to the owner's own chat.
  if (parts[0] === 'admin' && parts[1] === 'export' && parts.length === 2 && method === 'POST') {
    if (!isAdmin(env, user.id)) return error(403, 'forbidden');
    await sendDataFiles(env, user.id, user.tz, now);
    return new Response(null, { status: 204 });
  }

  if (parts[0] === 'habits') {
    if (parts.length === 1 && method === 'POST') {
      const p = parseNewHabit(body);
      if (!p.ok) return error(400, p.code);
      const start = localDate(user.tz, now);
      const schedule = p.v.weekdays === DAILY && p.v.every === 1 ? ''
        : JSON.stringify([p.v.every > 1 ? { from: start, mask: p.v.weekdays, every: p.v.every } : { from: start, mask: p.v.weekdays }]);
      const id = await db.insertHabit(env.DB, {
        user_id: user.id, step: p.v.step, days: p.v.days, start_date: start, reminder_min: p.v.reminderMin,
        colorway: p.v.colorway, kind: p.v.kind, created_at: now, schedule,
        next_reminder_at: nextReminderAt(user.tz, p.v.reminderMin, now),
        finish_at: habitFinishAt({ id: 0, days: p.v.days, start_date: start, schedule }, user.tz),
      });
      return json(await habitView(env, id, user.tz, now), 201);
    }
    const id = Number(parts[1]);
    const row = Number.isInteger(id) ? await db.getHabit(env.DB, id) : null;
    if (!row || row.user_id !== user.id) return error(404, 'not_found');
    if (parts.length === 2 && method === 'PATCH') {
      // Edit: the name any time; the reminder and the weekdays only while the rug is on the loom.
      const patch: db.HabitPatch = {};
      if (body?.step !== undefined) { const s = parseStep(body.step); if (!s.ok) return error(400, s.code); patch.step = s.v; }
      if (body?.reminder !== undefined) { const r = parseReminder(body.reminder); if (!r.ok) return error(400, r.code); patch.reminder_min = r.v; }
      if (body?.weekdays !== undefined || body?.every !== undefined) {
        const weekdays = body.weekdays ?? DAILY, every = body.every ?? 1;
        if (!isWeekdayMask(weekdays)) return error(400, 'weekdays_invalid');
        if (!isEvery(every)) return error(400, 'every_invalid');
        // New days start today, unless today's row is already woven: then tomorrow, so that row keeps its place.
        // Rows before today never move either way.
        const before = (await habitView(env, id, user.tz, now))!;
        const wovenToday = before.todayRow > 0 && before.rows[before.todayRow - 1] === 'done';
        const today = localDate(user.tz, now);
        patch.schedule = JSON.stringify(changeWeekdays(parseSchedule(row.schedule), row.start_date, wovenToday ? addDays(today, 1) : today, weekdays, every));
      }
      if (row.status !== 'weaving' && (patch.reminder_min !== undefined || patch.schedule !== undefined)) return error(409, 'finished');
      if (patch.schedule !== undefined) patch.finish_at = habitFinishAt({ ...row, schedule: patch.schedule }, user.tz);
      if (patch.reminder_min !== undefined && !user.blocked) patch.next_reminder_at = nextReminderAt(user.tz, patch.reminder_min, now);
      await db.updateHabit(env.DB, id, patch);
      return json(await habitView(env, id, user.tz, now));
    }
    if (parts.length === 2 && method === 'DELETE') {
      await db.softDeleteHabit(env.DB, id);
      return new Response(null, { status: 204 });
    }
    if (parts[2] === 'checkins' && parts.length === 3 && method === 'POST') {
      const r = await setCheckin(env, user.id, id, Number(body?.day), true, now, body?.source === 'reminder' ? 'reminder' : 'app');
      if (!r.ok) return error(r.status, r.code);
      let habit = r.habit;
      // The last row finishes the rug before we answer, so the app opens the gallery straight away.
      // (The chat messages about it are sent by the hooks below.)
      if (r.newlyWoven && isComplete(habit) && (await db.finishHabit(env.DB, id, now))) habit = (await habitView(env, id, user.tz, now))!;
      if (r.newlyWoven) for (const hook of checkinHooks.onWoven) ctx.waitUntil(hook(env, user.id, habit, Number(body?.day), now).catch((e) => console.error('after-weave failed', e)));
      return json({ habit, newlyWoven: r.newlyWoven });
    }
    if (parts[2] === 'share' && parts.length === 3 && method === 'POST') {
      const view = (await habitView(env, id, user.tz, now))!;
      if (view.woven < 1) return error(409, 'nothing_woven');
      if (picture) {
        if (!isShareCard(picture)) return error(400, 'image_invalid');
        if (view.status !== 'finished') return error(409, 'not_finished');
      }
      const shareId = await prepareRugShare(env, user.id, view, user.lang, picture ?? undefined);
      return json({ id: shareId });
    }
    if (parts[2] === 'checkins' && parts.length === 4 && method === 'DELETE') {
      const r = await setCheckin(env, user.id, id, Number(parts[3]), false, now);
      if (!r.ok) return error(r.status, r.code);
      // The row is gone, so its picture in the chat goes too (Telegram may refuse after 48 hours; that's fine).
      if (r.pictureMsgId) ctx.waitUntil(getApi(env).deleteMessage(user.id, r.pictureMsgId).then(() => {}, () => {}));
      return json(r.habit);
    }
  }
  return error(404, 'not_found');
}
