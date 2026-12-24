// Pickers shared by the new-rug wizard and the join screen: reminder times and rug designs.
import { faDigits, type MessageKey } from '../../shared/i18n';
import { CATEGORIES, DESIGNS } from '../../shared/designs';
import type { Colorway } from '../../shared/types';
import { h } from './dom';
import { lang, tr } from './lang';
import { rugThumb } from './poster';

export const TIMES = ['08:00', '12:00', '18:00', '21:00'];
const local = (s: string) => (lang() === 'fa' ? faDigits(s) : s);

export const radio = (name: string, value: string, checked: boolean, label: string | Node, onPick: () => void) => {
  const input = h('input', { type: 'radio', name, value, checked });
  input.addEventListener('change', onPick);
  return h('label', { class: `choice ${name}-choice` }, input, label);
};

/** A few reminder times, or any other: `a.reminder` is the chosen time, `a.customTime` what was typed. */
export function reminderChoices(a: { reminder: string; customTime: string }, onChange: () => void): Node[] {
  const custom = h('input', { name: 'custom-time', type: 'time', 'aria-label': tr('days_custom'), value: a.customTime });
  const choices = TIMES.map((time) => radio('reminder', time, !a.customTime && a.reminder === time, local(time), () => {
    a.reminder = time; a.customTime = ''; custom.value = ''; onChange();
  }));
  custom.addEventListener('input', () => {
    a.customTime = custom.value;
    if (custom.value) { a.reminder = custom.value; choices.forEach((c) => (c.querySelector('input')!.checked = false)); }
    onChange();
  });
  return [h('div', { class: 'choices' }, ...choices), h('label', { class: 'field other-time' }, h('span', {}, tr('days_custom')), custom)];
}

/** The four classic rugs first; below them every other design, grouped by the habit it pictures. */
export function designChoices(current: Colorway, onPick: (c: Colorway) => void): Node[] {
  return (['classic', ...CATEGORIES] as const).map((cat) => h('section', { class: 'design-group', 'data-category': cat },
    h('h2', {}, tr(`cat_${cat}` as MessageKey)),
    h('div', { class: 'choices swatches designs' }, ...DESIGNS.filter((d) => d.category === cat).map((d) =>
      radio('colorway', d.id, current === d.id,
        h('span', { class: 'design-pick' }, rugThumb({ days: 7, rows: Array(7).fill('done'), colorway: d.id }, 84, 70, 'design-thumb'), h('span', {}, d.name[lang()])),
        () => onPick(d.id))))));
}
