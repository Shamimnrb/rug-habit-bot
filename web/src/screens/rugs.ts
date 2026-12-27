// "My rugs": the rugs on the loom hanging on a cord, then their list; finished rugs wait behind one link to the gallery.
import { faDigits } from '../../../shared/i18n';
import { BOT_USERNAME } from '../../../shared/types';
import { webApp } from '../telegram';
import type { HabitView } from '../../../shared/views';
import { api } from '../api';
import { h } from '../dom';
import { lang, tr } from '../lang';
import { state } from '../main';
import { drawHall, HALL_H, HALL_W, hallSlots, rugThumb, sharpCanvas } from '../poster';

const gearIcon = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></g>';
  return s;
};

/** Weaving rugs first (in the order they were started), then cobwebbed ones that can still be dusted, then finished ones, newest first. */
export function orderRugs(habits: HabitView[]): HabitView[] {
  const weaving = habits.filter((x) => x.status === 'weaving').sort((a, b) => a.id - b.id);
  const dusty = habits.filter((x) => x.status === 'abandoned' && x.dustable).sort((a, b) => a.id - b.id);
  const finished = habits.filter((x) => x.status === 'finished').sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0));
  return [...weaving, ...dusty, ...finished];
}

/** Cobwebbed rugs past dusting: they live in the storeroom. */
export const storeroomRugs = (habits: HabitView[]) => habits.filter((x) => x.status === 'abandoned' && !x.dustable).sort((a, b) => b.id - a.id);

function rugItem(rug: HabitView): HTMLAnchorElement {
  const finished = rug.status === 'finished';
  const dusty = rug.status === 'abandoned';
  const todayOpen = rug.status === 'weaving' && rug.todayRow > 0 && rug.rows[rug.todayRow - 1] === 'open';
  const time = lang() === 'fa' ? faDigits(rug.reminder) : rug.reminder;
  const meta = finished ? tr('finished_meta', { days: rug.days, woven: rug.woven })
    : dusty ? tr('cobweb_meta', { days: rug.days, woven: rug.woven }) : tr('card_meta', { day: Math.max(1, Math.min(rug.today, rug.days)), days: rug.days, time });
  return h('a', { class: 'rug-item', href: `#/rug/${rug.id}` },
    h('span', { class: 'thumb' }, rugThumb(rug, 30, 46, 'mini-rug', true)),
    h('span', { class: 'rug-text' },
      h('span', { class: 'rug-step', dir: 'auto' }, rug.step),
      h('span', { class: 'rug-meta' }, meta)),
    finished ? h('span', { class: 'pill finished' }, tr('finished_tag')) : dusty ? h('span', { class: 'pill dusty' }, tr('cobweb_pill')) : todayOpen ? h('span', { class: 'pill' }, tr('todays_row')) : null,
  );
}

/** Opens Telegram's share sheet with the weaver's own invite link. */
function invite(): void {
  void api.post('/api/events', { kind: 'invite' }).catch(() => {}); // counted for the owner's dashboard; never blocks the share
  const url = `https://t.me/${BOT_USERNAME}?start=inv_${state.user?.invite ?? ''}`;
  const link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(tr('invite_text'))}`;
  const tg = webApp();
  tg?.openTelegramLink ? tg.openTelegramLink(link) : window.open(link, '_blank');
}

function invitedLine(): HTMLElement | null {
  const n = state.user?.invited ?? 0;
  if (n < 1) return null;
  return h('p', { class: 'invited' }, n === 1 ? tr('invited_one') : tr('invited_many', { count: lang() === 'fa' ? faDigits(String(n)) : n }));
}

/** One quiet row that opens the gallery of finished rugs, with how many hang there. */
function galleryLink(n: number): HTMLElement | null {
  if (n < 1) return null;
  return h('a', { class: 'gallery-link', href: '#/gallery' },
    h('span', { class: 'gallery-link-text' }, tr('finished_rugs')),
    h('span', { class: 'gallery-count' }, lang() === 'fa' ? faDigits(String(n)) : String(n)));
}

/** And one more beneath it for the storeroom, once a rug lives there. */
function storeroomLink(n: number): HTMLElement | null {
  if (n < 1) return null;
  return h('a', { class: 'gallery-link storeroom-link', href: '#/storeroom' },
    h('span', { class: 'storeroom-text' }, h('span', { class: 'gallery-link-text' }, tr('storeroom')), h('span', { class: 'storeroom-sub' }, tr('storeroom_sub'))),
    h('span', { class: 'gallery-count storeroom-count' }, lang() === 'fa' ? faDigits(String(n)) : String(n)));
}

export function renderRugs(root: HTMLElement): void {
  const rugs = orderRugs(state.habits).filter((x) => x.status !== 'finished');
  const finishedCount = state.habits.filter((x) => x.status === 'finished').length;
  const storeCount = storeroomRugs(state.habits).length;
  const any = rugs.length + finishedCount + storeCount > 0;
  const rtl = lang() === 'fa';
  const { width } = hallSlots(rugs.length, rtl);
  const canvas = h('canvas', { class: 'hall-canvas', 'aria-hidden': 'true' });
  const g = sharpCanvas(canvas, width, HALL_H);
  if (g) drawHall(g, rugs, rtl);
  // More rugs than fit: the hall is wider than the screen and scrolls sideways.
  const scrolls = width > HALL_W;
  if (scrolls) { canvas.style.width = `${(width / HALL_W) * 100}%`; canvas.style.aspectRatio = `${width} / ${HALL_H}`; }
  root.replaceChildren(
    h('header', { class: 'rugs-head' },
      h('h1', {}, tr('my_rugs')),
      h('a', { class: 'icon-btn', href: '#/settings', 'aria-label': tr('settings') }, gearIcon())),
    h('section', { class: scrolls ? 'hall-stage scrolls' : 'hall-stage' }, canvas),
    h('section', { class: 'rugs-panel' },
      rugs.length ? h('div', { class: 'rug-list' }, ...rugs.map(rugItem)) : any ? null : h('p', { class: 'empty' }, tr('empty_rugs')),
      galleryLink(finishedCount),
      storeroomLink(storeCount),
      h('a', { class: 'btn new-rug', href: '#/new' }, any ? tr('new_rug') : tr('start_first_rug')),
      // Weaving with others: a quiet second door, shown once someone knows what a rug is.
      any ? h('a', { class: 'btn secondary new-group', href: '#/new/group' }, tr('start_group')) : null,
      state.user?.invite ? h('button', { class: 'btn secondary', 'data-action': 'invite', onclick: invite }, tr('invite_friend')) : null,
      invitedLine(),
    ),
  );
}
