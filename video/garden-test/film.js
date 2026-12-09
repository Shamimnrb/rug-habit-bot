// Garden test, after 1970s Iranian animation: a miniature garden painted in flat gouache with ink outlines,
// laid out in depth (far cypresses, middle trees and willows, near cypresses), a loom in the clearing,
// manuscript writing faint on the ground. The camera moves slowly in; nearer layers move more.
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const W = G.W, H = G.H;
  const INK = '29,34,64';
  const step = (t) => Math.floor(t * 12);
  const HORIZON = 1180;

  // ---------- paint ----------
  // flat gouache: a fill with a slightly uneven, brushy density and a soft speckle
  let speck;
  function bakeSpeck() {
    speck = G.makeCanvas(W, H);
    const s = speck.getContext('2d'), img = s.createImageData(W, H), d = img.data, r = U.mulberry32(5);
    for (let i = 0; i < d.length; i += 4) { const v = r(); d[i] = d[i + 1] = d[i + 2] = v > 0.5 ? 255 : 0; d[i + 3] = 14 + 20 * Math.abs(r() - 0.5); }
    s.putImageData(img, 0, 0);
  }
  function shape(ctx, pts, fill, o = {}) {
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.save(); ctx.clip(); ctx.globalAlpha = 0.6; ctx.drawImage(speck, 0, 0); ctx.restore();
    if (o.line !== false) { ctx.strokeStyle = `rgba(${INK},${o.alpha ?? 0.9})`; ctx.lineWidth = o.lw ?? 2; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  const ring = (cx, cy, rx, ry, n, f) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = f(a, i); return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });

  // a cypress: tall, pointed, its foliage drawn as rows of small ink scallops; a slight lean at the tip
  function cypress(ctx, x, base, h, w, col, dark, seed, lw = 2) {
    const pts = [];
    const N = 60;
    for (let i = 0; i <= N; i++) { const u = i / N, y = base - h * u, half = w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.05)), 0.85) * (1 - 0.15 * u) * (1 + 0.06 * Math.sin(u * 40 + seed)); pts.push([x + half + 10 * u * u * u, y]); }
    for (let i = N; i >= 0; i--) { const u = i / N, y = base - h * u, half = w * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.08 + 0.05)), 0.85) * (1 - 0.15 * u) * (1 + 0.06 * Math.sin(u * 37 + seed * 2)); pts.push([x - half + 10 * u * u * u, y]); }
    shape(ctx, pts, col, { lw });
    ctx.save(); ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.clip();
    ctx.strokeStyle = dark; ctx.lineWidth = lw * 0.7;
    for (let y = base - h; y < base; y += 9) for (let xx = x - w; xx < x + w; xx += 12) {
      const ox = xx + 6 * (Math.round(y / 9) % 2) + 2 * G.rnd(xx, y, seed);
      ctx.beginPath(); ctx.arc(ox, y, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    }
    ctx.restore();
  }
  // a round tree: a lumpy crown of a few lobes, each lobe edged and filled with leaf clusters
  function roundTree(ctx, x, base, R, col, dark, trunkCol, seed) {
    shape(ctx, [[x - R * 0.09, base], [x - R * 0.06, base - R * 1.2], [x + R * 0.06, base - R * 1.2], [x + R * 0.1, base]], trunkCol, { lw: 1.8 });
    const cy = base - R * 1.5;
    const crown = ring(x, cy, R, R * 0.85, 120, (a) => 1 + 0.07 * Math.abs(Math.sin(a * 7 + seed)) + 0.04 * U.noise1(a * 3, seed));
    shape(ctx, crown, col, { lw: 2 });
    ctx.save(); ctx.beginPath(); crown.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.clip();
    // clusters of leaves: little rosettes, darker toward the lower side
    for (let k = 0; k < 70; k++) {
      const a = G.rnd(k, seed) * Math.PI * 2, r = Math.sqrt(G.rnd(k, seed + 1)) * R * 0.95;
      const lx = x + Math.cos(a) * r, ly = cy + Math.sin(a) * r * 0.85;
      ctx.strokeStyle = dark; ctx.lineWidth = 1.3;
      for (let j = 0; j < 5; j++) { const b = (j / 5) * Math.PI * 2; ctx.beginPath(); ctx.ellipse(lx + Math.cos(b) * 7, ly + Math.sin(b) * 7, 5, 3, b, 0, Math.PI * 2); ctx.stroke(); }
    }
    ctx.restore();
  }
  // a willow: a thin trunk and long hanging strands of leaves
  function willow(ctx, x, base, h, col, seed, t) {
    ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x - 10, base - h * 0.5, x + 6, base - h); ctx.stroke();
    for (let k = 0; k < 16; k++) {
      const sx = x + 6 + (k - 8) * 12, sy = base - h - 30 + Math.abs(k - 8) * 9, len = h * (0.55 + 0.35 * G.rnd(k, seed));
      const sway = 6 * Math.sin(t * 1.3 + k * 0.6);
      ctx.strokeStyle = `rgba(${INK},0.8)`; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(sx, sy - 20); ctx.quadraticCurveTo(sx + (k - 8) * 5, sy - 40, sx + (k - 8) * 3, sy);
      ctx.quadraticCurveTo(sx + sway, sy + len * 0.5, sx + sway * 1.5, sy + len); ctx.stroke();
      for (let y = sy + 10; y < sy + len; y += 14) { const u = (y - sy) / len, lx = sx + sway * 1.5 * u; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(lx - 4, y, 5, 2.4, -0.6, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(lx + 4, y + 6, 5, 2.4, 0.6, 0, Math.PI * 2); ctx.fill(); }
    }
  }

  // ---------- layers (each drawn into its own canvas once; the camera moves them) ----------
  const layers = [];
  function makeLayer(depth, draw) { const c = G.makeCanvas(W, H); draw(c.getContext('2d')); layers.push({ depth, c }); }

  function buildLayers() {
    // sky: a lilac wash with long ink cloud strokes, as in the old backgrounds
    makeLayer(0.05, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, HORIZON);
      g.addColorStop(0, '#8f8fb3'); g.addColorStop(0.6, '#b9b5cc'); g.addColorStop(1, '#d6cfcf');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 0.6; ctx.drawImage(speck, 0, 0); ctx.globalAlpha = 1;
      ctx.strokeStyle = `rgba(${INK},0.45)`; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        const y = 140 + i * 48 + 20 * G.rnd(i, 2), x = -40 + G.rnd(i, 3) * 500, len = 260 + 420 * G.rnd(i, 4);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + len * 0.3, y - 10, x + len * 0.6, y + 12, x + len, y - 4); ctx.stroke();
      }
    });
    // far row: pale blue cypresses, close together
    makeLayer(0.25, (ctx) => {
      for (let i = 0; i < 12; i++) { const x = -20 + i * 100 + 30 * G.rnd(i, 1); cypress(ctx, x, HORIZON + 10, 380 + 160 * G.rnd(i, 2), 34, '#7f8fb0', 'rgba(40,50,90,0.35)', i, 1.5); }
    });
    // the ground: a sage field with lines of writing, like the margin of a manuscript
    makeLayer(0.45, (ctx) => {
      const g = ctx.createLinearGradient(0, HORIZON, 0, H);
      g.addColorStop(0, '#9aa39a'); g.addColorStop(1, '#b6b6a6');
      shape(ctx, [[0, HORIZON], [W, HORIZON], [W, H], [0, H]], g, { line: false });
      ctx.strokeStyle = `rgba(${INK},0.22)`; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
      for (let row = 0; row < 26; row++) {
        const y = HORIZON + 30 + row * 26;
        for (let x = 40; x < W - 40;) {
          const word = 30 + 50 * G.rnd(row, x, 1);
          ctx.beginPath(); ctx.moveTo(x, y);
          for (let k = 1; k <= 6; k++) { const xx = x + (word * k) / 6; ctx.quadraticCurveTo(xx - word / 12, y - 6 * G.rnd(row, x, k), xx, y + (k % 3 === 0 ? -9 : 0)); }
          ctx.stroke();
          if (G.rnd(row, x, 9) > 0.5) { ctx.beginPath(); ctx.arc(x + word * 0.5, y - 12, 1.6, 0, Math.PI * 2); ctx.stroke(); }
          x += word + 18;
        }
      }
    });
    // middle: round trees and a willow, green-blue
    makeLayer(0.6, (ctx) => {
      roundTree(ctx, 140, HORIZON + 40, 120, '#4f6f6c', 'rgba(20,35,45,0.45)', '#5b4a44', 21);
      roundTree(ctx, 930, HORIZON + 30, 110, '#5b7a6a', 'rgba(20,35,45,0.45)', '#5b4a44', 22);
      cypress(ctx, 300, HORIZON + 50, 560, 46, '#3e5a72', 'rgba(15,25,45,0.5)', 31);
      cypress(ctx, 790, HORIZON + 45, 600, 48, '#3e5a72', 'rgba(15,25,45,0.5)', 32);
    });
    // the loom in the clearing, and its half-woven rug
    makeLayer(0.75, (ctx) => {
      const x0 = 400, x1 = 680, top = HORIZON - 260, bot = HORIZON + 170, woven = HORIZON - 20;
      for (const [x, y, w, h] of [[x0 - 22, top - 20, 14, bot - top + 60], [x1 + 8, top - 20, 14, bot - top + 60], [x0 - 34, top - 8, x1 - x0 + 68, 14], [x0 - 34, bot, x1 - x0 + 68, 14]]) shape(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], '#7a4b34', { lw: 1.8 });
      ctx.strokeStyle = 'rgba(240,232,220,0.9)'; ctx.lineWidth = 1;
      for (let x = x0 + 4; x <= x1 - 4; x += 7) { ctx.beginPath(); ctx.moveTo(x, top + 6); ctx.lineTo(x, woven); ctx.stroke(); }
      const k = 8;
      for (let y = woven; y < bot - 2; y += k) for (let x = x0; x < x1; x += k) {
        const cx = (x0 + x1) / 2, cy = bot - 70, d = Math.abs(x - cx) / 90 + Math.abs(y - cy) / 60;
        const edge = Math.min(x - x0, x1 - x, bot - y) < 22;
        ctx.fillStyle = edge ? ((x + y) % 24 < 8 ? '#e3c27a' : '#2f3d6b') : d < 0.35 ? '#e8dcc4' : d < 1 ? (Math.floor(d * 5) % 2 ? '#2f3d6b' : '#e3c27a') : '#9c3a2e';
        ctx.fillRect(x, y, k, k);
      }
      ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.lineWidth = 1.8; ctx.strokeRect(x0, woven, x1 - x0, bot - woven);
    });
    // near: two big dark cypresses framing the frame, and flowering plants at the bottom
    makeLayer(1.0, (ctx) => {
      cypress(ctx, 40, H + 60, 1500, 120, '#24344f', 'rgba(5,10,25,0.55)', 41, 2.6);
      cypress(ctx, 1060, H + 60, 1350, 110, '#2b3d55', 'rgba(5,10,25,0.55)', 42, 2.6);
      for (let i = 0; i < 9; i++) {
        const x = 170 + i * 95 + 20 * G.rnd(i, 7), y = H - 140 - 40 * G.rnd(i, 8);
        ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, H); ctx.quadraticCurveTo(x - 10, y + 60, x, y); ctx.stroke();
        for (let j = 0; j < 6; j++) { const b = (j / 6) * Math.PI * 2; ctx.fillStyle = i % 2 ? '#d8a0a0' : '#ece4d6'; ctx.beginPath(); ctx.ellipse(x + Math.cos(b) * 12, y + Math.sin(b) * 12, 9, 6, b, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#d9a441'; ctx.beginPath(); ctx.arc(x, y, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
    });
  }

  Studio.film({
    init() { bakeSpeck(); buildLayers(); },
    draw(ctx, t) {
      const fr = step(t), tq = fr / 12; // motion on twos-and-threes, like the old films
      const u = ease.inOutCubic(clamp(tq / 6));
      const cx = W / 2, cy = HORIZON - 60;
      for (const L of layers) {
        // nearer layers grow and slide more as the camera moves in
        const z = 1 + 0.32 * u * L.depth * L.depth * 1.4;
        const jit = 0.6 * U.noise1(fr * 0.7, L.depth * 10); // the tiny jitter of paper cut-outs under a camera
        ctx.save(); ctx.translate(cx + jit, cy - 40 * u * L.depth); ctx.scale(z, z); ctx.translate(-cx, -cy);
        ctx.drawImage(L.c, 0, 0); ctx.restore();
      }
      // old film: flicker, dust, a scratch now and then
      const fl = 0.035 * U.noise1(fr * 0.9, 5);
      ctx.fillStyle = fl > 0 ? `rgba(255,248,240,${fl})` : `rgba(20,20,40,${-fl})`; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(${INK},0.5)`; ctx.fillRect(G.rnd(fr, i, 1) * W, G.rnd(fr, i, 2) * H, 2, 2); }
      if (G.rnd(fr, 3) > 0.7) { const x = G.rnd(fr, 4) * W; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 6, H); ctx.stroke(); }
    },
    post: { paper: 0, vignette: 0.35, grain: 0.07 },
    fadeOut: 0,
  });
})();
