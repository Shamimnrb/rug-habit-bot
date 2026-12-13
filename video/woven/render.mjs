// node video/woven/render.mjs <en|fa> [frame ...]
// Bundles frame.ts, opens page.html in Chromium and writes every frame (or only the ones named) to out/<lang>/f%04d.png.
import { createRequire } from 'node:module';
import { build } from 'esbuild';
const { chromium } = createRequire(import.meta.url)('playwright');
import { mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const lang = process.argv[2] ?? 'en';
const only = process.argv.slice(3).map(Number);
const FPS = 30, FRAMES = 31 * FPS;

await build({ entryPoints: [join(here, 'frame.ts')], bundle: true, format: 'iife', outfile: join(here, 'out', 'frame.js'), logLevel: 'error' });
const dir = join(here, 'out', lang);
if (!only.length) rmSync(dir, { recursive: true, force: true }); // no stale frames from a longer cut
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => { console.error(e); process.exit(1); });
await page.goto('file://' + join(here, 'page.html'));
await page.evaluate((l) => window.setup(l), lang);
const list = only.length ? only : Array.from({ length: FRAMES }, (_, i) => i);
const canvas = page.locator('#c');
const t0 = Date.now();
for (const f of list) {
  await page.evaluate((t) => window.draw(t), f / FPS);
  await canvas.screenshot({ path: join(dir, `f${String(f).padStart(4, '0')}.png`) });
  if (f % 150 === 0) console.log(lang, f, `${((Date.now() - t0) / 1000).toFixed(0)}s`);
}
await browser.close();
