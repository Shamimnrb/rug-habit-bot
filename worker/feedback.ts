// Messages to the maker: written in the app, delivered by the bot to the owner's own chat. Her Telegram
// Reply to one of them goes back to that person from Raj itself. Neither ever sees the other's account,
// and the words are never stored: only who wrote, when, and which message in her chat carried it.
import { GrammyError, InlineKeyboard } from 'grammy';
import { t } from '../shared/i18n';
import { isAdmin } from './admin';
import * as db from './db';
import type { Env } from './env';
import { appLink } from './picture';
import { rescheduleUser } from './schedule';
import { getApi } from './telegram';

export const FEEDBACK_MAX = 1000;
export const FEEDBACK_PER_DAY = 5;
const DAY = 24 * 3600_000;

export type FeedbackResult = { ok: true } | { ok: false; status: number; code: string };

export async function sendFeedback(env: Env, user: db.User, raw: unknown, now: number): Promise<FeedbackResult> {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || Array.from(text).length > FEEDBACK_MAX) return { ok: false, status: 400, code: 'text_invalid' };
  const owner = Number(env.ADMIN_ID?.trim());
  if (!owner) return { ok: false, status: 503, code: 'no_owner' };
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE user_id = ? AND at > ?').bind(user.id, now - DAY).first<{ n: number }>();
  if ((recent?.n ?? 0) >= FEEDBACK_PER_DAY) return { ok: false, status: 429, code: 'too_many' };

  // The person by their join number among everyone but the owner, as on the dashboard, and their first name.
  const people = (await env.DB.prepare('SELECT id FROM users ORDER BY created_at, id').all<{ id: number }>()).results.filter((u) => !isAdmin(env, u.id));
  const person = people.findIndex((u) => u.id === user.id) + 1;
  const rugs = (await env.DB.prepare('SELECT COUNT(*) AS n FROM habits WHERE user_id = ? AND deleted = 0').bind(user.id).first<{ n: number }>())?.n ?? 0;
  const ownerLang = (await db.getUser(env.DB, owner))?.lang ?? 'en';
  const name = user.first_name?.trim() || '—';
  const sent = await getApi(env).sendMessage(owner, t(ownerLang, 'fb_to_owner', { name, person: person || '—', rugs, text }));
  await env.DB.prepare('INSERT INTO feedback (user_id, at, owner_msg_id) VALUES (?, ?, ?)').bind(user.id, now, sent.message_id).run();
  return { ok: true };
}

/** The owner replied to a message in her chat. If it carried someone's feedback, send them her answer. */
export async function answerFeedback(env: Env, fromId: number, replyTo: number, text: string, now: number): Promise<boolean> {
  if (!isAdmin(env, fromId) || !text.trim()) return false;
  const row = await env.DB.prepare('SELECT user_id FROM feedback WHERE owner_msg_id = ? ORDER BY id DESC LIMIT 1').bind(replyTo).first<{ user_id: number }>();
  const person = row && (await db.getUser(env.DB, row.user_id));
  if (!person) return false;
  const ownerLang = (await db.getUser(env.DB, fromId))?.lang ?? 'en';
  const api = getApi(env);
  const answer = t(person.lang, 'fb_reply', { text: text.trim() });
  if (answer.length > 4096) { await api.sendMessage(fromId, t(ownerLang, 'fb_too_long')); return true; } // Telegram's limit
  try {
    await api.sendMessage(person.id, answer, {
      reply_markup: new InlineKeyboard().webApp(t(person.lang, 'fb_write_back'), appLink(env, 'feedback')),
    });
    await api.sendMessage(fromId, t(ownerLang, 'fb_delivered'), { reply_parameters: { message_id: replyTo, allow_sending_without_reply: true } });
  } catch (e) {
    if (!(e instanceof GrammyError && e.error_code === 403)) throw e;
    await db.updateUser(env.DB, person.id, { blocked: 1, blocked_at: now });
    await rescheduleUser(env.DB, person.id, now);
    await api.sendMessage(fromId, t(ownerLang, 'fb_blocked'));
  }
  return true;
}
