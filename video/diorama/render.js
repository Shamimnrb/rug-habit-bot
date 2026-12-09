// Render the diorama: node render.js stills 0 3 5.5   |   node render.js video
// Serves this folder on an OS-assigned port, drives headless Chrome, writes PNGs, encodes with ffmpeg.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright');
const ROOT = __dirname, OUT = path.join(ROOT, 'out');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png' };

function serve() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(ROOT + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    }).listen(0, '127.0.0.1', () => ok(s));
  });
}

(async () => {
  const [mode, ...rest] = process.argv.slice(2);
  const half = rest.includes('--half');
  const times = rest.filter((x) => !x.startsWith('--')).map(Number);
  fs.mkdirSync(path.join(OUT, 'frames'), { recursive: true });
  const server = await serve();
  const w = half ? 540 : 1080, h = half ? 960 : 1920;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => { if (m.type() === 'error') console.error('page:', m.text()); });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html?w=${w}&h=${h}`);
  await page.waitForFunction('window.READY === true', null, { timeout: 60000 });
  const save = async (t, file) => {
    const url = await page.evaluate((tt) => window.renderAt(tt), t);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  };
  if (mode === 'stills') {
    for (const t of times) { const t0 = Date.now(); await save(t, path.join(OUT, `still_${t.toFixed(2)}.png`)); console.log(`still ${t} ${Date.now() - t0}ms`); }
  } else {
    const fps = 30, dur = await page.evaluate(() => window.DURATION), n = Math.round(dur * fps);
    for (let i = 0; i < n; i++) { await save(i / fps, path.join(OUT, 'frames', `f_${String(i).padStart(4, '0')}.png`)); if (i % 15 === 0) console.log(`${i}/${n}`); }
    await new Promise((ok, no) => spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(OUT, 'frames', 'f_%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', path.join(OUT, 'diorama-test.mp4')], { stdio: 'inherit' }).on('exit', (c) => (c ? no(new Error('ffmpeg ' + c)) : ok())));
    console.log('wrote out/diorama-test.mp4');
  }
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
