// Small pixel pictures woven into the middle of a rug: a rider, a book in bloom, a qanun.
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

/** A rider on a galloping horse, facing right. */
export function rider(): Pic {
  const p = new Pic(36, 25);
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
  ], { r: K.red, s: K.skin, b: K.navy, y: K.gold, h: K.walnut, w: K.ivory, d: K.brown, k: K.ink });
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
