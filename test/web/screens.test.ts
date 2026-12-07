import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HabitView } from '../../shared/views';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { renderRugs } from '../../web/src/screens/rugs';
import { renderNewRug } from '../../web/src/screens/newRug';
import { renderSettings } from '../../web/src/screens/settings';
import { renderEditRug } from '../../web/src/screens/editRug';
import { parseRoute } from '../../web/src/router';
import { HALL_W, hallSlots } from '../../web/src/poster';

function habit(id: number, over: Partial<HabitView> = {}): HabitView {
  const rows = Array.from({ length: 21 }, (_, i) => (i < 5 ? 'done' : i === 5 ? 'open' : 'future')) as HabitView['rows'];
  return {
    id, step: `Rug ${id}`, days: 21, startDate: '2026-12-01', reminder: '08:00', colorway: 'madder', kind: 'reading',
    status: 'weaving', today: 6, todayRow: 6, yesterdayRow: 5, weekdays: 127, rows, checkable: [6], woven: 5, gaps: 0, toGo: 16, finishedAt: null, scene: 0, ...over,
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
    expect(calls).toContainEqual({ method: 'POST', url: '/api/events', body: { kind: 'invite' } }); // counted for the owner's dashboard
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

  it('hangs every rug on the cord: up to three fit the screen, more make the hall scroll sideways', () => {
    for (const n of [1, 2, 3]) expect(hallSlots(n, false).width).toBe(HALL_W);
    const four = hallSlots(4, false);
    expect(four.centres).toHaveLength(4);
    expect(four.width).toBeGreaterThan(HALL_W);
    expect(four.centres[3] - four.centres[0]).toBeGreaterThan(HALL_W - 140); // the fourth rug starts off screen, just peeking in
    expect(four.centres[1] - four.centres[0]).toBeLessThan(HALL_W / 2.5); // more than two and a half rugs show at once, so the next one peeks
    expect([...four.centres].sort((a, b) => a - b)).toEqual(four.centres);
    // In Persian the first rug hangs on the right, where the hall starts.
    expect(hallSlots(4, true).centres).toEqual(four.centres.map((x) => four.width - x));

    state.habits = [1, 2, 3, 4, 5].map((id) => habit(id));
    renderRugs(root);
    const stage = root.querySelector<HTMLElement>('.hall-stage')!;
    expect(stage.classList.contains('scrolls')).toBe(true);
    expect(parseFloat(root.querySelector<HTMLCanvasElement>('.hall-canvas')!.style.width)).toBeGreaterThan(100);
    state.habits = [1, 2, 3].map((id) => habit(id));
    renderRugs(root);
    expect(root.querySelector('.hall-stage')!.classList.contains('scrolls')).toBe(false);
  });

  it('walks a newcomer through it in a few short steps, until their first rug exists', () => {
    renderRugs(root);
    const steps = [...root.querySelectorAll('.onboard li')].map((li) => li.textContent);
    expect(steps).toEqual([
      'Start a new rug with the button below.',
      'Name a small step, and choose how many rows: each row is one day.',
      'Do it every day and weave its row. Your rug grows row by row.',
    ]);
    applyLang('fa');
    renderRugs(root);
    expect(root.querySelectorAll('.onboard li')).toHaveLength(3);
    state.habits = [habit(1)];
    renderRugs(root);
    expect(root.querySelector('.onboard')).toBeNull();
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
      { method: 'POST', url: '/api/habits', body: { step: 'Read 10 pages', days: 21, reminder: '08:00', colorway: 'firuzeh', kind: 'movement', weekdays: 127 } },
    ]);
    expect(location.hash).toBe('#/rug/42');
    expect(state.habits.map((x) => x.id)).toContain(42);
  });

  it('chooses the weaving days: every day to start with, at least one day always', async () => {
    renderNewRug(root);
    const days = [...root.querySelectorAll<HTMLInputElement>('input[name="weekday"]')];
    expect(days.map((d) => d.closest('label')!.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
    expect(days.every((d) => d.checked)).toBe(true);
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    step.value = 'Run';
    step.dispatchEvent(new Event('input', { bubbles: true }));
    for (const d of days) if (!['Mon', 'Wed', 'Sat'].includes(d.closest('label')!.textContent!)) d.click();
    root.querySelector<HTMLFormElement>('form')!.requestSubmit();
    await flush(); await flush();
    expect(calls.find((c) => c.method === 'POST')!.body.weekdays).toBe(2 | 8 | 64);
    renderNewRug(root);
    for (const d of root.querySelectorAll<HTMLInputElement>('input[name="weekday"]')) d.click();
    expect(root.querySelector<HTMLButtonElement>('[type="submit"]')!.disabled).toBe(true);
    expect(root.querySelector('.weekdays-hint')!.textContent).toBe('Pick at least one day.');
  });

  it('starts the Persian week on Saturday', () => {
    applyLang('fa');
    renderNewRug(root);
    expect([...root.querySelectorAll('input[name="weekday"]')].map((d) => d.closest('label')!.textContent)).toEqual(['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج']);
  });

  it('edits a rug: its name, reminder and weaving days', async () => {
    expect(parseRoute('#/rug/7/edit')).toEqual({ screen: 'edit', id: 7 });
    state.habits = [habit(7, { weekdays: 2 | 8 | 64, reminder: '20:00' })];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
      calls.push({ method: init.method, url: String(url), body: init.body ? JSON.parse(init.body) : null });
      return Response.json(habit(7, { step: 'Run 3 km', reminder: '07:15', weekdays: 2 | 64 }));
    }) as any;
    renderEditRug(root, 7);
    const name = root.querySelector<HTMLInputElement>('[name="step"]')!;
    expect(name.value).toBe('Rug 7');
    expect(root.querySelector<HTMLInputElement>('[name="reminder"]')!.value).toBe('20:00');
    expect([...root.querySelectorAll<HTMLInputElement>('input[name="weekday"]:checked')].map((d) => d.closest('label')!.textContent)).toEqual(['Mon', 'Wed', 'Sat']);
    expect(root.textContent).toContain('New days start today, or tomorrow if today’s row is already woven.');
    name.value = 'Run 3 km';
    root.querySelector<HTMLInputElement>('[name="reminder"]')!.value = '07:15';
    root.querySelector<HTMLInputElement>('input[name="weekday"][value="3"]')!.click(); // Wednesday off
    root.querySelector<HTMLFormElement>('form')!.requestSubmit();
    await flush(); await flush();
    expect(calls).toEqual([{ method: 'PATCH', url: '/api/habits/7', body: { step: 'Run 3 km', reminder: '07:15', weekdays: 2 | 64 } }]);
    expect(state.habits[0].step).toBe('Run 3 km');
    expect(location.hash).toBe('#/rug/7');
  });

  it('lets a finished rug only be renamed', () => {
    state.habits = [habit(7, { status: 'finished', finishedAt: 5 })];
    renderEditRug(root, 7);
    expect(root.querySelector('[name="step"]')).toBeTruthy();
    expect(root.querySelector('[name="reminder"]')).toBeNull();
    expect(root.querySelector('input[name="weekday"]')).toBeNull();
  });

  it('deletes a rug only after asking', async () => {
    state.habits = [habit(7), habit(8)];
    const answers = [false, true];
    (globalThis as any).Telegram.WebApp.showConfirm = vi.fn((msg: string, cb: (ok: boolean) => void) => cb(answers.shift()!));
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => { calls.push({ method: init.method, url: String(url), body: null }); return new Response(null, { status: 204 }); }) as any;
    renderEditRug(root, 7);
    const del = root.querySelector<HTMLButtonElement>('[data-action="delete"]')!;
    expect(del.textContent).toBe('Delete this rug');
    del.click();
    await flush();
    expect(calls).toEqual([]);
    del.click();
    await flush(); await flush();
    expect((globalThis as any).Telegram.WebApp.showConfirm).toHaveBeenCalledWith("Delete this rug? This can't be undone.", expect.any(Function));
    expect(calls).toEqual([{ method: 'DELETE', url: '/api/habits/7', body: null }]);
    expect(state.habits.map((x) => x.id)).toEqual([8]);
    expect(location.hash).toBe('#/rugs');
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
