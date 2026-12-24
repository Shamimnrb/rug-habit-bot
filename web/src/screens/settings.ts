// Settings: language, time zone and the 23:00 last call. Each change is saved straight away.
import type { Lang } from '../../../shared/types';
import type { UserView } from '../../../shared/views';
import { api } from '../api';
import { h } from '../dom';
import { applyLang, tr } from '../lang';
import { refresh, state } from '../main';
import { sound } from '../sound';

function timeZones(current: string): string[] {
  const all = typeof (Intl as any).supportedValuesOf === 'function' ? ((Intl as any).supportedValuesOf('timeZone') as string[]) : [];
  return all.includes(current) ? all : [current, ...all];
}

export function renderSettings(root: HTMLElement): void {
  const user = state.user!;
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });

  const save = async (patch: Partial<Pick<UserView, 'lang' | 'tz' | 'lastCall'>>) => {
    status.textContent = '';
    try {
      state.user = await api.patch<UserView>('/api/me', patch);
      applyLang(state.user.lang);
      if (patch.tz) await refresh(); // "today" can move to another day in the new time zone
      renderSettings(root);
    } catch {
      status.textContent = tr('err_generic');
    }
  };

  const langButton = (l: Lang, label: string) =>
    h('button', { type: 'button', class: `choice lang-choice${user.lang === l ? ' on' : ''}`, 'data-lang': l, 'aria-pressed': String(user.lang === l), lang: l, onclick: () => user.lang !== l && void save({ lang: l }) }, label);

  const tz = h('select', { name: 'tz', 'aria-label': tr('timezone_label'), dir: 'ltr' },
    ...timeZones(user.tz).map((z) => h('option', { value: z, selected: z === user.tz }, z.replace(/_/g, ' '))));
  tz.addEventListener('change', () => void save({ tz: tz.value }));

  const lastCall = h('input', { type: 'checkbox', name: 'last-call', checked: user.lastCall });
  lastCall.addEventListener('change', () => void save({ lastCall: lastCall.checked }));

  // Kept on this phone only: whether the weaving makes a sound.
  const soundBox = h('input', { type: 'checkbox', name: 'sound', checked: sound.enabled() });
  soundBox.addEventListener('change', () => { sound.setEnabled(soundBox.checked); if (soundBox.checked) { sound.unlock(); sound.finish(); } });

  root.replaceChildren(
    h('header', { class: 'topbar' }, h('span', { class: 'brand' }, tr('workshop'))),
    h('div', { class: 'heading' }, h('h1', {}, tr('settings'))),
    h('section', { class: 'panel form' },
      h('div', { class: 'field' }, h('span', {}, tr('language_label')), h('div', { class: 'choices' }, langButton('en', 'English'), langButton('fa', 'فارسی'))),
      h('label', { class: 'field' }, h('span', {}, tr('timezone_label')), tz),
      h('label', { class: 'field switch' }, lastCall, h('span', {}, tr('last_call_label'))),
      h('label', { class: 'field switch' }, soundBox, h('span', {}, tr('sound_label'))),
      h('a', { class: 'btn secondary', href: '#/feedback' }, tr('fb_title')),
      user.admin ? h('a', { class: 'btn secondary', href: '#/dashboard' }, 'Dashboard') : null,
      status,
    ),
  );
}
