import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HabitView } from '../../shared/views';
import { rugLayout, sceneOf } from '../../web/src/poster';
import { loomScreen, preparedShares, renderLoom } from '../../web/src/screens/loom';
import { journey, parseRoute } from '../../web/src/router';
import { animations, milestones } from '../../web/src/weave';
import { art, celebration, frameFor } from '../../web/src/gallery';
import { cards, makeShareCard } from '../../web/src/shareCard';
import { applyLang } from '../../web/src/lang';
import { state } from '../../web/src/main';
import { MESSAGES } from '../../shared/i18n';

function habit(over: Partial<HabitView> = {}): HabitView {
  const rows = Array.from({ length: 30 }, (_, i) => (i < 11 ? 'done' : i === 11 ? 'open' : 'future')) as HabitView['rows'];
  return {
    id: 7, step: 'Read 10 pages', days: 30, startDate: '2026-11-24', reminder: '20:00', colorway: 'madder', kind: 'reading',
    status: 'weaving', today: 12, todayRow: 12, yesterdayRow: 11, weekdays: 127, every: 1, rows, checkable: [12], woven: 11, gaps: 0, toGo: 19, finishedAt: null, scene: 0, joinedRow: 1, dustable: false, ...over,
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('the loom screen', () => {
  let order: string[];
  beforeEach(() => {
    preparedShares.clear();
    order = [];
    vi.restoreAllMocks();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    (globalThis as any).Telegram = { WebApp: { initData: 'note', HapticFeedback: { impactOccurred: vi.fn(), notificationOccurred: vi.fn() } } };
    document.body.innerHTML = '<main id="app"></main>';
    applyLang('en');
    state.user = { lang: 'en', tz: 'Asia/Tehran', tzSet: true, lastCall: true };
    state.habits = [habit()];
  });

  it('shows each rug in its own setting, falling back to night for anything unknown', () => {
    expect([0, 1, 2, 3].map((scene) => sceneOf({ scene }))).toEqual(['night', 'dawn', 'garden', 'mountain']);
    expect(sceneOf({ scene: 9 })).toBe('night');
    expect(sceneOf({})).toBe('night');
  });

  it('fits the rug to the loom: knots as big as fit, the pattern never squashed', () => {
    expect(rugLayout(30, 240, 300)).toEqual({ k: 300 / 90, w: 52 * (300 / 90), h: 300 });
    const short = rugLayout(7, 240, 300);
    expect(short.k).toBeCloseTo(240 / 52);
    expect(short.w).toBeCloseTo(240);
    expect(short.h).toBeCloseTo(42 * (240 / 52));
    expect(rugLayout(90, 240, 300).h).toBeLessThanOrEqual(300);
  });

  it('shows the three counts as big numbers with small labels, in Persian digits for Persian', () => {
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ gaps: 1, woven: 10 }));
    const nums = () => [...root.querySelectorAll('.stat-num')].map((e) => e.textContent);
    expect(nums()).toEqual(['10', '1', '19']);
    expect([...root.querySelectorAll('.stat-label')].map((e) => e.textContent)).toEqual(['rows woven', 'gap', 'to go']);
    applyLang('fa');
    renderLoom(root, habit({ gaps: 1, woven: 10 }));
    expect(nums()).toEqual(['۱۰', '۱', '۱۹']);
  });

  it("weaves today's row: asks the Worker, plays the animation once, then shows the new rug", async () => {
    const after = habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)), woven: 12, toGo: 18, checkable: [12] });
    const fetchMock = vi.fn(async (url: any, init: any) => {
      order.push(`fetch ${init.method} ${url} ${init.body}`);
      return Response.json({ habit: after, newlyWoven: true });
    });
    globalThis.fetch = fetchMock as any;
    const play = vi.spyOn(animations, 'playWeave').mockImplementation(async (_c, _h, day) => { order.push(`play ${day}`); });
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    const btn = root.querySelector<HTMLButtonElement>('[data-action="weave-today"]')!;
    expect(btn.textContent).toBe("Weave today's row");
    btn.click();
    await flush(); await flush();
    expect(order).toEqual(['fetch POST /api/habits/7/checkins {"day":12}', 'play 12']);
    expect(play).toHaveBeenCalledTimes(1);
    expect(root.querySelector('.woven-text')!.textContent).toBe("Today's row is woven");
    expect(root.querySelector('.stat-num')!.textContent).toBe('12');
    expect(state.habits[0].woven).toBe(12);
  });

  it('marks the halfway row with its own little moment and a line of cheer', async () => {
    const after = habit({ rows: habit().rows.map((r, i) => (i <= 14 ? 'done' : 'future')), woven: 15, toGo: 15, checkable: [15], today: 15, todayRow: 15 });
    globalThis.fetch = vi.fn(async () => Response.json({ habit: after, newlyWoven: true })) as any;
    vi.spyOn(animations, 'playWeave').mockImplementation(async () => { order.push('weave'); });
    const half = vi.spyOn(milestones, 'halfway').mockImplementation(async () => { order.push('halfway'); });
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ rows: habit().rows.map((r, i) => (i < 14 ? 'done' : i === 14 ? 'open' : 'future')), today: 15, todayRow: 15, yesterdayRow: 14, checkable: [15], woven: 14 }));
    root.querySelector<HTMLButtonElement>('[data-action="weave-today"]')!.click();
    await flush(); await flush(); await flush();
    expect(order).toEqual(['weave', 'halfway']);
    expect(half.mock.calls[0][1]).toEqual(after);
    expect(root.querySelector('.milestone-msg')!.textContent).toBe('Halfway there! Greaaat!');
  });

  it('keeps an ordinary row ordinary', async () => {
    const after = habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)), woven: 12, toGo: 18 });
    globalThis.fetch = vi.fn(async () => Response.json({ habit: after, newlyWoven: true })) as any;
    vi.spyOn(animations, 'playWeave').mockResolvedValue();
    const half = vi.spyOn(milestones, 'halfway').mockResolvedValue();
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    root.querySelector<HTMLButtonElement>('[data-action="weave-today"]')!.click();
    await flush(); await flush(); await flush();
    expect(half).not.toHaveBeenCalled();
    expect(root.querySelector('.milestone-msg')).toBeNull();
  });

  it('answers gently when the day has closed, without animating', async () => {
    globalThis.fetch = vi.fn(async () => Response.json({ error: 'day_closed' }, { status: 409 })) as any;
    const play = vi.spyOn(animations, 'playWeave').mockResolvedValue();
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    root.querySelector<HTMLButtonElement>('[data-action="weave-today"]')!.click();
    await flush(); await flush();
    expect(play).not.toHaveBeenCalled();
    expect(root.querySelector('[role="status"]')!.textContent).toBe(MESSAGES.en.day_closed);
  });

  it('offers yesterday until noon alongside today', () => {
    const rows = habit().rows.map((r, i) => (i === 10 ? 'open' : r));
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ rows, checkable: [11, 12] }));
    expect(root.querySelector('[data-action="weave-yesterday"]')!.textContent).toBe(MESSAGES.en.weave_yesterday);
  });

  it('keeps a Persian step readable inside the English page', () => {
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ step: 'هر روز ده صفحه بخوانم' }));
    const step = [...root.querySelectorAll('[dir="auto"]')].find((e) => e.textContent === 'هر روز ده صفحه بخوانم');
    expect(step).toBeTruthy();
  });

  it('sends my rug through Telegram: the Worker prepares the message, Telegram lets me pick the chat', async () => {
    const shareMessage = vi.fn();
    (globalThis as any).Telegram.WebApp.shareMessage = shareMessage;
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = (v: string) => Number(v) <= 8;
    const posts: string[] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => { posts.push(`${init.method} ${url}`); return Response.json({ id: 'prep-1' }); }) as any;
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ status: 'finished', finishedAt: 5, today: 31, checkable: [], rows: habit().rows.map((r, i) => (i < 25 ? 'done' : 'gap')) as HabitView['rows'], woven: 25, gaps: 5, toGo: 0 }));
    const btn = root.querySelector<HTMLButtonElement>('[data-action="send-rug"]')!;
    expect(btn.textContent).toBe('Send my rug');
    btn.click();
    await flush(); await flush();
    expect(posts).toEqual(['POST /api/events', 'POST /api/habits/7/share']);
    expect(shareMessage).toHaveBeenCalledWith('prep-1', expect.any(Function));
  });

  it('falls back to sharing a link on an older Telegram', async () => {
    const openTelegramLink = vi.fn();
    (globalThis as any).Telegram.WebApp.openTelegramLink = openTelegramLink;
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = (v: string) => Number(v) <= 7;
    globalThis.fetch = vi.fn(async () => new Response(null, { status: 204 })) as any;
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ status: 'finished', finishedAt: 5, today: 31, checkable: [], rows: habit().rows.map((r, i) => (i < 25 ? 'done' : 'gap')) as HabitView['rows'], woven: 25, gaps: 5, toGo: 0 }));
    root.querySelector<HTMLButtonElement>('[data-action="send-rug"]')!.click();
    await flush();
    // Nothing is prepared on an older Telegram; only the tap is counted.
    expect((globalThis.fetch as any).mock.calls.map((c: any) => String(c[0]))).toEqual(['/api/events']);
    expect(openTelegramLink.mock.calls[0][0]).toMatch(/^https:\/\/t\.me\/share\/url\?url=https%3A%2F%2Ft\.me%2FRajHabitBot/);
  });

  it('goes back to the gallery from a finished rug, and to My rugs from one on the loom', () => {
    const root = document.getElementById('app')!;
    const done = habit({ status: 'finished', finishedAt: 5, today: 31, checkable: [], toGo: 0 });
    state.habits = [done];
    renderLoom(root, done);
    root.querySelector<HTMLButtonElement>('.topbar .icon-btn.flip')!.click();
    expect(location.hash).toBe('#/gallery');
    state.habits = [habit()];
    renderLoom(root, habit());
    root.querySelector<HTMLButtonElement>('.topbar .icon-btn.flip')!.click();
    expect(location.hash).toBe('#/rugs');
  });

  it('offers the rug for sending only once it is finished', () => {
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    expect(root.querySelector('[data-action="send-rug"]')).toBeNull();
  });

  it('asks how it went on a finished rug, with a link to message the maker', () => {
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    expect(root.querySelector('a[href="#/feedback"]')).toBeNull();
    renderLoom(root, habit({ status: 'finished', finishedAt: 5 }));
    expect(root.querySelector('a[href="#/feedback"]')!.textContent).toBe(MESSAGES.en.fb_how_was_it);
  });

  it('rests on a day the rug is not woven, still offering yesterday until noon', () => {
    const root = document.getElementById('app')!;
    // Woven Sat · Mon · Wed: 11 rows reached, the 11th was yesterday and is still open; today is a rest day.
    const rows = habit().rows.map((r, i) => (i < 10 ? 'done' : i === 10 ? 'open' : 'future')) as HabitView['rows'];
    renderLoom(root, habit({ weekdays: 2 | 8 | 64, today: 11, todayRow: 0, yesterdayRow: 11, rows, checkable: [11] }));
    expect(root.querySelector('[data-action="weave-today"]')).toBeNull();
    expect(root.querySelector('.eyebrow')!.textContent).toBe('Row 11 of 30 · rest day');
    expect(root.querySelector('[data-action="weave-yesterday"]')).toBeTruthy();
  });

  it('opens the editor from the loom', () => {
    const root = document.getElementById('app')!;
    renderLoom(root, habit());
    expect(root.querySelector('a[href="#/rug/7/edit"]')!.getAttribute('aria-label')).toBe('Edit');
  });

  it("weaves the row straight away when opened from a reminder's Done button", async () => {
    expect(parseRoute('#/rug/7/weave/12')).toEqual({ screen: 'loom', id: 7, weave: 12 });
    expect(parseRoute('#/rug/7')).toEqual({ screen: 'loom', id: 7 });
    const after = habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)), woven: 12, toGo: 18 });
    const posts: any[] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => { posts.push([init.method, String(url), JSON.parse(init.body)]); return Response.json({ habit: after, newlyWoven: true }); }) as any;
    const play = vi.spyOn(animations, 'playWeave').mockResolvedValue();
    location.hash = '#/rug/7/weave/12';
    const root = document.getElementById('app')!;
    loomScreen(root, 7, 12);
    await flush(); await flush();
    expect(posts).toEqual([['POST', '/api/habits/7/checkins', { day: 12, source: 'reminder' }]]); // the dashboard counts weaves from reminders
    expect(play).toHaveBeenCalledTimes(1);
    // The address drops "weave", so reopening or refreshing never weaves twice.
    expect(location.hash).toBe('#/rug/7');
    expect(root.querySelector('[data-action="undo-today"]')).toBeTruthy();
  });

  it('after weaving, Back sits at hand and unweaving is a quiet link that asks first', async () => {
    const close = vi.fn();
    const showConfirm = vi.fn((_m: string, cb: (ok: boolean) => void) => cb(true));
    Object.assign((globalThis as any).Telegram.WebApp, { close, showConfirm });
    const woven = habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)), woven: 12, toGo: 18 });
    const calls: string[] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any) => { calls.push(`${init.method} ${url}`); return Response.json(habit()); }) as any;
    const root = document.getElementById('app')!;
    state.habits = [woven];
    journey.inApp = false;
    renderLoom(root, woven);
    // Back is a calm outlined button; nothing that looks like a big button unweaves.
    const backBtn = root.querySelector<HTMLButtonElement>('[data-action="back"]')!;
    expect(backBtn.className).toBe('btn secondary');
    expect(backBtn.textContent).toBe('Back');
    const undo = root.querySelector<HTMLButtonElement>('[data-action="undo-today"]')!;
    expect(undo.className).toBe('link-btn');
    expect(undo.textContent).toBe('Unweave');
    expect(root.querySelector('.btn.done')).toBeNull();
    undo.click();
    await flush(); await flush();
    expect(showConfirm).toHaveBeenCalledWith("Unweave today's row?", expect.any(Function));
    expect(calls).toEqual(['DELETE /api/habits/7/checkins/12']);
    expect(root.querySelector('[data-action="weave-today"]')).toBeTruthy();
  });

  it('Back closes the app when the rug was opened straight from the chat', () => {
    const close = vi.fn();
    Object.assign((globalThis as any).Telegram.WebApp, { close });
    const root = document.getElementById('app')!;
    journey.inApp = false;
    location.hash = '#/rug/7';
    renderLoom(root, habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)) }));
    root.querySelector<HTMLButtonElement>('[data-action="back"]')!.click();
    expect(close).toHaveBeenCalledTimes(1);
    expect(location.hash).toBe('#/rug/7');
  });

  it('Back returns to My rugs when the rug was opened from inside the app', () => {
    const close = vi.fn();
    Object.assign((globalThis as any).Telegram.WebApp, { close });
    const root = document.getElementById('app')!;
    journey.inApp = true;
    renderLoom(root, habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)) }));
    root.querySelector<HTMLButtonElement>('[data-action="back"]')!.click();
    expect(close).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/rugs');
  });

  it('outside Telegram, where there is nothing to close, Back returns to My rugs', () => {
    const root = document.getElementById('app')!;
    journey.inApp = false;
    renderLoom(root, habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)) }));
    root.querySelector<HTMLButtonElement>('[data-action="back"]')!.click();
    expect(location.hash).toBe('#/rugs');
    expect(root.querySelector('.woven-note')).toBeTruthy();
  });

  it("still finds the row to weave when Telegram adds its launch data to the address", () => {
    // Telegram opens a Mini App link by appending "?tgWebAppData=…&tgWebAppVersion=…" to the part after "#".
    const tg = '?tgWebAppData=query_id%3DAAH%26user%3D%257B%2522id%2522%253A1%257D&tgWebAppVersion=8.0&tgWebAppPlatform=ios';
    expect(parseRoute(`#/rug/7/weave/12${tg}`)).toEqual({ screen: 'loom', id: 7, weave: 12 });
    expect(parseRoute(`#/rug/7${tg}`)).toEqual({ screen: 'loom', id: 7 });
    expect(parseRoute(`#/settings${tg}`)).toEqual({ screen: 'settings' });
    expect(parseRoute('#tgWebAppData=query_id%3DAAH&tgWebAppVersion=8.0')).toEqual({ screen: 'rugs' });
  });

  it('just shows the rug when that row is already woven', async () => {
    globalThis.fetch = vi.fn() as any;
    const root = document.getElementById('app')!;
    state.habits = [habit({ rows: habit().rows.map((r, i) => (i === 11 ? 'done' : r)) })];
    loomScreen(root, 7, 12);
    await flush();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(root.querySelector('.loom-canvas')).toBeTruthy();
    expect(root.querySelector('[role="status"]')!.textContent).toBe('');
  });

  it("says so when an old reminder's row has closed, instead of doing nothing", async () => {
    // Yesterday's reminder still in the chat, tapped after noon: row 11 is a gap now, today's row 12 is open.
    globalThis.fetch = vi.fn() as any;
    const root = document.getElementById('app')!;
    state.habits = [habit({ rows: habit().rows.map((r, i) => (i === 10 ? 'gap' : r)), checkable: [12] })];
    loomScreen(root, 7, 11);
    await flush();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(root.querySelector('[role="status"]')!.textContent).toBe(MESSAGES.en.day_closed);
    expect(root.querySelector('[data-action="weave-today"]')).toBeTruthy();
  });

  it('celebrates a finished rug in the gallery the first time it is opened, and again on a tap', async () => {
    localStorage.clear();
    const play = vi.spyOn(celebration, 'play').mockResolvedValue();
    const painted = { img: document.createElement('canvas'), lamps: [] };
    vi.spyOn(art, 'load').mockResolvedValue(painted);
    const root = document.getElementById('app')!;
    renderLoom(root, habit({ status: 'finished', finishedAt: 5, today: 30, todayRow: 0, yesterdayRow: 0, checkable: [], rows: habit().rows.map((r, i) => (i < 25 ? 'done' : 'gap')) as HabitView['rows'], woven: 25, gaps: 5, toGo: 0 }));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0][2]).toBe(painted); // played inside the painted frame
    expect(root.querySelector('.celebrate-msg')!.textContent).toBe('Good job, friend!');
    renderLoom(root, habit({ status: 'finished', finishedAt: 5, today: 30, todayRow: 0, yesterdayRow: 0, checkable: [], rows: habit().rows.map((r, i) => (i < 25 ? 'done' : 'gap')) as HabitView['rows'], woven: 25, gaps: 5, toGo: 0 }));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    root.querySelector<HTMLElement>('.loom-stage')!.click();
    await flush();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('still celebrates, in the drawn gallery, when the painted frame cannot be loaded', async () => {
    localStorage.clear();
    const play = vi.spyOn(celebration, 'play').mockResolvedValue();
    vi.spyOn(art, 'load').mockResolvedValue(null);
    renderLoom(document.getElementById('app')!, habit({ status: 'finished', finishedAt: 5, today: 30, todayRow: 0, yesterdayRow: 0, checkable: [], rows: habit().rows.map(() => 'done') as HabitView['rows'], woven: 30, gaps: 0, toGo: 0 }));
    await flush();
    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0][2]).toBeNull();
  });

  it('picks the painted frame whose colours suit the rug, and the same one every time', () => {
    expect(frameFor({ id: 1, colorway: 'indigo' })).toBe(0);
    expect(frameFor({ id: 1, colorway: 'madder' })).toBe(1);
    expect(frameFor({ id: 1, colorway: 'firuzeh' })).toBe(2);
    expect(frameFor({ id: 4, colorway: 'ivory' })).toBe(frameFor({ id: 4, colorway: 'ivory' }));
    expect([0, 1, 2]).toContain(frameFor({ id: 5, colorway: 'ivory' }));
  });

  it('never celebrates a rug still on the loom', async () => {
    localStorage.clear();
    const play = vi.spyOn(celebration, 'play').mockResolvedValue();
    renderLoom(document.getElementById('app')!, habit());
    await flush();
    expect(play).not.toHaveBeenCalled();
    expect(document.querySelector('.celebrate-msg')).toBeNull();
  });

  const finishedHabit = () => habit({ status: 'finished', finishedAt: 5, today: 30, todayRow: 0, yesterdayRow: 0, checkable: [], rows: habit().rows.map((r, i) => (i < 25 ? 'done' : 'gap')) as HabitView['rows'], woven: 25, gaps: 5, toGo: 0 });

  it('prepares the share card as soon as a finished rug opens, so tapping Send opens the chat picker at once', async () => {
    (globalThis as any).Telegram.WebApp.shareMessage = vi.fn();
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = () => true;
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    vi.spyOn(cards, 'make').mockResolvedValue(blob);
    vi.spyOn(celebration, 'play').mockResolvedValue();
    vi.spyOn(art, 'load').mockResolvedValue(null);
    const sent: any[] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => { sent.push([init.method, String(url), init.headers['Content-Type'], init.body]); return Response.json({ id: 'prep-1' }); }) as any;
    const root = document.getElementById('app')!;
    renderLoom(root, finishedHabit());
    await flush(); await flush(); await flush();
    expect(sent).toEqual([['POST', '/api/habits/7/share', 'image/jpeg', blob]]);
    root.querySelector<HTMLButtonElement>('[data-action="send-rug"]')!.click();
    await flush(); await flush();
    expect(sent.filter((c) => c[1].endsWith('/share'))).toHaveLength(1);
    expect((globalThis as any).Telegram.WebApp.shareMessage).toHaveBeenCalledWith('prep-1', expect.any(Function));
  });

  it('prepares again on the tap when the early preparing failed', async () => {
    (globalThis as any).Telegram.WebApp.shareMessage = vi.fn();
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = () => true;
    vi.spyOn(cards, 'make').mockResolvedValue(new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
    vi.spyOn(celebration, 'play').mockResolvedValue();
    vi.spyOn(art, 'load').mockResolvedValue(null);
    let n = 0;
    globalThis.fetch = vi.fn(async (url: any) => String(url) === '/api/events' ? new Response(null, { status: 204 }) : (++n === 1 ? Response.json({ error: 'x' }, { status: 500 }) : Response.json({ id: 'prep-2' }))) as any;
    const root = document.getElementById('app')!;
    renderLoom(root, finishedHabit());
    await flush(); await flush(); await flush();
    root.querySelector<HTMLButtonElement>('[data-action="send-rug"]')!.click();
    await flush(); await flush(); await flush();
    expect(n).toBe(2);
    expect((globalThis as any).Telegram.WebApp.shareMessage).toHaveBeenCalledWith('prep-2', expect.any(Function));
  });

  it('counts a share only when Send is tapped, not when the finished rug is looked at', async () => {
    (globalThis as any).Telegram.WebApp.shareMessage = vi.fn();
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = () => true;
    vi.spyOn(cards, 'make').mockResolvedValue(new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
    vi.spyOn(celebration, 'play').mockResolvedValue();
    vi.spyOn(art, 'load').mockResolvedValue(null);
    const sent: [string, any][] = [];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => { sent.push([String(url), init.body]); return String(url) === '/api/events' ? new Response(null, { status: 204 }) : Response.json({ id: 'prep-1' }); }) as any;
    const root = document.getElementById('app')!;
    renderLoom(root, finishedHabit());
    await flush(); await flush(); await flush();
    expect(sent.filter(([u]) => u === '/api/events')).toHaveLength(0);
    root.querySelector<HTMLButtonElement>('[data-action="send-rug"]')!.click();
    await flush(); await flush();
    expect(sent.filter(([u]) => u === '/api/events').map(([, b]) => JSON.parse(b))).toEqual([{ kind: 'share' }]);
  });

  it('prepares a finished rug only once while the app stays open, however often it is looked at', async () => {
    (globalThis as any).Telegram.WebApp.shareMessage = vi.fn();
    (globalThis as any).Telegram.WebApp.isVersionAtLeast = () => true;
    vi.spyOn(cards, 'make').mockResolvedValue(new Blob([new Uint8Array([1])], { type: 'image/jpeg' }));
    vi.spyOn(celebration, 'play').mockResolvedValue();
    vi.spyOn(art, 'load').mockResolvedValue(null);
    let shares = 0;
    globalThis.fetch = vi.fn(async (url: any) => { if (String(url).endsWith('/share')) shares++; return Response.json({ id: 'prep-1' }); }) as any;
    const root = document.getElementById('app')!;
    for (let i = 0; i < 3; i++) { renderLoom(root, finishedHabit()); await flush(); await flush(); await flush(); }
    expect(shares).toBe(1);
  });

  it('draws the share card as a JPEG', async () => {
    const ctx = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx as any);
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb: any) { cb(new Blob([])); });
    await makeShareCard(finishedHabit(), 'en');
    expect(toBlob.mock.calls[0].slice(1)).toEqual(['image/jpeg', 0.9]);
  });


  describe('a group rug', () => {
    const member = (name: string, mine: boolean, wovenToday: boolean) => ({ name, mine, days: 30, rows: habit().rows, colorway: 'madder' as const, wovenToday, finished: false });
    const group = (members: ReturnType<typeof member>[]) => habit({ workshop: { code: 'ab12cd34', members, wove: members.filter((m) => m.wovenToday).length } });

    it('a group rug shows the strip with N of M', () => {
      const root = document.getElementById('app')!;
      renderLoom(root, group([member('Sara', true, false), member('Ali', false, true), member('Mina', false, true)]));
      expect(root.querySelector('.workshop-today')!.textContent).toBe('Today 2 of 3 wove');
    });

    it('the strip puts my rug first and marks who wove', () => {
      const root = document.getElementById('app')!;
      renderLoom(root, group([member('Sara', true, true), member('Ali', false, false), member('Mina', false, true)]));
      const names = [...root.querySelectorAll('.workshop-member .member-name')].map((e) => e.textContent);
      expect(names).toEqual(['Sara', 'Ali', 'Mina']);
      expect(root.querySelectorAll('.workshop-member .member-wove')).toHaveLength(2);
      expect(root.querySelector('.workshop-member a, .workshop-member button')).toBeNull();
    });

    it('a solo rug shows no strip', () => {
      const root = document.getElementById('app')!;
      renderLoom(root, habit());
      expect(root.querySelector('.workshop')).toBeNull();
      expect(root.querySelector('.invite-card')).toBeNull();
    });

    it('an empty workshop shows the invite card and Send opens the share link with ws_<code>', () => {
      const openTelegramLink = vi.fn();
      (globalThis as any).Telegram.WebApp.openTelegramLink = openTelegramLink;
      globalThis.fetch = vi.fn(async () => new Response(null, { status: 204 })) as any;
      const root = document.getElementById('app')!;
      renderLoom(root, group([member('Sara', true, false)]));
      expect(root.querySelector('.invite-card')!.textContent).toContain(MESSAGES.en.ws_invite_card);
      root.querySelector<HTMLButtonElement>('[data-action="send-invite"]')!.click();
      expect(decodeURIComponent(openTelegramLink.mock.calls[0][0])).toContain('?start=ws_ab12cd34');
      renderLoom(root, group([member('Sara', true, false), member('Ali', false, false)]));
      expect(root.querySelector('.invite-card')).toBeNull();
      expect(root.querySelector('.workshop [data-action="send-invite"]')!.textContent).toBe(MESSAGES.en.ws_invite_more);
    });
  });
});
