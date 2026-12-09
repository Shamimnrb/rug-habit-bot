// Style test: pencil and watercolour on paper, drawn "on twos" like hand animation.
// Warp threads are sketched in; a red thread weaves five rows; the woven band lifts off and becomes a boteh.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { ev } = S;
  const W = G.W, H = G.H;
  const GRAPHITE = [52, 50, 54];
  const MADDER = [196, 72, 58];
  const CX = 540, CY = 930;

  // ---------- hand-drawn time: lines re-drawn 12 times a second, motion stepped to match ----------
  const FPS_DRAWN = 12;
  const step = (t) => Math.floor(t * FPS_DRAWN);
  const tq = (t) => step(t) / FPS_DRAWN;

  // ---------- paper ----------
  let paper, grain;
  function bakePaper() {
    paper = G.makeCanvas(W, H);
    const p = paper.getContext('2d');
    p.fillStyle = '#eeebe2'; p.fillRect(0, 0, W, H);
    // large soft blotches, like paper that has seen water
    for (let i = 0; i < 26; i++) {
      const x = G.rnd(i, 1) * W, y = G.rnd(i, 2) * H, r = 180 + 420 * G.rnd(i, 3);
      const g = p.createRadialGradient(x, y, 0, x, y, r);
      const warm = G.rnd(i, 4) > 0.5;
      g.addColorStop(0, warm ? 'rgba(226,214,192,0.10)' : 'rgba(214,224,222,0.12)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      p.fillStyle = g; p.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // fine tooth and fibres
    const img = p.getImageData(0, 0, W, H), d = img.data;
    const rng = U.mulberry32(7);
    for (let i = 0; i < d.length; i += 4) {
      const n = (rng() - 0.5) * 9;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    p.putImageData(img, 0, 0);
    p.strokeStyle = 'rgba(120,110,95,0.06)'; p.lineWidth = 1;
    for (let i = 0; i < 900; i++) {
      const x = rng() * W, y = rng() * H, a = rng() * Math.PI, l = 6 + rng() * 22;
      p.beginPath(); p.moveTo(x, y); p.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + rng() * 4, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); p.stroke();
    }
    // granulation for the watercolour: pigment settling in the tooth
    grain = G.makeCanvas(W, H);
    const q = grain.getContext('2d'), gi = q.createImageData(W, H), gd = gi.data;
    const r2 = U.mulberry32(11);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const v = 255 - Math.max(0, (r2() - 0.55)) * 260 * (0.6 + 0.4 * Math.sin(x * 0.013 + y * 0.007) ** 2);
      gd[i] = gd[i + 1] = gd[i + 2] = v; gd[i + 3] = 255;
    }
    q.putImageData(gi, 0, 0);
  }

  // ---------- geometry ----------
  function resample(pts, n, closed) {
    const P = closed ? [...pts, pts[0]] : pts;
    const len = [0];
    for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    const total = len[len.length - 1], out = [];
    let j = 1;
    for (let k = 0; k < n; k++) {
      const s = (total * k) / (closed ? n : n - 1);
      while (j < len.length - 1 && len[j] < s) j++;
      const u = (s - len[j - 1]) / (len[j] - len[j - 1] || 1);
      out.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u)]);
    }
    return out;
  }
  function catmull(pts, closed, per = 14) {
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

  // ---------- pencil: two or three light passes, each a little off, re-drawn on every drawing ----------
  function pencil(ctx, pts, t, o = {}) {
    if (pts.length < 2) return;
    const fr = step(t), a = o.alpha ?? 1, seed = o.seed ?? 1;
    ctx.save(); ctx.lineCap = 'round';
    for (let pass = 0; pass < (o.passes ?? 2); pass++) {
      const j = (o.jitter ?? 1.3) * (pass ? 1.7 : 1);
      const P = pts.map(([x, y], i) => {
        const k = i / 3;
        return [x + j * U.noise1(k * 0.7 + fr * 3.1 + pass * 17, seed), y + j * U.noise1(k * 0.7 + fr * 2.3 + pass * 29, seed + 5)];
      });
      if (o.closed) P.push(P[0]);
      for (let i = 1; i < P.length; i++) {
        // pressure: the line gets lighter and darker along its length, like a real pencil
        const pr = 0.5 + 0.5 * U.noise1(i * 0.11 + pass * 3, seed + 40);
        const lift = U.noise1(i * 0.05 + fr * 0.2, seed + 60) > 0.82 ? 0.25 : 1; // tiny breaks where the pencil skips
        ctx.strokeStyle = `rgba(${GRAPHITE},${(pass ? 0.28 : 0.7) * (0.45 + 0.75 * pr) * lift * a})`;
        ctx.lineWidth = (o.lw ?? 1.7) * (pass ? 0.75 : 1) * (0.75 + 0.5 * pr);
        ctx.beginPath(); ctx.moveTo(P[i - 1][0], P[i - 1][1]); ctx.lineTo(P[i][0], P[i][1]); ctx.stroke();
      }
    }
    ctx.restore();
  }
  // a hand-drawn straight line: slightly bowed, overshooting its ends a little
  function handLine(a, b, seed, n = 60) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    const bow = 6 * U.noise1(seed * 1.7, 3), over = 8 + 6 * G.rnd(seed, 2);
    const pts = [];
    for (let k = 0; k <= n; k++) {
      const u = -over / L + (k / n) * (1 + (2 * over) / L);
      const b2 = bow * Math.sin(Math.PI * clamp(u));
      pts.push([a[0] + dx * u + nx * b2, a[1] + dy * u + ny * b2]);
    }
    return pts;
  }

  // ---------- watercolour: thin translucent layers with soft, wandering edges, a darker rim, granulation ----------
  function wash(ctx, pts, t, o = {}) {
    if (pts.length < 3) return;
    const fr = Math.floor(step(t) / 2), a = o.alpha ?? 1, col = o.color || MADDER, seed = o.seed ?? 3;
    const off = o.offset || [5, 4]; // the paint never sits exactly inside the line
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    for (let L = 0; L < 5; L++) {
      ctx.fillStyle = `rgba(${col},${0.2 * a})`;
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const amp = 5 + 4 * L;
        const dx = amp * U.noise1(i * 0.09 + L * 7 + fr * 0.4, seed), dy = amp * U.noise1(i * 0.09 + L * 13 + fr * 0.4, seed + 9);
        i ? ctx.lineTo(x + dx + off[0], y + dy + off[1]) : ctx.moveTo(x + dx + off[0], y + dy + off[1]);
      });
      ctx.closePath(); ctx.fill();
    }
    // the rim where the pigment pools as it dries
    ctx.strokeStyle = `rgba(${col.map((c) => c * 0.75)},${0.22 * a})`; ctx.lineWidth = 2.5;
    ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + off[0], y + off[1]) : ctx.moveTo(x + off[0], y + off[1]))); ctx.closePath(); ctx.stroke();
    // granulation inside the shape
    ctx.clip(); ctx.globalAlpha = 0.35 * a; ctx.drawImage(grain, 0, 0);
    ctx.restore();
  }

  // a watercolour stroke along a path: the thread
  function brushLine(ctx, pts, t, o = {}) {
    if (pts.length < 2) return;
    const fr = step(t), a = o.alpha ?? 1, col = o.color || MADDER;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (let L = 0; L < 3; L++) {
      ctx.strokeStyle = `rgba(${col},${0.3 * a})`; ctx.lineWidth = (o.lw ?? 16) * (1 - L * 0.18);
      ctx.beginPath();
      pts.forEach(([x, y], i) => {
        const dx = 2.5 * U.noise1(i * 0.12 + L * 9 + fr * 0.3, 4), dy = 2.5 * U.noise1(i * 0.12 + L * 5 + fr * 0.3, 6);
        i ? ctx.lineTo(x + dx + 3, y + dy + 2) : ctx.moveTo(x + dx + 3, y + dy + 2);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- the loom and the thread ----------
  const WARPS = [380, 444, 508, 572, 636, 700];
  const WARP_TOP = 640, WARP_BOT = 1220;
  const ROW0 = 1130, ROW_GAP = 17, NROWS = 6;
  const threadPath = (() => {
    const pts = [];
    for (let r = 0; r < NROWS; r++) {
      const y = ROW0 - r * ROW_GAP, ltr = r % 2 === 0;
      const xa = ltr ? (r === 0 ? 210 : 350) : 730, xb = ltr ? 730 : 350;
      for (let k = 0; k <= 40; k++) {
        const x = lerp(xa, xb, k / 40);
        // over and under each warp thread
        pts.push([x, y + 2.5 * Math.sin(((x - 380) / 64) * Math.PI + r * Math.PI)]);
      }
      if (r < NROWS - 1) { // the turn at the edge
        const ex = ltr ? 730 : 350, s = ltr ? 1 : -1;
        for (let k = 1; k < 8; k++) { const u = (k / 8) * Math.PI; pts.push([ex + s * 12 * Math.sin(u), y - (ROW_GAP / 2) * (1 - Math.cos(u))]); }
      }
    }
    return resample(pts, 420, false);
  })();

  // the band the rows make, as a closed shape (starts at the top right so it morphs to the boteh's tip without twisting)
  const BAND = resample([[730, ROW0 - (NROWS - 1) * ROW_GAP - 9], [730, ROW0 + 9], [350, ROW0 + 9], [350, ROW0 - (NROWS - 1) * ROW_GAP - 9]], 220, true);

  // ---------- the boteh ----------
  const BS = 150, BX = CX - 10, BY = CY + 40;
  const botehLocal = [[0.85, -2.35], [-0.3, -1.95], [-0.98, -0.85], [-0.92, 0.45], [0.05, 1.05], [0.98, 0.5], [1.0, -0.45], [0.5, -1.15], [0.42, -1.8]];
  const botehPts = (scale, cx, cy) => resample(catmull(botehLocal.map(([x, y]) => [cx + x * scale, cy + y * scale]), true, 18), 220, true);
  // rotate the band's start to the point nearest the boteh tip
  const BOTEH = botehPts(BS, BX, BY);
  const INNER = botehPts(BS * 0.6, BX + 6, BY + 28);
  const tip = BOTEH[0];
  const tendril = (() => { // an islimi vine: it leaves the tip, rises, and curls into a spiral
    const pts = [], c = [tip[0] + 70, tip[1] - 95];
    for (let k = 0; k <= 80; k++) {
      const u = k / 80;
      if (u < 0.3) { const v = u / 0.3; pts.push([lerp(tip[0], c[0] - 60, v) + 25 * Math.sin(v * Math.PI), lerp(tip[1], c[1], v) - 10 * v]); continue; }
      const v = (u - 0.3) / 0.7, ang = Math.PI - v * Math.PI * 1.9, r = 60 * (1 - 0.82 * v);
      pts.push([c[0] + Math.cos(ang) * r, c[1] - Math.sin(ang) * r]);
    }
    return catmull(resample(pts, 30, false), false, 6);
  })();
  const leafAt = tendril[Math.floor(tendril.length * 0.28)];
  const LEAF = resample(catmull([[0, 0], [26, -16], [62, -10], [30, 8]].map(([x, y]) => [leafAt[0] - x * 0.9, leafAt[1] + y - 4]), true, 10), 60, true);

  const shown = (pts, p) => pts.slice(0, Math.max(0, Math.round(pts.length * clamp(p))));

  Studio.film({
    init() { bakePaper(); },
    draw(ctx, t) {
      ctx.drawImage(paper, 0, 0);
      const q = tq(t);

      // warp threads sketched in, top to bottom, one after another
      const warpOut = 1 - clamp((q - ev.lift) / 0.6);
      WARPS.forEach((x, i) => {
        const p = ease.outCubic(clamp((q - ev.warp[0] - i * 0.08) / 0.45));
        const line = handLine([x, WARP_TOP + (i % 2) * 6], [x + 2, WARP_BOT - (i % 3) * 5], 20 + i, 90);
        pencil(ctx, shown(line, p), t, { alpha: 0.65 * warpOut, seed: 20 + i, lw: 1.4 });
      });
      // the beams: two quick pencil strokes
      const beam = ease.outCubic(clamp((q - ev.warp[0]) / 0.5));
      pencil(ctx, shown(handLine([330, WARP_TOP - 6], [752, WARP_TOP - 2], 31, 80), beam), t, { alpha: 0.8 * warpOut, seed: 31, lw: 2.2 });
      pencil(ctx, shown(handLine([752, WARP_BOT + 2], [328, WARP_BOT + 6], 32, 80), beam), t, { alpha: 0.8 * warpOut, seed: 32, lw: 2.2 });

      // the thread weaving its rows
      const wp = ease.inOutQuad(clamp((q - ev.weave[0]) / (ev.weave[1] - ev.weave[0])));
      const threadA = 1 - clamp((q - ev.lift) / 0.6);
      if (wp > 0 && threadA > 0) {
        const th = shown(threadPath, wp);
        brushLine(ctx, th, t, { alpha: threadA });
        pencil(ctx, th, t, { alpha: 0.55 * threadA, seed: 40, lw: 1.2, jitter: 1 });
        // the needle at the head of the thread
        if (wp < 1 && th.length > 2) {
          const [x, y] = th[th.length - 1], [px, py] = th[th.length - 3];
          const ang = Math.atan2(y - py, x - px);
          const tipPt = [x + Math.cos(ang) * 46, y + Math.sin(ang) * 46];
          pencil(ctx, [[x - Math.cos(ang) * 10, y - Math.sin(ang) * 10], tipPt], t, { seed: 41, lw: 2 });
        }
      }

      // the woven band lifts and turns into a boteh
      const m = ease.inOutCubic(clamp((q - ev.morph[0]) / (ev.morph[1] - ev.morph[0])));
      const bandIn = clamp((q - ev.lift + 0.1) / 0.6);
      if (bandIn > 0) {
        const shape = BAND.map(([x, y], i) => [lerp(x, BOTEH[i][0], m), lerp(y, BOTEH[i][1], m) - 30 * Math.sin(Math.PI * m)]);
        wash(ctx, shape, t, { alpha: bandIn * (0.75 + 0.25 * m) });
        pencil(ctx, shape, t, { closed: true, seed: 50, alpha: bandIn, lw: 1.6 });
      }
      // details drawn in once it has settled: the inner line, a row of dots, the tendril, a second softer wash
      const dp = clamp((q - ev.details[0]) / (ev.details[1] - ev.details[0]));
      if (dp > 0) {
        wash(ctx, INNER, t, { alpha: 0.45 * clamp(dp * 2), color: [168, 52, 44], seed: 8, offset: [-3, 5] });
        pencil(ctx, shown(INNER, dp * 1.4), t, { seed: 60, lw: 1.3, alpha: 0.9 });
        for (let h = 0; h < 14; h++) { // fine strokes that follow the form from the rim toward the tip
          const i0 = 40 + h * 9, len = 22 + (h % 3) * 6;
          const f = 0.35 + 0.4 * G.rnd(h, 3);
          const pts = [];
          for (let k = 0; k <= len; k++) { const i = (i0 + k) % 220; pts.push([lerp(BOTEH[i][0], INNER[i][0], f), lerp(BOTEH[i][1], INNER[i][1], f)]); }
          pencil(ctx, shown(pts, dp * 2 - h * 0.06), t, { seed: 100 + h, lw: 0.9, alpha: 0.55, passes: 1 });
        }
        const dots = resample(INNER, 22, true);
        dots.forEach(([x, y], i) => {
          if (i / 22 > dp * 1.6 - 0.4) return;
          const dx = (x - (BX + 6)) * 0.22, dy = (y - (BY + 28)) * 0.22;
          pencil(ctx, catmull([[x + dx - 3, y + dy], [x + dx, y + dy - 3], [x + dx + 3, y + dy], [x + dx, y + dy + 3]], true, 4), t, { closed: true, seed: 70 + i, lw: 1.2, alpha: 0.8, jitter: 0.6 });
        });
        brushLine(ctx, shown(tendril, dp * 1.15 - 0.1), t, { lw: 6, alpha: 0.75, color: [110, 140, 120] });
        pencil(ctx, shown(tendril, dp * 1.15), t, { seed: 80, lw: 1.5 });
        const la = clamp((dp - 0.35) / 0.3);
        if (la > 0) { wash(ctx, LEAF, t, { alpha: la * 0.9, color: [120, 150, 126], seed: 12, offset: [3, 2] }); pencil(ctx, shown(LEAF, la), t, { closed: la >= 1, seed: 90, lw: 1.3 }); }
      }
    },
    post: { paper: 0, vignette: 0.12, grain: 0.035 },
    fadeOut: 0.3,
  });
})();
