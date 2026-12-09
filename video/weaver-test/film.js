// Weaver test: the ink drawings made with ChatGPT, given depth and life.
// Each drawing's paper is made white and drawn with "multiply" over one shared paper, so layers stack like prints.
// Shots: hills in depth with a rising sun -> the weaver at her loom (her hair moves) -> her hands -> the rug.
(function () {
  const U = globalThis.U, G = globalThis.G, Studio = globalThis.Studio;
  const { clamp, lerp } = U;
  const W = G.W, H = G.H;
  const PAPER = '#ece7f1';
  const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const img = {};

  // divide each pixel by the drawing's own paper colour, so its paper becomes white and only ink remains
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
  // fade a layer's top and bottom into white paper (so a cropped band has no hard edge)
  function softEdges(c, f) {
    const x = c.getContext('2d');
    for (const [y0, y1] of [[0, f], [c.height, c.height - f]]) {
      const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), c.width, f);
    }
    return c;
  }
  // draw a layer so that its point (ax, ay) lands on screen point (x, y) at scale s
  function put(ctx, c, ax, ay, x, y, s, alpha = 1) {
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = alpha;
    ctx.drawImage(c, x - ax * s, y - ay * s, c.width * s, c.height * s);
    ctx.restore();
  }
  // the same, but in horizontal strips that sway: used for her hair
  function putSway(ctx, c, ax, ay, x, y, s, t, region, alpha = 1) {
    const [rx0, ry0, rx1, ry1] = region;
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = alpha;
    // everything outside the hair region, drawn still
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H);
    ctx.rect(x + (rx1 - ax) * s, y + (ry0 - ay) * s, (rx0 - rx1) * s, (ry1 - ry0) * s); // reversed: a hole
    ctx.clip('evenodd'); ctx.drawImage(c, x - ax * s, y - ay * s, c.width * s, c.height * s); ctx.restore();
    const STRIP = 4;
    for (let sy = ry0; sy < ry1; sy += STRIP) {
      const u = (sy - ry0) / (ry1 - ry0);
      const dx = u * u * (4 * Math.sin(t * 1.6 - u * 3) + 2 * Math.sin(t * 2.7 + u * 5));
      ctx.drawImage(c, rx0, sy, rx1 - rx0, STRIP, x + (rx0 - ax + dx) * s, y + (sy - ay) * s, (rx1 - rx0) * s, STRIP * s + 0.6);
    }
    ctx.restore();
  }

  const SHOTS = { land: [0, 5], weaver: [4.2, 9.6], hands: [8.8, 12.2], rug: [11.4, 14] };
  const vis = (name, t) => { const [a, b] = SHOTS[name]; return clamp((t - a) / 0.8) * (1 - clamp((t - (b - 0.8)) / 0.8)); };

  Studio.film({
    async init() {
      const L = (n) => Studio.loadImage(`assets/${n}.webp`);
      const [hills, row, layers, weaver, close, rug] = await Promise.all(['hills', 'treerow', 'layers', 'weaver', 'weaver-close', 'rug-cut'].map(L));
      img.sky = softEdges(inkOnly(layers, [156, 20, 1363, 226]), 70); // the sky band, its box edges faded away
      img.hills = inkOnly(hills);
      img.row = inkOnly(row);
      img.weaver = inkOnly(weaver);
      img.close = inkOnly(close);
      img.rug = inkOnly(rug);
    },
    draw(ctx, t) {
      const fr = Math.floor(t * 12), tq = fr / 12;           // on twos, like hand-shot animation
      ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);

      // 1. hills: sky drifts up, far hills slow, tree row near and faster
      let a = vis('land', tq);
      if (a > 0) {
        const u = sm(tq / 5);
        put(ctx, img.sky, 683, 226, W / 2 - 60 * u, 900 - 120 * u, 1.55, a);
        put(ctx, img.hills, 768, 1024, W / 2 + 120 - 160 * u, 1500, 1.55, a);
        put(ctx, img.row, 1000, 667, W / 2 + 300 - 520 * u, 1990 + 40 * (1 - u), 1.25, a);
      }
      // 2. the weaver: a slow push in toward her hands; her hair moves a little
      a = vis('weaver', tq);
      if (a > 0) {
        const u = sm((tq - SHOTS.weaver[0]) / 5.4);
        const s = lerp(0.95, 1.55, u), ax = lerp(640, 640, u), ay = lerp(620, 470, u);
        const breathe = 1 + 0.004 * Math.sin(tq * 1.7);
        putSway(ctx, img.weaver, ax, ay, W / 2, H / 2, s * breathe, tq, [255, 330, 560, 880], a);
      }
      // 3. her hands, close: the camera follows the knot
      a = vis('hands', tq);
      if (a > 0) {
        const u = sm((tq - SHOTS.hands[0]) / 3.4);
        put(ctx, img.close, lerp(700, 790, u), lerp(560, 480, u), W / 2, H / 2, lerp(1.5, 1.85, u), a);
      }
      // 4. the rug, cut from the loom: the camera pulls back
      a = vis('rug', tq);
      if (a > 0) {
        const u = sm((tq - SHOTS.rug[0]) / 2.6);
        put(ctx, img.rug, 627, 600, W / 2, H / 2 - 40, lerp(1.6, 1.05, u), a);
      }

      // at the end, back to plain paper
      const end = clamp((tq - 13.2) / 0.8);
      if (end > 0) { ctx.fillStyle = PAPER; ctx.globalAlpha = end; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
      // old film: a slight flicker, dust, a scratch now and then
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
