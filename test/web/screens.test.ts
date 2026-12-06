import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HabitView } from '../../shared/views';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { renderRugs } from '../../web/src/screens/rugs';
import { renderNewRug } from '../../web/src/screens/newRug';
import { renderSettings } from '../../web/src/screens/settings';

function habit(id: number, over: Partial<HabitView> = {}): HabitView {
  const rows = Array.from({ length: 21 }, (_, i) => (i < 5 ? 'done' : i === 5 ? 'open' : 'future')) as HabitView['rows'];
  return {
    id, step: `Rug ${id}`, days: 21, startDate: '2026-12-01', reminder: '08:00', colorway: 'madder', kind: 'reading',
    status: 'weaving', today: 6, rows, checkable: [6], woven: 5, gaps: 0, toGo: 16, finishedAt: null, scene: 0, ...over,
  };
}
const flush = () => new Promise((r) => setTimeout(r, 0));
let calls: { method: string; url: string; body: any }[];

describe('the other screens', () => {
  let root: HTMLElement;
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    (globalThis as any).Telegram = { WebApp: { initData: 'note' } };
    document.body.innerHTML = '<main id="app"></main>';
    root = document.getElementById('app')!;
    location.hash = '';
    applyLang('en');
    state.user = { lang: 'en', tz: 'Asia/Tehran', tzSet: true, lastCall: true };
    state.habits = [];
    calls = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
      const body = init.body ? JSON.parse(init.body) : null;
      calls.push({ method: init.method ?? 'GET', url: String(url), body });
      if (String(url) === '/api/habits') return Response.json(habit(42, { step: body.step }), { status: 201 });
      if (init.method === 'PATCH') { Object.assign(state.user!, body); return Response.json({ ...state.user, ...body }); }
      return Response.json({ user: state.user, habits: state.habits });
    }) as any;
  });

  it('lists weaving rugs before finished ones, with their pills', () => {
    state.habits = [habit(1, { status: 'finished', finishedAt: 5, rows: habit(1).rows.map((r) => (r === 'done' ? 'done' : 'gap')) }), habit(2)];
    renderRugs(root);
    const items = [...root.querySelectorAll<HTMLAnchorElement>('.rug-item')];
    expect(items.map((a) => a.getAttribute('href'))).toEqual(['#/rug/2', '#/rug/1']);
    expect(items[0].querySelector('.pill')!.textContent).toBe("Today's row");
    expect(items[1].querySelector('.pill')!.textContent).toBe('Finished');
    expect(root.querySelector('[dir="auto"]')!.textContent).toBe('Rug 2');
  });

  it('invites a friend with a personal link through Telegram\'s share sheet', () => {
    const openTelegramLink = vi.fn();
    (globalThis as any).Telegram.WebApp.openTelegramLink = openTelegramLink;
    state.user = { ...state.user!, invite: 'abcd2345', invited: 0 };
    renderRugs(root);
    const btn = root.querySelector<HTMLButtonElement>('[data-action="invite"]')!;
    expect(btn.textContent).toBe('Invite a friend');
    expect(root.querySelector('.invited')).toBeNull();
    btn.click();
    const link = new URL(openTelegramLink.mock.calls[0][0]);
    expect(link.origin + link.pathname).toBe('https://t.me/share/url');
    expect(link.searchParams.get('url')).toBe('https://t.me/RajHabitBot?start=inv_abcd2345');
    expect(link.searchParams.get('text')).toContain('Raj');
  });

  it('shows how many friends joined, in Persian digits for Persian', () => {
    state.user = { ...state.user!, invite: 'abcd2345', invited: 1 };
    renderRugs(root);
    expect(root.querySelector('.invited')!.textContent).toBe('1 friend joined through you');
    state.user = { ...state.user!, invited: 3 };
    applyLang('fa');
    renderRugs(root);
    expect(root.querySelector('.invited')!.textContent).toBe('۳ دوست با دعوت تو آمدند');
  });

  it('shows a welcoming empty loom when there are no rugs', () => {
    renderRugs(root);
    expect(root.textContent).toContain('Your first rug is waiting on the loom');
    expect(root.querySelector('a[href="#/new"]')).toBeTruthy();
  });

  it('refuses a length outside 7–90 and explains why', () => {
    renderNewRug(root);
    root.querySelector<HTMLInputElement>('[name="step"]')!.value = 'Read';
    root.querySelector<HTMLInputElement>('[name="step"]')!.dispatchEvent(new Event('input', { bubbles: true }));
    const custom = root.querySelector<HTMLInputElement>('[name="custom-days"]')!;
    custom.value = '95';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled).toBe(true);
    expect(root.querySelector('.days-hint')!.textContent).toContain('7–90');
  });

  it('sends exactly the new rug and opens its loom', async () => {
    renderNewRug(root);
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    step.value = '  Read 10 pages ';
    step.dispatchEvent(new Event('input', { bubbles: true }));
    expect(step.getAttribute('dir')).toBe('auto');
    expect(step.maxLength).toBe(80);
    root.querySelector<HTMLInputElement>('[name="days"][value="21"]')!.click();
    root.querySelector<HTMLInputElement>('[name="colorway"][value="firuzeh"]')!.click();
    root.querySelector<HTMLInputElement>('[name="kind"][value="movement"]')!.click();
    root.querySelector<HTMLFormElement>('form')!.requestSubmit();
    await flush(); await flush();
    expect(calls.filter((c) => c.method === 'POST')).toEqual([
      { method: 'POST', url: '/api/habits', body: { step: 'Read 10 pages', days: 21, reminder: '08:00', colorway: 'firuzeh', kind: 'movement' } },
    ]);
    expect(location.hash).toBe('#/rug/42');
    expect(state.habits.map((x) => x.id)).toContain(42);
  });

  it('switches the whole app to Persian, right to left', async () => {
    renderSettings(root);
    root.querySelector<HTMLButtonElement>('[data-lang="fa"]')!.click();
    await flush(); await flush();
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ lang: 'fa' });
    expect(document.documentElement.dir).toBe('rtl');
    expect(root.querySelector('h1')!.textContent).toBe('تنظیمات');
  });
});
