import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { parseRoute } from '../../web/src/router';
import { renderDashboard } from '../../web/src/screens/dashboard';
import { renderSettings } from '../../web/src/screens/settings';

const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, newUsers: i === 13 ? 2 : 0, newUsersWithRug: i === 13 ? 1 : 0, newRugs: i === 12 ? 3 : 0, firstRugs: i === 12 ? 1 : 0, rows: i, active: i ? 1 : 0 }));
const STATS = {
  totals: { users: 12, newToday: 2, activeToday: 5, active7: 8, weaving: 9, finished: 1, rows: 140, rowsToday: 6, rows7: 30, invited: 7, blocked: 3, cobwebbed: 2 },
  signals: { startedRug: 8, noRug: 4, wove3: 6, quiet: 2, openedToday: 5, invitedSomeone: 3, pressedInvite: 7, wove1: 6, rows3: 4, finishedRug: 1 },
  days,
  categories: [{ category: 'reading', rugs: 3 }, { category: 'other', rugs: 2 }, { category: 'movement', rugs: 1 }],
  designs: [{ design: 'madder', rugs: 2 }, { design: 'ketabgol', rugs: 2 }, { design: 'savar', rugs: 1 }],
  groups: { groups: 2, people: 5, largest: 3 },
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the owner dashboard screen', () => {
  let root: HTMLElement;
  let calls: [string, string][];
  beforeEach(() => {
    vi.restoreAllMocks();
    (globalThis as any).Telegram = { WebApp: { initData: 'note' } };
    document.body.innerHTML = '<main id="app"></main>';
    root = document.getElementById('app')!;
    applyLang('en');
    state.user = { lang: 'en', tz: 'Asia/Tehran', tzSet: true, lastCall: true, admin: true };
    calls = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
      calls.push([init.method ?? 'GET', String(url)]);
      return String(url) === '/api/admin/export' ? new Response(null, { status: 204 }) : Response.json(STATS);
    }) as any;
  });

  it('lives at #/dashboard and is linked from Settings only for the owner', () => {
    expect(parseRoute('#/dashboard')).toEqual({ screen: 'dashboard' });
    renderSettings(root);
    expect(root.querySelector('a[href="#/dashboard"]')!.textContent).toBe('Dashboard');
    state.user = { ...state.user!, admin: false };
    renderSettings(root);
    expect(root.querySelector('a[href="#/dashboard"]')).toBeNull();
  });

  it('shows the funnel in order, as numbers only: joined, started a rug, wove a row, reached 3 rows, finished', async () => {
    renderDashboard(root);
    await flush(); await flush();
    const steps = [...root.querySelectorAll('.funnel li')].map((li) => [li.querySelector('.funnel-label')!.textContent, li.querySelector('.funnel-num')!.textContent]);
    expect(steps).toEqual([['Joined', '12'], ['Started a rug', '8'], ['Wove 1 row', '6'], ['Reached 3 rows', '4'], ['Finished a rug', '1']]);
  });

  it('shows only the headline numbers, the signals and a bar per day', async () => {
    renderDashboard(root);
    await flush(); await flush();
    expect(calls[0]).toEqual(['GET', '/api/admin']);
    const tiles = Object.fromEntries([...root.querySelectorAll('.tile')].map((t) => [t.querySelector('.tile-label')!.textContent, t.querySelector('.tile-num')!.textContent]));
    expect(tiles).toMatchObject({
      People: '12', 'Active today': '5', 'Active this week': '8', 'Rows today': '6', 'Joined by invite': '7',
      'Started a rug': '8', 'Wove in the last 3 days': '6', 'Went quiet': '2', 'Opened the app today': '5', 'Invited someone who joined': '3',
    });
    expect(root.querySelector('.tile.signal .tile-note')!.textContent).toBe('4 never did');
    expect(root.querySelector('.tile .tile-note')!.textContent).toBe('+2 today · 3 blocked the bot');
    const invited = [...root.querySelectorAll('.tile.signal')].find((t) => t.querySelector('.tile-label')!.textContent === 'Invited someone who joined')!;
    expect(invited.querySelector('.tile-note')!.textContent).toBe('7 pressed Invite');
    const charts = root.querySelectorAll('.chart');
    // Each chart says in plain words what one bar counts; split bars say what each part is.
    expect([...charts].map((c) => c.querySelector('.chart-title')!.textContent)).toEqual([
      'People who wove · last 14 days', 'Rugs started · last 14 days', 'New people · last 14 days']);
    expect([...charts].map((c) => c.querySelector('.chart-note')!.textContent)).toEqual([
      'Each bar: how many different people wove at least one row that day.',
      'Each bar: every rug started that day, by anyone.',
      'Each bar: people who opened the bot for the first time that day.']);
    expect([...charts].map((c) => [...c.querySelectorAll('.legend-item')].map((l) => l.textContent))).toEqual([
      [], ['Someone’s first rug', 'Another rug, by someone already weaving'], ['Has started a rug', 'No rug yet']]);
    const tip = (c: Element, i: number) => c.querySelectorAll('.bar-slot')[i].querySelector('title')!.textContent;
    expect(tip(charts[0], 13)).toBe('Dec 14: 1 person, 13 rows');
    expect(tip(charts[1], 12)).toBe('Dec 13: 3 rugs (1 first, 2 more)');
    expect(tip(charts[2], 13)).toBe('Dec 14: 2 people (1 started a rug)');
    // Every day with something on it shows its number, so nothing needs a hover on a phone.
    expect([...charts[1].querySelectorAll('.bar-val')].map((t) => t.textContent)).toEqual(['3']);
    expect(charts[1].querySelectorAll('.bar-slot')[12].querySelectorAll('rect.bar')).toHaveLength(2);
    // The details live in the data files, not here.
    expect(root.querySelector('table')).toBeNull();
    expect(root.querySelector('.weaver')).toBeNull();
  });

  it('shows which categories and designs people pick, by name, most chosen first', async () => {
    renderDashboard(root);
    await flush(); await flush();
    const rows = (sel: string) => [...root.querySelectorAll(`${sel} li`)].map((li) => [li.querySelector('.funnel-label')!.textContent, li.querySelector('.funnel-num')!.textContent]);
    expect(rows('.by-category')).toEqual([['Reading', '3'], ['Classic designs', '2'], ['Exercise', '1']]);
    expect(rows('.by-design')).toEqual([['Madder red', '2'], ['Book in bloom', '2'], ['Horse rider', '1']]);
  });

  it('asks the bot to send the data files to the owner\'s chat', async () => {
    renderDashboard(root);
    await flush(); await flush();
    const btn = root.querySelector<HTMLButtonElement>('[data-action="export"]')!;
    expect(btn.textContent).toBe('Send data to my chat');
    btn.click();
    expect(btn.disabled).toBe(true);
    await flush(); await flush();
    expect(calls).toContainEqual(['POST', '/api/admin/export']);
    expect(root.querySelector('.export-status')!.textContent).toBe('Sent: three files (people, rugs, rows) are in your chat with the bot.');
    expect(btn.disabled).toBe(false);
  });

  it('says so if the dashboard cannot load', async () => {
    globalThis.fetch = vi.fn(async () => Response.json({ error: 'forbidden' }, { status: 403 })) as any;
    renderDashboard(root);
    await flush(); await flush();
    expect(root.querySelector('.error')!.textContent).not.toBe('');
  });

  it('shows a Group habits tile', async () => {
    renderDashboard(root);
    await flush(); await flush();
    const tile = [...root.querySelectorAll('.tile')].find((t) => t.querySelector('.tile-label')!.textContent === 'Group habits')!;
    expect(tile.querySelector('.tile-num')!.textContent).toBe('2');
    expect(tile.querySelector('.tile-note')!.textContent).toBe('2 groups · 5 people · largest 3');
  });

  it('notes cobwebbed rugs beside finished ones', async () => {
    renderDashboard(root);
    await flush(); await flush();
    const tile = [...root.querySelectorAll('.tile')].find((t) => t.querySelector('.tile-label')!.textContent === 'Rugs on the loom')!;
    expect(tile.querySelector('.tile-note')!.textContent).toBe('1 finished · 2 cobwebbed');
  });
});
