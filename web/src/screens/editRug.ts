// Edit a rug: its name any time; its reminder and weaving days while it's on the loom. And deleting it, after asking.
import type { HabitView } from '../../../shared/views';
import { api, ApiError } from '../api';
import { h } from '../dom';
import { tr } from '../lang';
import { state } from '../main';
import { go } from '../router';
import { webApp } from '../telegram';
import { dayPlanPicker } from '../weekdays';

const MAX_STEP = 80;

function confirmDelete(): Promise<boolean> {
  const tg = webApp();
  if (tg?.showConfirm) return new Promise((resolve) => tg.showConfirm!(tr('delete_confirm'), resolve));
  return Promise.resolve(typeof confirm === 'function' ? confirm(tr('delete_confirm')) : false);
}

export function renderEditRug(root: HTMLElement, id: number): void {
  const habit = state.habits.find((x) => x.id === id);
  if (!habit) { go('rugs'); return; }
  const weaving = habit.status === 'weaving';
  const step = h('input', { name: 'step', type: 'text', dir: 'auto', maxlength: String(MAX_STEP), value: habit.step, autocomplete: 'off', required: true });
  const reminder = weaving ? h('input', { name: 'reminder', type: 'time', value: habit.reminder, required: true }) : null;
  const weekdays = weaving ? dayPlanPicker({ weekdays: habit.weekdays, every: habit.every ?? 1 }) : null;
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  const save = h('button', { class: 'btn', type: 'submit' }, tr('save'));
  const del = h('button', { class: 'btn danger', type: 'button', 'data-action': 'delete' }, tr('delete_rug'));

  const values = () => ({
    step: step.value.trim(),
    ...(reminder ? { reminder: reminder.value } : {}),
    ...(weekdays ? (weekdays.value() ?? { weekdays: 0, every: 1 }) : {}),
  });
  const update = () => {
    const v = values();
    const len = Array.from(v.step).length;
    const ok = len > 0 && len <= MAX_STEP && (!reminder || /^\d\d:\d\d$/.test(v.reminder!)) && (!weekdays || v.weekdays! > 0);
    save.disabled = !ok;
    return ok;
  };

  const form = h('form', { class: 'panel form', novalidate: true },
    h('label', { class: 'field' }, h('span', {}, tr('step_label')), step),
    weekdays ? weekdays.field : null,
    weekdays ? h('p', { class: 'muted' }, tr('weekdays_note')) : null,
    reminder ? h('label', { class: 'field' }, h('span', {}, tr('reminder_label')), reminder) : null,
    status, save, del,
  );

  form.addEventListener('input', () => update());
  form.addEventListener('change', () => update());
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!update()) return;
    save.disabled = true;
    status.textContent = '';
    try {
      const next = await api.patch<HabitView>(`/api/habits/${id}`, values());
      state.habits = state.habits.map((x) => (x.id === id ? next : x));
      go(`rug/${id}`);
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      status.textContent = code === 'step_required' ? tr('err_step_required') : code === 'step_too_long' ? tr('err_step_too_long') : tr('err_generic');
      update();
    }
  });

  del.addEventListener('click', async () => {
    if (!(await confirmDelete())) return;
    del.disabled = true;
    try {
      await api.del(`/api/habits/${id}`);
      state.habits = state.habits.filter((x) => x.id !== id);
      go('rugs');
    } catch {
      status.textContent = tr('err_generic');
      del.disabled = false;
    }
  });

  root.replaceChildren(
    h('header', { class: 'topbar' }, h('span', { class: 'brand' }, tr('workshop'))),
    h('div', { class: 'heading' }, h('div', { class: 'eyebrow' }, tr('edit_title')), h('h1', { dir: 'auto' }, habit.step)),
    form,
  );
  update();
}
