// The API: the addresses the in-app screen calls to read and change your rugs.
import { changeWeekdays, currentEvery, currentWeekdays, DAILY, firstOwnRow, isEvery, isWeekdayMask, parseSchedule, rowStatuses } from '../shared/rules';
import { addDays, localDate, isValidTimeZone } from '../shared/time';
import { KINDS, type Kind, type Lang } from '../shared/types';
import { designOf, isDesign } from '../shared/designs';
import { validateInitData } from './auth';
import * as db from './db';
import { adminStats, isAdmin, sendDataFiles } from './admin';
import { isShareCard, prepareRugShare } from './share';
import { getApi } from './telegram';
import type { Env } from './env';
import { habitFinishAt, nextReminderAt, rescheduleHabit, rescheduleUser } from './schedule';
import { toHabitView, toUserView, type HabitView } from './views';
import type { JoinInfo, MemberView } from '../shared/views';
import { sendFeedback } from './feedback';
import { cobwebIfLeft, liveRows, verdict } from './cobweb';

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
  return withWorkshop(env, toHabitView(row, checkins, tz, now), row, now);
}

const wovenToday = (v: HabitView) => v.todayRow > 0 && v.rows[v.todayRow - 1] === 'done';

/** A group rug's view also shows everyone weaving it: their first name and rows, each for their own today, the weaver first. */
export async function withWorkshop(env: Env, view: HabitView, row: db.HabitRow, now: number): Promise<HabitView> {
  if (!row.workshop_id) return view;
  const ws = await db.workshopOf(env.DB, row.workshop_id);
  if (!ws) return view;
  const members = await db.workshopMembers(env.DB, ws.id);
  const checkins = await db.getCheckins(env.DB, members.map((m) => m.id));
  const views: MemberView[] = members.map((m) => {
    const v = m.id === row.id ? view : toHabitView(m, checkins.get(m.id)!, m.tz, now);
    return { name: m.first_name ?? '🧶', mine: m.id === row.id, days: v.days, rows: v.rows, colorway: v.colorway, wovenToday: wovenToday(v), finished: v.status === 'finished' };
  });
  views.sort((a, b) => Number(b.mine) - Number(a.mine));
  return { ...view, workshop: { code: ws.code, members: views, wove: views.filter((m) => m.wovenToday).length } };
}

/** Rows a group habit needs left (counting today) for someone to still join it. */
const JOIN_MIN_ROWS = 3;

/** What joining a group habit would mean for this person, worked out in their own time zone. Null for an unknown code. */
export async function joinInfo(env: Env, code: string, user: db.User, now: number): Promise<(JoinInfo & { workshopId: number; base?: db.Member }) | null> {
  const ws = await db.workshopByCode(env.DB, code);
  if (!ws) return null;
  const members = await db.workshopMembers(env.DB, ws.id);
  const inviter = (await db.getUser(env.DB, ws.created_by))?.first_name ?? '🧶';
  const base = members[0];
  if (!base) return { workshopId: ws.id, step: '', days: 0, weekdays: DAILY, every: 1, startDate: '', joinRow: 1, members: 0, inviter, canJoin: false, closed: 'empty' };
  const schedule = parseSchedule(base.schedule);
  const today = localDate(user.tz, now);
  const rows = rowStatuses({ id: 0, days: base.days, startDate: base.start_date, checkins: new Set(), schedule, joinedOn: today > base.start_date ? today : undefined }, user.tz, now);
  const left = rows.filter((r) => r === 'open' || r === 'future').length;
  const mine = members.find((m) => m.user_id === user.id)?.id;
  return {
    workshopId: ws.id, base, step: base.step, days: base.days, weekdays: currentWeekdays(schedule), every: currentEvery(schedule), startDate: base.start_date,
    joinRow: firstOwnRow(rows), members: members.length, inviter, canJoin: left >= JOIN_MIN_ROWS && !mine,
    ...(left < JOIN_MIN_ROWS ? { closed: 'nearly_done' as const } : {}), ...(mine ? { mine } : {}),
  };
}

/** Hooks the bot attaches to someone joining a group habit (tell the others). */
export const workshopHooks: { onJoined: ((env: Env, workshopId: number, habitId: number, now: number) => Promise<void>)[] } = { onJoined: [] };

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
  let user = (await db.getUser(env.DB, who.userId))!;
  if (who.firstName && who.firstName.trim() && who.firstName.trim().slice(0, 32) !== user.first_name) {
    await db.setFirstName(env.DB, user.id, who.firstName);
    user = (await db.getUser(env.DB, user.id))!;
  }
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

  // A message to the maker, delivered by the bot to the owner's chat (see feedback.ts).
  if (parts[0] === 'feedback' && parts.length === 1 && method === 'POST') {
    const r = await sendFeedback(env, user, body?.text, now);
    return r.ok ? new Response(null, { status: 204 }) : error(r.status, r.code);
  }

  if (parts[0] === 'me' && parts.length === 1) {
    if (method === 'GET') {
      // A rug left on the loom shows its cobwebs as soon as the app opens (the message, if any, comes at reminder time).
      for (const r of await db.listHabits(env.DB, user.id)) await cobwebIfLeft(env.DB, r, user.tz, now);
      const rows = await db.listHabits(env.DB, user.id);
      const checkins = await db.getCheckins(env.DB, rows.map((r) => r.id));
      const habits = await Promise.all(rows.map((r) => withWorkshop(env, toHabitView(r, checkins.get(r.id)!, user.tz, now), r, now)));
      return json({ user: await userView(env, user), habits });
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

  if (parts[0] === 'workshops' && parts.length >= 2) {
    const info = await joinInfo(env, parts[1], user, now);
    if (!info) return error(404, 'not_found');
    const { workshopId, base, ...shown } = info;
    if (parts.length === 2 && method === 'GET') return json(shown);
    if (parts.length === 3 && parts[2] === 'join' && method === 'POST') {
      if (info.mine) return json({ error: 'already_member', habit: info.mine }, 409);
      if (!info.canJoin || !base) return error(409, 'closed');
      const reminder = parseReminder(body?.reminder);
      if (!reminder.ok) return error(400, reminder.code);
      if (!isDesign(body?.colorway)) return error(400, 'colorway_invalid');
      const today = localDate(user.tz, now);
      const id = await db.insertHabit(env.DB, {
        user_id: user.id, step: base.step, days: base.days, start_date: base.start_date, reminder_min: reminder.v,
        colorway: body.colorway, kind: base.kind, created_at: now, schedule: base.schedule,
        next_reminder_at: nextReminderAt(user.tz, reminder.v, now),
        finish_at: habitFinishAt({ id: 0, days: base.days, start_date: base.start_date, schedule: base.schedule }, user.tz),
        workshop_id: workshopId, joined_on: today > base.start_date ? today : null,
      });
      const ws = await db.workshopOf(env.DB, workshopId);
      if (ws) await db.setInvitedBy(env.DB, user.id, ws.created_by);
      for (const hook of workshopHooks.onJoined) ctx.waitUntil(hook(env, workshopId, id, now).catch((e) => console.error('joined hook failed', e)));
      return json(await habitView(env, id, user.tz, now), 201);
    }
    return error(404, 'not_found');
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
    if (parts[2] === 'workshop' && parts.length === 3 && method === 'POST') {
      if (row.status !== 'weaving') return error(409, 'finished');
      if (row.workshop_id) return error(409, 'already_shared');
      const ws = await db.createWorkshop(env.DB, user.id, id, now);
      return json({ code: ws.code }, 201);
    }
    if (parts[2] === 'leave' && parts.length === 3 && method === 'POST') {
      await db.leaveWorkshop(env.DB, id);
      return json(await habitView(env, id, user.tz, now));
    }
    if (parts.length === 2 && method === 'PATCH') {
      // Once a second weaver has joined, what the group shares (name, length, weaving days) stays as it is.
      const sharedChange = body?.step !== undefined || body?.weekdays !== undefined || body?.every !== undefined;
      if (sharedChange && row.workshop_id && (await db.workshopMembers(env.DB, row.workshop_id)).length >= 2) return error(409, 'shared_locked');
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
      // Under 80% the last row doesn't make a rug: it gathers cobwebs instead (the message comes from the hook).
      if (r.newlyWoven && isComplete(habit)) {
        const done = verdict(habit.rows) === 'finished' ? await db.finishHabit(env.DB, id, now) : await db.abandonHabit(env.DB, id, now);
        if (done) habit = (await habitView(env, id, user.tz, now))!;
      }
      if (r.newlyWoven) for (const hook of checkinHooks.onWoven) ctx.waitUntil(hook(env, user.id, habit, Number(body?.day), now).catch((e) => console.error('after-weave failed', e)));
      return json({ habit, newlyWoven: r.newlyWoven });
    }
    // Dust off a cobwebbed rug, once: back on the loom; misses count again from today's row.
    if (parts[2] === 'dust' && parts.length === 3 && method === 'POST') {
      const view = (await habitView(env, id, user.tz, now))!;
      if (!view.dustable) return error(409, 'not_dustable');
      const rows = await liveRows(env.DB, row, user.tz, now);
      const fromRow = rows.findIndex((r) => r === 'open' || r === 'future') + 1;
      if (!(await db.dustHabit(env.DB, id, fromRow, now))) return error(409, 'not_dustable');
      await rescheduleHabit(env.DB, (await db.getHabit(env.DB, id))!, user.tz, now);
      return json(await habitView(env, id, user.tz, now));
    }
    // A storeroom rug, woven again: a new solo rug with the same habit, from today. The old one stays.
    if (parts[2] === 'retry' && parts.length === 3 && method === 'POST') {
      const view = (await habitView(env, id, user.tz, now))!;
      if (view.status !== 'abandoned' || view.dustable) return error(409, 'not_retryable');
      const start = localDate(user.tz, now);
      const schedule = view.weekdays === DAILY && view.every === 1 ? ''
        : JSON.stringify([view.every > 1 ? { from: start, mask: view.weekdays, every: view.every } : { from: start, mask: view.weekdays }]);
      const newId = await db.insertHabit(env.DB, {
        user_id: user.id, step: row.step, days: row.days, start_date: start, reminder_min: row.reminder_min,
        colorway: row.colorway, kind: row.kind, created_at: now, schedule,
        next_reminder_at: nextReminderAt(user.tz, row.reminder_min, now),
        finish_at: habitFinishAt({ id: 0, days: row.days, start_date: start, schedule }, user.tz),
      });
      return json(await habitView(env, newId, user.tz, now), 201);
    }
    if (parts[2] === 'share' && parts.length === 3 && method === 'POST') {
      const view = (await habitView(env, id, user.tz, now))!;
      if (view.status === 'abandoned') return error(409, 'abandoned');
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
