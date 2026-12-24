// Edit a rug: its name any time; its reminder and weaving days while it's on the loom. And deleting it, after asking.
import type { HabitView } from '../../../shared/views';
import { api, ApiError } from '../api';
import { h } from '../dom';
import { tr } from '../lang';
import { state } from '../main';
import { go } from '../router';
import { webApp } from '../telegram';
import { dayPlanPicker } from '../weekdays';
import { refresh } from '../main';
import { shareInvite } from './workshopStrip';

const MAX_STEP = 80;

function confirmLeave(): Promise<boolean> {
  const tg = webApp();
  if (tg?.showConfirm) return new Promise((resolve) => tg.showConfirm!(tr('ws_leave_confirm'), resolve));
  return Promise.resolve(typeof confirm === 'function' ? confirm(tr('ws_leave_confirm')) : false);
}

function confirmDelete(): Promise<boolean> {
  const tg = webApp();
  if (tg?.showConfirm) return new Promise((resolve) => tg.showConfirm!(tr('delete_confirm'), resolve));
  return Promise.resolve(typeof confirm === 'function' ? confirm(tr('delete_confirm')) : false);
}

export function renderEditRug(root: HTMLElement, id: number): void {
  const habit = state.habits.find((x) => x.id === id);
  if (!habit) { go('rugs'); return; }
  const weaving = habit.status === 'weaving';
  // Once a second weaver has joined, the name and weaving days belong to the whole group.
  const locked = (habit.workshop?.members.length ?? 0) >= 2;
  const step = h('input', { name: 'step', type: 'text', dir: 'auto', maxlength: String(MAX_STEP), value: habit.step, autocomplete: 'off', required: true });
  const reminder = weaving ? h('input', { name: 'reminder', type: 'time', value: habit.reminder, required: true }) : null;
  const weekdays = weaving ? dayPlanPicker({ weekdays: habit.weekdays, every: habit.every ?? 1 }) : null;
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  const save = h('button', { class: 'btn', type: 'submit' }, tr('save'));
  const del = h('button', { class: 'btn danger', type: 'button', 'data-action': 'delete' }, tr('delete_rug'));

  if (locked) {
    step.disabled = true;
    weekdays?.field.querySelectorAll('input').forEach((i) => (i.disabled = true));
  }
  const values = () => ({
    ...(locked ? {} : { step: step.value.trim() }),
    ...(reminder ? { reminder: reminder.value } : {}),
    ...(weekdays && !locked ? (weekdays.value() ?? { weekdays: 0, every: 1 }) : {}),
  });
  const update = () => {
    const v = values();
    const len = Array.from(v.step ?? step.value.trim()).length;
    const ok = len > 0 && len <= MAX_STEP && (!reminder || /^\d\d:\d\d$/.test(v.reminder!)) && (!weekdays || locked || v.weekdays! > 0);
    save.disabled = !ok;
    return ok;
  };

  const form = h('form', { class: 'panel form', novalidate: true },
    h('label', { class: 'field' }, h('span', {}, tr('step_label')), step),
    weekdays ? weekdays.field : null,
    weekdays && !locked ? h('p', { class: 'muted' }, tr('weekdays_note')) : null,
    locked ? h('p', { class: 'muted' }, tr('ws_locked_note')) : null,
    reminder ? h('label', { class: 'field' }, h('span', {}, tr('reminder_label')), reminder) : null,
    status, save, del,
  );

  // Share: a solo rug on the loom can become a group habit; a group rug can invite more or leave the group.
  const share = weaving ? h('section', { class: 'panel form share-section' }, h('h2', {}, tr('share_title'))) : null;
  if (share && !habit.workshop) {
    const invite = h('button', { class: 'btn secondary', type: 'button', 'data-action': 'share-invite' }, tr('share_invite'));
    invite.addEventListener('click', async () => {
      invite.disabled = true;
      try {
        await api.post(`/api/habits/${id}/workshop`);
        await refresh();
        go(`rug/${id}`);
      } catch {
        status.textContent = tr('err_generic');
        invite.disabled = false;
      }
    });
    share.append(invite);
  } else if (share && habit.workshop) {
    const code = habit.workshop.code;
    const more = h('button', { class: 'btn secondary', type: 'button', 'data-action': 'send-invite', onclick: () => shareInvite(habit, code) }, tr('ws_invite_more'));
    const leave = h('button', { class: 'btn secondary', type: 'button', 'data-action': 'leave' }, tr('ws_leave'));
    leave.addEventListener('click', async () => {
      if (!(await confirmLeave())) return;
      leave.disabled = true;
      try {
        const next = await api.post<HabitView>(`/api/habits/${id}/leave`);
        state.habits = state.habits.map((x) => (x.id === id ? next : x));
        go(`rug/${id}`);
      } catch {
        status.textContent = tr('err_generic');
        leave.disabled = false;
      }
    });
    share.append(more, leave);
  }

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
    ...(share ? [share] : []),
  );
  update();
}
