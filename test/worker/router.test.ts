import { env, createExecutionContext } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../../worker/index';

describe('router', () => {
  it('sends /api/ requests to the API', async () => {
    const res = await worker.fetch(new Request('https://rug.example/api/me'), env, createExecutionContext());
    expect(res.status).toBe(401);
  });
});

describe('the app page', () => {
  it('serves the whole Mini App as one page, with its code and styles inside', async () => {
    for (const path of ['/', '/index.html']) {
      const res = await worker.fetch(new Request(`https://rug.example${path}`), env, createExecutionContext());
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toContain('text/html');
      expect(res.headers.get('cache-control')).toBe('no-cache'); // Telegram must fetch a new design the next time the app opens
      const html = await res.text();
      expect(html).toContain('<main id="app"></main>');
      expect(html).toContain('telegram-web-app.js');
      expect(html).not.toContain('src="app.js"');
      expect(html).not.toContain('href="styles.css"');
      expect(html).toMatch(/<style>[\s\S]*--madder[\s\S]*<\/style>/);
    }
  });

  it('serves the three painted frames for finished rugs, cached for a long time', async () => {
    for (const n of [1, 2, 3]) {
      const res = await worker.fetch(new Request(`https://rug.example/art/frame-${n}.webp`), env, createExecutionContext());
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/webp');
      expect(res.headers.get('cache-control')).toContain('max-age=');
      const bytes = new Uint8Array(await res.arrayBuffer());
      expect(new TextDecoder().decode(bytes.slice(8, 12))).toBe('WEBP');
      expect(bytes.length).toBeGreaterThan(100_000);
    }
    const none = await worker.fetch(new Request('https://rug.example/art/frame-4.webp'), env, createExecutionContext());
    expect(none.status).toBe(404);
  });

  it('answers unknown addresses with 404', async () => {
    const res = await worker.fetch(new Request('https://rug.example/nope.png'), env, createExecutionContext());
    expect(res.status).toBe(404);
  });
});

describe('the intro films', () => {
  afterEach(() => vi.restoreAllMocks());

  it('serves each film as mp4 from the copy in the repository, for Telegram to fetch', async () => {
    const fetched: string[] = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      fetched.push(String(input instanceof Request ? input.url : input));
      return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { headers: { 'content-type': 'application/octet-stream' } });
    });
    for (const lang of ['en', 'fa']) {
      const res = await worker.fetch(new Request(`https://rug.example/intro/raj-intro-${lang}.mp4`), env, createExecutionContext());
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('video/mp4');
      expect((await res.arrayBuffer()).byteLength).toBe(8);
    }
    expect(fetched).toEqual([
      'https://raw.githubusercontent.com/Shamimnrb/rug-habit-bot/main/public/intro/raj-intro-en.mp4',
      'https://raw.githubusercontent.com/Shamimnrb/rug-habit-bot/main/public/intro/raj-intro-fa.mp4',
    ]);
  });

  it('serves nothing else under /intro/', async () => {
    const spy = vi.spyOn(globalThis, 'fetch');
    for (const path of ['/intro/raj-intro-de.mp4', '/intro/../wrangler.toml', '/intro/']) {
      const res = await worker.fetch(new Request(`https://rug.example${path}`), env, createExecutionContext());
      expect(res.status).toBe(404);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('says so if the film cannot be fetched', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('nope', { status: 404 }));
    const res = await worker.fetch(new Request('https://rug.example/intro/raj-intro-en.mp4'), env, createExecutionContext());
    expect(res.status).toBe(502);
  });
});

describe('the privacy page', () => {
  it('serves a plain page in Persian and English, linked from BotFather', async () => {
    const res = await worker.fetch(new Request('https://rug.example/privacy'), env, createExecutionContext());
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain('lang="fa"');
    expect(html).toContain('حریم خصوصی');
    expect(html).toContain('Privacy');
    expect(html).not.toMatch(/@\w+|gmail|\.com\b/i); // no personal contact: the app's own message button is the way
  });
});
