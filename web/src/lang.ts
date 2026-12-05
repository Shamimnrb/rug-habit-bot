// Language: English left-to-right, Persian right-to-left with a Persian font.
import { t, type MessageKey } from '../../shared/i18n';
import type { Lang } from '../../shared/types';

let current: Lang = 'en';

export function applyLang(lang: Lang): void {
  current = lang;
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'fa' ? 'rtl' : 'ltr';
  html.classList.toggle('fa', lang === 'fa');
}

export const lang = () => current;
export const tr = (key: MessageKey, vars?: Record<string, string | number>) => t(current, key, vars);
