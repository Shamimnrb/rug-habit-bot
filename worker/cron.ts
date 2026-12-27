// The clock: Cloudflare wakes the Worker every minute and we ask the database "what is due now?".
// Three jobs: send reminders, send the 23:00 last call, and finish rugs whose days are over.
import { GrammyError, InlineKeyboard } from 'grammy';
import { t } from '../shared/i18n';
import { habitView, isComplete, workshopHooks } from './api';
import { ownRows } from '../shared/rules';
import { afterWoven, appLink, reminderKeyboard, sendRugPicture } from './bot';
import { localMinutes } from '../shared/time';
import { tellOwnerRugFinished } from './admin';
import { cobwebIfLeft, verdict } from './cobweb';
import * as db from './db';
import type { Env } from './env';
import { nextLastCallAt, rescheduleHabit, rescheduleUser } from './schedule';
import { getApi } from './telegram';
import type { HabitView } from './views';

export interface CronResult { reminders: number; lastCalls: number; finished: number; nudged: number }

const isBlocked = (e: unknown) => e instanceof GrammyError && e.error_code === 403;

/** Telegram said "403": the person blocked the bot. Stop scheduling for them; /start brings them back. */
async function markBlocked(env: Env, userId: number, now: number): Promise<void> {
  await db.updateUser(env.DB, userId, { blocked: 1, blocked_at: now });
  await rescheduleUser(env.DB, userId, now);
}

/** Runs one person's sending; a failure for them never stops the clock for everyone else. */
export async function forUser(env: Env, userId: number, now: number, kind: db.MessageKind, send: () => Promise<void>): Promise<boolean> {
  try {
    await send();
    await db.noteSent(env.DB, userId, kind, now);
    return true;
  } catch (e) {
    if (isBlocked(e)) await markBlocked(env, userId, now);
    else console.error('cron send failed', userId, e);
    return false;
  }
}

/** Rows still waiting: today's, and yesterday's while it can still be woven (until noon). */
function openItems(h: HabitView) {
  return h.checkable.filter((d) => h.rows[d - 1] === 'open').map((day) => ({ habit: h, day, yesterday: day !== h.todayRow }));
}

/**
 * Its days are over: finish a real rug exactly once and send the finished picture, or, under 80% woven,
 * let it gather cobwebs with one gentle line (no picture, nothing for the owner).
 */
export async function finishRug(env: Env, habitId: number, now: number): Promise<boolean> {
  const row = await db.getHabit(env.DB, habitId);
  const user = row && (await db.getUser(env.DB, row.user_id));
  if (!row || !user) return false;
  const view = await habitView(env, habitId, user.tz, now);
  if (view && verdict(view.rows) === 'abandoned') {
    if (!(await db.abandonHabit(env.DB, habitId, now))) return false;
    await tellCobwebbed(env, habitId, now);
    return true;
  }
  if (!(await db.finishHabit(env.DB, habitId, now))) return false;
  await announceFinished(env, habitId, now);
  return true;
}

/** The one message a rug gets when it gathers cobwebs: dust it off if it still can be, otherwise start again. */
export async function tellCobwebbed(env: Env, habitId: number, now: number): Promise<void> {
  const row = await db.getHabit(env.DB, habitId);
  const user = row && (await db.getUser(env.DB, row.user_id));
  if (!row || !user || user.blocked) return;
  const view = await habitView(env, habitId, user.tz, now);
  if (!view || view.status !== 'abandoned') return;
  await forUser(env, user.id, now, 'cobweb', async () => {
    const keyboard = view.dustable
      ? new InlineKeyboard().webApp(t(user.lang, 'open_rug'), appLink(env, `rug/${habitId}`))
      : new InlineKeyboard().webApp(t(user.lang, 'open_rug'), appLink(env, `rug/${habitId}`)); // its loom: weave it again from the start, or delete it
    const name = view.step;
    const text = !view.dustable ? t(user.lang, 'cobweb_final', { name })
      : (view.dustLeft ?? 0) <= 1 ? t(user.lang, 'cobweb_dustable_soon', { name })
      : t(user.lang, 'cobweb_dustable', { name, n: view.dustLeft! });
    await getApi(env).sendMessage(user.id, text, { reply_markup: keyboard });
  });
}

/** Send a just-finished rug to its weaver, and tell the owner. */
export async function announceFinished(env: Env, habitId: number, now: number): Promise<void> {
  const row = await db.getHabit(env.DB, habitId);
  const user = row && (await db.getUser(env.DB, row.user_id));
  if (!row || !user) return;
  const view = (await habitView(env, habitId, user.tz, now))!;
  if (!user.blocked) {
    await forUser(env, user.id, now, 'finished', async () => {
      // A late joiner's rug counts only the rows that were theirs to weave; a group rug also says how the group is doing.
      let line = view.joinedRow > 1 ? t(user.lang, 'finished_own', { woven: view.woven, own: ownRows(view.rows) }) : t(user.lang, 'finished', { woven: view.woven, days: view.days });
      if (view.workshop) line += `\n${t(user.lang, 'ws_group_finished', { n: view.workshop.members.filter((m) => m.finished).length, m: view.workshop.members.length })}`;
      const msgId = await sendRugPicture(env, user.id, view, line, user.lang);
      await db.setFinishedMsg(env.DB, habitId, msgId);
    });
  }
  await tellOwnerRugFinished(env, row, view.woven).catch(() => {});
}

/** After a row is woven: if no row is left open or to come, the rug is done now (no need to wait for noon). */
export async function maybeFinish(env: Env, habit: HabitView, now: number): Promise<boolean> {
  if (!isComplete(habit)) return false;
  return finishRug(env, habit.id, now);
}

/** Once no row is left open today, today's reminder and last call have done their job: take them out of the chat. */
export async function tidyReminders(env: Env, userId: number, now: number): Promise<void> {
  const user = await db.getUser(env.DB, userId);
  const reminders = user ? db.reminderMsgIds(user) : [];
  if (!user || (!reminders.length && !user.lastcall_msg_id)) return;
  for (const h of await db.listHabits(env.DB, userId)) {
    if (h.status !== 'weaving') continue;
    const v = await habitView(env, h.id, user.tz, now);
    if (v && openItems(v).some((i) => !i.yesterday)) return;
  }
  const api = getApi(env);
  if (reminders.length) await db.clearReminderMsgs(env.DB, userId);
  if (user.lastcall_msg_id) await db.setLastCallMsg(env.DB, userId, null);
  // Already gone, or older than 48 hours (Telegram refuses): leave it.
  for (const msgId of [...reminders, user.lastcall_msg_id ?? 0].filter(Boolean)) await api.deleteMessage(userId, msgId).catch(() => {});
}

afterWoven.hooks.push((env, _userId, habit, now) => maybeFinish(env, habit, now).then(() => undefined));

/** Someone joined a group habit: each other weaver in it hears it once. */
export async function notifyJoined(env: Env, workshopId: number, habitId: number, now: number): Promise<void> {
  const members = await db.workshopMembers(env.DB, workshopId);
  const joiner = members.find((m) => m.id === habitId);
  if (!joiner) return;
  for (const m of members) {
    if (m.user_id === joiner.user_id || m.blocked) continue;
    await forUser(env, m.user_id, now, 'joined', async () => {
      await getApi(env).sendMessage(m.user_id, t(m.lang, 'ws_joined', { name: joiner.first_name ?? '🧶', step: joiner.step }));
    });
  }
}
workshopHooks.onJoined.push(notifyJoined);
afterWoven.hooks.push((env, userId, _habit, now) => tidyReminders(env, userId, now));

async function sendReminders(env: Env, now: number): Promise<number> {
  const byUser = new Map<number, db.HabitRow[]>();
  for (const h of await db.dueReminders(env.DB, now)) byUser.set(h.user_id, [...(byUser.get(h.user_id) ?? []), h]);
  let sent = 0;
  for (const [userId, habits] of byUser) {
    const user = await db.getUser(env.DB, userId);
    if (!user) continue;
    // A rug left on the loom gathers cobwebs instead of a reminder (and says so once).
    for (const h of [...habits]) {
      if (!(await cobwebIfLeft(env.DB, h, user.tz, now))) continue;
      habits.splice(habits.indexOf(h), 1);
      await tellCobwebbed(env, h.id, now);
    }
    if (!habits.length) continue;
    // Move every reminder to tomorrow first, so a slow or failed send can never repeat a message.
    for (const h of habits) await rescheduleHabit(env.DB, h, user.tz, now);
    if (user.blocked) {
      await rescheduleUser(env.DB, userId, now);
      continue;
    }
    const views = (await Promise.all(habits.map((h) => habitView(env, h.id, user.tz, now)))).filter((v): v is HabitView => !!v);
    const items = views.flatMap(openItems);
    if (!items.length) continue;
    const steps = [...new Set(items.map((i) => i.habit))].map((h) => h.step);
    let text = steps.length === 1 ? t(user.lang, 'reminder', { step: steps[0] }) : t(user.lang, 'reminder_many', { steps: steps.map((s) => `• ${s}`).join('\n') });
    // A group rug: how many of the others already wove today (never who didn't).
    const group = [...new Set(items.map((i) => i.habit))].flatMap((h) => {
      const n = h.workshop?.members.filter((m) => !m.mine && m.wovenToday).length ?? 0;
      return n ? [steps.length === 1 ? t(user.lang, 'ws_group_wove', { n }) : t(user.lang, 'ws_group_wove_step', { step: h.step, n })] : [];
    });
    if (group.length) text += `\n\n${group.join('\n')}`;
    const ok = await forUser(env, userId, now, 'reminder', async () => {
      const msg = await getApi(env).sendMessage(userId, text, { reply_markup: reminderKeyboard(env, user.lang, items) });
      await db.addReminderMsg(env.DB, userId, msg.message_id);
    });
    if (ok) sent++;
  }
  return sent;
}

async function sendLastCalls(env: Env, now: number): Promise<number> {
  let sent = 0;
  for (const user of await db.dueLastCalls(env.DB, now)) {
    await db.updateUser(env.DB, user.id, { next_lastcall_at: nextLastCallAt(user.tz, now) });
    const views: HabitView[] = [];
    for (const h of await db.listHabits(env.DB, user.id)) {
      if (h.status !== 'weaving') continue;
      const v = await habitView(env, h.id, user.tz, now);
      if (v) views.push(v);
    }
    const items = views.flatMap(openItems).filter((i) => !i.yesterday);
    if (!items.length) continue;
    const ok = await forUser(env, user.id, now, 'last_call', async () => {
      const msg = await getApi(env).sendMessage(user.id, t(user.lang, 'last_call'), { reply_markup: reminderKeyboard(env, user.lang, items) });
      await db.setLastCallMsg(env.DB, user.id, msg.message_id);
    });
    if (ok) sent++;
  }
  return sent;
}

/** At most this many invitations a minute, so a crowd of old sign-ups never crowds out reminders. */
export const NUDGES_PER_RUN = 20;
const NUDGE_AFTER = 3 * 24 * 60 * 60 * 1000;

/** One invitation, once, to people who joined three days ago or more and never started a rug — only in their daytime (10:00–19:59). */
async function sendNudges(env: Env, now: number): Promise<number> {
  let sent = 0;
  for (const user of await db.dueNudges(env.DB, now - NUDGE_AFTER)) {
    if (sent >= NUDGES_PER_RUN) break;
    if (user.blocked) {
      await db.markNudged(env.DB, user.id, now);
      continue;
    }
    const minutes = localMinutes(user.tz, now);
    if (minutes < 10 * 60 || minutes >= 20 * 60) continue;
    // Mark first, so a slow or failed send can never repeat the invitation.
    await db.markNudged(env.DB, user.id, now);
    const ok = await forUser(env, user.id, now, 'nudge', async () => {
      await getApi(env).sendMessage(user.id, t(user.lang, 'nudge'), {
        reply_markup: new InlineKeyboard().webApp(t(user.lang, 'start_first_rug'), appLink(env, 'new')),
      });
    });
    if (ok) sent++;
  }
  return sent;
}

/** The day cobwebs arrive, rugs already left gather them quietly: no message to people who went quiet long ago. */
/**
 * Once, at launch: rugs already left gather cobwebs, silently. The key is set first, so a failure can never
 * stop the clock minute after minute; one broken rug is skipped; and the sweep has its minute to itself
 * (true = it ran), keeping D1 queries within one wake-up's limit. Reminders due now go out a minute later.
 */
async function launchCobwebs(env: Env, now: number): Promise<boolean> {
  if (await db.getSetting(env.DB, 'cobwebs_launched')) return false;
  await db.setSetting(env.DB, 'cobwebs_launched', String(now));
  const rows = (await env.DB.prepare(`SELECT h.*, u.tz FROM habits h JOIN users u ON u.id = h.user_id WHERE h.status = 'weaving' AND h.deleted = 0`).all<db.HabitRow & { tz: string }>()).results;
  for (const r of rows) {
    try { await cobwebIfLeft(env.DB, r, r.tz, now); } catch (err) { console.error('cobweb sweep', r.id, err); }
  }
  return true;
}

/** Each finished rug paints a picture (~3 ms of CPU); the free plan allows 10 ms per wake-up, so the rest wait a minute. */
export const FINISHES_PER_RUN = 2;

export async function runCron(env: Env, now: number): Promise<CronResult> {
  // Messages first: they are cheap and time-sensitive. Finished rugs can wait a minute or two.
  if (await launchCobwebs(env, now)) return { reminders: 0, lastCalls: 0, finished: 0, nudged: 0 };
  const reminders = await sendReminders(env, now);
  const lastCalls = await sendLastCalls(env, now);
  let finished = 0;
  for (const h of await db.dueFinishes(env.DB, now, FINISHES_PER_RUN)) if (await finishRug(env, h.id, now)) finished++;
  const nudged = await sendNudges(env, now);
  return { reminders, lastCalls, finished, nudged };
}

