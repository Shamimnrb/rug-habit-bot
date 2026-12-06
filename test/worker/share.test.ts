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
  const res = await handleApi(new Request(`https://rug.example${path}`, {
    method, headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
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
});
