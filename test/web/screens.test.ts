import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HabitView } from '../../shared/views';
import { applyLang } from '../../web/src/lang';
import { MESSAGES, t } from '../../shared/i18n';
import { state } from '../../web/src/main';
import { renderRugs } from '../../web/src/screens/rugs';
import { renderGallery } from '../../web/src/screens/gallery';
import { renderNewRug } from '../../web/src/screens/newRug';
import { renderSettings } from '../../web/src/screens/settings';
import { renderEditRug } from '../../web/src/screens/editRug';
import { renderJoin } from '../../web/src/screens/join';
import { renderFeedback } from '../../web/src/screens/feedback';
import { renderStoreroom } from '../../web/src/screens/storeroom';
import { renderLoom } from '../../web/src/screens/loom';
import { backPath } from '../../web/src/router';
import { renderGallery as gallery } from '../../web/src/screens/gallery';
import { parseRoute } from '../../web/src/router';
import { HALL_W, hallSlots } from '../../web/src/poster';

function habit(id: number, over: Partial<HabitView> = {}): HabitView {
  const rows = Array.from({ length: 21 }, (_, i) => (i < 5 ? 'done' : i === 5 ? 'open' : 'future')) as HabitView['rows'];
  return {
    id, step: `Rug ${id}`, days: 21, startDate: '2026-12-01', reminder: '08:00', colorway: 'madder', kind: 'reading',
    status: 'weaving', today: 6, todayRow: 6, yesterdayRow: 5, weekdays: 127, every: 1, rows, checkable: [6], woven: 5, gaps: 0, toGo: 16, finishedAt: null, scene: 0, joinedRow: 1, dustable: false, ...over,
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

  describe('cobwebbed rugs', () => {
    const left = (id: number, over: Partial<HabitView> = {}) => habit(id, { status: 'abandoned', checkable: [], ...over });
    const answer = (fn: (url: string) => unknown) => {
      globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
        calls.push({ method: init.method ?? 'GET', url: String(url), body: init.body ? JSON.parse(init.body) : null });
        return Response.json(fn(String(url)), { status: String(url).endsWith('/retry') ? 201 : 200 });
      }) as any;
    };

    it('keeps a dustable rug at the bottom of My rugs and the rest in the storeroom', () => {
      state.habits = [left(1, { dustable: true }), habit(2), left(3), left(4), habit(5, { status: 'finished', finishedAt: 1 })];
      renderRugs(root);
      const items = [...root.querySelectorAll<HTMLAnchorElement>('.rug-item')];
      expect(items.map((a) => a.getAttribute('href'))).toEqual(['#/rug/2', '#/rug/1']);
      expect(items[1].querySelector('.pill')!.textContent).toBe(MESSAGES.en.cobweb_pill);
      const link = root.querySelector<HTMLAnchorElement>('a.storeroom-link')!;
      expect(link.getAttribute('href')).toBe('#/storeroom');
      expect(link.textContent).toContain(MESSAGES.en.storeroom);
      expect(link.querySelector('.storeroom-count')!.textContent).toBe('2');
      expect(link.querySelector('.storeroom-sub')!.textContent).toBe(MESSAGES.en.storeroom_sub);
      state.habits = [habit(2)];
      renderRugs(root);
      expect(root.querySelector('a.storeroom-link')).toBeNull();
    });

    it('lists only rugs that can no longer be dusted in the storeroom, and the gallery only finished ones', () => {
      state.habits = [left(1, { dustable: true }), left(3, { woven: 2 }), habit(5, { status: 'finished', finishedAt: 1 })];
      expect(parseRoute('#/storeroom')).toEqual({ screen: 'storeroom' });
      renderStoreroom(root);
      expect(root.querySelector('h1')!.textContent).toBe(MESSAGES.en.storeroom_title);
      expect(root.querySelector('.storeroom-intro')!.textContent).toBe(MESSAGES.en.storeroom_intro);
      const items = [...root.querySelectorAll<HTMLAnchorElement>('.storeroom-item')];
      expect(items.map((a) => a.getAttribute('href'))).toEqual(['#/rug/3']);
      expect(items[0].querySelector('.rug-meta')!.textContent).toBe('2 of 21 rows woven');
      gallery(root);
      expect([...root.querySelectorAll('.gallery-item')].map((a) => a.getAttribute('href'))).toEqual(['#/rug/5']);
      expect(backPath({ screen: 'loom', id: 3 }, state.habits)).toBe('storeroom');
      expect(backPath({ screen: 'loom', id: 1 }, state.habits)).toBe('rugs');
    });

    it('dusts a rug off from its loom, back to weaving', async () => {
      const rows = habit(7).rows.map((r, i) => (i < 2 ? 'done' : i < 6 ? 'gap' : r)) as HabitView['rows'];
      state.habits = [left(7, { dustable: true, dustLeft: 2, rows, woven: 2, gaps: 4 })];
      answer(() => habit(7));
      renderLoom(root, state.habits[0]);
      expect(root.querySelector('[data-action="weave-today"]')).toBeNull();
      expect(root.querySelector('.brand')!.textContent).toBe(MESSAGES.en.cobweb_tag);
      expect(root.querySelector('.cobweb-why')!.textContent).toBe(t('en', 'cobweb_why_run', { k: 4 }));
      expect(root.querySelector('.dust-note')!.textContent).toBe(t('en', 'dust_note', { n: 3 }));
      expect(root.querySelector('a[href="#/rug/7/edit"]')).not.toBeNull();
      expect(root.querySelector('[data-action="delete-rug"]')).not.toBeNull();
      root.querySelector<HTMLButtonElement>('[data-action="dust"]')!.click();
      await flush(); await flush();
      expect(calls.find((c) => c.method === 'POST')!.url).toBe('/api/habits/7/dust');
      expect(state.habits[0].status).toBe('weaving');
      expect(root.querySelector('[data-action="dust"]')).toBeNull();
      expect(root.querySelector('[data-action="weave-today"]')).not.toBeNull();
      expect(root.querySelector('.dusted-msg')!.textContent).toBe(MESSAGES.en.dusted_msg);
    });

    it('weaves a storeroom rug again as a new rug', async () => {
      state.habits = [left(7)];
      answer(() => habit(8));
      renderLoom(root, state.habits[0]);
      expect(root.querySelector('[data-action="dust"]')).toBeNull();
      expect(root.querySelector('[data-action="send-rug"]')).toBeNull();
      expect(root.querySelector('a[href="#/rug/7/edit"]')).toBeNull(); // nothing to edit on a rug in the storeroom
      expect(root.querySelectorAll('.stat')).toHaveLength(2); // woven and missed: nothing is still to go
      expect(root.querySelector('.cobweb-why')!.textContent).toBe(MESSAGES.en.cobweb_why_store);
      expect(root.querySelector('[data-action="retry"]')!.textContent).toBe(MESSAGES.en.retry_button);
      expect(root.querySelector('.retry-note')!.textContent).toBe(MESSAGES.en.retry_note);
      root.querySelector<HTMLButtonElement>('[data-action="retry"]')!.click();
      await flush(); await flush();
      expect(calls.find((c) => c.method === 'POST')!.url).toBe('/api/habits/7/retry');
      expect(state.habits.map((x) => x.id)).toEqual([7, 8]);
      expect(location.hash).toBe('#/rug/8');
    });

    it('deletes a cobwebbed rug from its loom, after asking', async () => {
      state.habits = [left(7), left(9)];
      (globalThis as any).Telegram.WebApp.showConfirm = vi.fn((_m: string, cb: (ok: boolean) => void) => cb(true));
      answer(() => null);
      renderLoom(root, state.habits[0]);
      root.querySelector<HTMLButtonElement>('[data-action="delete-rug"]')!.click();
      await flush(); await flush(); await flush();
      expect((globalThis as any).Telegram.WebApp.showConfirm).toHaveBeenCalledWith(MESSAGES.en.delete_confirm, expect.any(Function));
      expect(calls.find((c) => c.method === 'DELETE')!.url).toBe('/api/habits/7');
      expect(state.habits.map((x) => x.id)).toEqual([9]);
      expect(location.hash).toBe('#/storeroom');
    });
  });

  describe('a message to the maker', () => {
    it('lives at #/feedback and is linked from Settings', () => {
      expect(parseRoute('#/feedback')).toEqual({ screen: 'feedback' });
      renderSettings(root);
      expect(root.querySelector('a[href="#/feedback"]')!.textContent).toBe(MESSAGES.en.fb_title);
    });

    it('sends the words and thanks them; Send waits for something to say', async () => {
      renderFeedback(root);
      const box = root.querySelector<HTMLTextAreaElement>('textarea[name="feedback"]')!;
      const send = root.querySelector<HTMLButtonElement>('[data-action="send-feedback"]')!;
      expect(box.maxLength).toBe(1000);
      expect(send.disabled).toBe(true);
      box.value = '  More colours please  ';
      box.dispatchEvent(new Event('input', { bubbles: true }));
      expect(send.disabled).toBe(false);
      send.click();
      await flush(); await flush();
      expect(calls.find((c) => c.url === '/api/feedback')).toMatchObject({ method: 'POST', body: { text: 'More colours please' } });
      expect(root.querySelector('.feedback-thanks')!.textContent).toBe(MESSAGES.en.fb_thanks);
      expect(root.querySelector('textarea')).toBeNull();
    });

    it('keeps the words and says so when today is full', async () => {
      globalThis.fetch = vi.fn(async () => Response.json({ error: 'too_many' }, { status: 429 })) as any;
      renderFeedback(root);
      const box = root.querySelector<HTMLTextAreaElement>('textarea')!;
      box.value = 'again';
      box.dispatchEvent(new Event('input', { bubbles: true }));
      root.querySelector<HTMLButtonElement>('[data-action="send-feedback"]')!.click();
      await flush(); await flush();
      expect(root.querySelector('textarea')!.value).toBe('again');
      expect(root.querySelector('[role="status"]')!.textContent).toBe(MESSAGES.en.fb_too_many);
    });
  });

  it('keeps finished rugs out of My rugs, behind one link to the gallery with their count', () => {
    state.habits = [habit(1, { status: 'finished', finishedAt: 5 }), habit(2), habit(3, { status: 'finished', finishedAt: 9 })];
    renderRugs(root);
    const items = [...root.querySelectorAll<HTMLAnchorElement>('.rug-item')];
    expect(items.map((a) => a.getAttribute('href'))).toEqual(['#/rug/2']);
    expect(items[0].querySelector('.pill')!.textContent).toBe("Today's row");
    expect(root.querySelector('[dir="auto"]')!.textContent).toBe('Rug 2');
    const link = root.querySelector<HTMLAnchorElement>('a.gallery-link')!;
    expect(link.getAttribute('href')).toBe('#/gallery');
    expect(link.textContent).toContain('Finished rugs');
    expect(link.querySelector('.gallery-count')!.textContent).toBe('2');
  });

  it('shows no gallery link before any rug is finished', () => {
    state.habits = [habit(2)];
    renderRugs(root);
    expect(root.querySelector('.gallery-link')).toBeNull();
  });

  it('with only finished rugs, My rugs invites a new rug instead of saying the first one is waiting', () => {
    state.habits = [habit(1, { status: 'finished', finishedAt: 5 })];
    renderRugs(root);
    expect(root.querySelector('.rug-item')).toBeNull();
    expect(root.querySelector('.empty')).toBeNull();
    expect(root.querySelector('.gallery-link')).toBeTruthy();
    expect(root.querySelector('.new-rug')!.textContent).toBe('+ Start a new rug');
  });

  it('the gallery hangs finished rugs side by side, newest first, each opening its own rug', () => {
    applyLang('fa');
    state.habits = [habit(1, { status: 'finished', finishedAt: 5, woven: 18 }), habit(2), habit(3, { status: 'finished', finishedAt: 9, woven: 21 })];
    renderGallery(root);
    expect(root.querySelector('h1')!.textContent).toBe('قالی‌های بافته‌شده');
    const frames = [...root.querySelectorAll<HTMLAnchorElement>('a.gallery-item')];
    expect(frames.map((a) => a.getAttribute('href'))).toEqual(['#/rug/3', '#/rug/1']);
    expect(frames[0].querySelector('.gallery-step')!.textContent).toBe('Rug 3');
    expect(frames[0].querySelector('.rug-meta')!.textContent).toBe('۲۱ رج، ۲۱ بافته');
    root.querySelector<HTMLButtonElement>('[data-action="back"]')!.click();
    expect(location.hash).toBe('#/rugs');
  });

  it('the gallery with nothing in it goes back to My rugs', () => {
    state.habits = [habit(2)];
    renderGallery(root);
    expect(location.hash).toBe('#/rugs');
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
    expect(root.querySelector('.invited')!.textContent).toBe('۳ نفر با دعوتت اومدن');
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

  it('greets a newcomer with one button that starts their first rug, and no instructions', () => {
    renderRugs(root);
    expect(root.querySelector('.onboard')).toBeNull();
    const cta = root.querySelector<HTMLAnchorElement>('a.new-rug')!;
    expect(cta.textContent).toBe('Start your first rug');
    expect(cta.getAttribute('href')).toBe('#/new');
    state.habits = [habit(1)];
    renderRugs(root);
    expect(root.querySelector('a.new-rug')!.textContent).toBe(MESSAGES.en.new_rug);
  });

  it('shows a welcoming empty loom when there are no rugs', () => {
    renderRugs(root);
    expect(root.textContent).toContain('Your first rug is waiting on the loom');
    expect(root.querySelector('a[href="#/new"]')).toBeTruthy();
  });

  const typeStep = (text: string) => {
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    step.value = text;
    step.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const click = (sel: string) => root.querySelector<HTMLElement>(sel)!.click();
  const next = () => click('[data-action="next"]');
  const stepName = () => root.querySelector<HTMLElement>('.wizard-step')!.dataset.step;

  it('asks one thing at a time, starting with the small step; an example fills it in', () => {
    renderNewRug(root);
    expect(root.querySelectorAll('.wizard-step')).toHaveLength(1);
    expect(stepName()).toBe('step');
    const nextBtn = root.querySelector<HTMLButtonElement>('[data-action="next"]')!;
    expect(nextBtn.disabled).toBe(true);
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    expect(step.getAttribute('dir')).toBe('auto');
    expect(step.maxLength).toBe(80);
    typeStep('Read');
    expect(nextBtn.disabled).toBe(false);
    const example = root.querySelector<HTMLButtonElement>('.example')!;
    example.click();
    expect(step.value).toBe(example.textContent);
  });

  it('offers 7, 21 or 30 days, 7 to start with, or another number from 7 to 90', () => {
    renderNewRug(root);
    typeStep('Read'); next();
    expect(stepName()).toBe('days');
    expect([...root.querySelectorAll<HTMLInputElement>('[name="days"]')].map((r) => r.value)).toEqual(['7', '21', '30']);
    expect(root.querySelector<HTMLInputElement>('[name="days"]:checked')!.value).toBe('7');
    const custom = root.querySelector<HTMLInputElement>('[name="custom-days"]')!;
    custom.value = '95';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled).toBe(true);
    expect(root.querySelector('.days-hint')!.textContent).toContain('7–90');
  });

  it('asks how often too: every day to start with, every other day, or chosen weekdays', async () => {
    renderNewRug(root);
    typeStep('Read'); next();
    expect([...root.querySelectorAll<HTMLInputElement>('[name="plan"]')].map((r) => r.value)).toEqual(['daily', 'alternate', 'weekdays']);
    expect(root.querySelector<HTMLInputElement>('[name="plan"]:checked')!.value).toBe('daily');
    expect(root.querySelector('input[name="weekday"]')).toBeNull();
    click('[name="plan"][value="weekdays"]');
    expect(root.querySelectorAll('input[name="weekday"]')).toHaveLength(7);
    root.querySelectorAll<HTMLInputElement>('input[name="weekday"]').forEach((w) => { if (w.checked) w.click(); });
    expect(root.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled).toBe(true);
    click('input[name="weekday"][value="1"]'); click('input[name="weekday"][value="3"]');
    expect(root.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled).toBe(false);
    next(); next(); click('[data-action="finish"]');
    await flush(); await flush();
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ weekdays: 2 | 8, every: 1 });
  });

  it('shows a typed number of rows in Persian digits for Persian, and reads either kind', () => {
    applyLang('fa');
    renderNewRug(root);
    typeStep('کتاب'); next();
    const custom = root.querySelector<HTMLInputElement>('[name="custom-days"]')!;
    custom.value = '45';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    expect(custom.value).toBe('۴۵');
    expect(root.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled).toBe(false);
    custom.value = '۱۰۰';
    custom.dispatchEvent(new Event('input', { bubbles: true }));
    expect(root.querySelector<HTMLButtonElement>('[data-action="next"]')!.disabled).toBe(true);
  });

  it('sends every other day as every: 2', async () => {
    renderNewRug(root);
    typeStep('Read'); next();
    click('[name="plan"][value="alternate"]');
    next(); next(); click('[data-action="finish"]');
    await flush(); await flush();
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ weekdays: 127, every: 2 });
  });

  it('keeps Next in sight while typing: the rug picture steps aside and Enter moves on', () => {
    renderNewRug(root);
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    expect(step.getAttribute('enterkeyhint')).toBe('next');
    step.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(root.querySelector('.wizard')!.classList.contains('typing')).toBe(true);
    typeStep('Read');
    step.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(stepName()).toBe('days');
  });

  it('keeps the rug picture in place while typing on a computer, where no keyboard covers the screen', () => {
    window.matchMedia = ((q: string) => ({ matches: false, media: q })) as any;
    try {
      renderNewRug(root);
      root.querySelector<HTMLInputElement>('[name="step"]')!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      expect(root.querySelector('.wizard')!.classList.contains('typing')).toBe(false);
    } finally { delete (window as any).matchMedia; }
  });

  it('closes the keyboard when the page around the field is tapped', () => {
    renderNewRug(root);
    const step = root.querySelector<HTMLInputElement>('[name="step"]')!;
    step.focus();
    expect(document.activeElement).toBe(step);
    root.querySelector<HTMLElement>('.wizard-q')!.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(document.activeElement).not.toBe(step);
  });

  it('offers a few reminder times, 21:00 to start with, or any other time', () => {
    renderNewRug(root);
    typeStep('Read'); next(); next();
    expect(stepName()).toBe('reminder');
    expect([...root.querySelectorAll<HTMLInputElement>('[name="reminder"]')].map((r) => r.value)).toEqual(['08:00', '12:00', '18:00', '21:00']);
    expect(root.querySelector<HTMLInputElement>('[name="reminder"]:checked')!.value).toBe('21:00');
    expect(root.querySelector<HTMLInputElement>('[name="custom-time"]')!.type).toBe('time');
  });

  it('recolours the rug as a colour is chosen', () => {
    renderNewRug(root);
    typeStep('Read'); next(); next(); next();
    expect(stepName()).toBe('colorway');
    click('[name="colorway"][value="firuzeh"]');
    expect(root.querySelector<HTMLElement>('.wizard-preview')!.dataset.colorway).toBe('firuzeh');
  });

  it('shows the four classic rugs first, then every new design under its category', () => {
    renderNewRug(root);
    typeStep('Read'); next(); next(); next();
    const values = [...root.querySelectorAll<HTMLInputElement>('[name="colorway"]')].map((r) => r.value);
    expect(values.slice(0, 4)).toEqual(['madder', 'ivory', 'indigo', 'firuzeh']);
    expect(values).toHaveLength(34);
    const groups = [...root.querySelectorAll<HTMLElement>('.design-group')];
    expect(groups.map((g) => g.dataset.category)).toEqual(['classic', 'movement', 'health', 'diet', 'music', 'study', 'coding', 'language', 'reading', 'writing', 'prayer']);
    expect(groups[1].querySelector('h2')!.textContent).toBe('Exercise');
    expect([...groups[1].querySelectorAll<HTMLInputElement>('input')].map((r) => r.value)).toEqual(['savar', 'pahlevan', 'chogan']);
    expect(groups[1].querySelector('.choice')!.textContent).toContain('Horse rider');
  });

  it('weaves the picked design into the preview and sends it', async () => {
    renderNewRug(root);
    typeStep('Read'); next(); next(); next();
    click('[name="colorway"][value="ghanun"]');
    expect(root.querySelector<HTMLElement>('.wizard-preview')!.dataset.colorway).toBe('ghanun');
    click('[data-action="finish"]');
    await flush(); await flush();
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ colorway: 'ghanun' });
  });

  it('sends exactly the new rug and opens its loom; going back keeps the answers', async () => {
    renderNewRug(root);
    typeStep('  Read 10 pages ');
    next();
    click('[name="days"][value="21"]');
    next();
    click('[data-action="back"]');
    expect(root.querySelector<HTMLInputElement>('[name="days"]:checked')!.value).toBe('21');
    click('[data-action="back"]');
    expect(root.querySelector<HTMLInputElement>('[name="step"]')!.value).toBe('  Read 10 pages ');
    next(); next();
    click('[name="reminder"][value="08:00"]');
    next();
    click('[name="colorway"][value="firuzeh"]');
    click('[data-action="finish"]');
    await flush(); await flush();
    expect(calls.filter((c) => c.method === 'POST')).toEqual([
      { method: 'POST', url: '/api/habits', body: { step: 'Read 10 pages', days: 21, reminder: '08:00', colorway: 'firuzeh', kind: 'other', weekdays: 127, every: 1 } },
    ]);
    expect(location.hash).toBe('#/rug/42');
    expect(state.habits.map((x) => x.id)).toContain(42);
  });

  it('starts again from the first question when opened again', () => {
    renderNewRug(root);
    typeStep('Read'); next();
    renderNewRug(root);
    expect(stepName()).toBe('step');
    expect(root.querySelector<HTMLInputElement>('[name="step"]')!.value).toBe('');
  });

  it('starts the Persian week on Saturday', () => {
    applyLang('fa');
    state.habits = [habit(7, { weekdays: 2 })]; // chosen days, so the weekday chips show
    renderEditRug(root, 7);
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
    expect(calls).toEqual([{ method: 'PATCH', url: '/api/habits/7', body: { step: 'Run 3 km', reminder: '07:15', weekdays: 2 | 64, every: 1 } }]);
    expect(state.habits[0].step).toBe('Run 3 km');
    expect(location.hash).toBe('#/rug/7');
  });

  it('shows a rug woven every other day as such, and can switch it to weekdays', async () => {
    state.habits = [habit(7, { weekdays: 127, every: 2 } as any)];
    globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
      calls.push({ method: init.method, url: String(url), body: init.body ? JSON.parse(init.body) : null });
      return Response.json(habit(7));
    }) as any;
    renderEditRug(root, 7);
    expect(root.querySelector<HTMLInputElement>('[name="plan"]:checked')!.value).toBe('alternate');
    root.querySelector<HTMLInputElement>('[name="plan"][value="daily"]')!.click();
    root.querySelector<HTMLFormElement>('form')!.requestSubmit();
    await flush(); await flush();
    expect(calls[0].body).toMatchObject({ weekdays: 127, every: 1 });
  });

  it('lets a finished rug only be renamed', () => {
    state.habits = [habit(7, { status: 'finished', finishedAt: 5 })];
    renderEditRug(root, 7);
    expect(root.querySelector('[name="step"]')).toBeTruthy();
    expect(root.querySelector('[name="reminder"]')).toBeNull();
    expect(root.querySelector('input[name="weekday"]')).toBeNull();
    expect(root.querySelector('input[name="plan"]')).toBeNull();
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

  describe('group habits', () => {
    const info = { step: 'Read together', days: 21, weekdays: 127, every: 1, startDate: '2026-12-01', joinRow: 8, members: 2, inviter: 'Sara', canJoin: true };
    const serve = (extra: (url: string, init: any) => Response | null) => {
      const base = globalThis.fetch as any;
      globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
        const answer = extra(String(url), init);
        if (!answer) return base(url, init);
        calls.push({ method: init.method ?? 'GET', url: String(url), body: init.body ? JSON.parse(init.body) : null });
        return answer;
      }) as any;
    };

    it('my rugs shows Start a group habit only when there is a rug', () => {
      renderRugs(root);
      expect(root.querySelector('a[href="#/new/group"]')).toBeNull();
      state.habits = [habit(2)];
      renderRugs(root);
      expect(root.querySelector('a[href="#/new/group"]')!.textContent).toBe(MESSAGES.en.start_group);
    });

    it('the group wizard ends with the invite button text and shares the new rug', async () => {
      serve((url) => (url === '/api/habits/42/workshop' ? Response.json({ code: 'ab12cd34' }, { status: 201 }) : null));
      renderNewRug(root, true);
      typeStep('Read'); next(); next(); next();
      expect(root.querySelector('[data-action="finish"]')!.textContent).toBe(MESSAGES.en.start_group_weaving);
      click('[data-action="finish"]');
      for (let i = 0; i < 5; i++) await flush();
      expect(calls.filter((c) => c.method === 'POST').map((c) => c.url)).toEqual(['/api/habits', '/api/habits/42/workshop']);
      expect(location.hash).toBe('#/rug/42');
    });

    it('a failed share after the rug is made never makes a second rug', async () => {
      serve((url) => (url === '/api/habits/42/workshop' ? Response.json({ error: 'error' }, { status: 500 }) : null));
      renderNewRug(root, true);
      typeStep('Read'); next(); next(); next();
      click('[data-action="finish"]');
      for (let i = 0; i < 5; i++) await flush();
      expect(calls.filter((c) => c.method === 'POST' && c.url === '/api/habits')).toHaveLength(1);
      expect(location.hash).toBe('#/rug/42'); // the rug exists: open it (it can still be shared from its settings)
    });

    it('the join screen shows kilim rows and joins', async () => {
      serve((url) => (url === '/api/workshops/ab12cd34' ? Response.json(info)
        : url === '/api/workshops/ab12cd34/join' ? Response.json(habit(77, { step: 'Read together' }), { status: 201 }) : null));
      renderJoin(root, 'ab12cd34');
      await flush(); await flush();
      expect(root.textContent).toContain('Read together');
      expect(root.textContent).toContain(MESSAGES.en.join_kilim_note);
      expect(root.querySelector<HTMLElement>('.join-preview')!.dataset.kilim).toBe('7');
      click('[name="reminder"][value="08:00"]');
      click('[data-action="join"]');
      await flush(); await flush();
      expect(calls.find((c) => c.url === '/api/workshops/ab12cd34/join')!.body).toEqual({ reminder: '08:00', colorway: 'madder' });
      expect(location.hash).toBe('#/rug/77');
      expect(state.habits.map((x) => x.id)).toContain(77);
    });

    it('a closed group shows the closed note', async () => {
      serve((url) => (url === '/api/workshops/ab12cd34' ? Response.json({ ...info, canJoin: false, closed: 'nearly_done' }) : null));
      renderJoin(root, 'ab12cd34');
      await flush(); await flush();
      expect(root.textContent).toContain(MESSAGES.en.join_closed);
      expect(root.querySelector('[data-action="join"]')).toBeNull();
      expect(root.querySelector('a[href="#/new"]')).not.toBeNull();
    });

    it('already in the group goes to the rug', async () => {
      serve((url) => (url === '/api/workshops/ab12cd34' ? Response.json({ ...info, canJoin: false, mine: 5 }) : null));
      renderJoin(root, 'ab12cd34');
      await flush(); await flush();
      expect(location.hash).toBe('#/rug/5');
    });

    const ws = (n: number) => ({ code: 'ab12cd34', wove: 0, members: Array.from({ length: n }, (_, i) => ({ name: `M${i}`, mine: i === 0, days: 21, rows: habit(1).rows, colorway: 'madder' as const, wovenToday: false, finished: false })) });

    it('settings offers Invite to this habit for a solo rug', async () => {
      state.habits = [habit(7)];
      serve((url) => (url === '/api/habits/7/workshop' ? Response.json({ code: 'ab12cd34' }, { status: 201 }) : null));
      renderEditRug(root, 7);
      const btn = root.querySelector<HTMLButtonElement>('[data-action="share-invite"]')!;
      expect(btn.textContent).toBe(MESSAGES.en.share_invite);
      expect(root.querySelector('[data-action="leave"]')).toBeNull();
      btn.click();
      for (let i = 0; i < 4; i++) await flush();
      expect(calls.some((c) => c.method === 'POST' && c.url === '/api/habits/7/workshop')).toBe(true);
      expect(location.hash).toBe('#/rug/7');
    });

    it('settings offers Leave for a group rug and leaving keeps the rug', async () => {
      state.habits = [habit(7, { workshop: ws(1) })];
      (globalThis as any).Telegram.WebApp.showConfirm = vi.fn((_m: string, cb: (ok: boolean) => void) => cb(true));
      serve((url) => (url === '/api/habits/7/leave' ? Response.json(habit(7)) : null));
      renderEditRug(root, 7);
      expect(root.querySelector('[data-action="share-invite"]')).toBeNull();
      root.querySelector<HTMLButtonElement>('[data-action="leave"]')!.click();
      await flush(); await flush(); await flush();
      expect((globalThis as any).Telegram.WebApp.showConfirm).toHaveBeenCalledWith(MESSAGES.en.ws_leave_confirm, expect.any(Function));
      expect(state.habits[0].workshop).toBeUndefined();
      expect(location.hash).toBe('#/rug/7');
    });

    it('shared fields are disabled once two weave', () => {
      state.habits = [habit(7, { workshop: ws(2) })];
      renderEditRug(root, 7);
      expect(root.querySelector<HTMLInputElement>('[name="step"]')!.disabled).toBe(true);
      expect(root.querySelector<HTMLInputElement>('input[name="plan"]')!.disabled).toBe(true);
      expect(root.querySelector<HTMLInputElement>('[name="reminder"]')!.disabled).toBe(false);
      expect(root.textContent).toContain(MESSAGES.en.ws_locked_note);
    });

    it('a locked group rug still saves a new reminder', async () => {
      state.habits = [habit(7, { workshop: ws(2) })];
      serve((url, init) => (url === '/api/habits/7' && init.method === 'PATCH' ? Response.json(habit(7, { reminder: '07:15', workshop: ws(2) })) : null));
      renderEditRug(root, 7);
      const reminder = root.querySelector<HTMLInputElement>('[name="reminder"]')!;
      reminder.value = '07:15';
      reminder.dispatchEvent(new Event('input', { bubbles: true }));
      expect(root.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(false);
      root.querySelector<HTMLFormElement>('form')!.requestSubmit();
      await flush(); await flush();
      expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ reminder: '07:15' });
    });

    it('the gallery says joined at row 8', () => {
      state.habits = [habit(1, { status: 'finished', finishedAt: 5, joinedRow: 8 })];
      gallery(root);
      expect(root.querySelector('.rug-meta')!.textContent).toContain('joined at row 8');
    });
  });
});
