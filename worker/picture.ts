// The rug as a picture for Telegram: shared by the chat messages and by "Send my rug".
import { drawLoomPicture } from '../shared/pixels';
import { encodePng } from '../shared/png';
import type { HabitView } from './views';

export const PICTURE_SCALE = 2;

export function rugPng(habit: HabitView): Promise<Uint8Array> {
  return encodePng(drawLoomPicture(habit.rows, habit.days, habit.colorway, habit.scene), PICTURE_SCALE);
}

/** Captions use Telegram's HTML, so text the weaver typed must not be read as tags. */
export const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A rug picture's caption: the habit's name in bold, then one line. */
export const rugCaption = (step: string, line: string) => `<b>${escapeHtml(step)}</b>\n${line}`;

export function appLink(env: { APP_URL: string }, route: string): string {
  return `${env.APP_URL.replace(/\/$/, '')}/#/${route}`;
}
