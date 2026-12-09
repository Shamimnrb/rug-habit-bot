// Three looks for the Raj film, after Iranian graphic posters: ink line, flat colour, paper, ornament.
// The same scene in each: a mehrab arch, a loom with a half-woven rug, two cypresses, a bird on the arch.
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp } = U;
  const W = G.W, H = G.H;

  const LOOKS = [
    { // A: line on white. Navy ink, generous empty paper, a faint girih pattern, one red.
      name: 'A', paper: '#f4f0e6', ink: '#24305a', accent: '#b8432f', accent2: '#d9a441', lw: 2.4,
      bg: 'girih', bgAlpha: 0.07, speckle: 0.25, fillShapes: false, patternFill: false,
    },
    { // B: block print. Kraft paper, deep green ink, thick lines, ornament packed inside the shapes.
      name: 'B', paper: '#dcc49b', ink: '#1f4636', accent: '#1f4636', accent2: '#f1e3c4', lw: 3.6,
      bg: 'clouds', bgAlpha: 0.10, speckle: 1, fillShapes: false, patternFill: true,
    },
    { // C: two colours. Pale rose paper, navy shapes, cream line ornament on the navy, a rose accent.
      name: 'C', paper: '#f2dcd6', ink: '#1e2b5c', accent: '#d2456f', accent2: '#f6ecdf', lw: 2.6,
      bg: 'islimi', bgAlpha: 0.10, speckle: 0.4, fillShapes: true, patternFill: true,
    },
  ];

  // ---------- geometry ----------
  function bez(p0, p1, p2, p3, n = 24) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const s = i / n, r = 1 - s;
      out.push([0, 1].map((c) => r * r * r * p0[c] + 3 * r * r * s * p1[c] + 3 * r * s * s * p2[c] + s * s * s * p3[c]));
    }
    return out;
  }
  function catmull(pts, closed, per = 12) {
    const out = [], n = pts.length;
    const at = (i) => pts[closed ? (i + n) % n : clamp(i, 0, n - 1)];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      for (let k = 0; k < per; k++) {
        const s = k / per, s2 = s * s, s3 = s2 * s;
        out.push([0, 1].map((c) => 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * s + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * s2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * s3)));
      }
    }
    if (!closed) out.push(at(n - 1));
    return out;
  }
  // a printed ink line is never perfectly smooth: a tiny, slow wobble
  const wob = (pts, seed, amp = 1.1) => pts.map(([x, y], i) => [x + amp * U.noise1(i * 0.08, seed), y + amp * U.noise1(i * 0.08, seed + 7)]);
  function path(ctx, pts, closed) { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); if (closed) ctx.closePath(); }
  function ink(ctx, L, pts, o = {}) {
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = o.color || L.ink; ctx.lineWidth = (o.lw ?? 1) * L.lw; ctx.globalAlpha = o.alpha ?? 1;
    path(ctx, wob(pts, o.seed ?? 1, o.amp ?? 1.1), o.closed); ctx.stroke(); ctx.restore();
  }
  function fill(ctx, pts, color, alpha = 1) { ctx.save(); ctx.globalAlpha = alpha; ctx.fillStyle = color; path(ctx, pts, true); ctx.fill(); ctx.restore(); }

  // the mehrab: straight sides, then a pointed Persian arch
  function arch(x0, x1, yb, ys, apex) {
    const cx = (x0 + x1) / 2, h = ys - apex, w = (x1 - x0) / 2;
    const left = bez([x0, ys], [x0, ys - h * 0.62], [cx - w * 0.32, apex + h * 0.22], [cx, apex]);
    const right = bez([cx, apex], [cx + w * 0.32, apex + h * 0.22], [x1, ys - h * 0.62], [x1, ys]);
    return [[x0, yb], ...left, ...right.slice(1), [x1, yb]];
  }
  const BOTEH = [[0.85, -2.35], [-0.3, -1.95], [-0.98, -0.85], [-0.92, 0.45], [0.05, 1.05], [0.98, 0.5], [1.0, -0.45], [0.5, -1.15], [0.42, -1.8]];
  const boteh = (cx, cy, s, flip = 1) => catmull(BOTEH.map(([x, y]) => [cx + x * s * flip, cy + y * s]), true, 10);

  // ---------- paper and background ----------
  const papers = {};
  function bakePaper(L) {
    const c = G.makeCanvas(W, H), p = c.getContext('2d');
    p.fillStyle = L.paper; p.fillRect(0, 0, W, H);
    const img = p.getImageData(0, 0, W, H), d = img.data, rng = U.mulberry32(L.name.charCodeAt(0));
    for (let i = 0; i < d.length; i += 4) { const n = (rng() - 0.5) * 10; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    p.putImageData(img, 0, 0);
    // speckles and fibres, stronger on kraft
    for (let i = 0; i < 2600 * L.speckle; i++) {
      const x = rng() * W, y = rng() * H, r = rng() * 1.6 + 0.3;
      p.fillStyle = rng() > 0.3 ? `rgba(60,40,20,${0.12 + 0.2 * rng()})` : 'rgba(255,255,255,0.35)';
      p.beginPath(); p.arc(x, y, r, 0, Math.PI * 2); p.fill();
    }
    return c;
  }

  function girih(ctx, L, a) { // eight-pointed stars and crosses, the old tile pattern, very faint
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = L.ink; ctx.lineWidth = 1.4;
    const s = 132;
    for (let gy = -1; gy < H / s + 1; gy++) for (let gx = -1; gx < W / s + 1; gx++) {
      const cx = gx * s + (gy % 2 ? s / 2 : 0), cy = gy * s * 0.98;
      const star = [];
      for (let k = 0; k < 16; k++) { const r = k % 2 ? s * 0.22 : s * 0.34, ang = (k / 16) * Math.PI * 2 + Math.PI / 8; star.push([cx + Math.cos(ang) * r, cy + Math.sin(ang) * r]); }
      path(ctx, star, true); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.08, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }
  function islimiBg(ctx, L, a) { // rows of spiralling vines
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = L.ink; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    for (let gy = 0; gy < H / 150 + 1; gy++) for (let gx = -1; gx < W / 220 + 1; gx++) {
      const x0 = gx * 220 + (gy % 2) * 110, y0 = gy * 150;
      const vine = [];
      for (let k = 0; k <= 30; k++) { const u = k / 30; vine.push([x0 + u * 220, y0 + 28 * Math.sin(u * Math.PI * 2)]); }
      path(ctx, vine, false); ctx.stroke();
      for (const [cx, cy, dir] of [[x0 + 55, y0 + 28, 1], [x0 + 165, y0 - 28, -1]]) {
        const sp = [];
        for (let k = 0; k <= 26; k++) { const u = k / 26, ang = u * Math.PI * 1.7, r = 26 * (1 - 0.75 * u); sp.push([cx + Math.sin(ang) * r, cy - dir * (r - Math.cos(ang) * r) * 0.9]); }
        path(ctx, sp, false); ctx.stroke();
      }
    }
    ctx.restore();
  }
  function clouds(ctx, L, a) { // Persian knotted clouds, chi style, scattered
    ctx.save(); ctx.globalAlpha = a; ctx.strokeStyle = L.ink; ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const x = 80 + G.rnd(i, 1) * (W - 160), y = 200 + G.rnd(i, 2) * (H - 400), s = 26 + 18 * G.rnd(i, 3);
      const pts = [];
      for (let k = 0; k <= 60; k++) { const u = k / 60, ang = u * Math.PI * 4; pts.push([x + u * s * 5 - s * 2.5 + Math.cos(ang) * s * 0.5, y + Math.sin(ang) * s * 0.45]); }
      path(ctx, pts, false); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- ornament fills (used inside shapes in looks B and C) ----------
  function flowerDots(ctx, L, box, color, step = 46, seed = 1) {
    ctx.save(); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = 1.6;
    for (let y = box.y; y < box.y + box.h; y += step) for (let x = box.x + ((y / step) % 2 ? step / 2 : 0); x < box.x + box.w; x += step) {
      const r = 5;
      for (let k = 0; k < 5; k++) { const ang = (k / 5) * Math.PI * 2; ctx.beginPath(); ctx.arc(x + Math.cos(ang) * r * 1.6, y + Math.sin(ang) * r * 1.6, r * 0.7, 0, Math.PI * 2); ctx.fill(); }
      ctx.beginPath(); ctx.arc(x, y, 2, 0, Math.PI * 2); ctx.fill();
      // a little stem between flowers
      ctx.beginPath(); ctx.moveTo(x + 10, y + 6); ctx.quadraticCurveTo(x + step * 0.3, y + step * 0.45, x + step * 0.5 - 6, y + step * 0.5 - 4); ctx.stroke();
    }
    ctx.restore();
  }
  function chevrons(ctx, box, color, lw, gap = 22) {
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = 'round';
    for (let y = box.y; y < box.y + box.h + 40; y += gap) {
      ctx.beginPath(); ctx.moveTo(box.x - 10, y + 22); ctx.lineTo(box.x + box.w / 2, y); ctx.lineTo(box.x + box.w + 10, y + 22); ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- the scene ----------
  const AX0 = 200, AX1 = 880, AYB = 1500, AYS = 800, AAPEX = 520;
  const LX0 = 318, LX1 = 762, LTOP = 860, LBOT = 1410;
  const WOVEN_TOP = 1105;

  function cypress(ctx, L, cx, base, h, w, seed) {
    const pts = catmull([[cx, base - h], [cx + w * 0.35, base - h * 0.75], [cx + w * 0.5, base - h * 0.35], [cx + w * 0.3, base - 8], [cx - w * 0.3, base - 8], [cx - w * 0.5, base - h * 0.35], [cx - w * 0.35, base - h * 0.75]], true, 12);
    // the tip bends, as in the old paintings
    pts.forEach((p) => { const u = clamp((base - p[1]) / h); p[0] += 26 * u ** 3; });
    if (L.fillShapes) fill(ctx, pts, L.ink);
    if (L.patternFill) {
      ctx.save(); path(ctx, pts, true); ctx.clip();
      chevrons(ctx, { x: cx - w, y: base - h, w: w * 2, h }, L.fillShapes ? L.accent2 : L.ink, L.lw * 0.6, 20);
      ctx.restore();
    }
    ink(ctx, L, pts, { closed: true, seed });
    ink(ctx, L, [[cx + 2, base - 6], [cx, base + 30]], { seed: seed + 1 });
  }

  function bird(ctx, L, x, y, s) { // a little Persian songbird with a long tail
    const body = catmull([[x - 40 * s, y], [x - 10 * s, y - 28 * s], [x + 30 * s, y - 26 * s], [x + 46 * s, y - 10 * s], [x + 20 * s, y + 14 * s], [x - 20 * s, y + 12 * s]], true, 10);
    const tail = catmull([[x - 36 * s, y + 2 * s], [x - 90 * s, y - 20 * s], [x - 140 * s, y - 70 * s], [x - 110 * s, y - 20 * s], [x - 50 * s, y + 12 * s]], true, 10);
    fill(ctx, tail, L.fillShapes ? L.ink : L.accent2, L.fillShapes ? 1 : 0.85);
    fill(ctx, body, L.accent, L.name === 'B' ? 0 : 1);
    ink(ctx, L, tail, { closed: true, seed: 71, lw: 0.8 });
    ink(ctx, L, body, { closed: true, seed: 72, lw: 0.8 });
    ctx.save(); ctx.fillStyle = L.ink; ctx.beginPath(); ctx.arc(x + 28 * s, y - 14 * s, 3.2 * s, 0, Math.PI * 2); ctx.fill(); ctx.restore();
    ink(ctx, L, [[x + 44 * s, y - 12 * s], [x + 60 * s, y - 8 * s], [x + 44 * s, y - 4 * s]], { seed: 73, lw: 0.7 });
    ink(ctx, L, [[x - 2 * s, y + 12 * s], [x - 4 * s, y + 30 * s]], { seed: 74, lw: 0.7 });
    ink(ctx, L, [[x + 12 * s, y + 13 * s], [x + 12 * s, y + 30 * s]], { seed: 75, lw: 0.7 });
  }

  function rug(ctx, L) {
    const x0 = LX0 + 24, x1 = LX1 - 24, y0 = WOVEN_TOP, y1 = LBOT - 18, w = x1 - x0;
    // the full design is drawn, but only the woven part (below WOVEN_TOP) shows
    const full = { x: x0, y: LTOP + 40, w, h: y1 - (LTOP + 40) };
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 4, y0, w + 8, y1 - y0 + 4); ctx.clip();
    const fieldColor = L.name === 'A' ? L.accent : L.name === 'B' ? 'rgba(0,0,0,0)' : L.ink;
    fill(ctx, [[x0, full.y], [x1, full.y], [x1, y1], [x0, y1]], fieldColor, L.name === 'A' ? 0.92 : 1);
    if (L.name === 'B') flowerDots(ctx, L, { x: x0 + 40, y: full.y + 40, w: w - 80, h: full.h - 80 }, L.ink, 44);
    const line = L.name === 'A' ? L.accent2 : L.name === 'B' ? L.ink : L.accent2;
    // borders
    const r = (m) => [[x0 + m, full.y + m], [x1 - m, full.y + m], [x1 - m, y1 - m], [x0 + m, y1 - m]];
    fill(ctx, r(10).concat(), L.name === 'C' ? L.accent : L.name === 'A' ? L.ink : 'rgba(0,0,0,0)', 1);
    fill(ctx, r(34), fieldColor, 1);
    if (L.name === 'B') flowerDots(ctx, L, { x: x0 + 52, y: full.y + 52, w: w - 104, h: full.h - 104 }, L.ink, 44);
    ink(ctx, L, r(0), { closed: true, seed: 81, color: L.ink });
    ink(ctx, L, r(10), { closed: true, seed: 82, lw: 0.6, color: L.name === 'A' ? L.accent2 : line });
    ink(ctx, L, r(34), { closed: true, seed: 83, lw: 0.6, color: L.name === 'A' ? L.accent2 : line });
    // little diamonds walking around the border
    for (let x = x0 + 22; x < x1 - 10; x += 24) for (const yy of [y1 - 22]) ink(ctx, L, [[x, yy - 6], [x + 6, yy], [x, yy + 6], [x - 6, yy]], { closed: true, seed: x, lw: 0.5, color: line, amp: 0.4 });
    // the medallion and two boteh
    const mx = (x0 + x1) / 2, my = (full.y + y1) / 2 + 40;
    const med = [[mx, my - 150], [mx + 110, my], [mx, my + 150], [mx - 110, my]];
    fill(ctx, med, L.name === 'A' ? L.paper : L.name === 'B' ? L.accent2 : L.paper, 1);
    ink(ctx, L, med, { closed: true, seed: 84, color: L.ink });
    ink(ctx, L, [[mx, my - 100], [mx + 70, my], [mx, my + 100], [mx - 70, my]], { closed: true, seed: 85, lw: 0.6, color: L.name === 'C' ? L.accent : L.accent });
    for (const [bx, flip] of [[x0 + 95, 1], [x1 - 95, -1]]) {
      const b = boteh(bx, my + 150, 26, flip);
      fill(ctx, b, L.name === 'B' ? L.accent2 : L.paper, 1);
      ink(ctx, L, b, { closed: true, seed: 86 + bx, lw: 0.7, color: L.ink });
    }
    ctx.restore();
    // the row being woven: one thread of the accent colour, and the weaver's comb resting on it
    ink(ctx, L, [[x0 - 6, y0], [x1 + 6, y0]], { seed: 91, color: L.name === 'B' ? L.ink : L.accent, lw: 1.1 });
  }

  function scene(ctx, L) {
    ctx.drawImage(papers[L.name], 0, 0);
    if (L.bg === 'girih') girih(ctx, L, L.bgAlpha);
    if (L.bg === 'islimi') islimiBg(ctx, L, L.bgAlpha);
    if (L.bg === 'clouds') clouds(ctx, L, L.bgAlpha * 4);

    const outer = arch(AX0 - 26, AX1 + 26, AYB, AYS, AAPEX - 40);
    const inner = arch(AX0, AX1, AYB, AYS, AAPEX);
    if (L.fillShapes) { fill(ctx, outer, L.ink); fill(ctx, inner, L.paper); }
    else if (L.patternFill) { ctx.save(); path(ctx, outer, true); ctx.clip(); flowerDots(ctx, L, { x: AX0 - 40, y: AAPEX - 60, w: AX1 - AX0 + 80, h: AYB - AAPEX + 60 }, L.ink, 34); ctx.restore(); fill(ctx, inner, L.paper); }
    else {
      // look A: a row of small dots between the two lines of the frame
      const dots = inner.map(([x, y], i) => [x, y]);
      for (let i = 0; i < 60; i++) {
        const k = Math.floor((i / 60) * (inner.length - 1));
        const [x, y] = inner[k], [ox, oy] = outer[Math.min(outer.length - 1, k)];
        ctx.fillStyle = L.ink; ctx.beginPath(); ctx.arc((x + ox) / 2, (y + oy) / 2, 2.4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ink(ctx, L, outer, { seed: 11 });
    ink(ctx, L, inner, { seed: 12, color: L.fillShapes ? L.accent2 : L.ink });

    // the loom
    const beam = (y) => { const b = [[LX0 - 18, y - 9], [LX1 + 18, y - 9], [LX1 + 18, y + 9], [LX0 - 18, y + 9]]; fill(ctx, b, L.fillShapes ? L.ink : L.name === 'B' ? L.ink : L.paper); ink(ctx, L, b, { closed: true, seed: y }); };
    for (let x = LX0 + 24; x <= LX1 - 24; x += 18) ink(ctx, L, [[x, LTOP], [x, WOVEN_TOP]], { seed: x, lw: 0.4, alpha: 0.8 });
    rug(ctx, L);
    beam(LTOP); beam(LBOT);
    ink(ctx, L, [[LX0 - 10, LTOP - 9], [LX0 - 10, LBOT + 9]], { seed: 21, lw: 1.2 });
    ink(ctx, L, [[LX1 + 10, LTOP - 9], [LX1 + 10, LBOT + 9]], { seed: 22, lw: 1.2 });

    // ground, cypresses, the bird on the arch
    ink(ctx, L, [[60, AYB + 30], [W - 60, AYB + 30]], { seed: 31, lw: 0.8 });
    cypress(ctx, L, 112, AYB + 26, 420, 92, 41);
    cypress(ctx, L, 968, AYB + 26, 360, 84, 42);
    bird(ctx, L, 600, AAPEX - 66, 1.05);

    // the name, small, as a poster would set it
    ctx.save(); ctx.font = '150px Lalezar'; ctx.direction = 'rtl'; ctx.textAlign = 'center';
    ctx.fillStyle = L.name === 'B' ? L.ink : L.name === 'C' ? L.ink : L.ink; ctx.fillText('رج', W / 2, 340);
    ctx.restore();
    ctx.save(); ctx.font = '600 22px Inter'; ctx.fillStyle = L.ink; ctx.textAlign = 'left'; ctx.globalAlpha = 0.6;
    ctx.fillText(`look ${L.name}`, 40, H - 40); ctx.restore();
  }

  Studio.film({
    async init() {
      await Studio.loadFont('Lalezar', 'assets/fonts/Lalezar.woff2', '400');
      for (const L of LOOKS) papers[L.name] = bakePaper(L);
    },
    draw(ctx, t) { scene(ctx, LOOKS[clamp(Math.floor(t), 0, 2)]); },
    post: { paper: 0, vignette: 0.06, grain: 0.03 },
    fadeOut: 0,
  });
})();
