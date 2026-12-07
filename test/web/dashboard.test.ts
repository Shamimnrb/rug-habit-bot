import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { parseRoute } from '../../web/src/router';
import { renderDashboard } from '../../web/src/screens/dashboard';
import { renderSettings } from '../../web/src/screens/settings';

const days = Array.from({ length: 14 }, (_, i) => ({ date: `2026-12-${String(i + 1).padStart(2, '0')}`, newUsers: i === 13 ? 2 : 0, rows: i, active: i ? 1 : 0 }));
const STATS = {
  totals: { users: 12, newToday: 2, activeToday: 5, active7: 8, weaving: 9, finished: 1, rows: 140, rowsToday: 6, rows7: 30, invited: 7 },
  days,
  people: [
    { n: 2, joined: '2026-12-14', lang: 'fa', rugs: 1, rows: 3, lastWoven: '2026-12-14', invited: true, blocked: false,
      lastSeen: '2026-12-14 21:05', daysSeen: 3, shares: 1, invites: 2,
      rugList: [{ kind: 'movement', days: 7, weekdays: 2 | 8 | 32, reminder: '08:00', started: '2026-12-12', status: 'weaving',
        strip: ['done', 'gap', 'done', 'open', 'future', 'future', 'future'], woven: 2, gaps: 1, streak: 1, longest: 1,
        minutesAfterReminder: 95, from: { reminder: 1, app: 1, chat: 0, unknown: 0 } }] },
    { n: 1, joined: '2026-12-01', lang: 'en', rugs: 2, rows: 20, lastWoven: null, invited: false, blocked: true,
      lastSeen: null, daysSeen: 0, shares: 0, invites: 0, rugList: [] },
  ],
};
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the owner dashboard screen', () => {
  let root: HTMLElement;
  beforeEach(() => {
    vi.restoreAllMocks();
    (globalThis as any).Telegram = { WebApp: { initData: 'note' } };
    document.body.innerHTML = '<main id="app"></main>';
    root = document.getElementById('app')!;
    applyLang('en');
    state.user = { lang: 'en', tz: 'Asia/Tehran', tzSet: true, lastCall: true, admin: true };
    globalThis.fetch = vi.fn(async () => Response.json(STATS)) as any;
  });

  it('lives at #/dashboard and is linked from Settings only for the owner', () => {
    expect(parseRoute('#/dashboard')).toEqual({ screen: 'dashboard' });
    renderSettings(root);
    expect(root.querySelector('a[href="#/dashboard"]')!.textContent).toBe('Dashboard');
    state.user = { ...state.user!, admin: false };
    renderSettings(root);
    expect(root.querySelector('a[href="#/dashboard"]')).toBeNull();
  });

  it('shows the headline numbers, a bar per day and a table of people', async () => {
    renderDashboard(root);
    await flush(); await flush();
    expect(globalThis.fetch).toHaveBeenCalledWith('/api/admin', expect.anything());
    const tiles = Object.fromEntries([...root.querySelectorAll('.tile')].map((t) => [t.querySelector('.tile-label')!.textContent, t.querySelector('.tile-num')!.textContent]));
    expect(tiles).toMatchObject({ People: '12', 'Active today': '5', 'Active this week': '8', 'Rows today': '6', 'Joined by invite': '7' });
    const charts = root.querySelectorAll('.chart');
    expect(charts).toHaveLength(2);
    expect(charts[0].querySelectorAll('rect.bar')).toHaveLength(14);
    expect(charts[0].querySelectorAll('rect.bar')[13].querySelector('title')!.textContent).toBe('Dec 14: 13 rows');
    const cells = [...root.querySelectorAll('tbody tr')].map((tr) => [...tr.querySelectorAll('td')].map((td) => td.textContent));
    expect(cells).toEqual([
      ['#2', 'Dec 14', 'fa', '1', '3', 'Dec 14', 'yes', ''],
      ['#1', 'Dec 1', 'en', '2', '20', '—', 'no', 'blocked'],
    ]);
  });

  it("draws each person's rugs row by row, with their settings and how they wove", async () => {
    renderDashboard(root);
    await flush(); await flush();
    const cards = root.querySelectorAll('.weaver');
    expect(cards).toHaveLength(2);
    const first = cards[0];
    expect(first.querySelector('.weaver-head')!.textContent).toContain('#2');
    expect(first.textContent).toContain('Last seen Dec 14, 21:05');
    expect(first.textContent).toContain('opened on 3 days');
    expect(first.textContent).toContain('2 invite taps · 1 share');
    const rug = first.querySelector('.rug-detail')!;
    expect(rug.querySelector('.rug-detail-head')!.textContent).toBe('movement · 7 rows · Mon Wed Fri · reminder 08:00 · started Dec 12 · weaving');
    const squares = [...rug.querySelectorAll('.strip rect')].map((r) => r.getAttribute('class'));
    expect(squares).toEqual(['row-done', 'row-gap', 'row-done', 'row-open', 'row-future', 'row-future', 'row-future']);
    expect(rug.querySelector('.strip rect title')!.textContent).toBe('Row 1: woven');
    expect(rug.textContent).toContain('2 woven · 1 missed · streak 1 · best 1');
    expect(rug.textContent).toContain('usually 1h 35m after the reminder');
    expect(rug.textContent).toContain('from the reminder 1 · in the app 1');
    expect(cards[1].textContent).toContain('Never opened the app since this was tracked');
    expect(cards[1].textContent).toContain('No rugs yet');
  });

  it('says so if the dashboard cannot load', async () => {
    globalThis.fetch = vi.fn(async () => Response.json({ error: 'forbidden' }, { status: 403 })) as any;
    renderDashboard(root);
    await flush(); await flush();
    expect(root.querySelector('.error')!.textContent).not.toBe('');
  });
});
