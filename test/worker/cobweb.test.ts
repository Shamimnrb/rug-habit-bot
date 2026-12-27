import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import * as db from '../../worker/db';
import { toHabitView } from '../../worker/views';
import { addDays } from '../../shared/time';
import { zonedTimeToUtc } from '../../shared/time';

const TZ = 'UTC';
const DAY0 = '2026-12-01';
const at = (date: string, h = 10) => zonedTimeToUtc(TZ, date, h * 60);

/** A 21-row daily rug started on DAY0 by user 2, with the given rows woven. */
async function rug(woven: number[], extra: Partial<db.HabitRow> = {}) {
  const id = (await env.DB.prepare(
    `INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, finish_at, created_at)
     VALUES (2, 'Read', 21, ?, 1260, 'madder', 'reading', 0, 0) RETURNING id`).bind(DAY0).first<{ id: number }>())!.id;
  for (const d of woven) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(id, d).run();
  const sets = Object.entries(extra);
  if (sets.length) await env.DB.prepare(`UPDATE habits SET ${sets.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...sets.map(([, v]) => v as any), id).run();
  return id;
}
const status0 = async (id: number) => (await db.getHabit(env.DB, id))!.status;
const view = async (id: number, now: number) => toHabitView((await db.getHabit(env.DB, id))!, (await db.getCheckins(env.DB, [id])).get(id)!, TZ, now);

describe('a cobwebbed rug', () => {
  beforeEach(async () => {
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (2, 'en', 'UTC', 1, 0), (3, 'en', 'UTC', 1, 0)").run();
  });

  it('can be dusted off while it can still reach 80% and has days left, once', async () => {
    const id = await rug([1, 2]);
    const now = at(addDays(DAY0, 5)); // rows 3–5 missed, row 6 open today
    expect(await db.abandonHabit(env.DB, id, now)).toBe(true);
    expect(await db.abandonHabit(env.DB, id, now)).toBe(false);
    const v = await view(id, now);
    expect(v.status).toBe('abandoned');
    expect(v.checkable).toEqual([]);
    expect(v.rows[5]).toBe('gap');
    expect(v.dustable).toBe(true);
    expect(v.dustLeft).toBe(3); // at 10:00 yesterday's row is still open: 2 woven + 2 open + 15 to come = 19, and 17 are needed
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).toBeNull();

    expect(await db.dustHabit(env.DB, id, 6, now)).toBe(true);
    expect((await view(id, now)).status).toBe('weaving');
    await db.abandonHabit(env.DB, id, now);
    expect((await view(id, now))).toMatchObject({ dustable: false, dustLeft: 0 }); // already dusted once
    expect(await db.dustHabit(env.DB, id, 6, now)).toBe(false);
  });

  it('cannot be dusted once its days are over or 80% is out of reach', async () => {
    const over = await rug([1, 2], { status: 'abandoned' } as any);
    expect((await view(over, at(addDays(DAY0, 30)))).dustable).toBe(false);
    const short = await rug([1, 2], { status: 'abandoned', days: 7 } as any);
    expect((await view(short, at(addDays(DAY0, 5)))).dustable).toBe(false);
    const weaving = await rug([1, 2]);
    expect((await view(weaving, at(addDays(DAY0, 5)))).dustable).toBe(false);
  });

  it('leaves its group', async () => {
    const ws = await db.createWorkshop(env.DB, 2, await rug([1]), 0);
    const other = await rug([1], { user_id: 3, workshop_id: ws.id } as any);
    expect(await db.workshopMembers(env.DB, ws.id)).toHaveLength(2);
    await db.abandonHabit(env.DB, other, 0);
    expect((await db.workshopMembers(env.DB, ws.id)).map((m) => m.id)).not.toContain(other);
  });

  it('turns finished rugs under 80% into cobwebbed ones, and leaves real ones', async () => {
    const real = await rug(Array.from({ length: 17 }, (_, i) => i + 1), { status: 'finished', finished_at: 5 } as any);
    const left = await rug([1, 2], { status: 'finished', finished_at: 6, finished_msg_id: 9 } as any);
    const fix = (await import('../../migrations/0013_cobwebs.sql?raw')).default.split(';').map((s: string) => s.replace(/^--.*$/gm, '').trim()).filter((s: string) => s.startsWith('UPDATE'));
    for (const s of fix) await env.DB.prepare(s).run();
    expect((await db.getHabit(env.DB, real))!.status).toBe('finished');
    expect(await db.getHabit(env.DB, left)).toMatchObject({ status: 'abandoned', abandoned_at: 6, finished_msg_id: null });
  });

  it('judges a group starter by the whole rug, and leaves a late joiner who left their group alone', async () => {
    const ws = await db.createWorkshop(env.DB, 2, await rug([1]), 0);
    const starter = await rug([1, 2], { status: 'finished', finished_at: 6, workshop_id: ws.id } as any);
    const joiner = await rug(Array.from({ length: 12 }, (_, i) => i + 8), { status: 'finished', finished_at: 6, joined_on: addDays(DAY0, 7) } as any);
    const fix = (await import('../../migrations/0013_cobwebs.sql?raw')).default.split(';').map((s: string) => s.replace(/^--.*$/gm, '').trim()).filter((s: string) => s.startsWith('UPDATE'));
    for (const s of fix) await env.DB.prepare(s).run();
    expect(await status0(starter)).toBe('abandoned');
    expect(await status0(joiner)).toBe('finished');
  });
});

// ---- Settling rugs: at reminder time, on app load, when the days run out, on the last row. ----------------
import { createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach } from 'vitest';
import { handleApi } from '../../worker/api';
import { runCron } from '../../worker/cron';
import { telegramTestHooks } from '../../worker/telegram';
import { MESSAGES, t } from '../../shared/i18n';
import { signInitData, TOKEN } from './helpers';

type Call = { method: string; payload: any };
let calls: Call[] = [];
// Users 1 and 3 have no rug, so the clock may nudge them: those messages are not about cobwebs.
const sends = (id: number) => calls.filter((c) => ['sendMessage', 'sendPhoto'].includes(c.method) && c.payload.chat_id === id && (c.payload.text ?? '') !== MESSAGES.en.nudge);
const textOf = (c: Call) => c.payload.text ?? c.payload.caption ?? '';

async function api(who: number, method: string, path: string, now: number, body?: unknown) {
  const auth = await signInitData({ id: who }, TOKEN, Math.floor(now / 1000));
  const ctx = createExecutionContext();
  const res = await handleApi(new Request(`https://rug.example${path}`, {
    method, headers: { 'content-type': 'application/json', 'X-Telegram-Init-Data': auth }, body: body === undefined ? undefined : JSON.stringify(body),
  }), env as any, ctx, now);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const status = async (id: number) => (await db.getHabit(env.DB, id))!.status;
const day = (n: number, h = 10) => at(addDays(DAY0, n - 1), h); // the day row n is woven on

describe('settling rugs', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_p, method, payload: any) => {
      calls.push({ method, payload });
      return { ok: true, result: ['sendMessage', 'sendPhoto'].includes(method) ? { message_id: 50, date: 0, chat: { id: payload.chat_id, type: 'private' }, photo: [{ file_id: 'f', file_unique_id: 'u', width: 1, height: 1 }] } : true } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users; DELETE FROM settings;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (1, 'en', 'UTC', 1, 0), (2, 'en', 'UTC', 1, 1), (3, 'en', 'UTC', 1, 2)").run();
    await db.setSetting(env.DB, 'cobwebs_launched', '1');
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('cobwebs a left rug at reminder time with one gentle message, and no reminder, and nothing to the owner', async () => {
    const id = await rug([1, 2], { next_reminder_at: 1, finish_at: day(23) } as any);
    await runCron(env as any, day(6, 21)); // rows 3–5 missed
    expect(await status(id)).toBe('abandoned');
    const [msg, ...rest] = sends(2);
    expect(rest).toHaveLength(0);
    expect(textOf(msg)).toBe(t('en', 'cobweb_dustable', { name: 'Read', n: 2 }));
    expect(msg.payload.reply_markup.inline_keyboard[0][0].web_app.url).toContain(`rug/${id}`);
    expect(sends(1)).toHaveLength(0);
  });

  it('counts rows, not calendar days: rest days are never misses', async () => {
    const mask = (1 << 1) | (1 << 3) | (1 << 6); // Mon, Wed, Sat
    const schedule = JSON.stringify([{ from: DAY0, mask }]);
    const id = await rug([], { schedule, finish_at: day(80) } as any);
    const rowsBefore = (await view(id, day(15, 13))).rows.filter((r) => r === 'gap').length;
    for (let d = 1; d <= rowsBefore - 2; d++) await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, 0)').bind(id, d).run();
    await api(2, 'GET', '/api/me', day(15, 13)); // two weaving days missed, more calendar days than that
    expect(await status(id)).toBe('weaving');
  });

  it("keeps yesterday's row open until noon", async () => {
    const id = await rug([1, 2], { finish_at: day(23) } as any);
    await api(2, 'GET', '/api/me', day(6, 9)); // rows 3, 4 missed; row 5 (yesterday) still open
    expect(await status(id)).toBe('weaving');
    await api(2, 'GET', '/api/me', day(6, 12));
    expect(await status(id)).toBe('abandoned');
    expect(calls.filter((c) => c.method === 'sendMessage')).toHaveLength(0); // the app shows it; no message
  });

  it('finishes a rug that secured 80% even with its last rows missed', async () => {
    const id = await rug(Array.from({ length: 18 }, (_, i) => i + 1), { finish_at: 1 } as any);
    await runCron(env as any, day(22, 12));
    expect(await status(id)).toBe('finished');
    expect(sends(2).some((c) => c.method === 'sendPhoto')).toBe(true);
    expect(textOf(sends(1)[0])).toContain('A rug was just finished');
  });

  it('says "soon" when the rug can lose only one more row before it goes to the storeroom', async () => {
    const id = await rug([1, 3, 4, 5, 6, 7, 8, 9, 10], { next_reminder_at: 1, finish_at: day(23) } as any);
    await runCron(env as any, day(14, 21)); // rows 11–13 missed: 9 woven + today + 7 to come = 17, just enough
    expect(sends(2).map(textOf)).toEqual([t('en', 'cobweb_dustable_soon', { name: 'Read' })]);
  });

  it('cobwebs a rug whose days ran out under 80%: no picture, no 🎉', async () => {
    const id = await rug([1, 2], { finish_at: 1 } as any);
    await runCron(env as any, day(23, 12));
    expect(await status(id)).toBe('abandoned');
    expect(sends(2).map((c) => [c.method, textOf(c)])).toEqual([['sendMessage', t('en', 'cobweb_final', { name: 'Read' })]]);
    expect(sends(2)[0].payload.reply_markup.inline_keyboard[0][0].web_app.url).toContain(`rug/${id}`); // its loom, where it can be woven again or deleted
    expect(sends(1).map(textOf)).toEqual([]);
  });

  it('cobwebs the last row woven under 80% instead of finishing it', async () => {
    const odd = Array.from({ length: 10 }, (_, i) => 2 * i + 1); // rows 1, 3 … 19: never three misses in a row
    const id = await rug(odd, { finish_at: day(23) } as any);
    const r = await api(2, 'POST', `/api/habits/${id}/checkins`, day(21, 20), { day: 21 });
    expect(r.body.habit.status).toBe('abandoned');
    expect(sends(2).some((c) => textOf(c) === t('en', 'cobweb_final', { name: 'Read' }))).toBe(true);
    expect(sends(1)).toHaveLength(0);
  });

  it('at launch cobwebs left rugs once and silently, and leaves a weaver who came back', async () => {
    await db.setSetting(env.DB, 'cobwebs_launched', null);
    const left = await rug([1, 2], { finish_at: day(23) } as any);
    const back = await rug([1, 2, 6, 7, 8, 9], { finish_at: day(23) } as any);
    await runCron(env as any, day(10, 13));
    expect(await status(left)).toBe('abandoned');
    expect(await status(back)).toBe('weaving');
    expect(sends(2).map(textOf)).toEqual([]);
    expect(await db.getSetting(env.DB, 'cobwebs_launched')).not.toBeNull();
  });

  it('at launch sweeps in a minute of its own, and one broken rug stops neither the sweep nor the clock', async () => {
    await db.setSetting(env.DB, 'cobwebs_launched', null);
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (4, 'en', 'Not/AZone', 1, 3)").run();
    const broken = await rug([1, 2], { user_id: 4, finish_at: day(23) } as any);
    const left = await rug([1, 2], { finish_at: day(23) } as any);
    const due = await rug([1, 2, 3, 4, 5, 6, 7, 8, 9], { user_id: 3, next_reminder_at: 1, finish_at: day(23) } as any);
    const first = await runCron(env as any, day(10, 13));
    expect(await status(left)).toBe('abandoned');
    expect(await status(broken)).toBe('weaving');
    expect(await db.getSetting(env.DB, 'cobwebs_launched')).not.toBeNull();
    expect(first.reminders).toBe(0); // the sweep has the minute to itself
    const next = await runCron(env as any, day(10, 13) + 60_000);
    expect(next.reminders).toBe(1);
    expect(sends(3)).toHaveLength(1);
    void due;
  });

  it('dusts off once: today can be woven, and the old misses no longer count', async () => {
    const id = await rug([1, 2], { finish_at: day(23) } as any);
    await api(2, 'GET', '/api/me', day(6, 13));
    const dusted = await api(2, 'POST', `/api/habits/${id}/dust`, day(6, 14));
    expect(dusted.status).toBe(200);
    expect(dusted.body).toMatchObject({ status: 'weaving', checkable: [6] });
    expect((await db.getHabit(env.DB, id))!.next_reminder_at).not.toBeNull();
    await env.DB.prepare('UPDATE habits SET next_reminder_at = 1 WHERE id = ?').bind(id).run();
    await runCron(env as any, day(6, 21));
    expect(await status(id)).toBe('weaving');
    expect((await api(2, 'POST', `/api/habits/${id}/dust`, day(6, 21))).status).toBe(409);
    await api(2, 'GET', '/api/me', day(9, 13)); // rows 6–8 missed after dusting
    expect(await status(id)).toBe('abandoned');
    expect((await api(2, 'POST', `/api/habits/${id}/dust`, day(9, 14))).status).toBe(409);
  });

  it('weaves a storeroom rug again as a new rug from today, keeping the old one', async () => {
    const id = await rug([1, 2], { finish_at: day(23), reminder_min: 1230, colorway: 'firuzeh' } as any);
    await api(2, 'GET', '/api/me', day(6, 13));
    expect((await api(2, 'POST', `/api/habits/${id}/retry`, day(6, 13))).status).toBe(409); // still dustable
    await env.DB.prepare('UPDATE habits SET dusted_row = 6 WHERE id = ?').bind(id).run();
    const again = await api(2, 'POST', `/api/habits/${id}/retry`, day(6, 13));
    expect(again.status).toBe(201);
    expect(again.body).toMatchObject({ step: 'Read', days: 21, reminder: '20:30', colorway: 'firuzeh', kind: 'reading', status: 'weaving', startDate: addDays(DAY0, 5) });
    expect(await status(id)).toBe('abandoned');
    expect((await api(3, 'POST', `/api/habits/${id}/retry`, day(6, 13))).status).toBe(404);
  });

  it('never shares a cobwebbed rug, and closes a group whose every rug is cobwebbed', async () => {
    const id = await rug([1, 2], { finish_at: day(23) } as any);
    const ws = await db.createWorkshop(env.DB, 2, id, 0);
    await api(2, 'GET', '/api/me', day(6, 13));
    expect((await api(2, 'POST', `/api/habits/${id}/share`, day(6, 13), {})).status).toBe(409);
    expect((await api(3, 'GET', `/api/workshops/${ws.code}`, day(6, 13))).body).toMatchObject({ closed: 'empty', canJoin: false });
  });
});
