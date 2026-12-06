// "Send my rug": Telegram can only share a message the bot has prepared, holding a picture Telegram already has.
// So the rug is uploaded to the weaver's own chat without a sound, taken straight back out, and the prepared
// message points at that upload. Telegram then shows the weaver a chat picker; nothing is sent until they choose.
import { InputFile } from 'grammy';
import { t } from '../shared/i18n';
import { BOT_USERNAME, type Lang } from '../shared/types';
import type { Env } from './env';
import { escapeHtml, rugPng } from './picture';
import { getApi } from './telegram';
import type { HabitView } from './views';

export async function prepareRugShare(env: Env, userId: number, habit: HabitView, lang: Lang): Promise<string> {
  const api = getApi(env);
  const sent = await api.sendPhoto(userId, new InputFile(await rugPng(habit), `rug-${habit.id}.png`), { disable_notification: true });
  await api.deleteMessage(userId, sent.message_id).catch(() => {});
  const biggest = sent.photo[sent.photo.length - 1];
  const key = habit.status === 'finished' ? 'share_caption_done' : 'share_caption';
  const prepared = await api.savePreparedInlineMessage(userId, {
    type: 'photo', id: `rug-${habit.id}-${habit.woven}`, photo_file_id: biggest.file_id, parse_mode: 'HTML',
    caption: t(lang, key, { step: escapeHtml(habit.step), woven: habit.woven, days: habit.days }),
    reply_markup: { inline_keyboard: [[{ text: t(lang, 'share_button'), url: `https://t.me/${BOT_USERNAME}?start=rug` }]] },
  }, { allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true });
  return prepared.id;
}
