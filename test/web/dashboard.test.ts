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
    { n: 2, joined: '2026-12-14', lang: 'fa', rugs: 1, rows: 3, lastWoven: '2026-12-14', invited: true, blocked: false },
    { n: 1, joined: '2026-12-01', lang: 'en', rugs: 2, rows: 20, lastWoven: null, invited: false, blocked: true },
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

  it('says so if the dashboard cannot load', async () => {
    globalThis.fetch = vi.fn(async () => Response.json({ error: 'forbidden' }, { status: 403 })) as any;
    renderDashboard(root);
    await flush(); await flush();
    expect(root.querySelector('.error')!.textContent).not.toBe('');
  });
});
