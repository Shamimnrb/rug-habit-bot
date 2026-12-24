// The gallery: finished rugs, framed side by side, newest first. Each opens its own rug, with the celebration and Send.
import type { HabitView } from '../../../shared/views';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { faDigits } from '../../../shared/i18n';
import { state } from '../main';
import { rugThumb } from '../poster';
import { go } from '../router';
import { orderRugs } from './rugs';

const backIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
};

function frame(rug: HabitView): HTMLAnchorElement {
  return h('a', { class: 'gallery-item', href: `#/rug/${rug.id}` },
    h('span', { class: 'gallery-frame' }, rugThumb(rug, 110, 130, 'gallery-rug')),
    h('span', { class: 'gallery-step', dir: 'auto' }, rug.step),
    h('span', { class: 'rug-meta' }, tr('finished_meta', { days: rug.days, woven: rug.woven }) + (rug.joinedRow > 1 ? `${lang() === 'fa' ? '، ' : ' · '}${tr('joined_at_row', { row: lang() === 'fa' ? faDigits(String(rug.joinedRow)) : rug.joinedRow })}` : '')));
}

export function renderGallery(root: HTMLElement): void {
  const rugs = orderRugs(state.habits).filter((x) => x.status === 'finished');
  if (!rugs.length) { go('rugs'); return; }
  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn flip', 'data-action': 'back', 'aria-label': tr('my_rugs'), onclick: () => go('rugs') }, backIcon()),
      h('h1', { class: 'gallery-title' }, tr('finished_rugs')),
      h('span', { class: 'icon-btn', 'aria-hidden': 'true' })),
    h('section', { class: 'gallery-grid' }, ...rugs.map(frame)),
  );
}
