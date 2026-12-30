// The bot's brain: answers /start, handles the "Done ✓" buttons and sends rug pictures.
import { Api, Bot, InlineKeyboard, InputFile, type Context } from 'grammy';
import { t } from '../shared/i18n';
import { isHalfwayRow } from '../shared/rules';
import type { Lang } from '../shared/types';
import { joinInfo, langFromCode, setCheckin } from './api';
import * as db from './db';
import type { Env } from './env';
import { isAdmin } from './admin';
import { answerFeedback } from './feedback';
import { rescheduleUser } from './schedule';
import { getApi, telegramTestHooks } from './telegram';
import type { HabitView } from './views';

export { PICTURE_SCALE } from './picture';
import { appLink, rugCaption, rugPng } from './picture';
export { appLink };

/** Sends the rug as a picture, captioned with the habit's name in bold so it's clear which rug it is. Returns the message id. */
export async function sendRugPicture(env: Env, userId: number, habit: HabitView, line: string, lang: Lang): Promise<number> {
  const png = await rugPng(habit);
  const msg = await getApi(env).sendPhoto(userId, new InputFile(png, `rug-${habit.id}.png`), {
    caption: rugCaption(habit.step, line),
    parse_mode: 'HTML',
    reply_markup: new InlineKeyboard().webApp(t(lang, 'open_rug'), appLink(env, `rug/${habit.id}`)),
  });
  return msg.message_id;
}

/** The picture for a newly woven row, remembered so undoing the row can take it away. */
/** The caption under a woven row's picture, with a cheer when it is the row that passes the middle of the rug. */
export function rowWovenLine(habit: Pick<HabitView, 'days' | 'rows'>, day: number, lang: Lang): string {
  const line = t(lang, 'row_woven', { day, days: habit.days });
  return isHalfwayRow(habit, day) ? `${line}\n${t(lang, 'halfway')}` : line;
}

export async function sendRowPicture(env: Env, userId: number, habit: HabitView, day: number, lang: Lang): Promise<void> {
  const msgId = await sendRugPicture(env, userId, habit, rowWovenLine(habit, day, lang), lang);
  await db.setCheckinPicture(env.DB, habit.id, day, msgId);
}

export function reminderKeyboard(env: Env, lang: Lang, items: { habit: Pick<HabitView, 'id' | 'step'>; day: number; yesterday: boolean }[]): InlineKeyboard {
  const kb = new InlineKeyboard();
  // Done opens the app at the rug, where the weaver weaves that row: the little animation is the reward.
  // (Older messages with "c:<id>:<row>" buttons still work through the callback below.)
  for (const it of items) kb.webApp(t(lang, it.yesterday ? 'yesterday_button' : 'done_button', { step: it.habit.step }), appLink(env, `rug/${it.habit.id}/weave/${it.day}`)).row();
  return kb.webApp(t(lang, 'open_rugs'), appLink(env, 'rugs'));
}

/** A new weaver who came through a friend's link (/start inv_<code>): remember it and thank the friend. */
async function thankInviter(env: Env, userId: number, name: string, payload: string): Promise<void> {
  const code = /^inv_([a-z0-9]{8})$/.exec(payload)?.[1];
  if (!code) return;
  const inviter = await db.userByInviteCode(env.DB, code);
  if (!inviter || inviter.id === userId) return;
  await db.setInvitedBy(env.DB, userId, inviter.id);
  if (inviter.blocked) return;
  // A thank-you that fails (e.g. they blocked the bot since) must not spoil the newcomer's welcome.
  await getApi(env).sendMessage(inviter.id, t(inviter.lang, 'friend_joined', { name })).catch((e) => console.error('thank-you failed', e));
}

function createBot(env: Env, now: number): Bot {
  const id = Number(env.BOT_TOKEN.split(':')[0]) || 1;
  // botInfo is given up front so each wake-up skips a getMe round trip to Telegram.
  const bot = new Bot(env.BOT_TOKEN, {
    botInfo: { id, is_bot: true, first_name: 'Rug', username: 'rug_bot', can_join_groups: false, can_read_all_group_messages: false,
      supports_inline_queries: false, can_connect_to_business: false, has_main_web_app: false } as any,
  });
  if (telegramTestHooks.transformers.length) bot.api.config.use(...telegramTestHooks.transformers);

  const langOf = async (ctx: Context): Promise<Lang> => (await db.getUser(env.DB, ctx.from!.id))?.lang ?? langFromCode(ctx.from?.language_code);

  bot.command('start', async (ctx) => {
    const isNew = !(await db.getUser(env.DB, ctx.from!.id));
    await db.upsertUser(env.DB, ctx.from!.id, langFromCode(ctx.from?.language_code), now);
    if (ctx.from!.first_name) await db.setFirstName(env.DB, ctx.from!.id, ctx.from!.first_name);
    if (isNew) await thankInviter(env, ctx.from!.id, ctx.from!.first_name, String(ctx.match ?? ''));
    if ((await db.getUser(env.DB, ctx.from!.id))?.blocked) {
      // They had blocked the bot and came back: start reminding them again.
      await db.updateUser(env.DB, ctx.from!.id, { blocked: 0, blocked_at: null });
      await rescheduleUser(env.DB, ctx.from!.id, now);
    }
    const lang = await langOf(ctx);
    // Opened from a group habit's invite link: the invitation takes the welcome's place.
    const wsCode = /^ws_([a-z0-9]{8})$/.exec(String(ctx.match ?? ''))?.[1];
    if (wsCode && (await sendInvitation(env, ctx.api, ctx.from!.id, wsCode, isNew, lang, now))) {
      await db.noteSent(env.DB, ctx.from!.id, 'welcome', now);
      await ctx.api.setChatMenuButton({ chat_id: ctx.chat.id, menu_button: { type: 'web_app', text: t(lang, 'open_rugs'), web_app: { url: appLink(env, 'rugs') } } });
      return;
    }
    // A newcomer gets one button that starts their first rug; someone with rugs goes to them.
    const hasRug = (await db.listHabits(env.DB, ctx.from!.id)).length > 0;
    const button = hasRug ? new InlineKeyboard().webApp(t(lang, 'open_rugs'), appLink(env, 'rugs')) : new InlineKeyboard().webApp(t(lang, 'start_first_rug'), appLink(env, 'new'));
    if (hasRug) await ctx.reply(t(lang, 'welcome'), { reply_markup: button });
    else await sendIntro(env, ctx.api, ctx.chat.id, lang, button);
    await db.noteSent(env.DB, ctx.from!.id, 'welcome', now);
    await ctx.api.setChatMenuButton({ chat_id: ctx.chat.id, menu_button: { type: 'web_app', text: t(lang, 'open_rugs'), web_app: { url: appLink(env, 'rugs') } } });
  });

  // For the owner only, and not in the command menu: the welcome a newcomer gets, so it can be seen without a new account.
  // "/intro en" or "/intro fa" picks the language; plain "/intro" uses the owner's own.
  bot.command('intro', async (ctx) => {
    if (!isAdmin(env, ctx.from!.id)) return;
    const asked = String(ctx.match ?? '').trim();
    const lang: Lang = asked === 'en' || asked === 'fa' ? asked : await langOf(ctx);
    await sendIntro(env, ctx.api, ctx.chat.id, lang, new InlineKeyboard().webApp(t(lang, 'start_first_rug'), appLink(env, 'new')));
  });

  bot.command('new', async (ctx) => {
    const lang = await langOf(ctx);
    await ctx.reply(t(lang, 'new_rug_in_app'), { reply_markup: new InlineKeyboard().webApp(t(lang, 'open_rugs'), appLink(env, 'new')) });
  });

  bot.callbackQuery(/^c:(\d+):(\d+)$/, async (ctx) => {
    const lang = await langOf(ctx);
    const r = await setCheckin(env, ctx.from.id, Number(ctx.match[1]), Number(ctx.match[2]), true, now, 'chat');
    if (!r.ok) {
      await ctx.answerCallbackQuery(r.code === 'day_closed' ? { text: t(lang, 'day_closed') } : {});
      return;
    }
    if (!r.newlyWoven) {
      await ctx.answerCallbackQuery();
      return;
    }
    const day = Number(ctx.match[2]);
    await ctx.answerCallbackQuery({ text: t(lang, 'row_woven', { day, days: r.habit.days }) });
    await sendRowPicture(env, ctx.from.id, r.habit, day, lang);
    await afterWoven.run(env, ctx.from.id, r.habit, now);
  });

  // The owner's Reply to a message someone sent her from the app goes back to them.
  bot.on('message:text', async (ctx, next) => {
    const replyTo = ctx.message.reply_to_message?.message_id;
    if (replyTo && ctx.chat.type === 'private' && (await answerFeedback(env, ctx.from.id, replyTo, ctx.message.text, now))) return;
    await next();
  });

  bot.catch((err) => console.error('bot error', err.error));
  return bot;
}

/** Extra work after a row is woven from the chat (the clock module adds "finish the rug if this was the last row"). */
export const afterWoven: { hooks: ((env: Env, userId: number, habit: HabitView, now: number) => Promise<void>)[]; run: (env: Env, userId: number, habit: HabitView, now: number) => Promise<void> } = {
  hooks: [],
  async run(env, userId, habit, now) { for (const h of this.hooks) await h(env, userId, habit, now); },
};

export async function handleTelegram(request: Request, env: Env, _ctx: ExecutionContext, now = Date.now()): Promise<Response> {
  if (request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  const update = await request.json().catch(() => null);
  if (!update) return new Response('bad request', { status: 400 });
  try {
    await createBot(env, now).handleUpdate(update as any);
  } catch (e) {
    console.error('update failed', e); // answer 200 anyway so Telegram doesn't retry forever
  }
  return new Response('ok');
}

/**
 * One-time connection to Telegram, called after each deploy (see docs/deploy.md).
 * The Worker uses its own stored bot token, so the token never has to leave Cloudflare.
 */
/** The text on the bot's profile in Telegram: what people read before they press Start. */
export const BOT_DESCRIPTION = `عادت‌هات رو رج به رج بباف 🧶
اینجا هر عادت یه قالیه. هر روز که کارت رو انجام بدی، یه رج به قالیت اضافه می‌شه. یه روز جا موند؟ قالی ادامه داره، زندگی هم همینطور.
کوچیک انجامش بده، ولی هر روز.
------------------------------
این مینی‌اپ فقط قراره یه همراه ساده باشه که کمکت کنه عادت‌های جدید بسازی. اگه ایده‌ای برای بهتر کردنش داری، توی اپ از تنظیمات بزن روی «پیام به سازنده‌ی رج».`;
export const BOT_SHORT_DESCRIPTION = 'عادت‌هات رو رج به رج بباف. هر روز که انجامش بدی، یه رج به قالیت اضافه می‌شه 🧶';

/** What people whose Telegram is in English read instead. */
export const BOT_DESCRIPTION_EN = `Weave your habits, row by row 🧶
Here every habit is a rug. Each day you do your small thing, one row is woven. Missed a day? The rug goes on. So does life.
Do it small. Do it every day.
(A raj is one row of knots in a Persian rug.)
------------------------------
This mini app is just a simple companion to help you build new habits. Have an idea to make it better? In the app, Settings → «Message the maker».`;
export const BOT_SHORT_DESCRIPTION_EN = 'Weave your habits, row by row. Each day you do it, one row is added to your rug 🧶';

export async function handleSetup(request: Request, env: Env): Promise<Response> {
  if (request.headers.get('X-Setup-Secret') !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
  const origin = new URL(request.url).origin;
  const api = getApi(env);
  await api.setWebhook(`${origin}/telegram/webhook`, { secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  await api.setChatMenuButton({ menu_button: { type: 'web_app', text: t('en', 'open_rugs'), web_app: { url: `${origin}/#/rugs` } } });
  await api.setMyCommands([{ command: 'start', description: 'Open the workshop' }, { command: 'new', description: 'Start a new rug' }]);
  await api.setMyCommands([{ command: 'start', description: 'کارگاه را باز کن' }, { command: 'new', description: 'یک قالی تازه' }], { language_code: 'fa' });
  // English is the default, for every language but Persian, as in the app itself; Persian Telegram gets its own text.
  await api.setMyDescription(BOT_DESCRIPTION_EN);
  await api.setMyShortDescription(BOT_SHORT_DESCRIPTION_EN);
  await api.setMyDescription(BOT_DESCRIPTION, { language_code: 'fa' });
  await api.setMyShortDescription(BOT_SHORT_DESCRIPTION, { language_code: 'fa' });
  // An older English-only text would hide nothing now, but it is cleared so the default is the one place to change.
  await api.setMyDescription('', { language_code: 'en' });
  await api.setMyShortDescription('', { language_code: 'en' });
  return Response.json({ ok: true, webhook: `${origin}/telegram/webhook` });
}

/**
 * A newcomer's welcome: the intro film in their language with the welcome under it and the button that starts
 * their first rug. The first time, Telegram fetches the film from our /intro/ files; after that we send its own
 * copy by id. If the film cannot be sent, the plain welcome goes instead, so nobody is left without one.
 */
async function sendIntro(env: Env, api: Api, chatId: number, lang: Lang, button: InlineKeyboard, caption = t(lang, 'welcome')): Promise<void> {
  const key = `intro_video_${lang}`;
  const saved = await db.getSetting(env.DB, key);
  try {
    const msg = await api.sendVideo(chatId, saved ?? `${env.APP_URL}/intro/raj-intro-${lang}.mp4`, {
      caption, reply_markup: button, width: 1080, height: 1920, duration: 31, supports_streaming: true,
    });
    if (!saved && msg.video?.file_id) await db.setSetting(env.DB, key, msg.video.file_id);
  } catch (e) {
    console.error('intro film not sent', e);
    if (saved) await db.setSetting(env.DB, key, null);
    await api.sendMessage(chatId, caption, { reply_markup: button });
  }
}

/**
 * Someone opened a group habit's invite link. A newcomer gets the intro film with the invitation as its caption
 * (one message, not two); anyone else gets the invitation itself. Someone already in the group is taken to their rug,
 * and a group that can't take anyone says so. False for an unknown code, so the usual welcome goes instead.
 */
async function sendInvitation(env: Env, api: Api, userId: number, code: string, isNew: boolean, lang: Lang, now: number): Promise<boolean> {
  const user = await db.getUser(env.DB, userId);
  const info = user && (await joinInfo(env, code, user, now));
  if (!user || !info) return false;
  if (info.mine) {
    await api.sendMessage(userId, t(lang, 'ws_already', { step: info.step }), { reply_markup: new InlineKeyboard().webApp(t(lang, 'open_rug'), appLink(env, `rug/${info.mine}`)) });
    return true;
  }
  if (isNew) {
    const ws = await db.workshopByCode(env.DB, code);
    if (ws && ws.created_by !== userId) await db.setInvitedBy(env.DB, userId, ws.created_by);
  }
  if (!info.canJoin) {
    await api.sendMessage(userId, t(lang, 'ws_closed'), { reply_markup: new InlineKeyboard().webApp(t(lang, 'new_rug'), appLink(env, 'new')) });
    return true;
  }
  const text = t(lang, 'ws_invite', { name: info.inviter, step: info.step, days: info.days, row: info.joinRow });
  const button = new InlineKeyboard().webApp(t(lang, 'ws_join_button'), appLink(env, `join/${code}`));
  if (isNew) await sendIntro(env, api, userId, lang, button, text);
  else await api.sendMessage(userId, text, { reply_markup: button });
  return true;
}
