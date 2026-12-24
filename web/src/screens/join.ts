// Joining a group habit from its invite: what it is, where you'd start (the rows before woven as kilim), and two choices.
import type { Colorway } from '../../../shared/types';
import type { HabitView, JoinInfo } from '../../../shared/views';
import { api, ApiError } from '../api';
import { designChoices, reminderChoices } from '../choices';
import { h } from '../dom';
import { tr } from '../lang';
import { state } from '../main';
import { rugThumb } from '../poster';
import { go } from '../router';

export function renderJoin(root: HTMLElement, code: string): void {
  root.replaceChildren(h('p', { class: 'notice' }, '…'));
  api.get<JoinInfo>(`/api/workshops/${code}`).then((info) => show(root, code, info), () => {
    root.replaceChildren(h('p', { class: 'notice' }, tr('join_closed')), h('a', { class: 'btn', href: '#/new' }, tr('new_rug')));
  });
}

function show(root: HTMLElement, code: string, info: JoinInfo): void {
  if (info.mine) { go(`rug/${info.mine}`); return; }
  const top = h('header', { class: 'topbar' }, h('span', { class: 'brand' }, tr('join_title')));
  if (!info.canJoin) {
    root.replaceChildren(top, h('section', { class: 'panel' }, h('p', { class: 'muted' }, tr('join_closed')), h('a', { class: 'btn', href: '#/new' }, tr('new_rug'))));
    return;
  }
  const a = { reminder: '21:00', customTime: '', colorway: 'madder' as Colorway };
  const kilim = info.joinRow - 1;
  const preview = () => {
    const rows = Array.from({ length: info.days }, (_, i) => (i < kilim ? 'kilim' : 'future')) as HabitView['rows'];
    const c = rugThumb({ days: info.days, rows, colorway: a.colorway }, 140, 170, 'join-preview', true);
    c.dataset.kilim = String(kilim);
    return c;
  };
  let stage = preview();
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  const button = h('button', { class: 'btn', type: 'button', 'data-action': 'join' }, tr('join_button'));
  const ready = () => { button.disabled = !/^\d\d:\d\d$/.test(a.reminder); };
  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = '';
    try {
      const habit = await api.post<HabitView>(`/api/workshops/${code}/join`, { reminder: a.reminder, colorway: a.colorway });
      state.habits = [...state.habits, habit];
      go(`rug/${habit.id}`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'already_member') { renderJoin(root, code); return; } // it now forwards to their rug
      status.textContent = e instanceof ApiError && e.code === 'closed' ? tr('join_closed') : tr('err_generic');
      ready();
    }
  });
  root.replaceChildren(
    top,
    h('div', { class: 'heading' }, h('div', { class: 'eyebrow' }, tr('join_from', { name: info.inviter, row: info.joinRow })), h('h1', { dir: 'auto' }, info.step)),
    h('div', { class: 'wizard-stage join-stage' }, stage),
    h('section', { class: 'panel form join-form' },
      h('p', { class: 'muted' }, tr('join_kilim_note')),
      h('h2', {}, tr('wiz_reminder_q')),
      ...reminderChoices(a, ready),
      h('h2', {}, tr('wiz_colorway_q')),
      ...designChoices(a.colorway, (c) => { a.colorway = c; const next = preview(); stage.replaceWith(next); stage = next; }),
      status,
      h('div', { class: 'wizard-nav join-nav' }, button)),
  );
  ready();
}
