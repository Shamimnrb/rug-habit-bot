// "Send my rug": Telegram can only share a message the bot has prepared, holding a picture Telegram already has.
// So the rug is uploaded to the weaver's own chat without a sound, taken straight back out, and the prepared
// message points at that upload. Telegram then shows the weaver a chat picker; nothing is sent until they choose.
import { ownRows } from '../shared/rules';
import { InputFile } from 'grammy';
import { t } from '../shared/i18n';
import { BOT_USERNAME, type Lang } from '../shared/types';
import type { Env } from './env';
import * as db from './db';
import { appLink, escapeHtml, rugCaption, rugPng } from './picture';
import { getApi } from './telegram';
import type { HabitView } from './views';

/** The app's share card: a PNG or JPEG of exactly 1080×1350 and at most 3 MB. Anything else is refused. */
export const CARD = { w: 1080, h: 1350, maxBytes: 3 * 1024 * 1024 };

/** Width and height from a PNG header or a JPEG frame header, or null when it is neither. */
function imageSize(b: Uint8Array): { w: number; h: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 33 && png.every((x, i) => b[i] === x)) return { w: v.getUint32(16), h: v.getUint32(20) };
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  // JPEG: walk the segments to the frame header (SOF0–SOF15, except DHT/JPG/DAC), which holds the size.
  for (let i = 2; i + 9 <= b.length;) {
    if (b[i] !== 0xff) return null;
    const m = b[i + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: v.getUint16(i + 5), w: v.getUint16(i + 7) };
    i += 2 + v.getUint16(i + 2);
  }
  return null;
}

export function isShareCard(b: Uint8Array): boolean {
  if (b.length > CARD.maxBytes) return false;
  const size = imageSize(b);
  return !!size && size.w === CARD.w && size.h === CARD.h;
}

export async function prepareRugShare(env: Env, userId: number, habit: HabitView, lang: Lang, card?: Uint8Array): Promise<string> {
  const api = getApi(env);
  const sent = await api.sendPhoto(userId, new InputFile(card ?? (await rugPng(habit)), `rug-${habit.id}.${card && card[0] === 0xff ? 'jpg' : 'png'}`), { disable_notification: true });
  await api.deleteMessage(userId, sent.message_id).catch(() => {});
  const biggest = sent.photo[sent.photo.length - 1];
  // The first card made for a finished rug also takes the place of its plain picture in the chat, so the chat keeps the nicer one.
  if (card && habit.status === 'finished') await swapFinishedPicture(env, userId, habit, lang, biggest.file_id).catch((e) => console.error('swap failed', e));
  const key = habit.status === 'finished' ? 'share_caption_done' : 'share_caption';
  const prepared = await api.savePreparedInlineMessage(userId, {
    type: 'photo', id: `rug-${habit.id}-${habit.woven}`, photo_file_id: biggest.file_id, parse_mode: 'HTML',
    caption: t(lang, key, { step: escapeHtml(habit.step), woven: habit.woven, days: ownRows(habit.rows) }), // a late joiner's kilim isn't theirs to count
    reply_markup: { inline_keyboard: [[{ text: t(lang, 'share_button'), url: `https://t.me/${BOT_USERNAME}?start=rug` }]] },
  }, { allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true });
  return prepared.id;
}

async function swapFinishedPicture(env: Env, userId: number, habit: HabitView, lang: Lang, fileId: string): Promise<void> {
  const msgId = await db.takeFinishedMsg(env.DB, habit.id);
  if (!msgId) return;
  await getApi(env).editMessageMedia(userId, msgId, {
    type: 'photo', media: fileId, parse_mode: 'HTML',
    caption: rugCaption(habit.step, habit.joinedRow > 1 ? t(lang, 'finished_own', { woven: habit.woven, own: ownRows(habit.rows) }) : t(lang, 'finished', { woven: habit.woven, days: habit.days })),
  }, { reply_markup: { inline_keyboard: [[{ text: t(lang, 'open_rug'), web_app: { url: appLink(env, `rug/${habit.id}`) } }]] } });
}
