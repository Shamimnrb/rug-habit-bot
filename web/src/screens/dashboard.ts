// The owner's dashboard: the headline numbers and signals. The details (every person, rug and row) are sent as
// spreadsheet files to the owner's chat. Only the owner's account can load either. English only: it's for the owner.
import { MESSAGES } from '../../../shared/i18n';
import { designOf, isDesign } from '../../../shared/designs';
import { api } from '../api';
import { h } from '../dom';
import { go } from '../router';

interface Stats {
  totals: { users: number; newToday: number; activeToday: number; active7: number; weaving: number; finished: number; cobwebbed?: number; rows: number; rowsToday: number; rows7: number; invited: number; blocked: number };
  signals: { startedRug: number; noRug: number; wove3: number; quiet: number; openedToday: number; invitedSomeone: number; pressedInvite: number; wove1: number; rows3: number; finishedRug: number };
  days: { date: string; newUsers: number; newUsersWithRug?: number; newRugs: number; firstRugs?: number; rows: number; active: number }[];
  categories?: { category: string; rugs: number }[];
  designs?: { design: string; rugs: number }[];
  groups?: { groups: number; people: number; largest: number };
}

/** A rug made in a classic colourway keeps the kind the app sent ("other"): those are the classic designs. */
const categoryName = (c: string) => (c === 'other' ? 'Classic designs' : (MESSAGES.en as Record<string, string>)[`cat_${c}`] ?? c);
const designName = (d: string) => (isDesign(d) ? designOf(d).name.en : d);
const counts = (cls: string, list: { name: string; rugs: number }[]) =>
  h('ol', { class: `tally ${cls}` }, ...list.map(({ name, rugs }) => h('li', {}, h('span', { class: 'funnel-label' }, name), h('span', { class: 'funnel-num' }, String(rugs)))));

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const short = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
const SVG = 'http://www.w3.org/2000/svg';

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...kids: (Node | string)[]): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}

const backIcon = () => svg('svg', { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': 'true' },
  svg('path', { d: 'M15 5l-7 7 7 7', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

function tile(label: string, value: number, note?: string, cls = 'tile'): HTMLElement {
  return h('div', { class: cls },
    h('span', { class: 'tile-num' }, String(value)),
    h('span', { class: 'tile-label' }, label),
    note ? h('span', { class: 'tile-note' }, note) : null);
}

type Day = Stats['days'][number];
/** One part of a day's bar: how much of it, its colour, and its name in the legend (none for a single-part bar). */
interface Part { value: (d: Day) => number; tone: string; name?: string }

/**
 * Daily bars with a plain sentence saying what one bar counts. A bar can be split into parts stacked on each other
 * (the first at the bottom), with a legend naming them. Every day with something on it shows its total above the
 * bar, so nothing needs a hover on a phone; the tooltip adds the detail.
 */
function barChart(title: string, note: string, days: Day[], parts: Part[], tip: (d: Day) => string): HTMLElement {
  const W = 340, H = 120, top = 16, base = 96, gap = 2;
  const total = (d: Day) => parts.reduce((n, p) => n + p.value(d), 0);
  const max = Math.max(1, ...days.map(total));
  const slot = W / days.length;
  const bw = Math.min(14, slot - gap * 2);
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': `${title}. ${note}` });
  chart.append(svg('line', { x1: 0, x2: W, y1: base + 0.5, y2: base + 0.5, class: 'baseline' }));
  days.forEach((d, i) => {
    const v = total(d);
    const x = i * slot + (slot - bw) / 2;
    const hgt = v ? Math.max(3, ((base - top) * v) / max) : 0;
    // A wider invisible target makes small bars easy to hover or tap.
    const g = svg('g', { class: 'bar-slot' }, svg('rect', { x: i * slot, y: top, width: slot, height: base - top, class: 'hit' }), svg('title', {}, tip(d)));
    let y = base;
    for (const p of parts) {
      const pv = p.value(d);
      if (!pv) continue;
      const ph = (hgt * pv) / v;
      y -= ph;
      g.append(svg('rect', { x, y, width: bw, height: ph, class: 'bar', fill: p.tone }));
    }
    if (v > 0) g.append(svg('text', { x: x + bw / 2, y: base - hgt - 4, class: 'bar-val', 'text-anchor': 'middle' }, String(v)));
    chart.append(g);
  });
  chart.append(
    svg('text', { x: 0, y: H - 4, class: 'axis' }, short(days[0].date)),
    svg('text', { x: W, y: H - 4, class: 'axis', 'text-anchor': 'end' }, 'today'));
  const named = parts.filter((p) => p.name);
  return h('figure', { class: 'chart' },
    h('figcaption', {}, h('span', { class: 'chart-title' }, title), h('span', { class: 'chart-note' }, note)),
    named.length ? h('div', { class: 'legend' }, ...named.map((p) => h('span', { class: 'legend-item' }, h('i', { class: 'swatch', style: `background:${p.tone}` }), p.name!))) : null,
    chart);
}

/** The details (every person, rug and woven row) come as three spreadsheet files, sent by the bot to the owner's chat. */
function exportButton(): HTMLElement {
  const note = h('p', { class: 'muted export-status', role: 'status', 'aria-live': 'polite' }, 'People, rugs and every woven row, as spreadsheet files. No names, IDs or habit text.');
  const btn = h('button', { class: 'btn secondary', 'data-action': 'export' }, 'Send data to my chat') as HTMLButtonElement;
  btn.onclick = () => {
    btn.disabled = true;
    note.textContent = 'Sending…';
    api.post('/api/admin/export').then(
      () => { note.textContent = 'Sent: three files (people, rugs, rows) are in your chat with the bot.'; },
      () => { note.textContent = "Couldn't send the files. Try again in a moment."; },
    ).finally(() => { btn.disabled = false; });
  };
  return h('div', { class: 'export' }, btn, note);
}

export function renderDashboard(root: HTMLElement): void {
  const body = h('section', { class: 'panel dash' }, h('p', { class: 'muted' }, 'Loading…'));
  const status = h('p', { class: 'error', role: 'status', 'aria-live': 'polite' });
  root.replaceChildren(
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Settings', onclick: () => go('settings') }, backIcon()),
      h('span', { class: 'brand' }, 'Owner only')),
    h('div', { class: 'heading' }, h('h1', {}, 'Dashboard')),
    body, status);

  api.get<Stats>('/api/admin').then((s) => {
    const t = s.totals;
    const g = s.signals;
    body.replaceChildren(
      h('div', { class: 'tiles' },
        tile('People', t.users, [t.newToday ? `+${t.newToday} today` : '', t.blocked ? `${t.blocked} blocked the bot` : ''].filter(Boolean).join(' · ') || undefined),
        tile('Active today', t.activeToday),
        tile('Active this week', t.active7),
        tile('Rows today', t.rowsToday, `${t.rows7} this week`),
        tile('Rugs on the loom', t.weaving, `${t.finished} finished${t.cobwebbed ? ` · ${t.cobwebbed} cobwebbed` : ''}`),
        tile('Joined by invite', t.invited),
        ...(s.groups ? [tile('Group habits', s.groups.groups, `${s.groups.groups} groups · ${s.groups.people} people · largest ${s.groups.largest}`)] : [])),
      h('h2', { class: 'dash-h2' }, 'The funnel'),
      h('ol', { class: 'funnel' }, ...([['Joined', t.users], ['Started a rug', g.startedRug], ['Wove 1 row', g.wove1], ['Reached 3 rows', g.rows3], ['Finished a rug', g.finishedRug]] as const)
        .map(([label, n]) => h('li', {}, h('span', { class: 'funnel-label' }, label), h('span', { class: 'funnel-num' }, String(n))))),
      h('h2', { class: 'dash-h2' }, 'Signals'),
      h('div', { class: 'tiles' },
        tile('Started a rug', g.startedRug, `${g.noRug} never did`, 'tile signal'),
        tile('Wove in the last 3 days', g.wove3, undefined, 'tile signal'),
        tile('Went quiet', g.quiet, 'a rug on the loom, no row in 3 days', 'tile signal'),
        tile('Opened the app today', g.openedToday, undefined, 'tile signal'),
        tile('Invited someone who joined', g.invitedSomeone, `${g.pressedInvite} pressed Invite`, 'tile signal')),
      barChart('People who wove · last 14 days', 'Each bar: how many different people wove at least one row that day.', s.days,
        [{ value: (d) => d.active, tone: 'var(--madder)' }],
        (d) => `${short(d.date)}: ${plural(d.active, 'person', 'people')}, ${plural(d.rows, 'row', 'rows')}`),
      barChart('Rugs started · last 14 days', 'Each bar: every rug started that day, by anyone.', s.days,
        [{ value: (d) => d.firstRugs ?? 0, tone: 'var(--firuzeh)', name: 'Someone’s first rug' },
          { value: (d) => d.newRugs - (d.firstRugs ?? 0), tone: 'rgba(31, 122, 110, 0.35)', name: 'Another rug, by someone already weaving' }],
        (d) => `${short(d.date)}: ${plural(d.newRugs, 'rug', 'rugs')}${d.newRugs ? ` (${d.firstRugs ?? 0} first, ${d.newRugs - (d.firstRugs ?? 0)} more)` : ''}`),
      barChart('New people · last 14 days', 'Each bar: people who opened the bot for the first time that day.', s.days,
        [{ value: (d) => d.newUsersWithRug ?? 0, tone: 'var(--navy)', name: 'Has started a rug' },
          { value: (d) => d.newUsers - (d.newUsersWithRug ?? 0), tone: 'rgba(28, 35, 80, 0.3)', name: 'No rug yet' }],
        (d) => `${short(d.date)}: ${plural(d.newUsers, 'person', 'people')}${d.newUsers ? ` (${d.newUsersWithRug ?? 0} started a rug)` : ''}`),
      h('h2', { class: 'dash-h2' }, 'Rugs by category'),
      counts('by-category', (s.categories ?? []).map((c) => ({ name: categoryName(c.category), rugs: c.rugs }))),
      h('h2', { class: 'dash-h2' }, 'Rugs by design'),
      counts('by-design', (s.designs ?? []).map((d) => ({ name: designName(d.design), rugs: d.rugs }))),
      h('h2', { class: 'dash-h2' }, 'The details'),
      exportButton(),
    );
  }).catch(() => {
    body.replaceChildren();
    status.textContent = "Couldn't load the dashboard.";
  });
}
