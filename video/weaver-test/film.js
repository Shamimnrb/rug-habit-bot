// Weaver test v2: her ink drawings, brought to life in code.
// - Each drawing's paper is made white and drawn with "multiply" over one shared paper, so layers stack like prints.
// - Small living motions are warps of the drawing itself: breeze in hair and trees, hands pulling a knot, yarn swaying.
// - Blinks: the open eye is painted out and a closed lid drawn in its place, for a few frames.
// - Scenes are joined by one ink thread: it leaves one picture, travels, and the next picture grows out of its tip,
//   spreading along its own ink lines (a shortest-path "growth map" over the drawing's ink).
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp } = U;
  const W = G.W, H = G.H;
  const PAPER = '#ece7f1';
  const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const seg = (t, a, b) => sm((t - a) / (b - a));
  let INK = 'rgb(46,52,128)';
  const L = {};   // layers: { base canvas, data, w, h, grow map, live canvas cache }

  // ---------- preparing a drawing ----------
  function inkOnly(im, crop) {
    const [sx, sy, sw, sh] = crop || [0, 0, im.width, im.height];
    const c = G.makeCanvas(sw, sh), x = c.getContext('2d');
    x.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh);
    const d = x.getImageData(0, 0, sw, sh), p = d.data;
    const hist = [[], [], []];
    for (let i = 0; i < p.length; i += 4 * 97) for (let k = 0; k < 3; k++) hist[k].push(p[i + k]);
    const paper = hist.map((h) => h.sort((a, b) => a - b)[Math.floor(h.length * 0.9)]);
    for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, (p[i + k] * 255) / paper[k]);
    x.putImageData(d, 0, 0);
    return c;
  }
  function softEdges(c, f) {
    const x = c.getContext('2d');
    for (const [y0, y1] of [[0, f], [c.height, c.height - f]]) {
      const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), c.width, f);
    }
    return c;
  }
  // growth map: how long ink takes to spread from `seed` to each pixel (at half size). Ink is fast, paper slow.
  function growMap(c, seed) {
    const w = Math.ceil(c.width / 2), h = Math.ceil(c.height / 2);
    const t = G.makeCanvas(w, h), x = t.getContext('2d'); x.drawImage(c, 0, 0, w, h);
    const p = x.getImageData(0, 0, w, h).data, n = w * h;
    const cost = new Uint8Array(n);
    for (let i = 0; i < n; i++) cost[i] = (p[i * 4] + p[i * 4 + 1] + p[i * 4 + 2]) / 3 < 205 ? 1 : 4;
    const dist = new Int32Array(n).fill(1 << 30), B = 64, buckets = Array.from({ length: B }, () => []);
    const s = Math.round(clamp(seed[1] / 2, 0, h - 1)) * w + Math.round(clamp(seed[0] / 2, 0, w - 1));
    dist[s] = 0; buckets[0].push(s);
    let cur = 0, left = 1, maxD = 0;
    while (left > 0) {
      const bk = buckets[cur % B];
      if (!bk.length) { cur++; continue; }
      const i = bk.pop(); left--;
      if (dist[i] !== cur) continue;
      maxD = cur;
      const xi = i % w, yi = (i - xi) / w;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = xi + dx, Y = yi + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X, nd = cur + cost[j] * (dx && dy ? 1.4 : 1) | 0 || 1;
        if (nd < dist[j]) { dist[j] = nd; buckets[nd % B].push(j); left++; }
      }
    }
    const T = new Float32Array(n); for (let i = 0; i < n; i++) T[i] = dist[i] / maxD;
    const mask = G.makeCanvas(w, h);
    return { w, h, T, mask, img: mask.getContext('2d').createImageData(w, h) };
  }
  function layer(name, canvas, seed) {
    const ctx = canvas.getContext('2d');
    L[name] = { base: canvas, w: canvas.width, h: canvas.height, data: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      grow: seed ? growMap(canvas, seed) : null, live: G.makeCanvas(canvas.width, canvas.height), liveKey: -1, tmp: G.makeCanvas(canvas.width, canvas.height) };
  }

  // ---------- bringing a drawing to life ----------
  // move pixels in a region by a smooth displacement field f(x, y) -> [dx, dy]; the region's edges stay put
  function warp(Lr, region, f, edge = 28) {
    const [x0, y0, x1, y1] = region.map(Math.round), w = x1 - x0, h = y1 - y0, S = Lr.data, SW = Lr.w;
    const lx = Lr.live.getContext('2d'), out = lx.createImageData(w, h), o = out.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const win = sm(Math.min(x, w - 1 - x, y, h - 1 - y) / edge);
      const [dx, dy] = f(x + x0, y + y0);
      let sx = x + x0 - dx * win, sy = y + y0 - dy * win;
      sx = clamp(sx, 0, Lr.w - 2); sy = clamp(sy, 0, Lr.h - 2);
      const ix = sx | 0, iy = sy | 0, fx = sx - ix, fy = sy - iy, a = (iy * SW + ix) * 4, b = a + SW * 4, k = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) o[k + c] = (S[a + c] * (1 - fx) + S[a + 4 + c] * fx) * (1 - fy) + (S[b + c] * (1 - fx) + S[b + 4 + c] * fx) * fy;
      o[k + 3] = 255;
    }
    lx.putImageData(out, x0, y0);
  }
  // a closed eye: paint the open eye out, draw a lowered lid with a few lashes
  function blink(Lr, cover, lid) {
    const x = Lr.live.getContext('2d');
    x.save(); x.fillStyle = '#fff'; x.beginPath(); cover.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath();
    x.filter = 'blur(1.5px)'; x.fill(); x.filter = 'none';
    x.strokeStyle = INK; x.lineCap = 'round'; x.lineWidth = lid.w;
    const [p0, p1, p2] = lid.pts;
    x.beginPath(); x.moveTo(...p0); x.quadraticCurveTo(...p1, ...p2); x.stroke();
    x.lineWidth = lid.w * 0.4;
    for (let k = 1; k <= 3; k++) {
      const u = k / 4.2, px = (1 - u) * (1 - u) * p0[0] + 2 * u * (1 - u) * p1[0] + u * u * p2[0], py = (1 - u) * (1 - u) * p0[1] + 2 * u * (1 - u) * p1[1] + u * u * p2[1];
      x.beginPath(); x.moveTo(px, py + 1); x.lineTo(px - lid.lash * 0.3, py + lid.lash); x.stroke();
    }
    x.restore();
  }
  // knot pulls: a quick tug up every `period` seconds, then a slow return
  const tug = (t, period, phase = 0) => { const u = ((t + phase) % period) / period; return u < 0.15 ? sm(u / 0.15) : 1 - sm((u - 0.15) / 0.55); };
  const blinkAt = (t, times) => times.some((b) => t >= b && t < b + 0.17);

  // ---------- drawing a layer ----------
  function put(ctx, src, ax, ay, x, y, s, alpha = 1) {
    if (alpha <= 0) return;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = alpha;
    ctx.drawImage(src, x - ax * s, y - ay * s, src.width * s, src.height * s);
    ctx.restore();
  }
  // the layer revealed up to growth `g` (0..1) along its growth map
  function grown(Lr, src, g) {
    if (g >= 1 || !Lr.grow) return src;
    const G2 = Lr.grow, d = G2.img.data, band = 0.035, thr = g * (1 + band);
    for (let i = 0, n = G2.w * G2.h; i < n; i++) { const a = clamp((thr - G2.T[i]) / band); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a * 255; }
    G2.mask.getContext('2d').putImageData(G2.img, 0, 0);
    const tx = Lr.tmp.getContext('2d');
    tx.globalCompositeOperation = 'source-over'; tx.fillStyle = '#fff'; tx.fillRect(0, 0, Lr.w, Lr.h);
    // paper stays white: draw the ink masked onto white
    const m = Lr.liveMask || (Lr.liveMask = G.makeCanvas(Lr.w, Lr.h)), mx = m.getContext('2d');
    mx.globalCompositeOperation = 'source-over'; mx.clearRect(0, 0, Lr.w, Lr.h); mx.drawImage(src, 0, 0);
    mx.globalCompositeOperation = 'destination-in'; mx.drawImage(G2.mask, 0, 0, Lr.w, Lr.h);
    tx.drawImage(m, 0, 0);
    return Lr.tmp;
  }
  const toScreen = (p, ax, ay, x, y, s) => [x + (p[0] - ax) * s, y + (p[1] - ay) * s];

  // ---------- the ink thread between scenes ----------
  function threadPath(a, b, bend) {
    const m1 = [lerp(a[0], b[0], 0.33) + bend[0], lerp(a[1], b[1], 0.33) + bend[1]], m2 = [lerp(a[0], b[0], 0.66) - bend[0] * 0.7, lerp(a[1], b[1], 0.66) - bend[1] * 0.4];
    const ctrl = [a, a, m1, m2, b, b], pts = [];
    for (let i = 1; i < ctrl.length - 2; i++) for (let k = 0; k < 40; k++) {
      const u = k / 40, [p0, p1, p2, p3] = [ctrl[i - 1], ctrl[i], ctrl[i + 1], ctrl[i + 2]];
      const f = (q) => 0.5 * (2 * p1[q] + (-p0[q] + p2[q]) * u + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * u * u + (-p0[q] + 3 * p1[q] - 3 * p2[q] + p3[q]) * u * u * u);
      pts.push([f(0), f(1)]);
    }
    pts.push(b);
    return pts;
  }
  function drawThread(ctx, pts, from, to, alpha, seed) {
    if (alpha <= 0 || to <= from) return;
    const n = pts.length - 1, i0 = Math.floor(from * n), i1 = Math.floor(to * n);
    ctx.save(); ctx.globalAlpha = alpha; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let i = i0; i < i1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      ctx.lineWidth = 2.6 + 1.2 * U.noise1(i * 0.15, seed); // a pen line, not a vector line
      const j = 0.8 * U.noise1(i * 0.4, seed + 3);
      ctx.beginPath(); ctx.moveTo(x0 + j, y0); ctx.lineTo(x1 + j, y1); ctx.stroke();
    }
    // the pen tip: a small wet blob
    if (to < 1) { const [x, y] = pts[i1]; ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 3.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  // ---------- small things in the air ----------
  function leaves(ctx, t, n, area, alpha, seed) {
    if (alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha;
    for (let i = 0; i < n; i++) {
      const sp = 0.06 + 0.04 * G.rnd(i, seed), u = (t * sp + G.rnd(i, seed + 1)) % 1;
      const x = area[0] + (area[2] - area[0]) * u, y = area[1] + (area[3] - area[1]) * G.rnd(i, seed + 2) + 40 * Math.sin(t * 1.3 + i * 2) + 120 * u;
      const r = t * (1.5 + G.rnd(i, seed + 3)) + i;
      ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(1, 0.55 + 0.45 * Math.cos(r * 1.3));
      ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(-13, 0); ctx.quadraticCurveTo(0, -8, 13, 0); ctx.quadraticCurveTo(0, 8, -13, 0); ctx.fill();
      ctx.strokeStyle = PAPER; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(10, 0); ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }
  // a cat in solid ink, side view, walking right; `walk` is the step phase, `still` 0..1 blends to standing
  function cat(ctx, x, y, s, walk, still, t) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = 'round';
    const bob = (1 - still) * 2.5 * Math.sin(walk * 2);
    // tail: a long S curve, swaying
    const sw = Math.sin(t * 2.2) * (6 + 10 * still);
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-58, -52 + bob); ctx.bezierCurveTo(-95, -50, -100 + sw, -95, -78 + sw, -128); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-78 + sw, -128); ctx.quadraticCurveTo(-70 + sw * 1.2, -140, -62 + sw, -134); ctx.stroke();
    // legs: two pairs, opposite phases
    const leg = (hx, ph) => {
      const a = (1 - still) * 0.45 * Math.sin(walk + ph);
      ctx.save(); ctx.translate(hx, -34 + bob); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(6, 0); ctx.lineTo(4, 34); ctx.quadraticCurveTo(8, 38, 2, 38); ctx.lineTo(-4, 38); ctx.closePath(); ctx.fill(); ctx.restore();
    };
    leg(-44, 0); leg(-36, Math.PI); leg(34, Math.PI); leg(42, 0);
    // body
    ctx.beginPath(); ctx.ellipse(-4, -50 + bob, 60, 22, -0.04, 0, Math.PI * 2); ctx.fill();
    // head and ears
    ctx.save(); ctx.translate(60, -70 + bob); ctx.rotate(0.08 * Math.sin(t * 0.9) * still);
    ctx.beginPath(); ctx.ellipse(0, 0, 21, 18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(-11, -34); ctx.lineTo(-1, -15); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(2, -15); ctx.lineTo(10, -35); ctx.lineTo(16, -9); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.ellipse(18, 5, 10, 8, 0.2, 0, Math.PI * 2); ctx.fill();
    // eye: a paper almond (closed for a blink)
    ctx.fillStyle = PAPER;
    if (Math.floor(t * 12) % 41 > 1) { ctx.beginPath(); ctx.ellipse(8, -3, 4.5, 2.4, -0.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    // a few paper hatch marks so it belongs with the drawings
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1.3; ctx.globalAlpha = 0.55;
    for (let i = 0; i < 9; i++) { const hx = -46 + i * 10; ctx.beginPath(); ctx.moveTo(hx, -62 + bob); ctx.lineTo(hx + 5, -46 + bob); ctx.stroke(); }
    ctx.restore();
  }

  // ---------- timing ----------
  const T = {
    hillsGrow: [0.2, 2.6], hillsFade: [5.2, 6.2],
    thread1: [4.4, 6.0],
    weaverGrow: [5.8, 7.9], push: [9.6, 11.6], toClose: [11.0, 11.9],
    thread2: [14.0, 15.0], closeFade: [14.6, 15.5],
    rugGrow: [14.9, 16.6], end: [18.0, 18.8],
  };
  // camera for each picture, as a function of time
  const camSky = (t) => { const u = sm(t / 5.6); return [683, 226, W / 2 - 60 * u, 900 - 120 * u, 1.55]; };
  const camHills = (t) => { const u = sm(t / 5.6); return [768, 1024, W / 2 + 120 - 160 * u, 1500, 1.55]; };
  const camRow = (t) => { const u = sm(t / 5.6); return [1000, 667, W / 2 + 300 - 520 * u, 1990 + 40 * (1 - u), 1.25]; };
  const W_HANDS = [668, 520], C_HANDS = [835, 650];
  const camWeaver = (t) => { const u = seg(t, ...T.push); return [lerp(640, W_HANDS[0], u), lerp(640, W_HANDS[1], u), W / 2, H / 2, lerp(0.95, 2.0, u) * (1 + 0.004 * Math.sin(t * 1.7))]; };
  const camClose = (t) => { const u = sm((t - T.toClose[0]) / 4); return [lerp(C_HANDS[0], 740, u), lerp(C_HANDS[1], 560, u), W / 2, H / 2, lerp(2.0 / 1.85, 1.5, u)]; };
  const RUG_SEED = [560, 905];
  const camRug = (t) => { const u = sm((t - T.rugGrow[0]) / 3.6); return [627, 600, W / 2, H / 2 - 40, lerp(1.55, 1.08, u)]; };

  function liveWeaver(t, fr) {
    const Lr = L.weaver; if (Lr.liveKey === fr) return Lr.live;
    Lr.live.getContext('2d').drawImage(Lr.base, 0, 0); Lr.liveKey = fr;
    // breeze in her hair: stronger toward the ends
    warp(Lr, [240, 320, 480, 900], (x, y) => { const u = clamp((y - 330) / 560); return [u * u * (5 * Math.sin(t * 1.5 - u * 3) + 2.5 * Math.sin(t * 2.6 + u * 6 + x * 0.02)), 0]; });
    // hands: pull the knot
    const k = tug(t, 1.3);
    warp(Lr, [585, 445, 760, 600], (x, y) => { const r = Math.hypot(x - 675, y - 515) / 70; const g = Math.max(0, 1 - r * r); return [2 * k * g, -5 * k * g]; }, 18);
    // loose yarn from the wool balls, swinging
    warp(Lr, [730, 190, 910, 380], (x, y) => { const u = clamp((y - 200) / 160); return [u * u * 7 * Math.sin(t * 2 + x * 0.03), 0]; }, 16);
    if (blinkAt(t, [8.7, 10.9])) blink(Lr, [[543, 414], [580, 415], [581, 438], [543, 431]], { w: 2.4, lash: 4, pts: [[547, 420], [562, 431], [577, 431]] });
    return Lr.live;
  }
  function liveClose(t, fr) {
    const Lr = L.close; if (Lr.liveKey === fr) return Lr.live;
    Lr.live.getContext('2d').drawImage(Lr.base, 0, 0); Lr.liveKey = fr;
    warp(Lr, [0, 160, 360, 1254], (x, y) => { const u = clamp((y - 200) / 1000); return [u * (7 * Math.sin(t * 1.4 - u * 3) + 3 * Math.sin(t * 2.3 + u * 7)), 0]; }, 40);
    const k = tug(t, 1.3, 0.3);
    warp(Lr, [590, 520, 1010, 820], (x, y) => { const r = Math.hypot(x - 830, y - 650) / 170; const g = Math.max(0, 1 - r * r); return [4 * k * g, -11 * k * g]; }, 30);
    if (blinkAt(t, [12.7, 14.2])) blink(Lr, [[532, 398], [614, 404], [616, 452], [570, 458], [532, 410]], { w: 4.5, lash: 8, pts: [[538, 404], [578, 437], [610, 438]] });
    return Lr.live;
  }
  function liveRug(t, fr) {
    const Lr = L.rug; if (Lr.liveKey === fr) return Lr.live;
    Lr.live.getContext('2d').drawImage(Lr.base, 0, 0); Lr.liveKey = fr;
    const free = seg(t, 16.0, 16.6); // after the cut, the loose warp ends swing
    warp(Lr, [250, 790, 1010, 1090], (x, y) => { const u = clamp((y - 800) / 250); return [free * u * 8 * Math.sin(t * 2.4 + x * 0.02), 0]; }, 20);
    return Lr.live;
  }
  function liveRow(t, fr) {
    const Lr = L.row; if (Lr.liveKey === fr) return Lr.live;
    Lr.live.getContext('2d').drawImage(Lr.base, 0, 0); Lr.liveKey = fr;
    warp(Lr, [0, 0, Lr.w, Lr.h], (x, y) => { const u = clamp(1 - y / 560); return [u * u * 6 * Math.sin(t * 1.2 + x * 0.004), 0]; }, 1);
    return Lr.live;
  }

  Studio.film({
    async init() {
      const ld = (n) => Studio.loadImage(`assets/${n}.webp`);
      const [hills, row, layers, weaver, close, rug] = await Promise.all(['hills', 'treerow', 'layers', 'weaver', 'weaver-close', 'rug-cut'].map(ld));
      layer('sky', softEdges(inkOnly(layers, [156, 20, 1363, 226]), 110), [629, 215]);
      layer('hills', inkOnly(hills), [0, 760]);
      layer('row', inkOnly(row), [1000, 650]);
      layer('weaver', inkOnly(weaver), [862, 172]);
      layer('close', inkOnly(close), null);
      layer('rug', inkOnly(rug), RUG_SEED);
      // the drawings' own ink colour, for everything drawn in code
      const d = L.weaver.data; let r = 0, g = 0, b = 0, n = 0;
      for (let i = 0; i < d.length; i += 4 * 53) if (d[i] + d[i + 1] + d[i + 2] < 260) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
      if (n) INK = `rgb(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0})`;
    },
    draw(ctx, t) {
      const fr = Math.floor(t * 12), tq = fr / 12; // on twos, like hand-shot animation
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

      // 1. hills: they grow out of the paper, then breathe in the breeze
      const hA = 1 - seg(tq, ...T.hillsFade);
      if (hA > 0) {
        const g0 = (d) => seg(tq, T.hillsGrow[0] + d, T.hillsGrow[1] + d);
        put(ctx, grown(L.sky, L.sky.base, g0(0.3)), ...camSky(tq), hA);
        put(ctx, grown(L.hills, L.hills.base, g0(0)), ...camHills(tq), hA);
        put(ctx, grown(L.row, liveRow(tq, fr), g0(0.5)), ...camRow(tq), hA);
        leaves(ctx, tq, 5, [-60, 1150, W + 60, 1500], hA * seg(tq, 2.4, 3.2), 11);
      }
      // thread 1: from the sun to where the wool will be
      const sun = toScreen([629, 215], ...camSky(T.thread1[0])), wool = toScreen([862, 172], ...camWeaver(T.weaverGrow[0]));
      const p1 = threadPath(sun, wool, [260, -180]);
      drawThread(ctx, p1, seg(tq, T.weaverGrow[0] + 0.6, T.weaverGrow[1] + 0.3), seg(tq, ...T.thread1), 1 - seg(tq, 7.6, 8.4), 1);

      // 2. the weaver grows out of the wool, then lives: breeze, the knot, a blink, the cat
      const wA = 1 - seg(tq, ...T.toClose);
      if (tq >= T.weaverGrow[0] && wA > 0) {
        const cam = camWeaver(tq);
        put(ctx, grown(L.weaver, liveWeaver(tq, fr), seg(tq, ...T.weaverGrow)), ...cam, wA);
        // the cat walks in along the floor and stops by the bench
        const ct = tq - 7.9;
        if (ct > 0) {
          const walkU = clamp(ct / 2.8), cx = lerp(-260, 150, 1 - (1 - walkU) * (1 - walkU));
          const [sx, sy] = toScreen([cx, 1190], ...cam);
          ctx.save(); ctx.globalAlpha = wA; cat(ctx, sx, sy, cam[4] * 1.7, ct * 4.2, sm((ct - 2.3) / 0.6), tq); ctx.restore();
        }
        leaves(ctx, tq, 3, [-60, 500, W + 60, 1100], wA * seg(tq, 8.2, 9), 23);
      }
      // 3. her hands, close (a match cut: the hands stay where they were)
      const cA = seg(tq, ...T.toClose) * (1 - seg(tq, ...T.closeFade));
      if (cA > 0) put(ctx, liveClose(tq, fr), ...camClose(tq), cA);
      // thread 2: from the knot down to the rug's loose warp
      const knot = toScreen([872, 640], ...camClose(T.thread2[0])), fringe = toScreen(RUG_SEED, ...camRug(T.rugGrow[0]));
      const p2 = threadPath(knot, fringe, [-220, 60]);
      drawThread(ctx, p2, seg(tq, T.rugGrow[0] + 0.5, T.rugGrow[1] + 0.3), seg(tq, ...T.thread2), 1 - seg(tq, 16.4, 17.2), 2);

      // 4. the rug grows out of the thread; once cut, the loose ends swing
      if (tq >= T.rugGrow[0]) put(ctx, grown(L.rug, liveRug(tq, fr), seg(tq, ...T.rugGrow)), ...camRug(tq), 1);

      // end on plain paper
      const end = seg(tq, ...T.end);
      if (end > 0) { ctx.fillStyle = PAPER; ctx.globalAlpha = end; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      // old film: slight flicker, dust, a scratch now and then
      const fl = 0.03 * U.noise1(fr * 0.9, 5);
      ctx.fillStyle = fl > 0 ? `rgba(255,252,255,${fl})` : `rgba(40,40,90,${-fl})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(40,46,110,0.45)';
      for (let i = 0; i < 14; i++) ctx.fillRect(G.rnd(fr, i, 1) * W, G.rnd(fr, i, 2) * H, 2 + 2 * G.rnd(fr, i, 3), 2);
      if (G.rnd(fr, 3) > 0.82) { const x = G.rnd(fr, 4) * W; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 5, H); ctx.stroke(); }
    },
    post: { paper: 0, vignette: 0.25, grain: 0.05 },
    fadeOut: 0,
  });
})();
