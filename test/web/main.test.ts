import { beforeEach, describe, expect, it, vi } from 'vitest';
import { applyLang } from '../../web/src/lang';
import { journey, parseRoute } from '../../web/src/router';
import { boot, state } from '../../web/src/main';

function telegramStub() {
  (globalThis as any).Telegram = {
    WebApp: {
      initData: 'signed-note', ready: vi.fn(), expand: vi.fn(), setHeaderColor: vi.fn(), setBackgroundColor: vi.fn(),
      HapticFeedback: { impactOccurred: vi.fn(), notificationOccurred: vi.fn() },
      BackButton: { show: vi.fn(), hide: vi.fn(), onClick: vi.fn() },
    },
  };
}

function mockServer(tzSet: boolean) {
  const calls: { method: string; url: string; body: any; headers: Headers }[] = [];
  const user = { lang: 'en', tz: 'Asia/Tehran', tzSet, lastCall: true };
  globalThis.fetch = vi.fn(async (url: any, init: any = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : null;
    calls.push({ method, url: String(url), body, headers: new Headers(init.headers) });
    if (method === 'PATCH') { Object.assign(user, body, { tzSet: true }); return Response.json(user); }
    return Response.json({ user, habits: [] });
  }) as any;
  return calls;
}

describe('the app shell', () => {
  beforeEach(() => {
    telegramStub();
    document.body.innerHTML = '<main id="app"></main>';
    location.hash = '';
    vi.restoreAllMocks();
  });

  it('turns the page right-to-left for Persian and back for English', () => {
    applyLang('fa');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
    applyLang('en');
    expect(document.documentElement.dir).toBe('ltr');
  });

  it('maps addresses to screens', () => {
    expect(parseRoute('#/rug/7')).toEqual({ screen: 'loom', id: 7 });
    expect(parseRoute('')).toEqual({ screen: 'rugs' });
    expect(parseRoute('#/rugs')).toEqual({ screen: 'rugs' });
    expect(parseRoute('#/new')).toEqual({ screen: 'new' });
    expect(parseRoute('#/settings')).toEqual({ screen: 'settings' });
    expect(parseRoute('#/rug/abc')).toEqual({ screen: 'rugs' });
    expect(parseRoute('#/gallery')).toEqual({ screen: 'gallery' });
    expect(parseRoute('#/new/group')).toEqual({ screen: 'new', group: true });
    expect(parseRoute('#/join/ab12cd34')).toEqual({ screen: 'join', code: 'ab12cd34' });
    expect(parseRoute('#/join/ab12cd34?tgWebAppData=x')).toEqual({ screen: 'join', code: 'ab12cd34' });
    expect(parseRoute('#/join/nope')).toEqual({ screen: 'rugs' });
  });

  it("sends the phone's time zone once, the first time", async () => {
    vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockReturnValue({ timeZone: 'Europe/Berlin' } as any);
    const calls = mockServer(false);
    await boot();
    const patches = calls.filter((c) => c.method === 'PATCH');
    expect(patches).toHaveLength(1);
    expect(patches[0].body).toEqual({ tz: 'Europe/Berlin' });
    expect(calls.every((c) => c.headers.get('X-Telegram-Init-Data') === 'signed-note')).toBe(true);
    expect(state.user?.tzSet).toBe(true);
  });

  it('leaves the time zone alone once it has been set', async () => {
    const calls = mockServer(true);
    await boot();
    expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(0);
  });

  it("Telegram's back button steps back from a finished rug to the gallery, and from anywhere else to My rugs", async () => {
    mockServer(true);
    await boot();
    const back = (globalThis as any).Telegram.WebApp.BackButton.onClick.mock.calls[0][0] as () => void;
    state.habits = [{ id: 3, status: 'finished' } as any, { id: 4, status: 'weaving' } as any];
    location.hash = '#/rug/3';
    back();
    expect(location.hash).toBe('#/gallery');
    back();
    expect(location.hash).toBe('#/rugs');
    location.hash = '#/rug/4';
    back();
    expect(location.hash).toBe('#/rugs');
  });

  it('remembers once the weaver has moved inside the app, so Back on a rug knows where they came from', async () => {
    mockServer(true);
    location.hash = '#/rug/3';
    journey.inApp = false;
    await boot();
    expect(journey.inApp).toBe(false); // opened straight on the rug, from the chat
    location.hash = '#/rugs';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(journey.inApp).toBe(true);
  });
});
