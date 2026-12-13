// The rug woven in the intro video: wider than the app's (100 knots), DAYS × 4 knot-rows. A classic Persian
// medallion rug (toranj and lachak) in the app's madder dyes: a red field under a fine lattice of small flowers,
// a lobed navy medallion with pendants at its heart, ivory corner pieces, and a navy border of rosettes and
// red flowers between ivory guards. Mirrored left-right and top-bottom, so as it is woven from the bottom the
// pendant, then the medallion, then the other pendant appear. The same in every language.
import { DAYS, ROWS_PER_DAY, WIDTH, type Lang } from './score';

const C = {
  ink: '#2b1a17', ivory: '#efe2c6', red: '#a3302a', dred: '#7a201c', navy: '#253a74', gold: '#e3a83b',
  pink: '#d98a8a', teal: '#3fa69a',
};

export interface RugPattern { w: number; h: number; color(x: number, y: number): string }

const H = DAYS * ROWS_PER_DAY;
const QX = (WIDTH - 2) / 2, QY = (H - 2) / 2; // 49, 69: the last column and row of the bottom-left quarter

// ---- the border -------------------------------------------------------------------------------------------
// From the outside in: ink, a guard, ink, the main band (7 knots), ink, a guard, ink. The field starts at 13.
const FIELD = 13;
const MAIN = 3; // the main band runs from depth 3 to 9

/** The main band's repeat, 14 knots along by 7 across (outer row first): a rosette, then a red flower. */
const BAND = [
  '..wgw.....r...',
  '.wgggw...rrr..',
  'wgrrrgw.rrwrr.',
  'ggrwrggggrwrgg',
  'wgrrrgw.rrwrr.',
  '.wgggw...rrr..',
  '..wgw.....r...',
];
const BAND_C: Record<string, string> = { '.': C.navy, w: C.ivory, g: C.gold, r: C.red };

function border(qx: number, qy: number, depth: number): string {
  if (depth === 0 || depth === 2 || depth === 10 || depth === 12) return C.ink;
  const along = qx <= qy ? QY - qy : QX - qx; // distance from the middle of this side, so the sides mirror
  if (depth === 1 || depth === 11) return along % 3 === 1 ? C.red : C.ivory;
  // the corner squares of the band hold a rosette of their own
  const c = depth - MAIN;
  if (qx < FIELD - 3 && qy < FIELD - 3) {
    const i = qx - MAIN, j = qy - MAIN;
    if (i >= 0 && j >= 0) return BAND_C[BAND[j][Math.min(i, 6)] ?? '.'] ?? C.navy;
  }
  return BAND_C[BAND[c][(along + 3) % 14]];
}

// ---- the field ------------------------------------------------------------------------------------------------
const FW = QX - FIELD, FH = QY - FIELD; // 36, 56: the field's half size (X, Y measured from its centre)

/** A shape between an oval and a lozenge, with a lobed edge: < 1 inside. */
function lobed(X: number, Y: number, a: number, b: number, lobes: number, depth: number): number {
  const ex = X / a, ey = Y / b;
  const s = 0.55 * Math.hypot(ex, ey) + 0.45 * (ex + ey);
  const th = Math.atan2(ey, ex);
  return s / (1 + depth * Math.cos(lobes * th));
}

/** Small flowers scattered on a ground: a red heart with dark-red petals, every 6 knots, offset each row. */
function flowers(X: number, Y: number, ground: string, heart: string, petal: string): string {
  const v = ((Y % 6) + 6) % 6, u = (((X + (Math.floor(Y / 6) % 2) * 3) % 6) + 6) % 6;
  if (u === 3 && v === 3) return heart;
  if (Math.abs(u - 3) + Math.abs(v - 3) === 1) return petal;
  return ground;
}

type Cell = { c: string; shape: boolean };

function field(X: number, Y: number): Cell {
  // the medallion
  const m = lobed(X, Y, 24, 30, 12, 0.06);
  if (m < 1) {
    if (m < 0.035) return { c: C.gold, shape: true };
    if (m < 0.09) return { c: C.red, shape: true };
    if (m < 0.2) return { c: (X + Y) % 2 === 0 && m > 0.13 ? C.ivory : C.gold, shape: true };
    if (m < 0.25) return { c: C.navy, shape: true };
    if (m < 0.58) return { c: flowers(X, Y, C.ivory, C.red, C.navy), shape: true };
    if (m < 0.65) return { c: C.gold, shape: true };
    return { c: flowers(X + 1, Y, C.navy, C.gold, C.navy), shape: true };
  }
  // the pendants above and below it: a small navy lozenge with a gold heart, and a gold finial
  const pY = Y - 34;
  if (Math.abs(X) + Math.abs(pY) * 1.2 < 6) return { c: Math.abs(X) + Math.abs(pY) < 2 ? C.gold : C.navy, shape: true };
  if (pY >= 5 && pY <= 8 && Math.abs(X) <= pY - 5) return { c: pY === 8 && X === 0 ? C.red : C.gold, shape: true }; // a palmette finial
  if (Math.abs(X) <= 1 && pY > -9 && pY <= -5) return { c: C.navy, shape: true }; // the stem joining it to the medallion
  // the corner pieces: ivory with flowers, a gold line, a navy lobed edge
  const k = lobed(FW - X, FH - Y, 21, 25, 10, 0.07);
  if (k < 1) {
    if (k < 0.66) return { c: flowers(X, Y, C.ivory, C.red, C.navy), shape: true };
    if (k < 0.74) return { c: C.gold, shape: true };
    return { c: C.navy, shape: true };
  }
  // the red ground under a fine dark-red lattice, a small gold flower where its lines cross
  const a = (X + Y) % 8, b = (((X - Y) % 8) + 8) % 8;
  if (a === 0 && b === 0) return { c: C.gold, shape: false };
  if ((a === 0 && (b === 1 || b === 7)) || (b === 0 && (a === 1 || a === 7))) return { c: C.ivory, shape: false };
  if (a === 0 || b === 0) return { c: C.dred, shape: false };
  return { c: C.red, shape: false };
}

/** The rug: x 0..99 left to right, y 0..H-1 top to bottom (day 1 is the bottom four rows). */
export function rugPattern(_lang: Lang): RugPattern {
  // build one quarter, outline its shapes in ink, then mirror it
  const qw = QX + 1, qh = QY + 1;
  const q: Cell[] = [];
  for (let qy = 0; qy < qh; qy++) for (let qx = 0; qx < qw; qx++) {
    const depth = Math.min(qx, qy);
    q.push(depth < FIELD ? { c: border(qx, qy, depth), shape: false } : field(QX - qx, QY - qy));
  }
  const at = (qx: number, qy: number) => q[Math.min(qy, QY) * qw + Math.min(qx, QX)];
  const ink = new Set<number>();
  for (let qy = FIELD; qy < qh; qy++) for (let qx = FIELD; qx < qw; qx++) {
    const me = at(qx, qy);
    if (!me.shape) continue;
    // neighbours past the centre line are the mirror of this side
    const nb = [[qx - 1, qy], [qx + 1 > QX ? QX : qx + 1, qy], [qx, qy - 1], [qx, qy + 1 > QY ? QY : qy + 1]];
    if (nb.some(([x, y]) => x >= FIELD && y >= FIELD && !at(x, y).shape)) ink.add(qy * qw + qx);
  }
  const color = (x: number, y: number) => {
    const qx = Math.min(x, WIDTH - 1 - x), qy = Math.min(y, H - 1 - y), i = qy * qw + qx;
    return ink.has(i) ? C.ink : q[i].c;
  };
  return { w: WIDTH, h: H, color };
}
