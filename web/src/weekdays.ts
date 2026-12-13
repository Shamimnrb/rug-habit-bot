// Which days a rug is woven: every day, every other day, or chosen weekdays.
// Weekday chips start the week on Saturday in Persian and Monday in English. Values are JavaScript day numbers
// (Sunday 0 … Saturday 6); the chosen days become one number with a bit per day.
import type { MessageKey } from '../../shared/i18n';
import { h } from './dom';
import { lang, tr } from './lang';

const ORDER = { fa: [6, 0, 1, 2, 3, 4, 5], en: [1, 2, 3, 4, 5, 6, 0] } as const;
const DAILY = 127;

export function weekdayPicker(mask: number): { field: HTMLElement; value: () => number } {
  const hint = h('p', { class: 'weekdays-hint' });
  const chips = ORDER[lang()].map((d) =>
    h('label', { class: 'choice weekday-choice' },
      h('input', { type: 'checkbox', name: 'weekday', value: String(d), checked: !!(mask & (1 << d)) }),
      tr(`wd_${d}` as MessageKey)));
  const field = h('div', { class: 'weekdays-pick' }, h('div', { class: 'choices weekdays' }, ...chips), hint);
  const value = () => {
    let m = 0;
    field.querySelectorAll<HTMLInputElement>('input[name="weekday"]:checked').forEach((i) => (m |= 1 << Number(i.value)));
    hint.textContent = m ? '' : tr('weekdays_hint');
    return m;
  };
  return { field, value };
}

export interface DayPlan { weekdays: number; every: number }
type Kind = 'daily' | 'alternate' | 'weekdays';

/** The three ways to weave, as chips; the weekday chips appear only for "chosen days". `value` is null while no day is chosen. */
export function dayPlanPicker(plan: DayPlan, onChange: () => void = () => {}): { field: HTMLElement; value: () => DayPlan | null } {
  let kind: Kind = plan.every > 1 ? 'alternate' : plan.weekdays === DAILY ? 'daily' : 'weekdays';
  let days = weekdayPicker(plan.every > 1 || plan.weekdays === DAILY ? DAILY : plan.weekdays);
  const slot = h('div', {});
  const show = () => slot.replaceChildren(...(kind === 'weekdays' ? [days.field] : []));
  const labels: Record<Kind, MessageKey> = { daily: 'plan_daily', alternate: 'plan_alternate', weekdays: 'plan_weekdays' };
  const chips = (Object.keys(labels) as Kind[]).map((k) => {
    const input = h('input', { type: 'radio', name: 'plan', value: k, checked: k === kind });
    input.addEventListener('change', () => { kind = k; show(); onChange(); });
    return h('label', { class: 'choice plan-choice' }, input, tr(labels[k]));
  });
  slot.addEventListener('change', () => onChange());
  show();
  const field = h('fieldset', { class: 'field' }, h('legend', {}, tr('weekdays_label')), h('div', { class: 'choices' }, ...chips), slot);
  const value = (): DayPlan | null => {
    if (kind === 'daily') return { weekdays: DAILY, every: 1 };
    if (kind === 'alternate') return { weekdays: DAILY, every: 2 };
    const m = days.value();
    return m ? { weekdays: m, every: 1 } : null;
  };
  return { field, value };
}
