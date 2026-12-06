import { env, createExecutionContext } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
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
