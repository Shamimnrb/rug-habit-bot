// The weekday picker: seven small chips, the week starting on Saturday in Persian and Monday in English.
// Values are JavaScript day numbers (Sunday 0 … Saturday 6); the chosen days become one number with a bit per day.
import type { MessageKey } from '../../shared/i18n';
import { h } from './dom';
import { lang, tr } from './lang';

const ORDER = { fa: [6, 0, 1, 2, 3, 4, 5], en: [1, 2, 3, 4, 5, 6, 0] } as const;

export function weekdayPicker(mask: number): { field: HTMLElement; value: () => number } {
  const hint = h('p', { class: 'weekdays-hint' });
  const chips = ORDER[lang()].map((d) =>
    h('label', { class: 'choice weekday-choice' },
      h('input', { type: 'checkbox', name: 'weekday', value: String(d), checked: !!(mask & (1 << d)) }),
      tr(`wd_${d}` as MessageKey)));
  const field = h('fieldset', { class: 'field' }, h('legend', {}, tr('weekdays_label')), h('div', { class: 'choices weekdays' }, ...chips), hint);
  const value = () => {
    let m = 0;
    field.querySelectorAll<HTMLInputElement>('input[name="weekday"]:checked').forEach((i) => (m |= 1 << Number(i.value)));
    hint.textContent = m ? '' : tr('weekdays_hint');
    return m;
  };
  return { field, value };
}
