// The owner's dashboard: who uses the bot and how much they weave. Only the owner's account can load the numbers;
// people appear as numbers in the order they joined, never by name. English only: it's for the owner.
import { api } from '../api';
import { h } from '../dom';
import { go } from '../router';

interface Stats {
  totals: { users: number; newToday: number; activeToday: number; active7: number; weaving: number; finished: number; rows: number; rowsToday: number; rows7: number; invited: number };
  days: { date: string; newUsers: number; rows: number; active: number }[];
  people: { n: number; joined: string; lang: string; rugs: number; rows: number; lastWoven: string | null; invited: boolean; blocked: boolean }[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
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

function tile(label: string, value: number, note?: string): HTMLElement {
  return h('div', { class: 'tile' },
    h('span', { class: 'tile-num' }, String(value)),
    h('span', { class: 'tile-label' }, label),
    note ? h('span', { class: 'tile-note' }, note) : null);
}

/** One series of daily bars: thin bars on a baseline, the busiest day and today labelled, a tooltip on every day. */
function barChart(title: string, days: Stats['days'], value: (d: Stats['days'][number]) => number, unit: [string, string], tone: string): HTMLElement {
  const W = 340, H = 120, top = 16, base = 96, gap = 2;
  const max = Math.max(1, ...days.map(value));
  const slot = W / days.length;
  const bw = Math.min(14, slot - gap * 2);
  const peak = days.reduce((best, d, i) => (value(d) > value(days[best]) ? i : best), 0);
  const chart = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart-svg', role: 'img', 'aria-label': title });
  chart.append(svg('line', { x1: 0, x2: W, y1: base + 0.5, y2: base + 0.5, class: 'baseline' }));
  days.forEach((d, i) => {
    const v = value(d);
    const x = i * slot + (slot - bw) / 2;
    const hgt = v ? Math.max(3, ((base - top) * v) / max) : 0;
    // A wider invisible target makes small bars easy to hover or tap.
    const g = svg('g', { class: 'bar-slot' },
      svg('rect', { x: i * slot, y: top, width: slot, height: base - top, class: 'hit' }),
      svg('rect', { x, y: base - hgt, width: bw, height: hgt, rx: Math.min(2, bw / 2), class: 'bar', fill: tone },
        svg('title', {}, `${short(d.date)}: ${v} ${v === 1 ? unit[0] : unit[1]}`)));
    if ((i === peak && v > 0) || i === days.length - 1) g.append(svg('text', { x: x + bw / 2, y: base - hgt - 4, class: 'bar-val', 'text-anchor': 'middle' }, String(v)));
    chart.append(g);
  });
  chart.append(
    svg('text', { x: 0, y: H - 4, class: 'axis' }, short(days[0].date)),
    svg('text', { x: W, y: H - 4, class: 'axis', 'text-anchor': 'end' }, 'today'));
  return h('figure', { class: 'chart' }, h('figcaption', {}, title), chart);
}

function peopleTable(people: Stats['people']): HTMLElement {
  const head = ['#', 'Joined', 'Lang', 'Rugs', 'Rows', 'Last row', 'Invited', ''];
  return h('div', { class: 'table-wrap' }, h('table', { class: 'people' },
    h('thead', {}, h('tr', {}, ...head.map((x) => h('th', {}, x)))),
    h('tbody', {}, ...people.map((p) => h('tr', { class: p.blocked ? 'gone' : '' },
      h('td', {}, `#${p.n}`), h('td', {}, short(p.joined)), h('td', {}, p.lang), h('td', {}, String(p.rugs)), h('td', {}, String(p.rows)),
      h('td', {}, p.lastWoven ? short(p.lastWoven) : '—'), h('td', {}, p.invited ? 'yes' : 'no'), h('td', {}, p.blocked ? 'blocked' : '')))),
  ));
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
    body.replaceChildren(
      h('div', { class: 'tiles' },
        tile('People', t.users, t.newToday ? `+${t.newToday} today` : undefined),
        tile('Active today', t.activeToday),
        tile('Active this week', t.active7),
        tile('Rows today', t.rowsToday, `${t.rows7} this week`),
        tile('Rugs on the loom', t.weaving, `${t.finished} finished`),
        tile('Joined by invite', t.invited)),
      barChart('Rows woven per day · last 14 days', s.days, (d) => d.rows, ['row', 'rows'], 'var(--madder)'),
      barChart('New people per day · last 14 days', s.days, (d) => d.newUsers, ['person', 'people'], 'var(--navy)'),
      h('h2', { class: 'dash-h2' }, 'People'),
      h('p', { class: 'muted' }, 'Numbered in the order they joined. Names, Telegram IDs and habit text are never shown.'),
      peopleTable(s.people),
    );
  }).catch(() => {
    body.replaceChildren();
    status.textContent = "Couldn't load the dashboard.";
  });
}
