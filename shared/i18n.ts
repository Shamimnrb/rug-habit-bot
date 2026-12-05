// Every word the bot and the screens say, in English and Persian.
import type { Lang } from './types';

const en = {
  welcome: "Welcome to the weaver's workshop. Each habit becomes a rug, and each day you do it, one row is woven.",
  open_rugs: 'Open my rugs',
  open_rug: 'Open my rug',
  reminder: "Time for today's row: {step}",
  reminder_many: "Time for today's rows:\n{steps}",
  done_button: 'Done ✓ — {step}',
  yesterday_button: 'I did it yesterday — {step}',
  row_woven: 'Row {day} woven.',
  day_closed: "That day's loom has closed — today's row is waiting.",
  last_call: "Your rug is waiting for today's row 🧶",
  finished: "{woven} of {days} rows woven. Here's your rug.",
  new_rug_in_app: 'Start a new rug in the workshop:',
};

const fa: Record<keyof typeof en, string> = {
  welcome: 'به کارگاه بافندگی خوش آمدی. هر عادت یک قالی می‌شود و هر روزی که انجامش بدهی، یک رج بافته می‌شود.',
  open_rugs: 'قالی‌هایم را باز کن',
  open_rug: 'قالی‌ام را باز کن',
  reminder: 'وقتِ رجِ امروز: {step}',
  reminder_many: 'وقتِ رج‌های امروز:\n{steps}',
  done_button: 'انجام شد ✓ — {step}',
  yesterday_button: 'دیروز انجامش دادم — {step}',
  row_woven: 'رج {day} بافته شد.',
  day_closed: 'دارِ آن روز بسته شده — رجِ امروز منتظر است.',
  last_call: 'رجِ امروزِ قالی‌ات منتظر است 🧶',
  finished: '{woven} رج از {days} رج بافته شد. این قالیِ توست.',
  new_rug_in_app: 'یک قالی تازه را در کارگاه شروع کن:',
};

export type MessageKey = keyof typeof en;
export const MESSAGES: Record<Lang, Record<MessageKey, string>> = { en, fa };

export function faDigits(s: string): string {
  return s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
}

export function t(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (_, k) => {
    const v = vars[k];
    if (v === undefined) return `{${k}}`;
    return typeof v === 'number' && lang === 'fa' ? faDigits(String(v)) : String(v);
  });
}

export function formatDate(lang: Lang, date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const locale = lang === 'fa' ? 'fa-IR-u-ca-persian' : 'en-GB';
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
}
