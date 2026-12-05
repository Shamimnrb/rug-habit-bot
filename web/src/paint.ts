// Paints one frame of the loom: the cached scene, the rug (from the same engine as the chat picture) and the comb.
import { createGrid, drawRug, rugGeometry, type PixelGrid, type RevealOptions } from '../../shared/pixels';
import type { HabitView } from '../../worker/views';
import { LOOM_BOTTOM, LOOM_X } from './scenes/common';
import { sceneCanvas, sceneFor } from './scenes';

function hexToRgba(c: string): [number, number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
}

/** Copy a palette grid onto an off-screen canvas, pixel for pixel. */
export function gridToCanvas(grid: PixelGrid): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = grid.w;
  c.height = grid.h;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(grid.w, grid.h);
  const colors = grid.palette.map((p, i) => (i === 0 ? [0, 0, 0, 0] : hexToRgba(p)));
  for (let i = 0; i < grid.px.length; i++) img.data.set(colors[grid.px[i]], i * 4);
  g.putImageData(img, 0, 0);
  return c;
}

/** The top pixel row of a day's band on the loom. */
export function rowTop(days: number, day: number): number {
  return LOOM_BOTTOM + 1 - day * rugGeometry(days).rowH;
}

export interface FrameOptions extends RevealOptions {
  /** Day whose row the comb rests above (defaults to the first open row). */
  combDay?: number;
  /** Shuttle position in rug columns while weaving. */
  shuttle?: number;
}

export function paintLoom(g: CanvasRenderingContext2D, habit: HabitView, opts: FrameOptions = {}): void {
  const scene = sceneCanvas(sceneFor(habit));
  if (scene) g.drawImage(scene, 0, 0);
  const { width, rowH } = rugGeometry(habit.days);
  const H = habit.days * rowH;
  const grid = createGrid(width, H);
  drawRug(grid, 0, H - 1, habit.days, habit.rows, habit.colorway, opts);
  const rug = gridToCanvas(grid);
  if (rug) g.drawImage(rug, LOOM_X, LOOM_BOTTOM + 1 - H);
  const firstOpen = habit.rows.indexOf('open') + 1;
  const combDay = opts.combDay ?? (firstOpen || 0);
  if (combDay >= 1 && combDay <= habit.days) {
    const top = rowTop(habit.days, combDay);
    g.fillStyle = '#8a5530';
    g.fillRect(LOOM_X - 3, top - 3, width + 6, 2);
    g.fillStyle = '#6b3f22';
    for (let x = LOOM_X - 2; x < LOOM_X + width + 2; x += 3) g.fillRect(x, top - 1, 1, 1);
    if (opts.shuttle !== undefined) {
      g.fillStyle = '#e3a83b';
      g.fillRect(LOOM_X + Math.min(width - 3, opts.shuttle), top, 3, Math.max(1, rowH));
    }
  }
}
