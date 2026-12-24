import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { telegramTestHooks } from '../../worker/telegram';
import { zonedTimeToUtc } from '../../shared/time';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const NOW = zonedTimeToUtc(TZ, '2026-12-05', 9 * 60);
let calls: { method: string; payload: any }[] = [];

async function call(method: string, path: string, userId = 1, body?: unknown) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  const ctx = createExecutionContext();
  const png = body instanceof Uint8Array;
  const type = png ? (body[0] === 0xff ? 'image/jpeg' : 'image/png') : 'application/json';
  const res = await handleApi(new Request(`https://rug.example${path}`, {
    method, headers: { 'X-Telegram-Init-Data': auth, 'content-type': type },
    body: (body === undefined ? undefined : png ? body : JSON.stringify(body)) as any,
  }), env as any, ctx, NOW);
  await waitOnExecutionContext(ctx);
  return res;
}

async function makeHabit(step = 'Read 10 pages') {
  return (await call('POST', '/api/habits', 1, { step, days: 30, reminder: '08:00', colorway: 'madder', kind: 'reading' })).json<any>();
}

describe('sending my rug to a friend', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_p, method, payload) => {
      calls.push({ method, payload });
      if (method === 'sendPhoto') return { ok: true, result: { message_id: 77, date: 0, chat: { id: 1, type: 'private' }, photo: [{ file_id: 'small', file_unique_id: 's', width: 90, height: 90 }, { file_id: 'big', file_unique_id: 'b', width: 520, height: 900 }] } } as any;
      if (method === 'savePreparedInlineMessage') return { ok: true, result: { id: 'prep-1', expiration_date: 0 } } as any;
      return { ok: true, result: true } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users;');
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  it('prepares a message with the rug picture that the weaver can send to any chat', async () => {
    const habit = await makeHabit('Tea & <cake>');
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    calls = [];
    const res = await call('POST', `/api/habits/${habit.id}/share`, 1, {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ id: 'prep-1' });

    // The picture is uploaded quietly to get a Telegram file, then taken straight back out of the chat.
    const photo = calls.find((c) => c.method === 'sendPhoto')!;
    expect(photo.payload).toMatchObject({ chat_id: 1, disable_notification: true });
    expect(calls.find((c) => c.method === 'deleteMessage')!.payload).toMatchObject({ chat_id: 1, message_id: 77 });

    const prep = calls.find((c) => c.method === 'savePreparedInlineMessage')!.payload;
    expect(prep).toMatchObject({ user_id: 1, allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true });
    expect(prep.result).toMatchObject({ type: 'photo', photo_file_id: 'big', parse_mode: 'HTML' });
    expect(prep.result.caption).toContain('<b>Tea &amp; &lt;cake&gt;</b>');
    expect(prep.result.caption).toContain('1 of 30');
    expect(prep.result.reply_markup.inline_keyboard[0][0]).toEqual({ text: 'Weave your own rug', url: 'https://t.me/RajHabitBot?start=rug' });
  });

  it('has nothing to send before the first row is woven', async () => {
    const habit = await makeHabit();
    expect((await call('POST', `/api/habits/${habit.id}/share`, 1, {})).status).toBe(409);
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(0);
  });

  it("won't send someone else's rug", async () => {
    const habit = await makeHabit();
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    expect((await call('POST', `/api/habits/${habit.id}/share`, 2, {})).status).toBe(404);
  });

  /** The start of a PNG: its signature and a header saying how wide and tall it is. */
  function pngOf(width: number, height: number, extra = 64): Uint8Array {
    const b = new Uint8Array(33 + extra);
    b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
    new DataView(b.buffer).setUint32(16, width); new DataView(b.buffer).setUint32(20, height);
    return b;
  }

  /** The start of a JPEG: its start marker and a frame header (SOF0 or SOF2) with its height and width. */
  function jpegOf(width: number, height: number, sof = 0xc0): Uint8Array {
    const b = new Uint8Array(4 + 2 + 18 + 2 + 64);
    b.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]); // SOI + a 16-byte JFIF APP0
    const o = 20;
    b.set([0xff, sof, 0x00, 0x11, 0x08], o);
    new DataView(b.buffer).setUint16(o + 5, height); new DataView(b.buffer).setUint16(o + 7, width);
    return b;
  }

  it('takes the card as a JPEG too, which is eight times lighter to upload than the PNG', async () => {
    const habit = await finishedRug();
    for (const card of [jpegOf(1080, 1350), jpegOf(1080, 1350, 0xc2)]) {
      calls = [];
      expect((await call('POST', `/api/habits/${habit.id}/share`, 1, card)).status).toBe(200);
      const file = calls.find((c) => c.method === 'sendPhoto')!.payload.photo;
      expect(Array.from(new Uint8Array(await new Response((file as any).fileData).arrayBuffer()))).toEqual(Array.from(card));
    }
    const bad = await call('POST', `/api/habits/${habit.id}/share`, 1, jpegOf(1080, 1080));
    expect(bad.status).toBe(400);
    expect((await bad.json<any>()).error).toBe('image_invalid');
  });

  async function finishedRug() {
    const habit = await makeHabit();
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    await env.DB.prepare("UPDATE habits SET status = 'finished', finished_at = 1 WHERE id = ?").bind(habit.id).run();
    calls = [];
    return habit;
  }

  it("counts a late joiner's own rows in every caption", async () => {
    const habit = await makeHabit();
    await env.DB.prepare("UPDATE habits SET start_date = '2026-11-28', joined_on = '2026-12-01', status = 'finished', finished_at = 1, finished_msg_id = 55 WHERE id = ?").bind(habit.id).run();
    await env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, 4, 0)').bind(habit.id).run();
    calls = [];
    expect((await call('POST', `/api/habits/${habit.id}/share`, 1, pngOf(1080, 1350))).status).toBe(200);
    expect(calls.find((c) => c.method === 'savePreparedInlineMessage')!.payload.result.caption).toContain('1 of 27');
    expect(calls.find((c) => c.method === 'editMessageMedia')!.payload.media.caption).toContain("1 of 27 rows woven. Here's your rug.");
  });

  it("sends the app's own picture of a finished rug when it comes with one", async () => {
    const habit = await finishedRug();
    const card = pngOf(1080, 1350);
    const res = await call('POST', `/api/habits/${habit.id}/share`, 1, card);
    expect(res.status).toBe(200);
    const file = calls.find((c) => c.method === 'sendPhoto')!.payload.photo;
    const sent = new Uint8Array(await new Response((file as any).fileData).arrayBuffer());
    expect(Array.from(sent)).toEqual(Array.from(card));
  });

  it('refuses a picture that is not a share card, or a card for a rug still on the loom', async () => {
    const habit = await finishedRug();
    for (const bad of [pngOf(500, 500), new Uint8Array(100), pngOf(1080, 1350, 3 * 1024 * 1024)]) {
      const res = await call('POST', `/api/habits/${habit.id}/share`, 1, bad);
      expect(res.status).toBe(400);
      expect((await res.json<any>()).error).toBe('image_invalid');
    }
    const weaving = await makeHabit();
    await call('POST', `/api/habits/${weaving.id}/checkins`, 1, { day: 1 });
    calls = [];
    expect((await call('POST', `/api/habits/${weaving.id}/share`, 1, pngOf(1080, 1350))).status).toBe(409);
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(0);
  });

  it("puts the first share card into the finished rug's chat message, once", async () => {
    const habit = await makeHabit();
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    await env.DB.prepare("UPDATE habits SET status = 'finished', finished_msg_id = 55 WHERE id = ?").bind(habit.id).run();
    calls = [];
    expect((await call('POST', `/api/habits/${habit.id}/share`, 1, jpegOf(1080, 1350))).status).toBe(200);
    const edit = calls.filter((c) => c.method === 'editMessageMedia');
    expect(edit).toHaveLength(1);
    expect(edit[0].payload).toMatchObject({ chat_id: 1, message_id: 55, media: { type: 'photo', media: 'big', parse_mode: 'HTML' } });
    expect(edit[0].payload.media.caption).toContain('<b>Read 10 pages</b>');
    expect(edit[0].payload.reply_markup.inline_keyboard[0][0].web_app.url).toMatch(new RegExp(`#/rug/${habit.id}$`));
    calls = [];
    await call('POST', `/api/habits/${habit.id}/share`, 1, jpegOf(1080, 1350));
    expect(calls.filter((c) => c.method === 'editMessageMedia')).toHaveLength(0);
  });

  it("leaves the finished message alone when no card came (the plain rug picture is shared)", async () => {
    const habit = await makeHabit();
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    await env.DB.prepare("UPDATE habits SET status = 'finished', finished_msg_id = 55 WHERE id = ?").bind(habit.id).run();
    calls = [];
    await call('POST', `/api/habits/${habit.id}/share`, 1, {});
    expect(calls.filter((c) => c.method === 'editMessageMedia')).toHaveLength(0);
  });

  it('counts a share when the app says Send was tapped, not when a picture is merely prepared', async () => {
    await env.DB.exec('DELETE FROM events;');
    const habit = await makeHabit();
    await call('POST', `/api/habits/${habit.id}/checkins`, 1, { day: 1 });
    await call('POST', `/api/habits/${habit.id}/share`, 1, {});
    const count = async () => (await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE kind = 'share'").first<any>()).n;
    expect(await count()).toBe(0);
    expect((await call('POST', '/api/events', 1, { kind: 'share' })).status).toBe(204);
    expect(await count()).toBe(1);
  });
});
