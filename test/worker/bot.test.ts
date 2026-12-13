import { env, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { InputFile } from 'grammy';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import worker from '../../worker/index';
import { handleTelegram, rowWovenLine } from '../../worker/bot';
import { telegramTestHooks } from '../../worker/telegram';
import { handleApi } from '../../worker/api';
import { zonedTimeToUtc } from '../../shared/time';
import { MESSAGES } from '../../shared/i18n';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const NOW = zonedTimeToUtc(TZ, '2026-12-05', 9 * 60);
type Call = { method: string; payload: any };
let calls: Call[] = [];

function update(extra: object) {
  return { update_id: Math.floor(Math.random() * 1e9), ...extra };
}
async function send(upd: object, now = NOW, secret = 'test-secret') {
  const ctx = createExecutionContext();
  const req = new Request('https://rug.example/telegram/webhook', {
    method: 'POST', headers: { 'content-type': 'application/json', 'X-Telegram-Bot-Api-Secret-Token': secret }, body: JSON.stringify(upd),
  });
  const res = await handleTelegram(req, env as any, ctx, now);
  await waitOnExecutionContext(ctx);
  return res;
}
const from = (id: number, language_code = 'en') => ({ id, is_bot: false, first_name: 'Shirin', language_code });
const callback = (userId: number, data: string) =>
  update({ callback_query: { id: String(Math.random()), from: from(userId), chat_instance: '1', data, message: { message_id: 5, date: 0, chat: { id: userId, type: 'private' } } } });

async function makeHabit(userId = 1, step = 'Read 10 pages') {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  const req = new Request('https://rug.example/api/habits', {
    method: 'POST', headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' },
    body: JSON.stringify({ step, days: 30, reminder: '08:00', colorway: 'madder', kind: 'reading' }),
  });
  return { habit: await (await handleApi(req, env as any, createExecutionContext(), NOW)).json<any>(), auth };
}

async function undo(habitId: number, day: number, auth: string) {
  const ctx = createExecutionContext();
  const res = await handleApi(new Request(`https://rug.example/api/habits/${habitId}/checkins/${day}`, {
    method: 'DELETE', headers: { 'X-Telegram-Init-Data': auth },
  }), env as any, ctx, NOW);
  await waitOnExecutionContext(ctx);
  return res;
}

describe('bot', () => {
  beforeEach(async () => {
    calls = [];
    telegramTestHooks.transformers = [async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: method === 'sendPhoto' ? { message_id: 42 } : method === 'sendMessage' ? { message_id: 1 } : true } as any;
    }];
    await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM users; DELETE FROM settings;');
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (1, 'en', ?, 1, 0)").bind(TZ).run();
  });
  afterEach(() => { telegramTestHooks.transformers = []; });

  const startCmd = (id: number, lang = 'en') =>
    update({ message: { message_id: 1, date: 0, chat: { id, type: 'private' }, from: from(id, lang), text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] } });

  const introCmd = (id: number, arg = '') => {
    const text = arg ? `/intro ${arg}` : '/intro';
    return update({ message: { message_id: 1, date: 0, chat: { id, type: 'private' }, from: from(id), text, entities: [{ type: 'bot_command', offset: 0, length: 6 }] } });
  };

  it("/intro shows the owner the newcomer's welcome film, in their language or the one asked for", async () => {
    // User 1 is the owner (ADMIN_ID) and already has a rug, so /start would never show them the film.
    await makeHabit(1);
    calls = [];
    await send(introCmd(1));
    const first = calls.find((c) => c.method === 'sendVideo')!;
    expect(first.payload.video).toBe(`${env.APP_URL}/intro/raj-intro-en.mp4`);
    expect(first.payload.caption).toBe(MESSAGES.en.welcome);
    expect(first.payload.reply_markup.inline_keyboard.flat()[0].text).toBe(MESSAGES.en.start_first_rug);
    calls = [];
    await send(introCmd(1, 'fa'));
    expect(calls.find((c) => c.method === 'sendVideo')!.payload.video).toBe(`${env.APP_URL}/intro/raj-intro-fa.mp4`);
  });

  it('/intro does nothing for anyone but the owner', async () => {
    await env.DB.prepare("INSERT INTO users (id, lang, tz, tz_set, created_at) VALUES (8, 'en', ?, 1, 0)").bind(TZ).run();
    await send(introCmd(8));
    expect(calls.filter((c) => c.method === 'sendVideo' || c.method === 'sendMessage')).toHaveLength(0);
  });

  it('welcomes a Persian speaker in Persian and remembers them', async () => {
    await send(startCmd(7, 'fa'));
    const u = await env.DB.prepare('SELECT last_call, last_msg_kind, last_msg_at FROM users WHERE id = 7').first<any>();
    expect(u).toEqual({ last_call: 0, last_msg_kind: 'welcome', last_msg_at: NOW });
    const msg = calls.find((c) => c.method === 'sendVideo')!;
    expect(msg.payload.caption).toBe(MESSAGES.fa.welcome);
    expect((await env.DB.prepare('SELECT lang FROM users WHERE id = 7').first<any>()).lang).toBe('fa');
  });

  it('welcomes a newcomer with the intro film in their language, the welcome under it and one button that starts their first rug', async () => {
    await send(startCmd(7, 'fa'));
    expect(calls.filter((c) => c.method === 'sendMessage')).toHaveLength(0);
    const msg = calls.find((c) => c.method === 'sendVideo')!;
    expect(msg.payload.video).toBe(`${env.APP_URL}/intro/raj-intro-fa.mp4`);
    expect(msg.payload).toMatchObject({ width: 1080, height: 1920, supports_streaming: true });
    expect(msg.payload.caption).not.toContain('۱.'); // no instruction list any more
    const buttons = msg.payload.reply_markup.inline_keyboard.flat();
    expect(buttons).toHaveLength(1);
    expect(buttons[0].text).toBe(MESSAGES.fa.start_first_rug);
    expect(buttons[0].web_app.url).toMatch(/#\/new$/);
  });

  it('sends the English film to everyone else, and reuses Telegram\'s copy once it has one', async () => {
    telegramTestHooks.transformers = [async (_prev, method, payload) => {
      calls.push({ method, payload });
      return { ok: true, result: method === 'sendVideo' ? { message_id: 3, video: { file_id: `VID_${(payload as any).video.slice(-6, -4)}` } } : true } as any;
    }];
    await send(startCmd(7, 'en'));
    await send(startCmd(8, 'de'));
    await send(startCmd(9, 'fa'));
    await send(startCmd(10, 'fa'));
    expect(calls.filter((c) => c.method === 'sendVideo').map((c) => c.payload.video)).toEqual([
      `${env.APP_URL}/intro/raj-intro-en.mp4`, 'VID_en', `${env.APP_URL}/intro/raj-intro-fa.mp4`, 'VID_fa',
    ]);
  });

  it('falls back to the plain welcome if the film cannot be sent, and forgets a copy Telegram no longer has', async () => {
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('intro_video_en', 'VID_gone')").run();
    telegramTestHooks.transformers = [async (_prev, method, payload) => {
      calls.push({ method, payload });
      if (method === 'sendVideo') return { ok: false, error_code: 400, description: 'Bad Request: wrong file identifier' } as any;
      return { ok: true, result: { message_id: 1 } } as any;
    }];
    await send(startCmd(7, 'en'));
    const msg = calls.find((c) => c.method === 'sendMessage')!;
    expect(msg.payload.text).toBe(MESSAGES.en.welcome);
    expect(msg.payload.reply_markup.inline_keyboard.flat()[0].text).toBe(MESSAGES.en.start_first_rug);
    expect(await env.DB.prepare("SELECT value FROM settings WHERE key = 'intro_video_en'").first()).toBeNull();
  });

  it('opens My rugs on /start for someone who already has a rug', async () => {
    await makeHabit(1);
    calls = [];
    await send(update({ message: { message_id: 1, date: 0, chat: { id: 1, type: 'private' }, from: from(1), text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] } }));
    const buttons = calls.find((c) => c.method === 'sendMessage')!.payload.reply_markup.inline_keyboard.flat();
    expect(buttons.map((b: any) => b.text)).toEqual([MESSAGES.en.open_rugs]);
    expect(buttons[0].web_app.url).toMatch(/#\/rugs$/);
  });

  it('cheers the halfway row in the chat picture too, in both languages', () => {
    const rug = (done: number) => ({ days: 30, rows: Array.from({ length: 30 }, (_, i) => (i < done ? 'done' : 'future')) }) as any;
    expect(rowWovenLine(rug(15), 15, 'en')).toBe('Row 15 of 30 woven.\nHalfway there! Greaaat!');
    expect(rowWovenLine(rug(15), 15, 'fa')).toBe('رج ۱۵ از ۳۰ رو بافتی.\nنصف راهو اومدی! ایول!');
    expect(rowWovenLine(rug(14), 14, 'en')).toBe('Row 14 of 30 woven.');
  });

  it('weaves today from the Done button and sends the rug picture', async () => {
    const { habit } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    const photos = calls.filter((c) => c.method === 'sendPhoto');
    expect(photos).toHaveLength(1);
    expect(photos[0].payload.caption).toBe('<b>Read 10 pages</b>\nRow 1 of 30 woven.');
    expect(photos[0].payload.parse_mode).toBe('HTML');
    const file = photos[0].payload.photo as InputFile;
    const bytes = new Uint8Array(await new Response((file as any).fileData).arrayBuffer());
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(await env.DB.prepare('SELECT count(*) AS n FROM checkins').first<any>()).toEqual({ n: 1 });
  });

  it('ignores a double tap: one picture only', async () => {
    const { habit } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    await send(callback(1, `c:${habit.id}:1`));
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(1);
  });

  it('answers a stale button gently, without a picture', async () => {
    const { habit } = await makeHabit();
    const later = zonedTimeToUtc(TZ, '2026-12-09', 15 * 60);
    const res = await send(callback(1, `c:${habit.id}:1`), later);
    expect(res.status).toBe(200);
    expect(calls.filter((c) => c.method === 'sendPhoto')).toHaveLength(0);
    expect(calls.find((c) => c.method === 'answerCallbackQuery')!.payload.text).toBe(MESSAGES.en.day_closed);
  });

  it('sends the picture when a row is woven in the app too', async () => {
    expect(worker).toBeDefined(); // importing the Worker registers the picture hook
    const { habit, auth } = await makeHabit();
    const ctx = createExecutionContext();
    const req = new Request(`https://rug.example/api/habits/${habit.id}/checkins`, {
      method: 'POST', headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' }, body: JSON.stringify({ day: 1 }),
    });
    await handleApi(req, env as any, ctx, NOW);
    await waitOnExecutionContext(ctx);
    const photos = calls.filter((c) => c.method === 'sendPhoto');
    expect(photos).toHaveLength(1);
    expect(photos[0].payload.chat_id).toBe(1);
  });

  it('names the habit safely in the caption, whatever the weaver typed', async () => {
    const { habit } = await makeHabit(1, 'Tea & <cake>');
    await send(callback(1, `c:${habit.id}:1`));
    expect(calls.find((c) => c.method === 'sendPhoto')!.payload.caption).toBe('<b>Tea &amp; &lt;cake&gt;</b>\nRow 1 of 30 woven.');
  });

  it('takes the picture away when a row woven from the chat is undone', async () => {
    const { habit, auth } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    await undo(habit.id, 1, auth);
    const del = calls.filter((c) => c.method === 'deleteMessage');
    expect(del).toHaveLength(1);
    expect(del[0].payload).toMatchObject({ chat_id: 1, message_id: 42 });
  });

  it('takes the picture away when a row woven in the app is undone', async () => {
    expect(worker).toBeDefined();
    const { habit, auth } = await makeHabit();
    const ctx = createExecutionContext();
    await handleApi(new Request(`https://rug.example/api/habits/${habit.id}/checkins`, {
      method: 'POST', headers: { 'X-Telegram-Init-Data': auth, 'content-type': 'application/json' }, body: JSON.stringify({ day: 1 }),
    }), env as any, ctx, NOW);
    await waitOnExecutionContext(ctx);
    await undo(habit.id, 1, auth);
    expect(calls.filter((c) => c.method === 'deleteMessage').map((c) => c.payload.message_id)).toEqual([42]);
  });

  it('undoes quietly when the picture is already gone', async () => {
    const { habit, auth } = await makeHabit();
    await send(callback(1, `c:${habit.id}:1`));
    telegramTestHooks.transformers = [async (_p, method, payload) => {
      calls.push({ method, payload });
      if (method === 'deleteMessage') return { ok: false, error_code: 400, description: 'Bad Request: message to delete not found' } as any;
      return { ok: true, result: true } as any;
    }];
    const res = await undo(habit.id, 1, auth);
    expect(res.status).toBe(200);
    expect(await env.DB.prepare('SELECT count(*) AS n FROM checkins').first<any>()).toEqual({ n: 0 });
  });

  it('refuses webhook calls without the secret', async () => {
    const res = await send(update({}), NOW, 'wrong');
    expect(res.status).toBe(403);
  });
});
