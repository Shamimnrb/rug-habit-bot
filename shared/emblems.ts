// Small pixel pictures woven into the middle of a rug, one for each design: a rider, a book in bloom, a qanun…
// Each is drawn once from shapes and letter-art, then outlined in ink like a knotted motif.

export class Pic {
  px: (string | null)[];
  constructor(public w: number, public h: number) { this.px = Array(w * h).fill(null); }
  get(x: number, y: number): string | null {
    x = Math.floor(x); y = Math.floor(y);
    return x < 0 || y < 0 || x >= this.w || y >= this.h ? null : this.px[y * this.w + x];
  }
  set(x: number, y: number, c: string | null): this {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: string): this {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, c);
    return this;
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: string): this {
    for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c);
    }
    return this;
  }
  line(x0: number, y0: number, x1: number, y1: number, c: string): this {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.set(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
    return this;
  }
  at(x: number, y: number, flip = false): string | null { return this.get(flip ? this.w - 1 - Math.floor(x) : x, y); }
  /** Letter-art: each letter is a colour from map, '.' leaves the pixel alone. */
  art(x: number, y: number, rows: string[], map: Record<string, string>, flip = false): this {
    rows.forEach((row, j) => [...row].forEach((ch, i) => {
      if (ch !== '.' && map[ch]) this.set(flip ? x + row.length - 1 - i : x + i, y + j, map[ch]);
    }));
    return this;
  }
  /** Fill a polygon given as [x, y] corners (pixel centres inside it). */
  poly(pts: [number, number][], c: string): this {
    const ys = pts.map((q) => q[1]), xs = pts.map((q) => q[0]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) this.set(x, y, c);
    }
    return this;
  }
  /** A line two knots thick. */
  thick(x0: number, y0: number, x1: number, y1: number, c: string): this {
    return this.line(x0, y0, x1, y1, c).line(x0 + 1, y0, x1 + 1, y1, c);
  }
  /** Ink around every drawn pixel, as the dark outline knotted around a motif. */
  outline(c: string): this {
    const add: number[] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push(y * this.w + x);
    }
    for (const i of add) this.px[i] = c;
    return this;
  }
}

const K = {
  ink: '#2b1a17', ivory: '#efe2c6', cream: '#e6d5b0', red: '#a3302a', dred: '#7a201c', navy: '#253a74', gold: '#e3a83b',
  ochre: '#c98a2b', brown: '#7a4a2a', walnut: '#4a2f1e', green: '#5f7d3a', dgreen: '#3d5a2a', pink: '#d98a8a', rose: '#c4505a',
  teal: '#3fa69a', skin: '#e0b48a', grey: '#b9a98a', wood: '#b8742e',
};

const FLOWER5 = ['.p.p.', 'ppppp', '.pyp.', 'ppppp', '.p.p.'];
const BLOSSOM = ['..p..', '.ppp.', 'ppypp', '.ppp.', '..p..'];

/** A rider on a galloping horse, facing right. With a mallet and ball it is a polo player. */
export function rider(o: { horse?: string; mane?: string; coat?: string; hat?: string; polo?: boolean } = {}): Pic {
  const p = new Pic(36, 25);
  if (o.polo) { p.line(12, 6, 3, 1, K.brown).rect(1, 0, 3, 2, K.walnut); p.ellipse(33.5, 21.5, 1.2, 1.2, K.ivory); }
  p.art(1, 1, [
    '...............rr.................',
    '..............rrrr................',
    '...............ss.................',
    '..............bbbb.........hh.....',
    '.............bbbbbb.......hhww....',
    '............bb.bbbbs.....hhwwww...',
    '...........bb..bbbb.s...hhwwwkww..',
    '...............bbbb..shhhwwwwwwww.',
    '...............bbbb..hhhwwww.wwwww',
    '.........hh...yyyyyyhhwwww....rww.',
    '........hhh..yyyyyyyywwwww........',
    '.......hh..wwwwwwwwwwwwwwww.......',
    '......hh..wwwwwwwwwwwwwwwwww......',
    '......h...wwwwwwwwwwwwwwwwww......',
    '.....hh...wwwwwwwddwwwwwwwww......',
    '.....h....wwwwwwwddwwwwwwww.......',
    '..........wwww...dd...wwwww.......',
    '.........www..........ww.www......',
    '........ww...........ww....ww.....',
    '.......ww...........ww......ww....',
    '......kk...........kk........kk...',
  ], { r: o.hat ?? K.red, s: K.skin, b: o.coat ?? K.navy, y: K.gold, h: o.mane ?? K.walnut, w: o.horse ?? K.ivory, d: K.brown, k: K.ink });
  return p.outline(K.ink);
}

/** An open book with flowers spilling out of its pages. */
export function bookInBloom(): Pic {
  const p = new Pic(38, 28), spine = 18.5;
  // stems first, so the flowers sit on top of them
  const tips: [number, number, string][] = [[7, 6, K.rose], [18, 2, K.gold], [29, 5, K.navy], [11, 13, K.ivory], [26, 12, K.pink]];
  for (const [x, y] of tips) {
    p.line(spine, 19, x, y + 2, K.green);
    p.set((spine + x) / 2 + 1, (19 + y) / 2, K.dgreen).set((spine + x) / 2 - 1, (19 + y) / 2 + 1, K.dgreen);
  }
  for (const [x, y, c] of tips) p.art(x - 2, y - 2, FLOWER5, { p: c, y: c === K.gold ? K.red : K.gold });
  // petals drifting down beside the book
  for (const [x, y, c] of [[3, 14, K.rose], [34, 10, K.gold], [2, 9, K.gold], [35, 16, K.pink], [33, 2, K.rose]] as [number, number, string][]) p.set(x, y, c);
  // the book: two pages rising from the spine, lines of text, the red cover under them
  for (let x = 2; x <= 35; x++) {
    const d = Math.abs(x - spine) / 17;
    const top = Math.round(16 + 3 * (1 - d));
    const h = 8;
    for (let y = top; y < top + h; y++) p.set(x, y, K.ivory);
    if (Math.abs(x - spine) > 2 && Math.abs(x - spine) < 15) for (let k = 2; k < h - 1; k += 2) if ((x + k) % 7 !== 0) p.set(x, top + k, K.grey);
    p.set(x, top + h, K.cream);
    p.set(x, top + h + 1, K.red);
  }
  p.line(Math.floor(spine), 19, Math.floor(spine), 27, K.brown).line(Math.ceil(spine), 19, Math.ceil(spine), 27, K.brown);
  return p.outline(K.ink);
}

/** A qanun: the trapezoid zither, many strings across, the skin panel and bridge on its straight side. */
export function qanun(): Pic {
  const p = new Pic(38, 24), top = 4, bottom = 21;
  const right = (y: number) => Math.round(23 + ((y - top) / (bottom - top)) * 12);
  for (let y = top; y <= bottom; y++) for (let x = 2; x <= right(y); x++) p.set(x, y, K.walnut);
  for (let y = top + 1; y < bottom; y++) for (let x = 3; x < right(y) - 1; x++) p.set(x, y, '#d9ae74');
  p.rect(3, top + 1, 7, bottom - top - 1, K.ivory);
  p.line(6, top + 1, 6, bottom - 1, K.walnut);
  for (const [cx, cy] of [[16, 12.5], [25, 12.5]]) p.ellipse(cx, cy, 2.7, 2.7, K.ochre).ellipse(cx, cy, 1.5, 1.5, K.walnut).set(cx, cy, K.gold);
  for (let y = top + 2; y <= bottom - 2; y++) if (y % 2 === 0) p.line(4, y, right(y) - 2, y, K.brown);
  for (let y = top + 2; y <= bottom - 2; y += 2) p.set(right(y) - 1, y, K.gold);
  p.art(30, 0, BLOSSOM, { p: K.rose, y: K.gold }).art(26, 0, ['.g.', 'gg.', '.g.'], { g: K.green });
  return p.outline(K.ink);
}

const C2 = { ...K, black: '#1a1424', sky: '#6f95c4', water: '#3d7fb8', lwater: '#8fc0df', grape: '#5d3550', pear: '#b9b04a',
  orange: '#d0722e', silver: '#a9a39a', dsilver: '#6f6a63', turq: '#2f9c9a', wine: '#5e1a1f', lgreen: '#9cb86a' };

/** A pahlevan of the zurkhaneh, swinging two meel clubs over his shoulders. */
export function pahlevan(): Pic {
  const p = new Pic(28, 28);
  p.art(1, 0, [
    '.yy....................yy.',
    'yyyy..................yyyy',
    'yrry..................yrry',
    'yyyy.......hhhh.......yyyy',
    'yrry......hhhhhh......yrry',
    '.yy.......hsssss.......yy.',
    '.yy.......sksksss......yy.',
    '..b.......ssssss.......b..',
    '..ss......smmmms......ss..',
    '...ss......ssss......ss...',
    '....ss...ssssssss...ss....',
    '.....sssssssssssssssss....',
    '.........ssssssss.........',
    '.........ssssssss.........',
    '.........sssqssss.........',
    '..........ssssss..........',
    '........pppppppppp........',
    '........pgpgpgpgpg........',
    '........ppppp.pppp........',
    '........pgpgp.pgpg........',
    '........ppppp.pppp........',
    '.........sss...sss........',
    '.........sss...sss........',
    '.........sss...sss........',
    '........kkkk...kkkk.......',
  ], { y: K.gold, r: K.red, h: K.walnut, s: K.skin, k: K.ink, m: K.walnut, b: K.brown, p: K.red, g: K.gold, q: K.brown });
  return p.outline(K.ink);
}

/** The tree of life, heavy with pomegranates, a bird on each side. */
export function treeOfLife(): Pic {
  const p = new Pic(36, 28);
  p.rect(16, 16, 4, 9, K.brown).poly([[12, 26], [24, 26], [20, 22], [16, 22]], K.brown);
  p.line(17, 18, 11, 14, K.brown).line(18, 17, 25, 13, K.brown);
  for (const [cx, cy, rx, ry] of [[18, 10, 13, 7], [9, 13, 6, 4], [27, 13, 6, 4], [18, 4, 8, 4]]) p.ellipse(cx, cy, rx, ry, K.green);
  for (let y = 0; y < 18; y++) for (let x = 0; x < 36; x++) if (p.get(x, y) === K.green && (x * 3 + y * 5) % 7 === 0) p.set(x, y, K.dgreen);
  for (const [x, y] of [[12, 7], [22, 5], [17, 12], [27, 11], [8, 13], [24, 15], [14, 3]]) p.rect(x, y, 2, 2, K.red).set(x, y - 1, K.gold);
  p.art(6, 22, ['.bb..', 'bbbwo', 'bbbb.', '.y.y.'], { b: K.navy, w: K.ivory, o: K.gold, y: K.gold });
  p.art(25, 22, ['.bb..', 'bbbwo', 'bbbb.', '.y.y.'], { b: K.navy, w: K.ivory, o: K.gold, y: K.gold }, true);
  return p.outline(K.ink);
}

/** A Persian garden: a pavilion, a long pool with a fountain, cypresses on both sides. */
export function garden(): Pic {
  const p = new Pic(38, 27);
  for (const x of [3, 33]) { p.poly([[x, 1], [x - 3, 18], [x + 3, 18]], K.green); p.line(x, 4, x, 17, K.dgreen); p.rect(x - 1, 18, 2, 2, K.brown); }
  p.rect(12, 4, 14, 9, K.gold).poly([[12, 4], [19, -1], [26, 4]], K.red);
  p.rect(15, 6, 3, 6, K.navy).rect(21, 6, 3, 6, K.navy).set(16, 5, K.navy).set(22, 5, K.navy);
  p.poly([[11, 14], [27, 14], [33, 25], [5, 25]], K.cream);
  p.poly([[13, 15], [25, 15], [30, 24], [8, 24]], C2.water);
  for (const y of [17, 20, 23]) p.line(14 - (y - 15) * 0.6, y, 24 + (y - 15) * 0.6, y, C2.lwater);
  p.line(19, 8, 19, 19, K.ivory).set(18, 8, K.ivory).set(20, 8, K.ivory).set(17, 9, C2.lwater).set(21, 9, C2.lwater);
  for (const [x, y] of [[7, 22], [5, 24], [31, 22], [33, 24], [9, 20], [29, 20]]) p.set(x, y, K.rose);
  return p.outline(K.ink);
}

/** A turquoise water jug pouring into a golden cup. */
export function jug(): Pic {
  const p = new Pic(34, 27);
  p.ellipse(12, 17, 8, 8, C2.turq).rect(9, 5, 7, 6, C2.turq).rect(8, 4, 9, 2, K.gold);
  p.rect(4, 15, 16, 2, K.gold);
  for (let x = 6; x < 19; x += 3) p.set(x, 18, K.ivory).set(x + 1, 21, K.navy);
  p.line(16, 9, 22, 4, C2.turq).line(16, 10, 22, 5, C2.turq);
  p.line(4, 7, 2, 9, C2.turq).line(2, 9, 2, 14, C2.turq).line(3, 15, 5, 15, C2.turq).line(4, 7, 8, 7, C2.turq);
  p.line(23, 5, 26, 8, C2.lwater).line(26, 8, 27, 18, C2.lwater);
  p.poly([[23, 18], [32, 18], [30, 22], [25, 22]], K.gold).rect(27, 22, 2, 3, K.gold).rect(25, 25, 6, 1, K.gold);
  p.line(24, 19, 31, 19, C2.water);
  return p.outline(K.ink);
}

/** A whole pomegranate beside an open half full of seeds. */
export function pomegranates(): Pic {
  const p = new Pic(36, 25);
  p.ellipse(10, 14, 8, 8, K.red).poly([[7, 7], [8, 3], [10, 6], [12, 3], [13, 7]], K.dred);
  p.set(6, 11, K.pink).set(7, 10, K.pink).set(6, 12, K.pink);
  p.ellipse(26, 15, 8.5, 7.5, K.red).ellipse(26, 15, 7, 6, K.ivory);
  for (let y = 9; y < 22; y++) for (let x = 19; x < 34; x++) if (p.get(x, y) === K.ivory && ((x + (y % 2)) % 2 === 0) && Math.hypot((x - 26) / 7, (y - 15) / 6) < 0.92) p.set(x, y, (x + y) % 3 ? K.rose : K.dred);
  p.line(26, 9, 26, 21, K.ivory);
  p.poly([[15, 22], [19, 19], [22, 23], [18, 24]], K.green);
  return p.outline(K.ink);
}

/** A woven basket heaped with fruit. */
export function fruitBasket(): Pic {
  const p = new Pic(38, 27);
  p.ellipse(19, 3, 4, 3, K.green).ellipse(11, 11, 5, 5, K.red).ellipse(20, 9, 5, 5, C2.orange).ellipse(29, 11, 4, 5, C2.pear);
  for (const [x, y] of [[13, 14], [16, 14], [14.5, 16.5], [11, 16.5], [18, 16.5]]) p.ellipse(x, y, 1.6, 1.6, C2.grape);
  p.ellipse(25, 15, 4, 3, K.red).set(9, 9, K.pink).set(18, 7, K.gold).line(29, 6, 30, 4, K.brown);
  p.poly([[2, 16], [36, 16], [32, 26], [6, 26]], K.ochre);
  for (let y = 18; y < 26; y++) for (let x = 3; x < 36; x++) if (p.get(x, y) === K.ochre && (x + 2 * Math.floor(y / 2)) % 4 === 0) p.set(x, y, K.brown);
  p.rect(2, 16, 35, 2, K.brown);
  return p.outline(K.ink);
}

/** A slice of Yalda watermelon, seeds and all, with a few pomegranate seeds. */
export function watermelon(): Pic {
  const p = new Pic(38, 22), cx = 18.5, cy = 2;
  for (let y = 2; y < 22; y++) for (let x = 0; x < 38; x++) {
    const r = Math.hypot(x - cx, (y - cy) * 1.05);
    if (r > 17.5) continue;
    p.set(x, y, r > 16 ? K.dgreen : r > 15 ? C2.lgreen : r > 14 ? K.ivory : K.red);
  }
  for (const [x, y] of [[10, 5], [15, 9], [22, 9], [27, 5], [18, 13], [12, 11], [25, 12], [19, 5]]) p.rect(x, y, 1, 2, C2.black);
  return p.outline(K.ink);
}

/** A tar: double bowl of mulberry wood with a skin face, long fretted neck, pegbox. */
export function tar(): Pic {
  const p = new Pic(38, 18);
  p.ellipse(8, 9, 7, 7.5, K.brown).ellipse(16, 9, 4.5, 5.5, K.brown).ellipse(7, 9, 5, 5.5, K.ivory);
  p.rect(19, 8, 14, 3, K.walnut).rect(32, 6, 5, 7, K.walnut);
  for (let x = 21; x < 32; x += 2) p.set(x, 8, K.gold).set(x, 10, K.gold);
  for (const x of [33, 35]) p.set(x, 5, K.gold).set(x, 13, K.gold);
  p.line(5, 9, 34, 9, K.gold).line(3, 7, 3, 11, K.walnut);
  return p.outline(K.ink);
}

/** A daf: the big frame drum with rings inside its rim. */
export function daf(): Pic {
  const p = new Pic(28, 28), c = 13.5;
  p.ellipse(c, c, 13, 13, K.walnut).ellipse(c, c, 11, 11, K.cream);
  for (let a = 0; a < 24; a++) p.set(c + 11.5 * Math.cos((a * Math.PI) / 12), c + 11.5 * Math.sin((a * Math.PI) / 12), K.gold);
  p.ellipse(c, c, 4.5, 4.5, K.red).ellipse(c, c, 2.5, 2.5, K.navy).ellipse(c, c, 1, 1, K.gold);
  for (let a = 0; a < 8; a++) p.set(c + 7 * Math.cos((a * Math.PI) / 4), c + 7 * Math.sin((a * Math.PI) / 4), K.red);
  return p.outline(K.ink);
}

/** A stack of books with a candle burning on top. */
export function candleBooks(): Pic {
  const p = new Pic(30, 27);
  p.ellipse(14.5, 3, 1.8, 3, K.gold).ellipse(14.5, 4, 0.8, 1.5, K.ivory);
  p.rect(13, 7, 4, 7, K.ivory).rect(11, 13, 8, 1, K.gold);
  for (const [x, y, w, c] of [[4, 14, 22, K.dgreen], [6, 18, 19, K.navy], [3, 22, 24, K.red]] as [number, number, number, string][]) {
    p.rect(x, y, w, 4, c).rect(x + w - 3, y + 1, 3, 2, K.ivory).line(x + 3, y, x + 3, y + 3, K.gold).line(x + 5, y, x + 5, y + 3, K.gold);
  }
  for (const [x, y] of [[9, 3], [20, 3], [11, 0], [18, 0]]) p.set(x, y, K.gold);
  return p.outline(K.ink);
}

/** A brass astrolabe hanging from its ring. */
export function astrolabe(): Pic {
  const p = new Pic(28, 29), c = 13.5, cy = 16;
  p.ellipse(c, 2, 2.2, 2.2, K.gold).ellipse(c, 2, 1, 1, null as unknown as string);
  p.set(c, 2, null).poly([[10, 4], [17, 4], [19, 6], [8, 6]], K.gold);
  p.ellipse(c, cy, 12, 12, K.gold).ellipse(c, cy, 10, 10, K.ochre);
  for (let a = 0; a < 36; a++) p.set(c + 11 * Math.cos((a * Math.PI) / 18), cy + 11 * Math.sin((a * Math.PI) / 18), a % 3 ? K.ochre : K.walnut);
  p.ellipse(c, cy + 2, 6, 6, K.gold).ellipse(c, cy + 2, 5, 5, K.ochre);
  for (let a = 0; a < 8; a++) p.line(c, cy, c + 9 * Math.cos((a * Math.PI) / 4), cy + 9 * Math.sin((a * Math.PI) / 4), K.walnut);
  p.thick(c - 8, cy + 6, c + 7, cy - 7, K.red).ellipse(c, cy, 1.5, 1.5, K.ivory);
  return p.outline(K.ink);
}

/** A wise owl standing on two books. */
export function owl(): Pic {
  const p = new Pic(28, 29);
  p.ellipse(14, 13, 9, 10, K.brown).ellipse(14, 16, 6, 6, K.ochre);
  for (let y = 12; y < 22; y += 2) for (let x = 10; x < 19; x += 3) if (p.get(x + (y % 4 ? 1 : 0), y) === K.ochre) p.set(x + (y % 4 ? 1 : 0), y, K.brown);
  p.poly([[5, 1], [9, 5], [6, 6]], K.brown).poly([[23, 1], [19, 5], [22, 6]], K.brown);
  for (const x of [10, 18]) p.ellipse(x, 8, 3.3, 3.3, K.ivory).ellipse(x, 8, 1.8, 1.8, K.gold).ellipse(x, 8, 0.8, 0.8, C2.black);
  p.poly([[13, 11], [15, 11], [14, 14]], K.gold);
  p.rect(10, 22, 2, 1, K.gold).rect(16, 22, 2, 1, K.gold);
  p.rect(3, 23, 22, 3, K.red).rect(5, 26, 19, 3, K.navy).rect(21, 24, 3, 1, K.ivory).rect(20, 27, 3, 1, K.ivory);
  return p.outline(K.ink);
}

/** An open laptop with lines of code, and a glass of tea beside it. */
export function laptop(): Pic {
  const p = new Pic(38, 24);
  p.rect(4, 0, 24, 16, C2.black).rect(6, 2, 20, 12, K.navy);
  const lines: [number, number, string][] = [[0, 6, K.gold], [2, 9, K.teal], [2, 5, K.pink], [4, 7, K.ivory], [2, 10, K.teal], [0, 4, K.gold]];
  lines.forEach(([ind, w, c], i) => p.rect(8 + ind, 3 + i * 2, w, 1, c));
  p.poly([[3, 16], [29, 16], [33, 22], [-1, 22]], C2.silver);
  for (let y = 17; y < 21; y += 2) for (let x = 3; x < 30; x += 2) p.set(x, y, C2.dsilver);
  p.rect(12, 21, 8, 1, C2.dsilver);
  p.poly([[31, 12], [36, 12], [35, 19], [32, 19]], K.ivory).rect(32, 14, 3, 5, K.dred).rect(30, 20, 7, 1, K.gold);
  return p.outline(K.ink);
}

/** The sign of code, </>, inside an eight-pointed tile star. */
export function codeStar(): Pic {
  const p = new Pic(30, 30), c = 14.5;
  for (let y = 0; y < 30; y++) for (let x = 0; x < 30; x++) {
    const dx = Math.abs(x - c), dy = Math.abs(y - c);
    if (Math.max(dx, dy) <= 10.5 || dx + dy <= 14.5) p.set(x, y, Math.max(dx, dy) <= 9 || dx + dy <= 12.5 ? K.ivory : C2.turq);
  }
  p.thick(c - 3, c - 4, c - 7, c, K.navy).thick(c - 7, c, c - 3, c + 4, K.navy);
  p.thick(c + 2, c - 5, c - 2, c + 5, K.red);
  p.thick(c + 3, c - 4, c + 7, c, K.navy).thick(c + 7, c, c + 3, c + 4, K.navy);
  return p.outline(K.ink);
}

/** An abacus: a wooden frame, beads on five rods. */
export function abacus(): Pic {
  const p = new Pic(36, 26);
  p.rect(0, 0, 36, 26, K.walnut).rect(2, 2, 32, 22, K.cream);
  const cols = [K.red, K.navy, K.gold, C2.turq, K.green];
  cols.forEach((col, i) => {
    const y = 5 + i * 4, shift = [3, 6, 1, 5, 2][i];
    p.line(2, y, 33, y, K.brown);
    for (let b = 0; b < 8; b++) { const x = b < shift ? 4 + b * 3 : 10 + b * 3; p.ellipse(x, y, 1.4, 1.4, col); }
  });
  return p.outline(K.ink);
}

/** A tablet with the first letters of the Persian alphabet: ا ب پ. */
export function alphabet(): Pic {
  const p = new Pic(36, 26);
  p.rect(0, 1, 36, 24, K.gold).rect(2, 3, 32, 20, K.ivory);
  p.rect(27, 6, 2, 12, K.navy).set(28, 5, K.navy);
  const bowl = (x0: number, x1: number) => { p.rect(x0, 15, x1 - x0 + 1, 2, K.navy).rect(x1 - 1, 12, 2, 3, K.navy).rect(x0, 13, 2, 2, K.navy); };
  bowl(15, 24); p.rect(19, 19, 2, 2, K.red);
  bowl(4, 13); p.rect(7, 18, 2, 2, K.red).rect(10, 18, 2, 2, K.red).rect(8, 21, 2, 2, K.red);
  return p.outline(K.ink);
}

/** A globe on its stand. */
export function globe(): Pic {
  const p = new Pic(30, 31), c = 14;
  p.ellipse(c, 13, 11.5, 11.5, C2.water);
  for (const [x, y, rx, ry] of [[9, 9, 4, 3], [11, 15, 2.5, 4], [19, 8, 4, 2.5], [21, 15, 3, 4], [16, 21, 3, 1.5]]) p.ellipse(x, y, rx, ry, K.green);
  for (let y = 2; y < 25; y++) for (let x = 2; x < 27; x++) if (p.get(x, y) && (Math.abs(x - c) < 0.6 || Math.abs(y - 13) < 0.6 || Math.abs(Math.hypot((x - c) / 6, (y - 13) / 11.5) - 1) < 0.06)) p.set(x, y, C2.lwater);
  for (let a = -110; a <= 110; a += 4) { const t = (a * Math.PI) / 180; p.set(c + 13.5 * Math.sin(t), 13 - 13.5 * Math.cos(t), K.gold); }
  p.rect(13, 27, 3, 2, K.gold).rect(9, 29, 11, 2, K.walnut);
  return p.outline(K.ink);
}

const BIRD_ART = ['......bbbb..', '.....bbwbbo.', '....bbbbbboo', '..bbbbbbbb..', '.bbbbccbbb..', 'bbbcccccbb..', 'bb.ccccbb...', 'b...bbbb....', '.....y.y....'];

/** Two birds on one branch, talking, a rose between them. */
export function twoBirds(): Pic {
  const p = new Pic(36, 22);
  p.line(1, 19, 34, 19, K.brown).line(1, 20, 34, 20, K.brown);
  for (const [x, y] of [[4, 18], [12, 21], [24, 21], [31, 18]]) p.ellipse(x, y, 2, 1, K.green);
  p.art(2, 10, BIRD_ART, { b: K.navy, w: K.ivory, o: K.gold, c: C2.turq, y: K.gold });
  p.art(22, 10, BIRD_ART, { b: K.red, w: K.ivory, o: K.gold, c: K.gold, y: K.gold }, true);
  p.line(18, 19, 18, 8, K.green).ellipse(18, 5, 3, 3, K.rose).ellipse(18, 5, 1.4, 1.4, K.dred).set(16, 11, K.green).set(20, 13, K.green);
  return p.outline(K.ink);
}

/** A bookshelf, two rows of books and a little vase. */
export function bookshelf(): Pic {
  const p = new Pic(34, 28);
  p.rect(0, 0, 34, 28, K.walnut).rect(2, 2, 30, 11, C2.wine).rect(2, 15, 30, 11, K.dred);
  const cols = [K.red, K.navy, K.gold, K.green, K.ivory, C2.turq, K.ochre, K.rose];
  for (const [y0, seed] of [[2, 0], [15, 3]]) {
    let x = 3, i = seed;
    while (x < 30) {
      const w = 2 + (i % 2), h = 8 + ((i * 7) % 3);
      if (y0 === 2 && x > 23) { p.rect(26, 8, 4, 5, C2.turq).set(28, 6, K.rose).set(27, 7, K.green).set(29, 7, K.green); break; }
      p.rect(x, y0 + 11 - h, w, h, cols[i % cols.length]).set(x, y0 + 13 - h, K.gold);
      x += w + (i % 4 === 3 ? 1 : 0); i++;
    }
  }
  return p.outline(K.ink);
}

/** Round spectacles resting on a closed book. */
export function glasses(): Pic {
  const p = new Pic(36, 24);
  p.poly([[6, 8], [34, 8], [30, 19], [2, 19]], K.red);
  p.poly([[2, 19], [30, 19], [30, 22], [2, 22]], K.ivory);
  for (const x of [5, 10, 15, 20, 25]) p.set(x, 20, K.grey);
  p.poly([[30, 19], [34, 8], [34, 11], [30, 22]], K.ivory);
  p.poly([[16, 11], [19, 13], [16, 16], [13, 13]], K.gold);
  for (const [x, y] of [[7, 10], [30, 10], [5, 17], [27, 17]]) p.set(x, y, K.gold);
  for (const x of [11, 23]) { p.ellipse(x, 6, 4.6, 4.6, C2.black).ellipse(x, 6, 3.4, 3.4, C2.lwater); p.set(x - 1, 4, K.ivory); }
  p.rect(15, 5, 4, 1, C2.black).line(27, 5, 33, 1, C2.black).line(7, 5, 3, 1, C2.black);
  return p.outline(K.ink);
}

/** A reed pen dipped in an inkwell beside a page of calligraphy. */
export function penInk(): Pic {
  const p = new Pic(36, 27);
  p.rect(2, 5, 20, 20, K.ivory).rect(1, 3, 22, 3, K.cream).rect(1, 24, 22, 3, K.cream);
  for (const y of [9, 13, 17, 21]) for (let x = 4; x < 20; x++) if (Math.sin(x * 0.9 + y) > -0.2) p.set(x, y + Math.round(Math.sin(x * 0.7 + y)), K.navy);
  p.set(6, 11, K.red).set(15, 19, K.red);
  p.ellipse(29, 21, 5.5, 5, C2.black).rect(26, 14, 6, 3, C2.black).rect(25, 21, 9, 1, K.gold);
  p.thick(28, 16, 33, 0, K.ochre).set(28, 17, C2.black);
  return p.outline(K.ink);
}

/** A painter's palette with dabs of colour and a brush. */
export function palette(): Pic {
  const p = new Pic(36, 24);
  p.ellipse(16, 12, 15, 10.5, K.cream).ellipse(8, 16, 2.5, 2, null as unknown as string);
  for (let y = 13; y < 20; y++) for (let x = 5; x < 12; x++) if (Math.hypot((x - 8) / 2.6, (y - 16) / 2.1) <= 1) p.set(x, y, null);
  for (const [x, y, c] of [[9, 6, K.red], [16, 4, K.gold], [23, 6, K.navy], [26, 12, K.green], [21, 17, C2.turq], [14, 18, K.rose]] as [number, number, string][]) p.ellipse(x, y, 2, 1.8, c);
  p.thick(18, 23, 33, 3, K.red).rect(30, 6, 3, 2, C2.silver).thick(33, 3, 35, 0, K.walnut);
  return p.outline(K.ink);
}

/** A nightingale on a rose branch: gol o bolbol. */
export function nightingale(): Pic {
  const p = new Pic(36, 27);
  p.line(2, 25, 12, 18, K.green).line(12, 18, 22, 16, K.green).line(22, 16, 28, 8, K.green).line(17, 17, 14, 8, K.green);
  for (const [x, y] of [[7, 21], [18, 15], [25, 13], [15, 12]]) p.ellipse(x, y, 2, 1, K.dgreen);
  for (const [x, y, r] of [[28, 5, 4], [14, 5, 3], [31, 15, 2.5]] as [number, number, number][]) p.ellipse(x, y, r, r, K.rose).ellipse(x, y, r * 0.45, r * 0.45, K.dred);
  p.art(13, 9, BIRD_ART.slice(0, 8), { b: K.walnut, w: K.ivory, o: K.gold, c: K.gold, y: K.gold }, true);
  p.line(18, 17, 19, 17, K.gold);
  return p.outline(K.ink);
}

/** A prayer niche with a hanging lamp between two columns. */
export function mihrab(): Pic {
  const p = new Pic(30, 29);
  const top = (x: number) => 2 + 9 * Math.abs(x - 14.5) ** 1.6 / 13.5 ** 1.6;
  for (let x = 1; x < 29; x++) for (let y = Math.ceil(top(x)); y < 29; y++) p.set(x, y, K.gold);
  for (let x = 3; x < 27; x++) for (let y = Math.ceil(top(x)) + 2; y < 27; y++) p.set(x, y, K.navy);
  p.rect(4, 13, 2, 14, K.gold).rect(24, 13, 2, 14, K.gold).rect(3, 12, 4, 1, K.ivory).rect(23, 12, 4, 1, K.ivory);
  p.line(14.5, 4, 14.5, 9, K.gold);
  p.art(11, 9, ['..ggg..', '.gyyyg.', 'gyiiiyg', 'gyyyyyg', '.ggggg.', '..g.g..'], { g: K.gold, y: K.ochre, i: K.ivory });
  for (const [x, y] of [[9, 17], [20, 17], [14.5, 20]]) p.set(x, y, K.gold);
  return p.outline(K.ink);
}

/** A tasbih: a hanging loop of turquoise beads, gold markers, a gold tassel. */
export function tasbih(): Pic {
  const p = new Pic(28, 30), c = 13.5, n = 17;
  for (let i = 1; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = c + 11 * Math.sin(t) * Math.abs(Math.sin(t / 2)) ** 0.7, y = 21 - 9.5 * (1 - Math.cos(t));
    p.ellipse(x, y, 1.25, 1.25, i % 6 === 0 ? K.gold : C2.turq);
  }
  p.ellipse(c, 22.5, 1.6, 1.6, K.gold).rect(c - 0.5, 24, 1, 1, K.gold);
  for (let k = -2; k <= 2; k++) p.line(c + k * 0.3, 25, c + k * 1.1, 29, k % 2 ? K.gold : K.ochre);
  return p.outline(K.ink);
}

/** A crescent moon among stars. */
export function moonStars(): Pic {
  const p = new Pic(34, 27);
  for (let y = 0; y < 27; y++) for (let x = 0; x < 34; x++) {
    if (Math.hypot(x - 13, y - 14) <= 11 && Math.hypot(x - 18, y - 11) > 9) p.set(x, y, K.gold);
  }
  const star = ['..y..', '.yiy.', 'yiiiy', '.yiy.', '..y..'];
  for (const [x, y] of [[24, 2], [28, 13], [22, 20], [3, 1]]) p.art(x, y, star, { y: K.gold, i: K.ivory });
  for (const [x, y] of [[32, 6], [17, 3], [31, 22], [26, 9]]) p.set(x, y, K.ivory);
  return p.outline(K.ink);
}
