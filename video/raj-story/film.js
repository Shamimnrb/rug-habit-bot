// THE FILM: draws frame t. Every visual is a pure function of t.
// A lamp in the dark, a loom, a year of rows, the rug cut free; then your own small loom, a gap that glows, رج.
(function () {
  const U = globalThis.U, G = globalThis.G, S = globalThis.SCORE, Studio = globalThis.Studio;
  const { clamp, lerp, ease } = U;
  const { T, ev, BIG, SMALL, rows, GAP_ROW, LANG } = S;
  const W = G.W, H = G.H;
  const FA = LANG === 'fa';
  const TEXT_X = S.SAFE.x + S.SAFE.w / 2;
  const CREAM = '#efe2c6', GOLD = '#f0c76a', DEEP = '#0b0918';

  // ---------- the rug pattern: the same one Raj weaves (shared/pattern.ts) ----------
  const PALETTES = {
    madder: { ink: '#3b1f1a', guard: '#efe2c6', border: '#253a74', motif: '#e3a83b', motif2: '#a3302a', lattice: '#7a201c',
      light: '#efe2c6', center: '#e3a83b', med: '#253a74', medDot: '#3fa69a', spandrel: '#253a74', flower: '#e3a83b', field: '#a3302a' },
    indigo: { ink: '#1a1424', guard: '#e3a83b', border: '#a3302a', motif: '#efe2c6', motif2: '#253a74', lattice: '#1c2c5a',
      light: '#efe2c6', center: '#efe2c6', med: '#a3302a', medDot: '#e3a83b', spandrel: '#a3302a', flower: '#efe2c6', field: '#253a74' },
    firuzeh: { ink: '#1a1424', guard: '#e3a83b', border: '#253a74', motif: '#e3a83b', motif2: '#efe2c6', lattice: '#25756e',
      light: '#efe2c6', center: '#efe2c6', med: '#a3302a', medDot: '#e3a83b', spandrel: '#253a74', flower: '#efe2c6', field: '#3fa69a' },
  };
  function patternColor(x, y, w, h, p) {
    const bw = Math.min(w, h) >= 40 ? 6 : 4;
    const bx = Math.min(x, w - 1 - x), by = Math.min(y, h - 1 - y), b = Math.min(bx, by);
    if (b === 0) return p.ink;
    if (b === 1 || b === bw) return p.guard;
    if (b < bw) {
      const pos = bx <= by ? y : x;
      const mm = Math.abs((pos % 8) - 3.5) + Math.abs(b - (1 + bw) / 2);
      return mm < 1.6 ? p.motif : mm < 3 ? p.motif2 : p.border;
    }
    if (b === bw + 1) return p.lattice;
    const ax = Math.abs(x - (w - 1) / 2), ay = Math.abs(y - (h - 1) / 2);
    const d = ax / (w * 0.3) + ay / (h * 0.3);
    if (d < 0.18) return p.center;
    if (d < 0.42) return p.light;
    if (d < 0.5) return p.ink;
    if (d < 0.92) return (x + y) % 4 === 0 ? p.medDot : p.med;
    if (d < 1.0) return p.light;
    const sx = (w - 1) / 2 - (bw + 2) - ax, sy = (h - 1) / 2 - (bw + 2) - ay, k = w * 0.18;
    if (sx + sy < k) return sx + sy > k - 1.5 ? p.light : p.spandrel;
    const a = (x + y) % 8, c = (x - y + 800) % 8;
    if (a === 4 && c === 4) return p.flower;
    if (a === 0 || c === 0) return p.lattice;
    return p.field;
  }

  // Each rug is pre-drawn once, one canvas per row, with a soft woven texture on every knot.
  function bakeRug(spec) {
    const p = PALETTES[spec.colorway], k = spec.knot;
    const rowsC = [];
    for (let r = 0; r < spec.h; r++) {
      const y = spec.h - 1 - r; // row 0 is the bottom row: weaving goes upward
      const c = G.makeCanvas(spec.w * k, k), x2 = c.getContext('2d');
      for (let x = 0; x < spec.w; x++) {
        x2.fillStyle = patternColor(x, y, spec.w, spec.h, p);
        x2.fillRect(x * k, 0, k, k);
        // a knot: lighter on top, darker below, a hairline between knots
        const g = x2.createLinearGradient(0, 0, 0, k);
        g.addColorStop(0, 'rgba(255,240,215,0.16)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
        x2.fillStyle = g; x2.fillRect(x * k, 0, k, k);
        x2.fillStyle = `rgba(0,0,0,${0.05 + 0.08 * G.rnd(x, y, spec.w)})`; x2.fillRect(x * k, 0, k, k);
        x2.fillStyle = 'rgba(0,0,0,0.18)'; x2.fillRect(x * k + k - 1, 0, 1, k);
      }
      rowsC.push(c);
    }
    return rowsC;
  }
  let bigRows, smallRows;

  // ---------- light and air ----------
  function lamp(t) { return 0.86 + 0.08 * U.noise1(t * 2.3, 4) + 0.04 * U.noise1(t * 9, 7); }

  function background(ctx, t, warm) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#07060f'); g.addColorStop(0.5, '#120d22'); g.addColorStop(1, '#0a0812');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // the lamp, up and to the left, breathing
    const L = lamp(t) * (0.8 + 0.35 * warm);
    const r = ctx.createRadialGradient(170, 560, 0, 170, 560, 1250);
    r.addColorStop(0, `rgba(255,178,92,${0.42 * L})`); r.addColorStop(0.35, `rgba(196,104,52,${0.16 * L})`); r.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = r; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  // dust in the lamp light: each mote drifts on its own slow path
  function dust(ctx, t, n, strength, rise = 0) {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const x0 = G.rnd(i, 1) * W, y0 = G.rnd(i, 2) * H, sp = 6 + 14 * G.rnd(i, 3);
      const x = (x0 + 40 * U.noise1(t * 0.15 + i, 11) + W) % W;
      const y = (((y0 - t * sp - rise * (t - ev.cut) * 60 * G.rnd(i, 5)) % H) + H) % H;
      const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + G.rnd(i, 4)) + i);
      const near = Math.exp(-((x - 260) ** 2 + (y - 700) ** 2) / (2 * 520 ** 2)); // brightest near the lamp
      const a = strength * tw * (0.25 + 0.75 * near);
      const rr = 1.2 + 2.2 * G.rnd(i, 6);
      const gg = ctx.createRadialGradient(x, y, 0, x, y, rr * 3);
      gg.addColorStop(0, `rgba(255,214,150,${a})`); gg.addColorStop(1, 'rgba(255,214,150,0)');
      ctx.fillStyle = gg; ctx.fillRect(x - rr * 3, y - rr * 3, rr * 6, rr * 6);
    }
    ctx.restore();
  }

  function glow(ctx, x, y, r, color, a) {
    if (a <= 0.001) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0));
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.restore();
  }

  // ---------- the loom ----------
  function rugBox(spec) {
    const w = spec.w * spec.knot, h = spec.h * spec.knot;
    return { x: spec.cx - w / 2, y: spec.bottom - h, w, h };
  }

  function loom(ctx, spec, t, warpFrom, warpTo, alpha, cutAt = Infinity) {
    if (alpha <= 0) return;
    const b = rugBox(spec), k = spec.knot;
    const top = b.y - k * 3.2, bot = spec.bottom + k * 1.6;
    ctx.save(); ctx.globalAlpha *= alpha; const A0 = ctx.globalAlpha;
    // warp threads: one per knot column (two for the big rug), appearing from the middle outward
    const n = spec.w * (spec.knot > 20 ? 1 : 2), cut = clamp((t - cutAt) / 0.35);
    for (let i = 0; i < n; i++) {
      const x = b.x + (i + 0.5) * (b.w / n);
      const d = Math.abs(i - (n - 1) / 2) / (n / 2);
      const a = clamp((t - lerp(warpFrom, warpTo - 0.35, d)) / 0.35);
      if (a <= 0) continue;
      const sway = 0.6 * Math.sin(t * 1.7 + i * 0.7);
      ctx.strokeStyle = `rgba(239,226,198,${0.34 * a})`; ctx.lineWidth = spec.knot > 20 ? 2 : 1.4;
      ctx.beginPath();
      if (cut > 0) { // cut free: the top threads fall slack and fade
        const yCut = b.y - k * 0.5;
        ctx.globalAlpha = A0 * (1 - cut);
        ctx.moveTo(x + sway, top); ctx.quadraticCurveTo(x + sway + 12 * cut * (d - 0.5), lerp(top, yCut, 0.5) + 40 * cut, x, yCut - 60 * cut);
        ctx.stroke(); ctx.globalAlpha = A0; continue;
      }
      ctx.moveTo(x + sway, top); ctx.lineTo(x, bot); ctx.stroke();
    }
    // the beams: dark walnut, lit from the lamp side
    const beam = (y, hh) => {
      const g = ctx.createLinearGradient(0, y, 0, y + hh);
      g.addColorStop(0, '#5b3a24'); g.addColorStop(0.5, '#3a2416'); g.addColorStop(1, '#1d120b');
      ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(b.x - k * 1.6, y, b.w + k * 3.2, hh, hh / 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,120,0.18)'; ctx.fillRect(b.x - k * 1.2, y + 2, b.w + k * 2.4, 2);
    };
    const bh = Math.max(16, k * 1.1);
    ctx.globalAlpha = A0 * (1 - cut);
    beam(top - bh, bh);
    ctx.globalAlpha = A0 * (1 - clamp((t - cutAt - 0.6) / 0.8));
    beam(bot, bh);
    ctx.restore();
  }

  // Draw the woven rows. `shown(r)` gives 0..1 for how much of row r is woven (a row slides in from the shuttle side).
  function rug(ctx, spec, rowsC, shown, alpha, gapRow = -1, gapGlow = 0) {
    if (alpha <= 0) return;
    const b = rugBox(spec), k = spec.knot;
    ctx.save(); ctx.globalAlpha *= alpha;
    for (let r = 0; r < spec.h; r++) {
      const y = spec.bottom - (r + 1) * k;
      if (r === gapRow) {
        if (gapGlow > 0) { // the missed day: bare warp threads with a gold light in them
          ctx.save(); ctx.globalCompositeOperation = 'lighter';
          const g = ctx.createLinearGradient(0, y, 0, y + k);
          g.addColorStop(0, `rgba(240,199,106,0)`); g.addColorStop(0.5, `rgba(240,199,106,${0.8 * gapGlow})`); g.addColorStop(1, `rgba(240,199,106,0)`);
          ctx.fillStyle = g; ctx.fillRect(b.x, y, b.w, k);
          for (let i = 0; i < spec.w; i++) {
            ctx.fillStyle = `rgba(255,236,190,${0.9 * gapGlow})`;
            ctx.fillRect(b.x + (i + 0.5) * k - 1.5, y + 2, 3, k - 4);
          }
          ctx.restore();
        }
        continue;
      }
      const s = shown(r);
      if (s <= 0) continue;
      const w = b.w * s;
      ctx.drawImage(rowsC[r], 0, 0, w, k, b.x, y, w, k);
    }
    ctx.restore();
  }

  // the shuttle: a line of gold light running along the row being woven
  function shuttle(ctx, spec, row, u, a) {
    if (a <= 0) return;
    const b = rugBox(spec), k = spec.knot, y = spec.bottom - (row + 0.5) * k;
    const x = b.x + b.w * u;
    glow(ctx, x, y, k * 4, 'rgba(255,214,140,A)', 0.55 * a);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(b.x, 0, x, 0);
    g.addColorStop(0, 'rgba(240,199,106,0)'); g.addColorStop(1, `rgba(255,224,160,${0.8 * a})`);
    ctx.fillStyle = g; ctx.fillRect(b.x, y - 1.5, x - b.x, 3);
    ctx.restore();
  }

  // ---------- words ----------
  const FAM_BODY = FA ? '500 54px Vazirmatn' : 'italic 500 66px "Cormorant Garamond"';
  function wrap(ctx, text, maxW) {
    const out = []; let line = '';
    for (const w of text.split(' ')) {
      const tryL = line ? line + ' ' + w : w;
      if (ctx.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL;
    }
    if (line) out.push(line);
    return out;
  }
  function words(ctx, text, x, y, a, opts = {}) {
    if (a <= 0.001) return;
    ctx.save();
    ctx.font = opts.font || FAM_BODY;
    ctx.direction = opts.dir || (FA ? 'rtl' : 'ltr');
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    const lh = opts.lh || (FA ? 92 : 80);
    const lines = wrap(ctx, text, opts.maxW || S.SAFE.w - 60);
    ctx.globalAlpha = a;
    ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = 18;
    ctx.fillStyle = opts.color || CREAM;
    lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
    ctx.restore();
  }
  const fadeWin = (t, t0, t1, fi = 0.6, fo = 0.45) => Math.min(ease.outCubic(clamp((t - t0) / fi)), clamp((t1 - t) / fo));

  // ---------- the scenes ----------
  // the year: rows woven faster and faster, then easing into the last one
  const yearRows = (t) => BIG.h * ease.inOutCubic(clamp((t - ev.yearFrom) / (ev.yearTo - ev.yearFrom)));

  function bigScene(ctx, t) {
    const out = clamp((t - ev.dissolve[0]) / (ev.dissolve[1] - ev.dissolve[0]));
    if (out >= 1) return;
    const lift = ease.inOutCubic(clamp((t - ev.cut) / 2.2));
    const b = rugBox(BIG);
    ctx.save();
    // after the cut the rug rises a little and comes toward us
    const cx = BIG.cx, cy = b.y + b.h / 2, sc = 1 + 0.07 * lift + 0.08 * ease.inCubic(out);
    ctx.translate(cx, cy - 40 * lift); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    if (t >= ev.cut) glow(ctx, cx, cy, 900, 'rgba(240,170,90,A)', 0.42 * lift * (1 - out));
    loom(ctx, BIG, t, ev.warpIn[0], ev.warpIn[1], 1 - out, ev.cut);
    const n = yearRows(t);
    rug(ctx, BIG, bigRows, (r) => clamp(n - r), 1 - out);
    if (t < ev.yearTo + 0.1) shuttle(ctx, BIG, Math.min(BIG.h - 1, Math.floor(n)), n % 1, clamp((t - ev.yearFrom) / 0.4) * clamp((ev.yearTo + 0.1 - t) / 0.3));
    // the cut: a thin line of light across the top of the rug, then the fringe
    if (t >= ev.cut) {
      const f = Math.exp(-(t - ev.cut) * 3.5);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,230,180,${0.9 * f})`; ctx.fillRect(b.x - 30, b.y - 3, b.w + 60, 6);
      ctx.restore();
      ctx.save(); ctx.globalAlpha = (1 - out) * clamp((t - ev.cut) / 0.5); ctx.strokeStyle = 'rgba(239,226,198,0.75)'; ctx.lineWidth = 2;
      for (let i = 0; i < BIG.w * 2; i++) {
        const x = b.x + (i + 0.5) * (b.w / (BIG.w * 2)), len = 14 + 6 * G.rnd(i, 9);
        ctx.beginPath(); ctx.moveTo(x, b.y); ctx.lineTo(x + 2 * Math.sin(t * 2 + i), b.y - len); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, BIG.bottom); ctx.lineTo(x + 2 * Math.sin(t * 2 + i + 1), BIG.bottom + len); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
    // the days go by
    if (t > ev.yearFrom + 0.2 && t < ev.cut + 0.6) {
      const day = Math.max(1, Math.round(365 * clamp((t - ev.yearFrom) / (ev.yearTo - ev.yearFrom))));
      const a = clamp((t - ev.yearFrom - 0.2) / 0.5) * clamp((ev.cut + 0.6 - t) / 0.5);
      words(ctx, S.words.day(day), BIG.cx, b.y - 92, 0.75 * a, { font: FA ? '300 40px Vazirmatn' : 'italic 500 46px "Cormorant Garamond"', color: GOLD });
    }
  }

  // the small rug: rows land on the beat; the gap glows; then it's finished
  function rowShown(r, t) {
    const R = rows[r];
    if (!R) return t >= ev.logo ? clamp((t - ev.logo) / 0.25) : 0;
    return ease.outCubic(clamp((t - R.t) / 0.22));
  }
  function smallScene(ctx, t) {
    const inn = clamp((t - (ev.dissolve[0] + 0.3)) / 0.9);
    if (inn <= 0) return;
    const b = rugBox(SMALL);
    const done = clamp((t - ev.logo) / 1.2);
    ctx.save();
    // at the end the rug settles lower and smaller, under the name
    const cx = SMALL.cx, cy = b.y + b.h / 2, sc = 1 - 0.16 * ease.inOutCubic(done);
    ctx.translate(cx, cy + 150 * ease.inOutCubic(done)); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    if (done > 0) glow(ctx, cx, cy, 700, 'rgba(240,170,90,A)', 0.35 * done);
    loom(ctx, SMALL, t, ev.dissolve[0] + 0.3, ev.dissolve[1] + 0.3, inn * (1 - done));
    const gapT = rows[GAP_ROW].t;
    const gg = t < gapT ? 0 : clamp((t - gapT) / 0.4) * (0.55 + 0.45 * Math.sin((t - gapT) * 3.2) ** 2) * (t > ev.back ? 0.75 : 1);
    rug(ctx, SMALL, smallRows, (r) => rowShown(r, t), inn, GAP_ROW, gg);
    // each new row: a soft glint where it lands; the row after the gap gets a bigger one
    for (const R of rows) {
      if (R.gap || t < R.t || t > R.t + 0.9) continue;
      const a = Math.exp(-(t - R.t) * (R.row === GAP_ROW + 1 ? 2.2 : 5));
      const y = SMALL.bottom - (R.row + 0.5) * SMALL.knot;
      glow(ctx, b.x + b.w * ease.outCubic(clamp((t - R.t) / 0.22)), y, SMALL.knot * (R.row === GAP_ROW + 1 ? 9 : 3), 'rgba(255,220,150,A)', (R.row === GAP_ROW + 1 ? 0.95 : 0.5) * a);
    }
    ctx.restore();
  }

  // the memory of the big rug, far behind the small one
  function memory(ctx, t) {
    const a = clamp((t - ev.dissolve[0]) / 1.0) * (1 - 0.6 * clamp((t - ev.logo) / 1));
    if (a <= 0) return;
    const b = rugBox(BIG);
    ctx.save(); ctx.globalAlpha = 0.13 * a; ctx.filter = 'blur(6px)';
    const cx = BIG.cx, cy = b.y + b.h / 2, sc = 1.42 + 0.05 * (t - ev.dissolve[0]) / 10;
    ctx.translate(cx, cy - 40); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
    rug(ctx, BIG, bigRows, () => 1, 1);
    ctx.restore();
  }

  function endCard(ctx, t) {
    const u = t - ev.logo;
    if (u < 0) return;
    const a = ease.outCubic(clamp(u / 0.5));
    const y = S.SAFE.y + 300;
    glow(ctx, TEXT_X, y - 70, 420, 'rgba(255,196,110,A)', 0.5 * a + 0.5 * Math.exp(-u * 5));
    ctx.save();
    ctx.font = '300px Lalezar'; ctx.direction = 'rtl'; ctx.textAlign = 'center';
    ctx.globalAlpha = a;
    const sc = 1.25 - 0.25 * ease.outCubic(clamp(u / 0.6));
    ctx.translate(TEXT_X, y); ctx.scale(sc, sc);
    ctx.shadowColor = 'rgba(255,190,100,0.7)'; ctx.shadowBlur = 40;
    const g = ctx.createLinearGradient(0, -180, 0, 20);
    g.addColorStop(0, '#ffe7b0'); g.addColorStop(1, '#e3a83b');
    ctx.fillStyle = g; ctx.fillText(S.words.name, 0, 0);
    ctx.restore();
    words(ctx, S.words.handle, TEXT_X, y + 120, ease.outCubic(clamp((u - 0.5) / 0.6)), { font: '600 50px "Cormorant Garamond"', color: CREAM, dir: 'ltr' });
    // the flash on the hit
    const f = 0.55 * Math.exp(-u * 9);
    if (f > 0.01) { ctx.fillStyle = `rgba(255,236,200,${f})`; ctx.fillRect(0, 0, W, H); }
  }

  Studio.film({
    async init() {
      await Promise.all([
        Studio.loadFont('Lalezar', 'assets/fonts/Lalezar.woff2', '400'),
        Studio.loadFont('Vazirmatn', 'assets/fonts/vazirmatn-arabic-300-normal.woff2', '300'),
        Studio.loadFont('Vazirmatn', 'assets/fonts/vazirmatn-arabic-500-normal.woff2', '500'),
        Studio.loadFont('Cormorant Garamond', 'assets/fonts/cormorant-garamond-latin-600-normal.woff2', '600'),
        (async () => { const f = new FontFace('Cormorant Garamond', 'url(assets/fonts/cormorant-garamond-latin-500-italic.woff2)', { weight: '500', style: 'italic' }); document.fonts.add(f); await f.load(); })(),
      ]);
      bigRows = bakeRug(BIG);
      smallRows = bakeRug(SMALL);
    },
    draw(ctx, t) {
      const warm = clamp((t - ev.cut) / 1.5) * (1 - clamp((t - ev.dissolve[0]) / 1.5)) + clamp((t - ev.logo) / 1);
      background(ctx, t, warm);
      memory(ctx, t);
      dust(ctx, t, 70, 0.55, t > ev.cut ? 1 : 0);
      bigScene(ctx, t);
      smallScene(ctx, t);
      // the words at the top
      for (const c of S.captions) {
        const a = fadeWin(t, c.t, c.end);
        words(ctx, c.text, TEXT_X, S.SAFE.y + 110 + 14 * (1 - clamp((t - c.t) / 0.8)), a);
      }
      S.steps.forEach((s, i) => {
        const a = fadeWin(t, s.t, ev.logo - 0.25, 0.5, 0.4);
        words(ctx, s.text, TEXT_X, S.SAFE.y + 90 + i * (FA ? 105 : 95), a, { color: i === 2 ? GOLD : CREAM });
      });
      endCard(ctx, t);
      // a first breath of black: the lamp is being lit
      if (t < 0.6) { ctx.fillStyle = `rgba(5,5,8,${1 - t / 0.6})`; ctx.fillRect(0, 0, W, H); }
    },
    post: { paper: 0, vignette: 0.5, grain: 0.04, bloom: 0.35 },
    fadeOut: 0.9,
  });
})();
