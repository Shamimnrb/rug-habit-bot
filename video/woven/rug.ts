// The rug woven in the intro video: wider than the app's (100 knots), DAYS × 4 knot-rows. Read bottom to top it is
// the story: a border, a small sprout (one small thing), florets, a big tree of life, and the closing word in a
// cartouche under the top border. Colours are the app's madder dyes.
import { Pic } from '../../shared/emblems';
import { DAYS, ROWS_PER_DAY, WIDTH, type Lang } from './score';
import { WORDS } from './words';

const C = {
  ink: '#2b1a17', ivory: '#efe2c6', red: '#a3302a', dred: '#7a201c', navy: '#253a74', gold: '#e3a83b', ochre: '#c98a2b',
  green: '#5f7d3a', dgreen: '#3d5a2a', lgreen: '#8aa84f', brown: '#7a4a2a', walnut: '#4a2f1e', teal: '#3fa69a', brick: '#b0532f',
};

export interface RugPattern { w: number; h: number; color(x: number, y: number): string }

const H = DAYS * ROWS_PER_DAY;
const BW = 8; // border depth: ink, guard, 4-knot band, guard, inner ink

function sprout(): Pic {
  const p = new Pic(17, 17);
  p.poly([[3, 11], [14, 11], [12, 17], [5, 17]], C.brick).rect(2, 10, 13, 2, C.ochre);
  p.line(8, 10, 8, 4, C.green);
  p.ellipse(5, 5, 3.2, 1.8, C.lgreen).ellipse(11.5, 3.5, 3.2, 1.8, C.lgreen);
  p.line(3, 5, 7, 5, C.dgreen).line(10, 4, 13, 3, C.dgreen);
  return p.outline(C.ink);
}

function bigTree(): Pic {
  const p = new Pic(66, 54);
  p.rect(30, 28, 7, 20, C.brown).poly([[22, 53], [45, 53], [38, 45], [29, 45]], C.brown);
  p.thick(32, 34, 20, 26, C.brown).thick(34, 33, 47, 25, C.brown).thick(33, 30, 26, 18, C.brown).thick(34, 30, 41, 17, C.brown);
  for (const [cx, cy, rx, ry] of [[33, 17, 22, 12], [15, 24, 11, 7], [51, 24, 11, 7], [33, 8, 14, 8], [21, 12, 8, 6], [45, 12, 8, 6]]) p.ellipse(cx, cy, rx, ry, C.green);
  for (let y = 0; y < 34; y++) for (let x = 0; x < 66; x++) if (p.get(x, y) === C.green && (x * 3 + y * 5) % 9 === 0) p.set(x, y, C.dgreen);
  for (let y = 0; y < 34; y++) for (let x = 0; x < 66; x++) if (p.get(x, y) === C.green && (x * 7 + y * 3) % 23 === 0) p.set(x, y, C.lgreen);
  for (const [x, y] of [[22, 12], [40, 8], [31, 20], [49, 21], [13, 24], [44, 27], [25, 4], [56, 26], [8, 22], [35, 14]]) {
    p.rect(x, y, 3, 3, C.red).set(x + 1, y + 1, C.dred).set(x + 1, y - 1, C.gold);
  }
  const bird = ['..bb....', '.bbbb...', 'bbbbbwoo', 'bbbbbbo.', '.bbbbb..', '..y.y...'];
  p.art(10, 46, bird, { b: C.navy, w: C.ivory, o: C.gold, y: C.gold });
  p.art(48, 46, bird, { b: C.navy, w: C.ivory, o: C.gold, y: C.gold }, true);
  return p.outline(C.ink);
}

function word(lang: Lang): Pic {
  const rows = WORDS[lang], w = rows[0].length;
  const p = new Pic(w, rows.length);
  rows.forEach((r, y) => [...r].forEach((ch, x) => ch === '#' && p.set(x, y, C.navy)));
  return p;
}

function border(x: number, y: number): string {
  const bx = Math.min(x, WIDTH - 1 - x), by = Math.min(y, H - 1 - y), b = Math.min(bx, by);
  if (b === 0 || b === BW - 1) return C.ink;
  if (b === 1 || b === BW - 2) return C.ivory;
  const a = bx <= by ? y : x, c = b - 2; // along the edge, across the 4-knot band
  const m = ((a % 8) + 8) % 8, d = Math.abs(m - 4) + Math.abs(c - 1.5);
  return d <= 1.5 ? C.gold : d <= 2.5 ? C.red : C.navy;
}

function field(x: number, y: number): string {
  // small gold florets on a diamond lattice
  const sx = (x - BW) % 14, sy = (H - 1 - y) % 14, shift = Math.floor((H - 1 - y) / 14) % 2 ? 7 : 0;
  const fx = (sx - shift + 14) % 14, fy = sy;
  const dx = Math.abs(fx - 7), dy = Math.abs(fy - 7);
  const cx = x - fx + 7, cy = y + fy - 7; // the floret's centre; skip ones the border would cut
  if (cx < BW + 3 || cx > WIDTH - BW - 4 || cy < BW + 3 || cy > H - BW - 4) return C.red;
  if (dx + dy === 0) return C.ivory;
  if (dx + dy === 1) return C.gold;
  if ((dx === 2 && dy === 0) || (dx === 0 && dy === 2)) return C.dred;
  return C.red;
}

/** The rug for one language: x 0..99 left to right, y 0..H-1 top to bottom (day 1 is the bottom four rows). */
export function rugPattern(lang: Lang): RugPattern {
  const grid: string[] = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < WIDTH; x++) {
    const inBorder = Math.min(x, WIDTH - 1 - x, y, H - 1 - y) < BW;
    grid.push(inBorder ? border(x, y) : field(x, y));
  }
  const put = (p: Pic, left: number, bottomRow: number) => {
    const top = H - 1 - bottomRow - (p.h - 1);
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) { const c = p.get(i, j); if (c) grid[(top + j) * WIDTH + left + i] = c; }
  };
  const centre = (p: Pic) => Math.floor((WIDTH - p.w) / 2);
  const s = sprout(); put(s, centre(s), 10);
  const t = bigTree(); put(t, centre(t), 50);
  // the cartouche under the top border, ivory with an ink line, the word in navy
  const cTop = BW + 1, cBottom = BW + 27, cl = 12, cr = WIDTH - 13;
  for (let y = cTop; y <= cBottom; y++) for (let x = cl; x <= cr; x++) {
    const edge = y === cTop || y === cBottom || x === cl || x === cr;
    const corner = (y - cTop + x - cl < 3) || (y - cTop + cr - x < 3) || (cBottom - y + x - cl < 3) || (cBottom - y + cr - x < 3);
    if (corner) continue;
    grid[y * WIDTH + x] = edge || (y - cTop + x - cl === 3) || (y - cTop + cr - x === 3) || (cBottom - y + x - cl === 3) || (cBottom - y + cr - x === 3) ? C.ink : C.ivory;
  }
  const w = word(lang);
  put(w, centre(w), H - 1 - (cTop + Math.floor((cBottom - cTop + 1 - w.h) / 2) + w.h - 1));
  return { w: WIDTH, h: H, color: (x, y) => grid[y * WIDTH + x] };
}
