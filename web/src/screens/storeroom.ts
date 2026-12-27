// The storeroom: rugs that gathered cobwebs and can no longer be dusted off. Each opens its loom, where it can be woven again.
import type { HabitView } from '../../../shared/views';
import { h } from '../dom';
import { tr } from '../lang';
import { state } from '../main';
import { rugThumb } from '../poster';
import { go } from '../router';
import { storeroomRugs } from './rugs';

const backIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
};

function item(rug: HabitView): HTMLAnchorElement {
  return h('a', { class: 'gallery-item storeroom-item', href: `#/rug/${rug.id}` },
    h('span', { class: 'storeroom-shelf' }, rugThumb(rug, 110, 130, 'gallery-rug')),
    h('span', { class: 'gallery-step', dir: 'auto' }, rug.step),
    h('span', { class: 'rug-meta' }, tr('cobweb_meta', { days: rug.days, woven: rug.woven })));
}

export function renderStoreroom(root: HTMLElement): void {
  const rugs = storeroomRugs(state.habits);
  if (!rugs.length) { go('rugs'); return; }
  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn flip', 'data-action': 'back', 'aria-label': tr('my_rugs'), onclick: () => go('rugs') }, backIcon()),
      h('h1', { class: 'gallery-title' }, tr('storeroom_title')),
      h('span', { class: 'icon-btn', 'aria-hidden': 'true' })),
    h('p', { class: 'storeroom-intro' }, tr('storeroom_intro')),
    h('section', { class: 'gallery-grid storeroom-grid' }, ...rugs.map(item)),
  );
}
