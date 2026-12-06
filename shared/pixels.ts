// A plain grid of pixels with a palette. The same drawing code runs on the phone (copied onto a canvas)
// and in the Worker (encoded as a PNG for the chat).
import { OPEN_WARP, RUG_PALETTES, WARP, shade } from './palette';
import { patternColor } from './pattern';
import type { RowStatus } from './rules';
import type { Colorway } from './types';

export interface PixelGrid {
  w: number;
  h: number;
  /** Palette index per pixel; 0 = transparent. */
  px: Uint8Array;
  /** palette[0] is the transparent slot (''). */
  palette: string[];
}

export const RUG_WIDTH = 52;

export function createGrid(w: number, h: number): PixelGrid {
  return { w, h, px: new Uint8Array(w * h), palette: [''] };
}

const indexes = new WeakMap<PixelGrid, Map<string, number>>();

function colorIndex(grid: PixelGrid, color: string): number {
  let map = indexes.get(grid);
  if (!map) {
    map = new Map(grid.palette.map((c, i) => [c, i] as [string, number]));
    indexes.set(grid, map);
  }
  let i = map.get(color);
  if (i === undefined) {
    if (grid.palette.length >= 256) throw new Error('palette full');
    i = grid.palette.push(color) - 1;
    map.set(color, i);
  }
  return i;
}

export function set(grid: PixelGrid, x: number, y: number, color: string): void {
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return;
  grid.px[y * grid.w + x] = colorIndex(grid, color);
}

export function rect(grid: PixelGrid, x: number, y: number, w: number, h: number, color: string): void {
  for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(grid, i, j, color);
}

export function getColor(grid: PixelGrid, x: number, y: number): string | null {
  const i = grid.px[y * grid.w + x];
  return i ? grid.palette[i] : null;
}

export function rugGeometry(days: number): { width: 52; rowH: number } {
  return { width: RUG_WIDTH, rowH: Math.min(6, Math.max(1, Math.floor(90 / days))) };
}

export interface RevealOptions {
  /** Day being woven by the animation, drawn as done for its first `revealCols` columns. */
  revealDay?: number;
  revealCols?: number;
}

/** Draw a rug whose bottom pixel row is `bottomY`, woven bottom-up (row index 0 = day 1). */
export function drawRug(grid: PixelGrid, ox: number, bottomY: number, days: number, rows: RowStatus[], colorway: Colorway, opts: RevealOptions = {}): void {
  const p = RUG_PALETTES[colorway];
  const { width: W, rowH } = rugGeometry(days);
  const H = days * rowH;
  for (let y = 0; y < H; y++) {
    const fromBottom = H - 1 - y;
    const day = Math.floor(fromBottom / rowH) + 1;
    const seam = rowH > 1 && fromBottom % rowH === rowH - 1;
    const sy = bottomY - H + 1 + y;
    const status = rows[day - 1];
    for (let x = 0; x < W; x++) {
      const revealed = day === opts.revealDay && x < (opts.revealCols ?? 0);
      const s: RowStatus = revealed ? 'done' : status;
      if (s === 'done') {
        let factor = 1;
        if ((x + y) & 1) factor *= 0.9;
        if (seam) factor *= 0.9;
        const c = patternColor(x, y, W, H, p);
        set(grid, ox + x, sy, factor === 1 ? c : shade(c, factor));
      } else if (s === 'open') {
        if (x % 2 === 0) set(grid, ox + x, sy, OPEN_WARP);
      } else if (s === 'gap') {
        if (x === 0 || x === W - 1) set(grid, ox + x, sy, p.ink);
        else if (x % 2 === 0) set(grid, ox + x, sy, WARP);
      }
    }
  }
}

/** Blend colour a over b: t = 1 gives a. Used for faint ink on paper in the palette picture. */
export function mix(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const ch = (i: number) => Math.round(p(a, i) * t + p(b, i) * (1 - t)).toString(16).padStart(2, '0');
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}

const PAPER = '#f0e4c9', NAVY = '#1c2350', SAFFRON = '#e2a23a', SEAM = '#2a1512';
const ink = (t: number) => mix(NAVY, PAPER, t);

/** Where everything sits in the chat picture: three picture pixels to a knot. */
export function pictureLayout(days: number): { w: number; h: number; k: number; ox: number; rugTop: number; rugH: number; floor: number } {
  const { width, rowH } = rugGeometry(days);
  const k = 3, rugTop = 84, rugH = days * rowH * k;
  const floor = rugTop + rugH + 22;
  return { w: width * k + 104, h: floor + 8, k, ox: 52, rugTop, rugH, floor };
}

function fill(g: PixelGrid, x: number, y: number, w: number, h: number, i: number): void {
  for (let j = Math.max(0, y); j < Math.min(g.h, y + h); j++) g.px.fill(i, j * g.w + Math.max(0, x), j * g.w + Math.min(g.w, x + w));
}

function line(g: PixelGrid, x0: number, y0: number, x1: number, y1: number, c: string): void {
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) set(g, Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), c);
}

type Pt = [number, number];
function bezier(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
  }
  return out;
}

/** The outline of a pointed arch as points, bottom-left up and over to bottom-right. */
function archPoints(cx: number, top: number, hw: number, sp: number, bottom: number): Pt[] {
  const pts: Pt[] = [];
  for (let y = bottom; y > sp; y--) pts.push([cx - hw, y]);
  pts.push(...bezier([cx - hw, sp], [cx - hw, sp - (sp - top) * 0.55], [cx - hw * 0.35, top + (sp - top) * 0.18], [cx, top], 160));
  pts.push(...bezier([cx, top], [cx + hw * 0.35, top + (sp - top) * 0.18], [cx + hw, sp - (sp - top) * 0.55], [cx + hw, sp], 160));
  for (let y = sp; y <= bottom; y++) pts.push([cx + hw, y]);
  return pts;
}

function plot(g: PixelGrid, pts: Pt[], c: string, every = 0): void {
  let last: Pt | null = null, run = 0;
  for (const [x, y] of pts) {
    const p: Pt = [Math.round(x), Math.round(y)];
    if (last && last[0] === p[0] && last[1] === p[1]) continue;
    if (every) { run += last ? Math.hypot(p[0] - last[0], p[1] - last[1]) : every; if (run < every) { last = p; continue; } run = 0; }
    set(g, p[0], p[1], c);
    last = p;
  }
}

function cypress(g: PixelGrid, cx: number, base: number, h: number, w: number): void {
  const c = mix('#1e7a6c', PAPER, 0.55), b = mix('#1e7a6c', PAPER, 0.32);
  plot(g, bezier([cx, base - h], [cx + w, base - h * 0.7], [cx + w * 0.9, base - h * 0.2], [cx + w * 0.5, base], 120), c);
  plot(g, bezier([cx, base - h], [cx - w, base - h * 0.7], [cx - w * 0.9, base - h * 0.2], [cx - w * 0.5, base], 120), c);
  line(g, cx - w * 0.5, base, cx + w * 0.5, base, c);
  line(g, cx, base - h + 8, cx, base, b);
  for (let y = base - h + 16; y < base - 4; y += 9) {
    const t = (y - (base - h)) / h, hw = Math.round(w * 0.45 * Math.sin((Math.min(1, t * 1.4) * Math.PI) / 2));
    line(g, cx - 1, y, cx - hw, y + 5, b); line(g, cx + 1, y, cx + hw, y + 5, b);
  }
}

// A small perched bird, facing right: 1 = ink outline, 2 = beak.
const BIRD = [
  '..........111...',
  '.........1...12.',
  '..11....1..1.122',
  '.1..1111.....1..',
  '1........111.1..',
  '.1...111....1...',
  '..1.......11....',
  '...11111111.....',
  '......1..1......',
  '......1..1......',
];

const finished = new Map<string, PixelGrid>();

/** The whole pattern of a finished rug, worked out once per length and colourway. */
function finishedPattern(days: number, colorway: Colorway): PixelGrid {
  const key = `${colorway}:${days}`;
  let p = finished.get(key);
  if (!p) {
    const { width, rowH } = rugGeometry(days);
    p = createGrid(width, days * rowH);
    drawRug(p, 0, p.h - 1, days, Array(days).fill('done'), colorway);
    finished.set(key, p);
  }
  return p;
}

/** The picture sent to the chat: the rug knot by knot on its loom, under a fine-line arch on cream paper. */
export function drawLoomPicture(rows: RowStatus[], days: number, colorway: Colorway): PixelGrid {
  const L = pictureLayout(days);
  const { w: W, h: H, k, ox, rugTop, rugH, floor } = L;
  const { width: cols, rowH } = rugGeometry(days);
  const g = createGrid(W, H);
  fill(g, 0, 0, W, H, colorIndex(g, PAPER));

  const cx = W / 2, top = 16, hw = W / 2 - 20, sp = 74;
  const inner = archPoints(cx, top + 8, hw - 8, sp + 3, floor);
  // A faint wash inside the arch.
  const left = new Map<number, number>();
  for (const [x, y] of inner) { const ry = Math.round(y), rx = Math.round(x); if (rx <= cx) left.set(ry, Math.min(left.get(ry) ?? rx, rx)); }
  const wash = colorIndex(g, mix('#1e7a6c', PAPER, 0.05));
  for (const [y, x0] of left) for (let x = x0 + 1; x < W - x0; x++) if (g.px[y * W + x] === 1) g.px[y * W + x] = wash;
  plot(g, archPoints(cx, top, hw, sp, floor), ink(0.45));
  plot(g, archPoints(cx, top + 4, hw - 4, sp + 1.5, floor), mix('#a8232b', PAPER, 0.45), 4);
  plot(g, inner, ink(0.25));
  cypress(g, 10, floor, Math.min(130, floor - 90), 15);
  cypress(g, W - 11, floor, Math.min(130, floor - 90), 15);
  line(g, 6, floor, W - 7, floor, ink(0.35));
  BIRD.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== '.') set(g, cx - 7 + x, top - 10 + y, ch === '1' ? ink(0.6) : SAFFRON); }));
  // Moon and stars.
  for (let y = -6; y <= 6; y++) for (let x = -6; x <= 6; x++) if (x * x + y * y <= 30 && (x - 2) ** 2 + (y + 2) ** 2 > 20) set(g, cx + 50 + x, top + 32 + y, mix(SAFFRON, PAPER, 0.8));
  for (const [sx, sy] of [[-48, 30], [-22, 20], [-76, 42], [22, 22], [80, 44]]) { line(g, cx + sx - 2, top + sy, cx + sx + 2, top + sy, ink(0.3)); line(g, cx + sx, top + sy - 2, cx + sx, top + sy + 2, ink(0.3)); }

  // The loom.
  const rugW = cols * k, beamTop = rugTop - 18, beamBottom = rugTop + rugH + 7;
  const post = colorIndex(g, mix('#8a5530', PAPER, 0.85)), beam = colorIndex(g, '#b47a45');
  fill(g, ox - 12, beamTop - 6, 3, beamBottom - beamTop + 16, post);
  fill(g, ox + rugW + 9, beamTop - 6, 3, beamBottom - beamTop + 16, post);
  fill(g, ox - 16, beamTop, rugW + 32, 4, beam);
  fill(g, ox - 16, beamBottom, rugW + 32, 4, beam);
  const warp = colorIndex(g, ink(0.22));
  for (let x = 0; x < cols; x += 2) fill(g, ox + x * k + 1, beamTop + 4, 1, beamBottom - beamTop - 4, warp);

  // The rug, knot by knot: a 2x2 knot with a dark seam on its right and bottom.
  const pattern = finishedPattern(days, colorway);
  const seam = colorIndex(g, SEAM), dash = colorIndex(g, ink(0.35));
  const knotIdx = pattern.palette.map((c, i) => (i === 0 ? 0 : colorIndex(g, c)));
  for (let y = 0; y < pattern.h; y++) {
    const fromBottom = pattern.h - 1 - y, day = Math.floor(fromBottom / rowH) + 1, status = rows[day - 1];
    const py = rugTop + y * k;
    if (status === 'done') {
      // Knot rows are 3 pixels: two lines of knot colour with a seam pixel after each knot, then a seam line.
      const a = (py * W + ox), b = a + W;
      for (let x = 0; x < cols; x++) {
        const c = knotIdx[pattern.px[y * cols + x]], o = x * k;
        g.px[a + o] = c; g.px[a + o + 1] = c; g.px[a + o + 2] = seam;
        g.px[b + o] = c; g.px[b + o + 1] = c; g.px[b + o + 2] = seam;
      }
      g.px.fill(seam, b + W, b + W + cols * k);
    } else if (status === 'gap' && fromBottom % rowH === rowH - 1) {
      for (let x = 0; x < cols; x += 2) fill(g, ox + x * k, py + 1, 2, 1, dash);
    }
  }
  for (let x = 1; x < cols; x += 2) fill(g, ox + x * k + 1, rugTop + rugH, 1, 5, dash);

  const firstOpen = rows.indexOf('open');
  if (firstOpen >= 0) {
    const y = rugTop + rugH - (firstOpen + 1) * rowH * k;
    const comb = colorIndex(g, SAFFRON);
    fill(g, ox - 10, y - 3, rugW + 20, 2, comb);
    for (let x = ox - 8; x < ox + rugW + 8; x += 3) fill(g, x, y - 1, 1, 1, comb);
  }
  return g;
}
