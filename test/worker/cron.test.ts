import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../worker/index';
import * as db from '../../worker/db';
import { runCron } from '../../worker/cron';
import { handleTelegram } from '../../worker/bot';
import { handleApi } from '../../worker/api';
import { signInitData, TOKEN } from './helpers';
import { telegramTestHooks } from '../../worker/telegram';
import { zonedTimeToUtc } from '../../shared/time';
import { MESSAGES } from '../../shared/i18n';

const TZ = 'Asia/Tehran';
/** Each row button opens the app at that rug to weave that row: #/rug/<id>/weave/<row>, read here as "c:<id>:<row>". */
const rowButtons = (payload: any): string[] => payload.reply_markup.inline_keyboard.flat()
  .map((b: any) => /#\/rug\/(\d+)\/weave\/(\d+)$/.exec(b.web_app?.url ?? ''))
  .filter(Boolean).map((m: any) => `c:${m[1]}:${m[2]}`);
const at = (date: string, h: number, m = 0) => zonedTimeToUtc(TZ, date, h * 60 + m);
let calls: { method: string; payload: any }[] = [];
let blockedIds = new Set<number>();
let msgSeq = 100;

async function user(id: number, extra: db.UserPatch = {}) {
  await db.upsertUser(env.DB, id, 'en', 0);
  // The people here turned the 23:00 last call on in Settings (it starts off).
  await db.updateUser(env.DB, id, { tz: TZ, tz_set: 1, last_call: 1, ...extra });
}
async function habit(userId: number, over: Partial<db.NewHabit> = {}) {
  return db.insertHabit(env.DB, {
    user_id: userId, step: 'Read 10 pages', days: 30, start_date: '2026-12-01', reminder_min: 480, colorway: 'madder', kind: 'reading',
    next_reminder_at: at('2026-12-05', 8), finish_at: at('2026-12-31', 12), created_at: 0, ...over,
  });
}

describe('the clock', () => {
  beforeEach(async () => {
    calls = [];
    blockedIds = new Set();
    await env.DB.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('cobwebs_launched', '1')").run(); // the launch sweep is tested in cobweb.test.ts
    telegramTestHooks.transformers = [async (_prev, method, payload: any) => {
      calls.push({ method, payload });
      if (blockedIds.has(payload.chat_id)) return { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' } as any;
      return { ok: true, result: { message_id: ++msgSeq } } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('sends one message per user with a button for each habit due', async () => {
    await user(1);
    await habit(1, { step: 'Read', start_date: '2026-12-05' });
    await habit(1, { step: 'Walk', start_date: '2026-12-05' });
    const r = await runCron(env as any, at('2026-12-05', 8));
    expect(r.reminders).toBe(1);
    const msgs = calls.filter((c) => c.method === 'sendMessage');
    expect(msgs).toHaveLength(1);
    expect(rowButtons(msgs[0].payload)).toHaveLength(2);
    expect(msgs[0].payload.reply_markup.inline_keyboard.flat().some((b: any) => b.callback_data)).toBe(false);
  });

  it('stays quiet on a rest day and reminds again on the next weaving day', async () => {
    await user(1);
    // Mondays only (bit 1); 5 December 2026 is a Saturday.
    const id = await habit(1, { start_date: '2026-12-05', schedule: JSON.stringify([{ from: '2026-12-05', mask: 2 }]) } as any);
    await runCron(env as any, at('2026-12-05', 8));
    expect(calls.filter((c) => c.method === 'sendMessage')).toHaveLength(0);
    await db.setHabitSchedule(env.DB, id, at('2026-12-07', 8), at('2027-03-01', 12));
    await runCron(env as any, at('2026-12-07', 8));
    const data = rowButtons(calls.find((c) => c.method === 'sendMessage')!.payload);
    expect(data).toEqual([`c:${id}:1`]);
  });

  it('adds a yesterday button while yesterday is still open', async () => {
    await user(1);
    const id = await habit(1);
    for (const d of [1, 2, 3]) await db.addCheckin(env.DB, id, d, 0); // woven so far: a rug on the loom, not a left one
    await runCron(env as any, at('2026-12-05', 8));
    const data = rowButtons(calls[0].payload);
    expect(data).toEqual([`c:${id}:4`, `c:${id}:5`]);
    calls = [];
    await db.setHabitSchedule(env.DB, id, at('2026-12-05', 13), at('2026-12-31', 12));
    await runCron(env as any, at('2026-12-05', 13));
    expect(rowButtons(calls[0].payload)).toEqual([`c:${id}:5`]);
  });

  it('skips a habit already woven today but still moves its reminder to tomorrow', async () => {
    await user(1);
    const id = await habit(1, { start_date: '2026-12-05' });
    await db.addCheckin(env.DB, id, 1, 0);
    await runCron(env as any, at('2026-12-05', 8));
    expect(calls.filter((c) => c.method === 'sendMessage')).toHaveLength(0);
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).toBe(at('2026-12-06', 8));
  });

  it('sends the 23:00 last call only when a row is still waiting', async () => {
    await user(1, { next_lastcall_at: at('2026-12-05', 23) });
    const id = await habit(1, { start_date: '2026-12-05', next_reminder_at: at('2026-12-06', 8) });
    await db.addCheckin(env.DB, id, 1, 0);
    await runCron(env as any, at('2026-12-05', 23));
    expect(calls).toHaveLength(0);
    expect((await db.getUser(env.DB, 1))!.next_lastcall_at).toBe(at('2026-12-06', 23));

    await habit(1, { start_date: '2026-12-06', next_reminder_at: at('2026-12-07', 8) });
    await runCron(env as any, at('2026-12-06', 23));
    const msgs = calls.filter((c) => c.method === 'sendMessage' && c.payload.text === MESSAGES.en.last_call);
    expect(msgs).toHaveLength(1);
  });

  it('keeps reminding others when one user has blocked the bot', async () => {
    await user(1);
    await user(2);
    const a = await habit(1);
    await habit(2);
    blockedIds.add(1);
    await runCron(env as any, at('2026-12-05', 8));
    expect((await db.getUser(env.DB, 1))!.blocked).toBe(1);
    expect((await db.getHabit(env.DB, a))!.next_reminder_at).toBeNull();
    expect(calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === 2)).toHaveLength(1);
  });

  it('notes when a block was found, and the last message that reached them before it', async () => {
    await user(1, { next_lastcall_at: at('2026-12-05', 23) });
    await habit(1);
    await runCron(env as any, at('2026-12-05', 8));
    let u = (await db.getUser(env.DB, 1))!;
    expect([u.last_msg_kind, u.last_msg_at, u.blocked_at]).toEqual(['reminder', at('2026-12-05', 8), null]);
    await runCron(env as any, at('2026-12-05', 23));
    u = (await db.getUser(env.DB, 1))!;
    expect([u.last_msg_kind, u.last_msg_at]).toEqual(['last_call', at('2026-12-05', 23)]);
    blockedIds.add(1);
    await runCron(env as any, at('2026-12-06', 8));
    u = (await db.getUser(env.DB, 1))!;
    expect(u.blocked).toBe(1);
    expect(u.blocked_at).toBe(at('2026-12-06', 8));
    expect([u.last_msg_kind, u.last_msg_at]).toEqual(['last_call', at('2026-12-05', 23)]); // the failed send doesn't count
  });

  it('welcomes a blocked person back on /start and resumes their reminders', async () => {
    await user(1, { blocked: 1 });
    const id = await habit(1, { next_reminder_at: null });
    const ctx = createExecutionContext();
    const req = new Request('https://rug.example/telegram/webhook', {
      method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' },
      body: JSON.stringify({ update_id: 2, message: { message_id: 1, date: 0, text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }],
        chat: { id: 1, type: 'private', first_name: 'S' }, from: { id: 1, is_bot: false, first_name: 'S' } } }),
    });
    await handleTelegram(req, env as any, ctx, at('2026-12-05', 9));
    await waitOnExecutionContext(ctx);
    expect((await db.getUser(env.DB, 1))!.blocked).toBe(0);
    expect((await db.getUser(env.DB, 1))!.blocked_at).toBeNull();
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).toBe(at('2026-12-06', 8));
  });

  it('finishes a rug at noon the day after its last day and sends it', async () => {
    await user(1);
    const id = await habit(1, { days: 7, start_date: '2026-12-01', next_reminder_at: at('2026-12-09', 8), finish_at: at('2026-12-08', 12) });
    for (const d of [1, 2, 3, 4, 5, 6]) await db.addCheckin(env.DB, id, d, 0); // 80% woven: a real rug
    const r = await runCron(env as any, at('2026-12-08', 12));
    expect(r.finished).toBe(1);
    expect((await db.getHabit(env.DB, id))!.status).toBe('finished');
    const photos = calls.filter((c) => c.method === 'sendPhoto');
    expect(photos).toHaveLength(1);
    expect(photos[0].payload.caption).toMatch(/\n6 of 7 rows woven\. Here's your rug\.$/);
    await runCron(env as any, at('2026-12-08', 12, 1));
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(1);
  });

  it('tells the owner when someone finishes a rug: who by number, the category and the rows, never the habit text', async () => {
    await user(1); // the owner (ADMIN_ID in the test setup)
    await user(5);
    await user(6);
    const id = await habit(6, { step: 'Secret habit', days: 7, start_date: '2026-12-01', next_reminder_at: at('2026-12-09', 8), finish_at: at('2026-12-08', 12) });
    for (const day of [1, 2, 3, 5, 6, 7]) await db.addCheckin(env.DB, id, day, 0);
    await runCron(env as any, at('2026-12-08', 12));
    const toOwner = calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === 1 && c.payload.text !== MESSAGES.en.nudge);
    expect(toOwner.map((c) => c.payload.text)).toEqual(['🎉 A rug was just finished!\nPerson #2 · reading · 6 of 7 rows woven.\nFinished rugs so far: 1.']);
    expect(toOwner[0].payload.text).not.toContain('Secret');
  });

  it("doesn't tell the owner about their own finished rugs", async () => {
    await user(1);
    const id = await habit(1, { days: 7, start_date: '2026-12-01', next_reminder_at: at('2026-12-09', 8), finish_at: at('2026-12-08', 12) });
    for (const d of [1, 2, 3, 4, 5, 6]) await db.addCheckin(env.DB, id, d, 0);
    await runCron(env as any, at('2026-12-08', 12));
    expect(calls.filter((c) => c.method === 'sendMessage' && c.payload.chat_id === 1)).toEqual([]);
  });

  it('finishes at most two rugs a minute so one wake-up stays within the free CPU limit', async () => {
    for (const id of [1, 2, 3]) {
      await user(id);
      const h = await habit(id, { days: 7, start_date: '2026-12-01', next_reminder_at: at('2026-12-09', 8), finish_at: at('2026-12-08', 12) });
      for (const d of [1, 2, 3, 4, 5, 6]) await db.addCheckin(env.DB, h, d, 0);
    }
    expect((await runCron(env as any, at('2026-12-08', 12))).finished).toBe(2);
    expect((await runCron(env as any, at('2026-12-08', 12, 1))).finished).toBe(1);
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(3);
  });

  it('answers the app with the finished rug when its last row is woven there, so the gallery opens at once', async () => {
    await user(1);
    const id = await habit(1, { days: 7, start_date: '2026-11-29', finish_at: at('2026-12-06', 12) });
    for (let d = 1; d <= 6; d++) await db.addCheckin(env.DB, id, d, at('2026-12-01', 9), 'app');
    const now = at('2026-12-05', 20);
    const ctx = createExecutionContext();
    const req = new Request(`https://rug.example/api/habits/${id}/checkins`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': await signInitData({ id: 1 }, TOKEN, Math.floor(now / 1000)) },
      body: JSON.stringify({ day: 7 }),
    });
    const res = await handleApi(req, env as any, ctx, now);
    await waitOnExecutionContext(ctx);
    const body = await res.json() as any;
    expect(body.habit.status).toBe('finished');
    // The chat still gets the row, then the finished rug, each once.
    expect(calls.filter((c) => c.method === 'sendPhoto').map((c) => c.payload.caption)).toEqual([`<b>Read 10 pages</b>\nRow 7 of 7 woven.`, `<b>Read 10 pages</b>\n7 of 7 rows woven. Here's your rug.`]);
  });

  it('finishes a rug right away when its last row is woven from the chat', async () => {
    await user(1);
    const id = await habit(1, { days: 7, start_date: '2026-11-29', finish_at: at('2026-12-06', 12) });
    for (const d of [1, 2, 3, 4, 5]) await db.addCheckin(env.DB, id, d, 0); // with today's row: 6 of 7, a real rug
    const ctx = createExecutionContext();
    const req = new Request('https://rug.example/telegram/webhook', {
      method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' },
      body: JSON.stringify({ update_id: 1, callback_query: { id: '1', chat_instance: '1', data: `c:${id}:7`, from: { id: 1, is_bot: false, first_name: 'S' } } }),
    });
    await handleTelegram(req, env as any, ctx, at('2026-12-05', 20));
    await waitOnExecutionContext(ctx);
    expect((await db.getHabit(env.DB, id))!.status).toBe('finished');
    expect(calls.filter((c) => c.method === 'sendPhoto').map((c) => c.payload.caption)).toEqual([`<b>Read 10 pages</b>\nRow 7 of 7 woven.`, `<b>Read 10 pages</b>\n6 of 7 rows woven. Here's your rug.`]);
  });

  describe('one invitation for people who never started a rug', () => {
    const joined = async (id: number, when: number, extra: db.UserPatch = {}) => {
      await db.upsertUser(env.DB, id, 'en', when);
      await db.updateUser(env.DB, id, { tz: TZ, tz_set: 1, ...extra });
    };
    const nudges = () => calls.filter((c) => c.method === 'sendMessage' && c.payload.text === MESSAGES.en.nudge);

    it('invites them once, three days after joining, in the daytime, with the button that starts a rug', async () => {
      await joined(1, at('2026-12-02', 9));
      await joined(2, at('2026-12-02', 9));
      await habit(2);
      expect((await runCron(env as any, at('2026-12-05', 11))).nudged).toBe(1);
      const msg = nudges();
      expect(msg.map((c) => c.payload.chat_id)).toEqual([1]);
      const buttons = msg[0].payload.reply_markup.inline_keyboard.flat();
      expect(buttons.map((b: any) => b.text)).toEqual([MESSAGES.en.start_first_rug]);
      expect(buttons[0].web_app.url).toMatch(/#\/new$/);
      await runCron(env as any, at('2026-12-06', 11));
      expect(nudges()).toHaveLength(1);
    });

    it('waits until three days have passed, and for the daytime', async () => {
      await joined(1, at('2026-12-03', 9));
      await runCron(env as any, at('2026-12-05', 11));
      expect(nudges()).toHaveLength(0);
      await runCron(env as any, at('2026-12-06', 8));
      expect(nudges()).toHaveLength(0);
      await runCron(env as any, at('2026-12-06', 10));
      expect(nudges()).toHaveLength(1);
    });

    it('counts a deleted rug as a rug started', async () => {
      await joined(1, at('2026-12-01', 9));
      const id = await habit(1);
      await db.softDeleteHabit(env.DB, id);
      await runCron(env as any, at('2026-12-05', 11));
      expect(nudges()).toHaveLength(0);
    });

    it('never messages someone who blocked the bot, and never tries again', async () => {
      await joined(1, at('2026-12-01', 9), { blocked: 1 });
      await runCron(env as any, at('2026-12-05', 11));
      expect(nudges()).toHaveLength(0);
      expect((await env.DB.prepare('SELECT nudged_at FROM users WHERE id = 1').first<any>()).nudged_at).not.toBeNull();
    });

    it('marks someone as done with invitations the moment they make a rug, so the minute scan never reads them again', async () => {
      await joined(1, at('2026-12-01', 9));
      await habit(1);
      expect((await env.DB.prepare('SELECT nudged_at FROM users WHERE id = 1').first<any>()).nudged_at).toBe(0);
      const plan = (await env.DB.prepare('EXPLAIN QUERY PLAN SELECT * FROM users u WHERE nudged_at IS NULL AND created_at <= ? ORDER BY created_at LIMIT 50').bind(0).all<any>()).results;
      expect(JSON.stringify(plan)).toContain('users_nudge');
    });

    it('invites at most twenty a minute, the rest the next minute', async () => {
      for (let id = 1; id <= 25; id++) await joined(id, at('2026-12-01', 9));
      expect((await runCron(env as any, at('2026-12-05', 11))).nudged).toBe(20);
      expect((await runCron(env as any, at('2026-12-05', 11, 1))).nudged).toBe(5);
    });
  });

  describe('a calmer chat', () => {
    const weaveInApp = async (id: number, day: number, now: number) => {
      const ctx = createExecutionContext();
      await handleApi(new Request(`https://rug.example/api/habits/${id}/checkins`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': await signInitData({ id: 1 }, TOKEN, Math.floor(now / 1000)) },
        body: JSON.stringify({ day }),
      }), env as any, ctx, now);
      await waitOnExecutionContext(ctx);
    };
    const weaveInChat = async (id: number, day: number, now: number) => {
      const ctx = createExecutionContext();
      await handleTelegram(new Request('https://rug.example/telegram/webhook', {
        method: 'POST', headers: { 'X-Telegram-Bot-Api-Secret-Token': 'test-secret' },
        body: JSON.stringify({ update_id: 1, callback_query: { id: '1', chat_instance: '1', data: `c:${id}:${day}`, from: { id: 1, is_bot: false, first_name: 'S' } } }),
      }), env as any, ctx, now);
      await waitOnExecutionContext(ctx);
    };
    /** The reminder messages we remember for user 1 (the newest last), and the last call. */
    const ids = async () => {
      const u = await env.DB.prepare('SELECT reminder_msg_ids r, lastcall_msg_id l FROM users WHERE id = 1').first<any>();
      return { r: u.r ? JSON.parse(u.r) : null, l: u.l };
    };
    const deleted = () => calls.filter((c) => c.method === 'deleteMessage').map((c) => c.payload.message_id).sort();

    it("takes today's reminder and last call away once today's row is woven in the app", async () => {
      await user(1, { last_call: 1, next_lastcall_at: at('2026-12-05', 23) });
      const id = await habit(1, { start_date: '2026-12-05' });
      await runCron(env as any, at('2026-12-05', 8));
      await runCron(env as any, at('2026-12-05', 23));
      const { r, l } = await ids();
      expect(r).toHaveLength(1);
      expect(l).toBeTruthy();
      await weaveInApp(id, 1, at('2026-12-05', 23, 10));
      expect(deleted()).toEqual([...r, l].sort());
      expect(await ids()).toEqual({ r: null, l: null });
    });

    it('does the same when the row is woven from the chat', async () => {
      await user(1);
      const id = await habit(1, { start_date: '2026-12-05' });
      await runCron(env as any, at('2026-12-05', 8));
      const { r } = await ids();
      await weaveInChat(id, 1, at('2026-12-05', 9));
      expect(deleted()).toEqual(r);
      expect((await ids()).r).toBeNull();
    });

    it("keeps the reminder while another rug's row is still open today", async () => {
      await user(1);
      const a = await habit(1, { step: 'Read', start_date: '2026-12-05' });
      const b = await habit(1, { step: 'Walk', start_date: '2026-12-05' });
      await runCron(env as any, at('2026-12-05', 8));
      const { r } = await ids();
      await weaveInApp(a, 1, at('2026-12-05', 9));
      expect(deleted()).toEqual([]);
      await weaveInApp(b, 1, at('2026-12-05', 10));
      expect(deleted()).toEqual(r);
    });

    it('takes away the morning reminder too when an evening reminder came after it', async () => {
      await user(1);
      const a = await habit(1, { step: 'Read', start_date: '2026-12-05', reminder_min: 480 });
      const b = await habit(1, { step: 'Walk', start_date: '2026-12-05', reminder_min: 21 * 60, next_reminder_at: at('2026-12-05', 21) });
      await runCron(env as any, at('2026-12-05', 8));
      await weaveInApp(a, 1, at('2026-12-05', 9));
      await runCron(env as any, at('2026-12-05', 21));
      const { r } = await ids();
      expect(r).toHaveLength(2);
      await weaveInApp(b, 1, at('2026-12-05', 21, 5));
      expect(deleted()).toEqual([...r].sort());
      expect((await ids()).r).toBeNull();
    });

    it('remembers the finished message so the share card can replace its picture', async () => {
      await user(1);
      const id = await habit(1, { days: 7, start_date: '2026-11-29', finish_at: at('2026-12-06', 12) });
      for (let d = 1; d <= 6; d++) await db.addCheckin(env.DB, id, d, at('2026-12-01', 9), 'app');
      await weaveInApp(id, 7, at('2026-12-05', 20));
      const finishedMsg = msgSeq; // the last picture sent is the finished one
      expect((await env.DB.prepare('SELECT finished_msg_id f FROM habits WHERE id = ?').bind(id).first<any>()).f).toBe(finishedMsg);
    });
  });
});
