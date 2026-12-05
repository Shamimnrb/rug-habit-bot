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

/** The picture sent to the chat: the rug on its loom against the workshop wall. */
export function drawLoomPicture(rows: RowStatus[], days: number, colorway: Colorway): PixelGrid {
  const { width: W, rowH } = rugGeometry(days);
  const H = days * rowH;
  const gw = W + 20, gh = H + 26;
  const g = createGrid(gw, gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const row = Math.floor(y / 7);
    set(g, x, y, y % 7 === 0 || (x + (row % 2) * 6) % 12 === 0 ? '#171e39' : '#1e2747');
  }
  const ox = 10, bottom = gh - 12;
  rect(g, 3, 1, 4, gh - 2, '#6b3f22'); rect(g, 3, 1, 1, gh - 2, '#8a5530');
  rect(g, gw - 7, 1, 4, gh - 2, '#6b3f22'); rect(g, gw - 7, 1, 1, gh - 2, '#8a5530');
  rect(g, 1, 3, gw - 2, 4, '#7a4a28'); rect(g, 1, 3, gw - 2, 1, '#9a6236');
  rect(g, 1, bottom + 2, gw - 2, 4, '#7a4a28'); rect(g, 1, bottom + 2, gw - 2, 1, '#9a6236');
  for (let x = ox; x < ox + W; x += 2) rect(g, x, 7, 1, bottom - 6, '#8f8a86');
  drawRug(g, ox, bottom, days, rows, colorway);
  const firstOpen = rows.indexOf('open');
  if (firstOpen >= 0) {
    const top = bottom + 1 - (firstOpen + 1) * rowH;
    rect(g, ox - 3, top - 3, W + 6, 2, '#8a5530');
    for (let x = ox - 2; x < ox + W + 2; x += 3) set(g, x, top - 1, '#6b3f22');
  }
  return g;
}
