// "My rugs": the bazaar with your rugs on the rail, then the list (weaving first, finished after).
import { faDigits } from '../../../shared/i18n';
import { RUG_PALETTES } from '../../../shared/palette';
import type { HabitView } from '../../../shared/views';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { state } from '../main';
import { BAZAAR_H, BAZAAR_W, drawBazaar } from '../scenes/bazaar';

const gearIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 11 11'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M4 0h3v2H4zM4 9h3v2H4zM0 4h2v3H0zM9 4h2v3H9zM2 2h7v7H2zM4 4h3v3H4z" fill="currentColor" fill-rule="evenodd"/>';
  return s;
};

/** Weaving rugs first (in the order they were started), then finished ones, newest first. */
export function orderRugs(habits: HabitView[]): HabitView[] {
  const weaving = habits.filter((x) => x.status === 'weaving').sort((a, b) => a.id - b.id);
  const finished = habits.filter((x) => x.status === 'finished').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  return [...weaving, ...finished];
}

function rugItem(rug: HabitView): HTMLAnchorElement {
  const p = RUG_PALETTES[rug.colorway];
  const finished = rug.status === 'finished';
  const todayOpen = !finished && rug.today >= 1 && rug.today <= rug.days && rug.rows[rug.today - 1] === 'open';
  const time = lang() === 'fa' ? faDigits(rug.reminder) : rug.reminder;
  const meta = finished ? tr('finished_meta', { days: rug.days, woven: rug.woven }) : tr('card_meta', { day: Math.min(rug.today, rug.days), days: rug.days, time });
  return h('a', { class: 'rug-item', href: `#/rug/${rug.id}` },
    h('span', { class: 'swatch', style: `background:${p.field};box-shadow:inset 0 0 0 3px ${p.border},0 0 0 2px ${p.ink}`, 'aria-hidden': 'true' }),
    h('span', { class: 'rug-text' },
      h('span', { class: 'rug-step', dir: 'auto' }, rug.step),
      h('span', { class: 'label rug-meta' }, meta)),
    finished ? h('span', { class: 'pill label finished' }, tr('finished_tag')) : todayOpen ? h('span', { class: 'pill label' }, tr('todays_row')) : null,
  );
}

export function renderRugs(root: HTMLElement): void {
  const rugs = orderRugs(state.habits);
  const canvas = h('canvas', { width: String(BAZAAR_W), height: String(BAZAAR_H), class: 'bazaar-canvas', 'aria-hidden': 'true' });
  const g = canvas.getContext('2d');
  if (g) drawBazaar(g, rugs);
  root.replaceChildren(
    h('section', { class: 'bazaar-stage' }, canvas,
      h('a', { class: 'icon-btn settings-link', href: '#/settings', 'aria-label': tr('settings') }, gearIcon())),
    h('section', { class: 'panel rugs-panel' },
      h('h1', {}, tr('my_rugs')),
      rugs.length ? h('div', { class: 'rug-list' }, ...rugs.map(rugItem)) : h('p', { class: 'empty' }, tr('empty_rugs')),
      h('a', { class: 'btn new-rug', href: '#/new' }, tr('new_rug')),
    ),
  );
}
