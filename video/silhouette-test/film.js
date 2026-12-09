// Silhouette test: a style that code can animate fully.
// Characters are solid ink silhouettes with joints (like shadow-play and paper-cut films), so they can really move:
// arms reach and tie knots, the head nods, hair flows, a cat walks. Backgrounds are her hatched ink drawings.
// Everything is one blue ink on lavender paper.
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp } = U;
  const W = G.W, H = G.H;
  const PAPER = '#ece7f1', INK = 'rgb(44,50,126)';
  const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const img = {};

  function inkOnly(im) {
    const c = G.makeCanvas(im.width, im.height), x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, hist = [[], [], []];
    for (let i = 0; i < p.length; i += 4 * 97) for (let k = 0; k < 3; k++) hist[k].push(p[i + k]);
    const paper = hist.map((h) => h.sort((a, b) => a - b)[Math.floor(h.length * 0.9)]);
    for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) p[i + k] = Math.min(255, (p[i + k] * 255) / paper[k]);
    x.putImageData(d, 0, 0);
    return c;
  }
  function put(ctx, c, x, y, s, a) {
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = a;
    ctx.drawImage(c, x, y, c.width * s, c.height * s); ctx.restore();
  }
  const path = (ctx, pts) => { ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.closePath(); };

  // ---------- the loom and the rug ----------
  const LOOM = { x0: 690, x1: 1000, top: 640, bot: 1420 };
  const KN = 12;                                    // knot size on screen
  const COLS = Math.floor((LOOM.x1 - LOOM.x0 - 24) / KN), ROWS = 46;
  // the rug's design: ink or paper for each knot (stepped diamond, sprigs, dotted border)
  function rugInk(c, r) {
    const cx = (COLS - 1) / 2, cy = (ROWS - 1) / 2;
    if (c < 2 || c >= COLS - 2 || r < 2 || r >= ROWS - 2) return true;                 // outer band
    if (c === 3 || c === COLS - 4 || r === 3 || r === ROWS - 4) return (c + r) % 2 === 0; // dotted border
    const d = Math.abs(c - cx) + Math.abs(r - cy) * 0.75;
    const step = Math.floor(Math.abs(c - cx) / 2) * 2 + Math.floor(Math.abs(r - cy) / 2) * 1.5;
    if (step < 5) return true;
    if (step < 7) return false;
    if (step < 9) return true;
    if (d < 12) return false;
    // sprigs in the corners
    const sx = Math.min(c, COLS - 1 - c), sy = Math.min(r, ROWS - 1 - r);
    if (sx === 7 && sy > 6 && sy < 12) return true;
    if (sy > 7 && sy < 11 && Math.abs(sx - 7) === sy - 7) return true;
    return true;
  }
  function loom(ctx, rows, t) {
    const { x0, x1, top, bot } = LOOM;
    ctx.save(); ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineCap = 'round';
    // warp threads above the weaving
    const wovenTop = bot - 30 - rows * KN;
    ctx.lineWidth = 1.1;
    for (let x = x0 + 18; x <= x1 - 18; x += 6) { ctx.beginPath(); ctx.moveTo(x, top + 26); ctx.lineTo(x + 0.3 * Math.sin(t + x), wovenTop); ctx.stroke(); }
    // the woven rug, knot by knot
    const rx = x0 + 12 + ((x1 - x0 - 24) - COLS * KN) / 2;
    for (let r = 0; r < rows; r++) for (let c = 0; c < COLS; c++) {
      const y = bot - 30 - (r + 1) * KN, x = rx + c * KN;
      if (rugInk(c, ROWS - 1 - r)) { ctx.fillRect(x, y, KN - 1.5, KN - 1.5); }
      else { ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 2, y + KN / 2); ctx.lineTo(x + KN - 4, y + KN / 2); ctx.stroke(); }
    }
    // beams and posts, hatched like the drawings
    const beam = (y) => { ctx.lineWidth = 3; ctx.strokeRect(x0 - 40, y, x1 - x0 + 80, 26); ctx.lineWidth = 1; for (let x = x0 - 36; x < x1 + 40; x += 9) { ctx.beginPath(); ctx.moveTo(x, y + 5); ctx.lineTo(x + 5, y + 21); ctx.stroke(); } };
    const post = (x) => { ctx.lineWidth = 3; ctx.strokeRect(x, top - 40, 28, bot - top + 120); ctx.lineWidth = 1; for (let y = top - 30; y < bot + 76; y += 10) { ctx.beginPath(); ctx.moveTo(x + 5, y); ctx.lineTo(x + 23, y + 3); ctx.stroke(); } };
    post(x0 - 40); post(x1 + 12); beam(top); beam(bot - 4);
    // two balls of wool on top
    for (const bx of [x1 - 90, x1 - 40]) { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, top - 26, 26, 0, Math.PI * 2); ctx.stroke(); for (let k = -2; k <= 2; k++) { ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(bx, top - 26, 24, 9 + k * 3, 0.6 + k * 0.3, 0, Math.PI * 2); ctx.stroke(); } }
    ctx.restore();
    return wovenTop;
  }

  // ---------- the weaver, a jointed silhouette ----------
  // two-bone reach: shoulder -> elbow -> hand toward a target
  function ik(sx, sy, tx, ty, a, b, bend) {
    let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy); const dd = clamp(d, 1, a + b - 1);
    const base = Math.atan2(dy, dx), cosA = (a * a + dd * dd - b * b) / (2 * a * dd), A = Math.acos(clamp(cosA, -1, 1));
    const ex = sx + Math.cos(base + bend * A) * a, ey = sy + Math.sin(base + bend * A) * a;
    const hx = ex + Math.cos(Math.atan2(ty - ey, tx - ex)) * b, hy = ey + Math.sin(Math.atan2(ty - ey, tx - ex)) * b;
    return [ex, ey, hx, hy];
  }
  function limb(ctx, x0, y0, x1, y1, w0, w1) {
    const a = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(a), ny = Math.cos(a);
    path(ctx, [[x0 + nx * w0, y0 + ny * w0], [x1 + nx * w1, y1 + ny * w1], [x1 - nx * w1, y1 - ny * w1], [x0 - nx * w0, y0 - ny * w0]]); ctx.fill();
    ctx.beginPath(); ctx.arc(x1, y1, w1, 0, Math.PI * 2); ctx.fill();
  }
  function hand(ctx, x, y, ang, pinch) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
    ctx.beginPath(); ctx.ellipse(10, 0, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(18, -4); ctx.lineTo(32 - pinch * 6, -8 + pinch * 5); ctx.stroke();   // fingers
    ctx.beginPath(); ctx.moveTo(16, 5); ctx.lineTo(28 - pinch * 4, 3 - pinch * 3); ctx.stroke();     // thumb
    ctx.restore();
  }
  function weaver(ctx, t, knotY) {
    ctx.save(); ctx.fillStyle = INK; ctx.strokeStyle = INK;
    const breath = Math.sin(t * 1.6) * 2;
    const nod = 0.05 * Math.sin(t * 0.9) + 0.03 * Math.sin(t * 2.3);
    const hip = [420, 1300], sh = [492, 1070 + breath], neck = [508, 1020 + breath];
    // the work: hands go to the knot row, tie, pull, move along
    const cyc = (t * 0.85) % 1, along = (Math.floor(t * 0.85) * 23) % 70;
    const pull = cyc < 0.55 ? 0 : sm((cyc - 0.55) / 0.15) * (1 - sm((cyc - 0.8) / 0.2));
    const tie = Math.sin(cyc * Math.PI * 6) * (cyc < 0.55 ? 1 : 0);
    const tgtFar = [722 + along + 6 * tie, knotY - 10 - 4 * tie - 26 * pull];
    const tgtNear = [748 + along - 5 * tie + 10 * pull, knotY - 4 + 3 * tie - 20 * pull];

    // far arm (behind the body)
    let [ex, ey, hx, hy] = ik(sh[0] + 14, sh[1] - 4, tgtFar[0], tgtFar[1], 150, 140, -1);
    limb(ctx, sh[0] + 14, sh[1] - 4, ex, ey, 17, 12); limb(ctx, ex, ey, hx, hy, 12, 8); hand(ctx, hx, hy, Math.atan2(hy - ey, hx - ex), Math.abs(tie));

    // body: a long dress, legs crossed on the bench
    const body = [[neck[0] - 18, neck[1] + 10], [sh[0] + 26, sh[1]], [sh[0] + 40, sh[1] + 120], [hip[0] + 60, hip[1] - 40], [hip[0] + 190, hip[1] - 30], [hip[0] + 210, hip[1] + 8], [hip[0] - 150, hip[1] + 8], [hip[0] - 140, hip[1] - 40], [hip[0] - 40, hip[1] - 70], [sh[0] - 46, sh[1] + 40]];
    ctx.beginPath(); ctx.moveTo(...body[0]); for (let i = 1; i < body.length; i++) { const p = body[i], q = body[(i + 1) % body.length]; ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); } ctx.closePath(); ctx.fill();
    // little paper sprigs on the dress, like her drawings
    ctx.save(); ctx.clip(); ctx.strokeStyle = PAPER; ctx.lineWidth = 1.6;
    for (let y = 1060; y < 1310; y += 30) for (let x = 260; x < 640; x += 30) { const ox = x + ((y / 30) % 2) * 15; ctx.beginPath(); ctx.moveTo(ox, y + 8); ctx.lineTo(ox, y - 4); ctx.moveTo(ox, y); ctx.lineTo(ox - 4, y - 5); ctx.moveTo(ox, y); ctx.lineTo(ox + 4, y - 5); ctx.stroke(); }
    ctx.restore();

    // head in profile: forehead, nose, lips, chin; a slow nod
    ctx.save(); ctx.translate(neck[0], neck[1]); ctx.rotate(nod);
    path(ctx, [[-14, 20], [14, 20], [12, -24], [-6, -30]]); ctx.fill();
    const head = [[-38, -80], [-10, -112], [24, -106], [40, -86], [44, -70], [56, -56], [46, -50], [48, -42], [43, -36], [46, -28], [36, -18], [26, -14], [8, -14], [-20, -24], [-42, -50]];
    ctx.beginPath(); ctx.moveTo(...head[0]); for (let i = 1; i < head.length; i++) ctx.lineTo(...head[i]); ctx.closePath(); ctx.fill();
    // hair over the crown, and a long eye in paper
    ctx.beginPath(); ctx.moveTo(30, -100);
    ctx.quadraticCurveTo(0, -128, -40, -106); ctx.quadraticCurveTo(-66, -82, -62, -44);
    for (let i = 0; i <= 60; i++) { const u = i / 60; ctx.lineTo(-64 - 46 * u + 16 * Math.sin(u * 10 - t * 1.6) * (0.3 + u) + 7 * Math.sin(u * 40), -44 + 300 * u); }
    for (let i = 24; i >= 0; i--) { const u = i / 24; ctx.lineTo(-18 - 34 * u + 12 * Math.sin(u * 9 - t * 1.6 + 1.2) * u, -40 + 280 * u); }
    ctx.quadraticCurveTo(-10, -70, 12, -86); ctx.quadraticCurveTo(22, -92, 30, -100); ctx.fill();
    // a few paper strands in the hair
    ctx.strokeStyle = PAPER; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.6;
    for (let k = 0; k < 4; k++) { ctx.beginPath(); for (let i = 0; i <= 20; i++) { const u = i / 20; const xx = -36 - 10 * k - 30 * u + 12 * Math.sin(u * 10 - t * 1.6 + k) * u, yy = -60 + 280 * u; i ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); } ctx.stroke(); }
    ctx.globalAlpha = 1;
    const blink = (t % 3.7) < 0.14;
    ctx.fillStyle = PAPER;
    if (!blink) { ctx.beginPath(); ctx.moveTo(18, -72); ctx.quadraticCurveTo(28, -78, 36, -71); ctx.quadraticCurveTo(28, -67, 18, -72); ctx.fill(); }
    else { ctx.strokeStyle = PAPER; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(18, -71); ctx.quadraticCurveTo(28, -66, 36, -70); ctx.stroke(); }
    ctx.restore();

    // near arm, in front
    [ex, ey, hx, hy] = ik(sh[0] + 4, sh[1] + 4, tgtNear[0], tgtNear[1], 150, 140, -1);
    ctx.fillStyle = INK; limb(ctx, sh[0] + 4, sh[1] + 4, ex, ey, 19, 13); limb(ctx, ex, ey, hx, hy, 13, 9); hand(ctx, hx, hy, Math.atan2(hy - ey, hx - ex), Math.abs(tie));
    // the wool thread in her hand
    ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(hx + 20, hy); ctx.quadraticCurveTo(hx + 10, hy + 60, hx - 6 + 8 * Math.sin(t * 2), hy + 110); ctx.stroke();
    ctx.restore();
  }
  function bench(ctx) {
    ctx.save(); ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 3;
    ctx.strokeRect(250, 1308, 400, 26);
    for (let x = 260; x < 645; x += 46) ctx.fillRect(x, 1310, 20, 22);                 // striped kilim
    for (const x of [275, 605]) { ctx.strokeRect(x, 1334, 24, 166); ctx.lineWidth = 1; for (let y = 1340; y < 1496; y += 9) { ctx.beginPath(); ctx.moveTo(x + 4, y); ctx.lineTo(x + 20, y + 3); ctx.stroke(); } ctx.lineWidth = 3; }
    ctx.restore();
  }
  // the cat: walks in, stops, sits, tail moving
  function cat(ctx, t) {
    const walkU = clamp((t - 1.0) / 3.2), x = lerp(-160, 150, 1 - (1 - walkU) ** 2), sit = 0;
    const walk = t * 6, still = Math.max(sm((t - 3.6) / 0.6), 0);
    ctx.save(); ctx.translate(x, 1500); ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = 'round';
    const bob = (1 - still) * 3 * Math.sin(walk * 2);
    const sw = Math.sin(t * 2.1) * (8 + 12 * still);
    // body tilts up as it sits
    ctx.save(); ctx.translate(-50, -50); ctx.rotate(-0.55 * sit); ctx.translate(50, 50);
    ctx.lineWidth = 11; ctx.beginPath(); ctx.moveTo(-60, -55 + bob); ctx.bezierCurveTo(-110, -45 + 40 * sit, -120 + sw, -100 + 60 * sit, -90 + sw, -135 + 70 * sit); ctx.stroke();
    const leg = (hx, ph, back) => { const a = (1 - still) * 0.5 * Math.sin(walk + ph); ctx.save(); ctx.translate(hx, -38 + bob); ctx.rotate(a + (back ? 0.9 * sit : -0.5 * sit)); path(ctx, [[-8, 0], [8, 0], [5, 40], [-5, 40]]); ctx.fill(); ctx.beginPath(); ctx.ellipse(0, 41, 8, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.restore(); };
    leg(-48, 0, true); leg(-38, Math.PI, true);
    ctx.beginPath(); ctx.ellipse(-4, -56 + bob, 66, 25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    leg(38, Math.PI, false); leg(48, 0, false);
    // head
    ctx.save(); ctx.translate(66, -82 + bob - 40 * sit); ctx.rotate(-0.2 * sit + 0.1 * Math.sin(t * 0.8) * still);
    ctx.beginPath(); ctx.ellipse(0, 0, 24, 20, 0, 0, Math.PI * 2); ctx.fill();
    path(ctx, [[-16, -10], [-12, -40], [0, -16]]); ctx.fill(); path(ctx, [[4, -16], [14, -40], [19, -8]]); ctx.fill();
    ctx.beginPath(); ctx.ellipse(20, 6, 11, 9, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PAPER; if ((t % 4.1) > 0.15) { ctx.beginPath(); ctx.ellipse(9, -3, 5, 2.6, -0.2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    ctx.restore();
  }
  function leaves(ctx, t) {
    for (let i = 0; i < 5; i++) {
      const u = (t * (0.07 + 0.03 * G.rnd(i, 4)) + G.rnd(i, 5)) % 1;
      const x = -60 + (W + 120) * u, y = 300 + 600 * G.rnd(i, 6) + 50 * Math.sin(t * 1.3 + i * 2) + 200 * u, r = t * 1.8 + i;
      ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(1, 0.55 + 0.45 * Math.cos(r * 1.3)); ctx.fillStyle = INK;
      ctx.beginPath(); ctx.moveTo(-13, 0); ctx.quadraticCurveTo(0, -8, 13, 0); ctx.quadraticCurveTo(0, 8, -13, 0); ctx.fill();
      ctx.strokeStyle = PAPER; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(10, 0); ctx.stroke(); ctx.restore();
    }
  }

  Studio.film({
    async init() {
      const [hills, row] = await Promise.all(['hills', 'treerow'].map((n) => Studio.loadImage(`assets/${n}.webp`)));
      img.hills = inkOnly(hills); img.row = inkOnly(row);
    },
    draw(ctx, t) {
      const fr = Math.floor(t * 12), tq = fr / 12;           // on twos
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
      // her landscape far behind, light, drifting slowly
      put(ctx, img.hills, -300 - 30 * tq, 180, 1.1, 0.45);
      put(ctx, img.row, -500 - 50 * tq, 1050, 0.75, 0.35);
      // ground line
      ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 1500); ctx.lineTo(W, 1500); ctx.stroke();
      ctx.lineWidth = 1; for (let x = 0; x < W; x += 14) { ctx.beginPath(); ctx.moveTo(x, 1508 + 6 * G.rnd(x, 1)); ctx.lineTo(x + 9, 1508 + 6 * G.rnd(x, 1)); ctx.stroke(); }
      // the rug grows: a year of days in a few seconds
      const rows = 14 + Math.floor(tq * 2.4);
      const knotY = loom(ctx, rows, tq);
      bench(ctx);
      weaver(ctx, tq, knotY);
      cat(ctx, tq);
      leaves(ctx, tq);
      // old film
      const fl = 0.03 * U.noise1(fr * 0.9, 5);
      ctx.fillStyle = fl > 0 ? `rgba(255,252,255,${fl})` : `rgba(40,40,90,${-fl})`; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(40,46,110,0.45)';
      for (let i = 0; i < 12; i++) ctx.fillRect(G.rnd(fr, i, 1) * W, G.rnd(fr, i, 2) * H, 2 + 2 * G.rnd(fr, i, 3), 2);
    },
    post: { paper: 0, vignette: 0.25, grain: 0.05 },
    fadeOut: 0,
  });
})();
