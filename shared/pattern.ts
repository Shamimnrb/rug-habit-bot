// The rug pattern: outline, border with repeating motifs, a lattice field, corner pieces and a central medallion.
// Ported from the approved mockups. Returns a colour for pixel (x, y) of a w×h rug.
import type { RugPalette } from './palette';

export function patternColor(x: number, y: number, w: number, h: number, p: RugPalette): string {
  const bw = Math.min(w, h) >= 40 ? 6 : 4;
  const bx = Math.min(x, w - 1 - x), by = Math.min(y, h - 1 - y), b = Math.min(bx, by);
  if (b === 0) return p.ink;
  if (b === 1 || b === bw) return p.guard;
  if (b < bw) {
    const pos = bx <= by ? y : x;
    const m = Math.abs((pos % 8) - 3.5) + Math.abs(b - (1 + bw) / 2);
    return m < 1.6 ? p.motif : m < 3 ? p.motif2 : p.border;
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
