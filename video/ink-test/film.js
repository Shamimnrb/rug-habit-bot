// Ink test: a stage drawn in pen and ink, after 1970s Iranian animation.
// Layers, back to front: a hatched sky, two round trees made of small leaf marks, an islimi frieze,
// a tiled floor, a loom with a half-woven rug, and a weaver in a striped robe. Lines re-drawn 12 times a second.
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp } = U;
  const W = G.W, H = G.H;
  const INK = '37,42,99';        // blue-violet ink
  const PAPER = '#efe4ea';       // rose-lavender paper
  const step = (t) => Math.floor(t * 12);

  // ---------- pen marks ----------
  function line(ctx, a, b, lw, alpha, seed, fr) {
    const j = 0.8;
    ctx.strokeStyle = `rgba(${INK},${alpha})`; ctx.lineWidth = lw;
    ctx.beginPath();
    ctx.moveTo(a[0] + j * U.noise1(seed + fr, 1), a[1] + j * U.noise1(seed + fr, 2));
    const mx = (a[0] + b[0]) / 2 + 1.5 * U.noise1(seed * 1.3 + fr, 3), my = (a[1] + b[1]) / 2 + 1.5 * U.noise1(seed * 1.3 + fr, 4);
    ctx.quadraticCurveTo(mx, my, b[0] + j * U.noise1(seed + fr, 5), b[1] + j * U.noise1(seed + fr, 6));
    ctx.stroke();
  }
  // parallel pen strokes across a region (call inside a clip)
  function hatch(ctx, box, angle, gap, lw, alpha, seed, fr, density = () => 1) {
    const cx = box.x + box.w / 2, cy = box.y + box.h / 2, R = Math.hypot(box.w, box.h) / 2 + 10;
    const ca = Math.cos(angle), sa = Math.sin(angle);
    let k = 0;
    for (let d = -R; d <= R; d += gap, k++) {
      // each stroke is broken into short dashes, like a pen lifted and set down again
      for (let s = -R; s < R; s += 26) {
        const off = (G.rnd(k, s, seed + 3) - 0.5) * gap * 0.6, aj = (G.rnd(k, s, seed + 4) - 0.5) * 0.12;
        const x0 = cx + ca * s - sa * (d + off), y0 = cy + sa * s + ca * (d + off);
        const len = 12 + 14 * G.rnd(k, s, seed);
        const x1 = x0 + Math.cos(angle + aj) * len, y1 = y0 + Math.sin(angle + aj) * len;
        const p = density((x0 + x1) / 2, (y0 + y1) / 2);
        if (G.rnd(k, s, seed + 1) > p) continue;
        line(ctx, [x0, y0], [x1, y1], lw, alpha, k * 7 + s, fr * 0.13);
      }
    }
  }
  function blob(ctx, pts) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
  function circlePts(cx, cy, rx, ry, n, wob, seed) {
    const out = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, r = 1 + wob * U.noise1(i * 0.5, seed); out.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
    return out;
  }

  // ---------- the stage, drawn once per drawing (12 a second) and cached ----------
  const cache = new Map();
  function stage(fr) {
    const key = fr % 3; // three drawings of the background, cycled: the lines "boil" gently
    if (cache.has(key)) return cache.get(key);
    const c = G.makeCanvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    // a cooler, bluer sky at the top
    const g = ctx.createLinearGradient(0, 0, 0, 1100);
    g.addColorStop(0, 'rgba(160,170,215,0.55)'); g.addColorStop(1, 'rgba(160,170,215,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 1100);
    ctx.lineCap = 'round';

    // the sky: cross-hatching, denser up high
    const sky = { x: 0, y: 0, w: W, h: 1080 };
    ctx.save(); ctx.beginPath(); ctx.rect(sky.x, sky.y, sky.w, sky.h); ctx.clip();
    hatch(ctx, sky, -0.12, 9, 1, 0.28, 1, key, (x, y) => 0.9 - 0.6 * (y / 1080));
    hatch(ctx, sky, 1.25, 11, 1, 0.2, 2, key, (x, y) => 0.75 - 0.7 * (y / 1080));
    ctx.restore();

    // two round trees: trunks with vertical strokes, crowns made of small leaf marks, shaded below
    for (const [tx, ty, R, seed] of [[150, 560, 230, 11], [960, 470, 200, 12]]) {
      const trunk = [[tx - 38, ty + R * 0.6], [tx + 34, ty + R * 0.6], [tx + 48, 1080], [tx - 52, 1080]];
      ctx.save(); blob(ctx, trunk); ctx.fillStyle = PAPER; ctx.fill(); ctx.clip();
      hatch(ctx, { x: tx - 60, y: ty, w: 120, h: 1080 - ty }, Math.PI / 2, 6, 1.4, 0.75, seed, key);
      ctx.restore();
      ctx.save(); blob(ctx, trunk); ctx.strokeStyle = `rgba(${INK},0.9)`; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
      const crown = circlePts(tx, ty, R, R * 0.82, 160, 0.05, seed).map(([x, y], i) => { const a = (i / 160) * Math.PI * 2, sc = 1 + 0.045 * Math.abs(Math.sin(a * 11)); return [tx + (x - tx) * sc, ty + (y - ty) * sc]; });
      ctx.save(); blob(ctx, crown); ctx.fillStyle = PAPER; ctx.fill(); ctx.clip();
      // leaf marks: little cupped strokes in rows, darker toward the bottom right
      for (let y = ty - R; y < ty + R; y += 10) for (let x = tx - R; x < tx + R; x += 11) {
        const ox = x + 5.5 * (Math.round(y / 10) % 2) + 3 * (G.rnd(x, y, seed) - 0.5), oy = y + 3 * (G.rnd(y, x, seed) - 0.5);
        const shade = clamp(0.35 + ((ox - tx) * 0.4 + (oy - ty)) / (R * 1.4), 0.15, 1);
        ctx.strokeStyle = `rgba(${INK},${0.3 + 0.6 * shade})`; ctx.lineWidth = 0.9 + 0.9 * shade;
        ctx.beginPath(); ctx.arc(ox, oy, 4.2, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
        if (shade > 0.7) { ctx.beginPath(); ctx.moveTo(ox - 4, oy + 3); ctx.lineTo(ox + 4, oy + 3); ctx.stroke(); }
      }
      ctx.restore();
      ctx.save(); blob(ctx, crown); ctx.strokeStyle = `rgba(${INK},0.85)`; ctx.lineWidth = 2.2; ctx.stroke(); ctx.restore();
    }

    // the frieze: a band of islimi scrolls between two lines
    const FY = 1080, FH = 70;
    ctx.fillStyle = PAPER; ctx.fillRect(0, FY, W, FH);
    ctx.save(); ctx.beginPath(); ctx.rect(0, FY, W, FH); ctx.clip();
    hatch(ctx, { x: 0, y: FY, w: W, h: FH }, -0.3, 7, 0.9, 0.22, 21, key);
    ctx.strokeStyle = `rgba(${INK},0.85)`; ctx.lineWidth = 2.2;
    for (let x = -40; x < W + 80; x += 120) {
      ctx.beginPath(); ctx.moveTo(x, FY + FH / 2);
      ctx.bezierCurveTo(x + 30, FY + 8, x + 60, FY + 8, x + 60, FY + FH / 2); ctx.bezierCurveTo(x + 60, FY + FH - 8, x + 90, FY + FH - 8, x + 120, FY + FH / 2); ctx.stroke();
      for (const [sx, sy, d] of [[x + 38, FY + 30, 1], [x + 98, FY + 40, -1]]) {
        ctx.beginPath(); for (let k = 0; k <= 20; k++) { const u = k / 20, a = u * Math.PI * 1.6, r = 13 * (1 - 0.7 * u); const px = sx + Math.cos(a * d) * r, py = sy + Math.sin(a) * r * d; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.stroke();
      }
    }
    ctx.restore();
    for (const y of [FY, FY + FH]) line(ctx, [0, y], [W, y], 2.6, 0.95, y, key * 0.2);

    // the floor: tiles in perspective-free rows, each with a diamond and an eight-point star, hatched shade
    const FL = FY + FH;
    ctx.save(); ctx.beginPath(); ctx.rect(0, FL, W, H - FL); ctx.clip();
    hatch(ctx, { x: 0, y: FL, w: W, h: H - FL }, 0.5, 8, 1, 0.3, 31, key);
    const T = 135;
    for (let y = FL; y < H; y += T) for (let x = ((y - FL) / T % 2) * (T / 2) - T; x < W + T; x += T) {
      const cx = x + T / 2, cy = y + T / 2;
      const dia = [[cx, cy - T * 0.46], [cx + T * 0.46, cy], [cx, cy + T * 0.46], [cx - T * 0.46, cy]];
      blob(ctx, dia); ctx.fillStyle = 'rgba(239,228,234,0.85)'; ctx.fill();
      ctx.strokeStyle = `rgba(${INK},0.8)`; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.beginPath(); for (let k = 0; k < 16; k++) { const r = k % 2 ? 11 : 24, a = (k / 16) * Math.PI * 2 + Math.PI / 8; const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r; k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath();
      ctx.fillStyle = `rgba(${INK},0.75)`; ctx.fill();
      ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill();
    }
    ctx.restore();
    cache.set(key, c);
    return c;
  }

  // ---------- the loom and the rug, in ink ----------
  const LX0 = 360, LX1 = 760, LTOP = 860, LBOT = 1560, WOVEN = 1260;
  function loom(ctx, fr) {
    // posts and beams: flat shapes, hatched dark
    const posts = [[LX0 - 34, LTOP - 40, 22, LBOT - LTOP + 120], [LX1 + 12, LTOP - 40, 22, LBOT - LTOP + 120]];
    const beams = [[LX0 - 50, LTOP - 16, LX1 - LX0 + 100, 26], [LX0 - 50, LBOT - 10, LX1 - LX0 + 100, 26]];
    for (const [x, y, w, h] of [...posts, ...beams]) {
      ctx.fillStyle = PAPER; ctx.fillRect(x, y, w, h);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
      hatch(ctx, { x, y, w, h }, w > h ? 0 : Math.PI / 2, 4, 1.2, 0.8, x + y, fr); ctx.restore();
      ctx.strokeStyle = `rgba(${INK},0.95)`; ctx.lineWidth = 2.2; ctx.strokeRect(x, y, w, h);
    }
    // warps above the woven part
    for (let x = LX0 + 6; x <= LX1 - 6; x += 10) line(ctx, [x, LTOP + 10], [x, WOVEN], 1, 0.7, x, fr * 0.1);
    // the woven rug: bold black and white like the zebra, a border of dots, a field of stripes and diamonds
    const x0 = LX0, x1 = LX1, y0 = WOVEN, y1 = LBOT - 10, w = x1 - x0;
    ctx.fillStyle = PAPER; ctx.fillRect(x0, y0, w, y1 - y0);
    ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, w, y1 - y0); ctx.clip();
    // border: solid ink with a row of paper dots
    ctx.fillStyle = `rgba(${INK},0.95)`;
    ctx.fillRect(x0, y0, 34, y1 - y0); ctx.fillRect(x1 - 34, y0, 34, y1 - y0); ctx.fillRect(x0, y1 - 34, w, 34);
    ctx.fillStyle = PAPER;
    for (let y = y0 + 12; y < y1 - 20; y += 24) for (const x of [x0 + 17, x1 - 17]) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill(); }
    for (let x = x0 + 17; x < x1; x += 24) { ctx.beginPath(); ctx.arc(x, y1 - 17, 5, 0, Math.PI * 2); ctx.fill(); }
    // field: stepped diamonds, like knots, in ink
    const k = 12;
    for (let y = y0; y < y1 - 34; y += k) for (let x = x0 + 34; x < x1 - 34; x += k) {
      const cx = (x0 + x1) / 2, cy = y1 - 160;
      const d = Math.abs(x - cx) / 150 + Math.abs(y - cy) / 120;
      const ring = Math.floor(d * 4);
      if (d < 1.05 ? ring % 2 === 0 : ((x - x0) / k + (y - y0) / k) % 6 === 0) { ctx.fillStyle = `rgba(${INK},${d < 1.05 ? 0.92 : 0.6})`; ctx.fillRect(x + 1, y + 1, k - 2, k - 2); }
    }
    ctx.restore();
    ctx.strokeStyle = `rgba(${INK},0.95)`; ctx.lineWidth = 2.4; ctx.strokeRect(x0, y0, w, y1 - y0);
    line(ctx, [x0 - 4, y0], [x1 + 4, y0], 3, 0.95, 77, fr * 0.2); // the row being woven
  }

  // ---------- the weaver: seated on the floor in front of the loom, seen from behind and a little to the side ----------
  function weaver(ctx, t, fr) {
    const bx = 470, by = 1700; // the seat
    const reach = Math.sin(t * 2.6); // the arm goes back and forth along the row
    // robe: a round flat shape with bold horizontal stripes
    const robe = [[bx - 120, by], [bx - 135, by - 120], [bx - 95, by - 250], [bx - 20, by - 290], [bx + 60, by - 270], [bx + 105, by - 150], [bx + 120, by]];
    const robeP = [], n = robe.length;
    for (let i = 0; i < n; i++) { const p0 = robe[(i - 1 + n) % n], p1 = robe[i], p2 = robe[(i + 1) % n], p3 = robe[(i + 2) % n];
      for (let k = 0; k < 10; k++) { const u = k / 10, u2 = u * u, u3 = u2 * u; robeP.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * u3))); } }
    ctx.save(); blob(ctx, robeP); ctx.fillStyle = PAPER; ctx.fill(); ctx.clip();
    ctx.fillStyle = `rgba(${INK},0.95)`;
    for (let y = by - 300; y < by; y += 34) { ctx.beginPath(); ctx.moveTo(bx - 160, y + 6 * Math.sin(y)); ctx.quadraticCurveTo(bx, y + 18, bx + 160, y - 4); ctx.lineTo(bx + 160, y + 14); ctx.quadraticCurveTo(bx, y + 34, bx - 160, y + 18); ctx.fill(); }
    ctx.restore();
    ctx.save(); blob(ctx, robeP); ctx.strokeStyle = `rgba(${INK},1)`; ctx.lineWidth = 2.6; ctx.stroke(); ctx.restore();
    // head: a felt hat, the back of the head, an ear
    const hx = bx - 10, hy = by - 330;
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.ellipse(hx, hy, 48, 54, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${INK},1)`; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.save(); ctx.beginPath(); ctx.ellipse(hx, hy, 48, 54, 0, 0, Math.PI * 2); ctx.clip(); hatch(ctx, { x: hx - 50, y: hy - 10, w: 100, h: 70 }, 0.4, 5, 1, 0.6, 91, fr); ctx.restore();
    const hat = [[hx - 52, hy - 22], [hx - 40, hy - 92], [hx + 6, hy - 112], [hx + 44, hy - 86], [hx + 54, hy - 20]];
    blob(ctx, hat); ctx.fillStyle = `rgba(${INK},0.95)`; ctx.fill();
    ctx.beginPath(); ctx.ellipse(hx + 46, hy + 4, 9, 14, 0.2, 0, Math.PI * 2); ctx.fillStyle = PAPER; ctx.fill(); ctx.stroke();
    // arm: shoulder to hand, the hand at the row, moving along it
    const sh = [bx + 70, by - 240], hand = [lerp(LX0 + 80, LX1 - 60, 0.5 + 0.45 * reach), WOVEN + 14];
    const el = [lerp(sh[0], hand[0], 0.45) + 40, lerp(sh[1], hand[1], 0.5) + 70];
    ctx.lineCap = 'round';
    for (const [lw, col] of [[30, `rgba(${INK},1)`], [24, PAPER]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(...sh); ctx.quadraticCurveTo(el[0], el[1], hand[0], hand[1]); ctx.stroke(); }
    // stripes on the sleeve
    for (let k = 1; k < 6; k++) { const u = k / 6, x = (1 - u) ** 2 * sh[0] + 2 * (1 - u) * u * el[0] + u * u * hand[0], y = (1 - u) ** 2 * sh[1] + 2 * (1 - u) * u * el[1] + u * u * hand[1]; ctx.fillStyle = `rgba(${INK},1)`; ctx.beginPath(); ctx.ellipse(x, y, 13, 6, 0.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = PAPER; ctx.beginPath(); ctx.ellipse(hand[0], hand[1], 15, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = `rgba(${INK},1)`; ctx.lineWidth = 2.2; ctx.stroke();
  }

  // ---------- old film: grain, a little flicker, a scratch now and then ----------
  function film(ctx, t, fr) {
    const fl = 0.04 * U.noise1(fr * 0.9, 5);
    ctx.fillStyle = fl > 0 ? `rgba(255,250,245,${fl})` : `rgba(20,20,40,${-fl})`; ctx.fillRect(0, 0, W, H);
    if (G.rnd(fr, 3) > 0.6) { const x = G.rnd(fr, 4) * W; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 8, H); ctx.stroke(); }
    for (let i = 0; i < 40; i++) { const x = G.rnd(fr, i, 1) * W, y = G.rnd(fr, i, 2) * H; ctx.fillStyle = `rgba(${INK},0.5)`; ctx.fillRect(x, y, 2, 2); }
  }

  Studio.film({
    draw(ctx, t) {
      const fr = step(t);
      ctx.drawImage(stage(fr), 0, 0);
      loom(ctx, fr % 3);
      weaver(ctx, Math.floor(t * 12) / 12, fr % 3);
      film(ctx, t, fr);
    },
    post: { paper: 0, vignette: 0.3, grain: 0.07 },
    fadeOut: 0,
  });
})();
