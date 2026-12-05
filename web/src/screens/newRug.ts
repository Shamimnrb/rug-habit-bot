// "A new rug": the daily step, how many days, the reminder time, the colours and the kind of habit.
import type { MessageKey } from '../../../shared/i18n';
import { createGrid, drawRug } from '../../../shared/pixels';
import { COLORWAYS, KINDS } from '../../../shared/types';
import type { HabitView } from '../../../shared/views';
import { api, ApiError } from '../api';
import { h } from '../dom';
import { tr } from '../lang';
import { state } from '../main';
import { gridToCanvas } from '../paint';
import { go } from '../router';
import { webApp } from '../telegram';

const PRESETS = [21, 30, 40, 66];
const MAX_STEP = 80;

function miniRug(colorway: (typeof COLORWAYS)[number]): HTMLElement {
  const grid = createGrid(52, 90);
  drawRug(grid, 0, 89, 30, Array(30).fill('done'), colorway);
  const c = gridToCanvas(grid);
  return c ? Object.assign(c, { className: 'mini-rug' }) : h('span', { class: 'mini-rug' });
}

export function renderNewRug(root: HTMLElement): () => void {
  const step = h('input', { name: 'step', type: 'text', dir: 'auto', maxlength: String(MAX_STEP), placeholder: tr('step_placeholder'), autocomplete: 'off', required: true });
  const count = h('span', { class: 'label counter', 'aria-live': 'polite' }, tr('step_count', { n: 0 }));
  const custom = h('input', { name: 'custom-days', type: 'number', min: '7', max: '90', inputmode: 'numeric', placeholder: tr('days_custom'), 'aria-label': tr('days_custom') });
  const hint = h('p', { class: 'days-hint label' });
  const reminder = h('input', { name: 'reminder', type: 'time', value: '08:00', required: true });
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  const submit = h('button', { class: 'btn', type: 'submit' }, tr('start_weaving'));

  const radio = (name: string, value: string, checked: boolean, ...label: (Node | string)[]) =>
    h('label', { class: `choice ${name}-choice` }, h('input', { type: 'radio', name, value, checked }), ...label);

  const form = h('form', { class: 'panel form', novalidate: true },
    h('label', { class: 'field' }, h('span', {}, tr('step_label')), step, count),
    h('fieldset', { class: 'field' }, h('legend', {}, tr('days_label')),
      h('div', { class: 'choices' }, ...PRESETS.map((n) => radio('days', String(n), n === 30, tr('days_value', { n }))), custom),
      hint),
    h('label', { class: 'field' }, h('span', {}, tr('reminder_label')), reminder),
    h('fieldset', { class: 'field' }, h('legend', {}, tr('colorway_label')),
      h('div', { class: 'choices swatches' }, ...COLORWAYS.map((c) => radio('colorway', c, c === 'madder', miniRug(c), h('span', { class: 'label' }, tr(`colorway_${c}` as MessageKey)))))),
    h('fieldset', { class: 'field' }, h('legend', {}, tr('kind_label')),
      h('div', { class: 'choices chips' }, ...KINDS.map((k) => radio('kind', k, k === 'other', tr(`kind_${k}` as MessageKey))))),
    status,
    submit,
  );

  const picked = (name: string) => form.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value;
  const days = () => (custom.value !== '' ? Number(custom.value) : Number(picked('days')));
  const values = () => ({ step: step.value.trim(), days: days(), reminder: reminder.value, colorway: picked('colorway')!, kind: picked('kind')! });

  const main = webApp()?.MainButton;
  const update = () => {
    const v = values();
    const stepLen = Array.from(v.step).length;
    count.textContent = tr('step_count', { n: stepLen });
    const daysOk = Number.isInteger(v.days) && v.days >= 7 && v.days <= 90;
    hint.textContent = daysOk ? '' : tr('days_hint');
    const ok = stepLen > 0 && stepLen <= MAX_STEP && daysOk && /^\d\d:\d\d$/.test(v.reminder);
    submit.disabled = !ok;
    if (main) ok ? main.enable() : main.disable();
    return ok;
  };

  const send = async () => {
    if (!update()) return;
    submit.disabled = true;
    main?.showProgress();
    status.textContent = '';
    try {
      const created = await api.post<HabitView>('/api/habits', values());
      state.habits = [...state.habits, created];
      go(`rug/${created.id}`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : '';
      status.textContent = code === 'step_required' ? tr('err_step_required') : code === 'step_too_long' ? tr('err_step_too_long') : tr('err_generic');
      update();
    } finally {
      main?.hideProgress();
    }
  };

  form.addEventListener('input', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.name === 'days') custom.value = '';
    if (t === custom && custom.value !== '') form.querySelectorAll<HTMLInputElement>('input[name="days"]').forEach((r) => (r.checked = false));
    update();
  });
  form.addEventListener('change', () => update());
  form.addEventListener('submit', (e) => { e.preventDefault(); void send(); });

  root.replaceChildren(
    h('header', { class: 'topbar' }, h('div', { class: 'titles' }, h('div', { class: 'eyebrow label' }, tr('workshop')), h('h1', {}, tr('new_title')))),
    form,
  );

  // Inside Telegram the big button at the bottom of the screen starts the rug; the in-page button stays for other browsers.
  const onMain = () => void send();
  if (main) {
    submit.hidden = true;
    main.setText(tr('start_weaving'));
    main.onClick(onMain);
    main.show();
  }
  update();
  return () => { main?.offClick(onMain); main?.hide(); };
}
