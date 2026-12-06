// The poster look: the rug drawn knot by knot, and quiet line drawings around it (an arch, cypresses, a bird).
// The rug pattern itself comes from the shared engine, so the app and the chat picture always agree.
import { createGrid, drawRug, getColor, rugGeometry, RUG_WIDTH, type PixelGrid, type RevealOptions } from '../../shared/pixels';
import type { Colorway } from '../../shared/types';
import type { HabitView } from '../../shared/views';

export const NAVY = '#1c2350';
export const MADDER = '#a8232b';
export const FIRUZEH = '#1e7a6c';
export const SAFFRON = '#e2a23a';
export const PAPER = '#f0e4c9';

type RugLike = Pick<HabitView, 'days' | 'rows' | 'colorway'>;

/** Knot size and rug size that fit a box: as big as possible, never stretched. */
export function rugLayout(days: number, maxW: number, maxH: number): { k: number; w: number; h: number } {
  const H = days * rugGeometry(days).rowH;
  const k = Math.min(maxW / RUG_WIDTH, maxH / H);
  return { k, w: RUG_WIDTH * k, h: H * k };
}

const patterns = new Map<string, PixelGrid>();

/** The finished pattern for a rug of this length and colourway, worked out once. */
function fullPattern(days: number, colorway: Colorway): PixelGrid {
  const key = `${colorway}:${days}`;
  let grid = patterns.get(key);
  if (!grid) {
    const H = days * rugGeometry(days).rowH;
    grid = createGrid(RUG_WIDTH, H);
    drawRug(grid, 0, H - 1, days, Array(days).fill('done'), colorway);
    patterns.set(key, grid);
  }
  return grid;
}

/** A canvas sharp on this screen, sized in CSS pixels; drawing uses CSS-pixel coordinates. */
export function sharpCanvas(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D | null {
  const dpr = Math.min(3, Math.max(1, globalThis.devicePixelRatio || 1));
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const g = canvas.getContext('2d');
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return g;
}

export interface KnotOptions extends RevealOptions {
  fringeTop?: boolean;
  warp?: boolean;
}

/** Draws the rug knot by knot with its top-left corner at (ox, oy); unwoven rows show only the warp. */
export function drawKnotRug(g: CanvasRenderingContext2D, rug: RugLike, ox: number, oy: number, k: number, opts: KnotOptions = {}): void {
  const grid = fullPattern(rug.days, rug.colorway);
  const { rowH } = rugGeometry(rug.days);
  const H = grid.h, W = grid.w;
  if (opts.warp !== false) {
    g.fillStyle = 'rgba(28,35,80,0.2)';
    for (let x = 0; x < W; x += 2) g.fillRect(ox + x * k + k / 2 - 0.4, oy - 6, 0.8, H * k + 6);
  }
  const inset = k >= 2.5 ? 0.45 : k >= 1.5 ? 0.3 : 0;
  for (let y = 0; y < H; y++) {
    const day = Math.floor((H - 1 - y) / rowH) + 1;
    const status = rug.rows[day - 1];
    const firstOfDay = (H - 1 - y) % rowH === rowH - 1;
    for (let x = 0; x < W; x++) {
      const done = status === 'done' || (day === opts.revealDay && x < (opts.revealCols ?? 0));
      const px = ox + x * k, py = oy + y * k;
      if (done) {
        if (inset) { g.fillStyle = '#2a1512'; g.fillRect(px, py, k, k); }
        g.fillStyle = getColor(grid, x, y) ?? '#2a1512';
        g.fillRect(px + inset, py + inset, k - inset * 2, k - inset * 2);
      } else if (status === 'gap' && firstOfDay && x % 2 === 0) {
        g.fillStyle = 'rgba(28,35,80,0.32)';
        g.fillRect(px, py + k / 2, Math.max(1, k * 0.8), Math.max(0.8, k * 0.25));
      }
    }
  }
  g.fillStyle = 'rgba(28,35,80,0.35)';
  for (let x = 1; x < W; x += 2) {
    g.fillRect(ox + x * k + k / 2 - 0.4, oy + H * k, 0.8, 6);
    if (opts.fringeTop) g.fillRect(ox + x * k + k / 2 - 0.4, oy - 6, 0.8, 6);
  }
}

/** A pointed Persian arch: straight sides from `bottom` up to the springing line `sp`, meeting at `top`. */
function archPath(g: CanvasRenderingContext2D, cx: number, top: number, hw: number, sp: number, bottom: number): void {
  g.beginPath();
  g.moveTo(cx - hw, bottom);
  g.lineTo(cx - hw, sp);
  g.bezierCurveTo(cx - hw, sp - (sp - top) * 0.55, cx - hw * 0.35, top + (sp - top) * 0.18, cx, top);
  g.bezierCurveTo(cx + hw * 0.35, top + (sp - top) * 0.18, cx + hw, sp - (sp - top) * 0.55, cx + hw, sp);
  g.lineTo(cx + hw, bottom);
}

/** The arch in fine ink: an outer line, a dotted tile line, an inner line, and the faintest wash inside. */
function drawArch(g: CanvasRenderingContext2D, cx: number, top: number, hw: number, sp: number, bottom: number): void {
  archPath(g, cx, top + 12, hw - 12, sp + 4, bottom); g.closePath();
  g.fillStyle = 'rgba(30,122,108,0.05)'; g.fill();
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(28,35,80,0.42)';
  archPath(g, cx, top, hw, sp, bottom); g.stroke();
  g.save(); g.setLineDash([0.1, 6]); g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(168,35,43,0.4)';
  archPath(g, cx, top + 6, hw - 6, sp + 2, bottom); g.stroke(); g.restore();
  g.lineWidth = 1; g.strokeStyle = 'rgba(28,35,80,0.24)';
  archPath(g, cx, top + 12, hw - 12, sp + 4, bottom); g.stroke();
}

/** A cypress in outline, with a herringbone of branches. */
function drawCypress(g: CanvasRenderingContext2D, cx: number, base: number, h: number, w: number): void {
  g.strokeStyle = 'rgba(30,122,108,0.5)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx, base - h);
  g.bezierCurveTo(cx + w, base - h * 0.7, cx + w * 0.9, base - h * 0.2, cx + w * 0.5, base);
  g.lineTo(cx - w * 0.5, base);
  g.bezierCurveTo(cx - w * 0.9, base - h * 0.2, cx - w, base - h * 0.7, cx, base - h);
  g.stroke();
  g.strokeStyle = 'rgba(30,122,108,0.3)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(cx, base - h + 10); g.lineTo(cx, base);
  for (let y = base - h + 20; y < base - 6; y += 12) {
    const t = (y - (base - h)) / h, hw = w * 0.5 * Math.sin((Math.min(1, t * 1.4) * Math.PI) / 2);
    g.moveTo(cx, y); g.quadraticCurveTo(cx - hw * 0.6, y + 3, cx - hw, y + 8);
    g.moveTo(cx, y); g.quadraticCurveTo(cx + hw * 0.6, y + 3, cx + hw, y + 8);
  }
  g.stroke();
}

/** A small bird in outline, perched facing right with its feet at (x, y). */
function drawBird(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save(); g.translate(x, y - 10); g.scale(0.62, 0.62);
  g.strokeStyle = 'rgba(28,35,80,0.6)'; g.lineWidth = 1.8; g.lineJoin = 'round';
  g.beginPath(); g.ellipse(0, 0, 15, 9, -0.25, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(13, -9, 6.5, Math.PI * 0.9, Math.PI * 2.55); g.stroke();
  g.beginPath(); g.moveTo(-12, 1); g.lineTo(-32, 9); g.lineTo(-28, 1); g.lineTo(-31, -6); g.lineTo(-13, -3); g.stroke();
  g.beginPath(); g.moveTo(-6, -2); g.quadraticCurveTo(1, -6, 7, 2); g.stroke();
  g.beginPath(); g.moveTo(-2, 8); g.lineTo(-3, 16); g.moveTo(4, 8); g.lineTo(4, 16); g.stroke();
  g.fillStyle = SAFFRON; g.beginPath(); g.moveTo(19, -10); g.lineTo(26, -8); g.lineTo(19, -6); g.fill();
  g.fillStyle = 'rgba(28,35,80,0.7)'; g.beginPath(); g.arc(15, -10, 1.4, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** A thin crescent moon and a handful of stars, in the top of the arch. */
function drawNight(g: CanvasRenderingContext2D, cx: number, top: number): void {
  g.fillStyle = 'rgba(226,162,58,0.75)';
  g.beginPath(); g.arc(cx + 62, top + 58, 8, 0, Math.PI * 2); g.arc(cx + 66, top + 55, 7, 0, Math.PI * 2, true); g.fill('evenodd');
  g.strokeStyle = 'rgba(28,35,80,0.28)'; g.lineWidth = 1;
  for (const [sx, sy] of [[-70, 64], [-38, 44], [-88, 96], [30, 40], [88, 92], [-10, 70]]) {
    g.beginPath(); g.moveTo(cx + sx - 3, top + sy); g.lineTo(cx + sx + 3, top + sy); g.moveTo(cx + sx, top + sy - 3); g.lineTo(cx + sx, top + sy + 3); g.stroke();
  }
}

// The loom stage, in CSS pixels. The canvas is drawn at this size and scaled to the screen width.
export const STAGE_W = 390;
export const STAGE_H = 420;
const ARCH = { cx: 195, top: 26, hw: 150, sp: 132, bottom: 404 };
const RUG_BOX = { w: 232, h: 250, bottom: 372 };

export interface LoomLayout { k: number; x: number; y: number; w: number; h: number; rowH: number }

/** Where the rug sits on the loom stage. */
export function loomLayout(days: number): LoomLayout {
  const { k, w, h } = rugLayout(days, RUG_BOX.w, RUG_BOX.h);
  return { k, w, h, x: ARCH.cx - w / 2, y: RUG_BOX.bottom - h, rowH: rugGeometry(days).rowH };
}

/** The y (in stage pixels) of the top edge of a day's band. */
export function dayTop(l: LoomLayout, days: number, day: number): number {
  return l.y + (days - day) * l.rowH * l.k;
}

export interface StageOptions extends RevealOptions {
  /** Day whose row the comb rests above (defaults to the first open row). */
  combDay?: number;
  /** Shuttle position in rug columns while weaving. */
  shuttle?: number;
}

/** One frame of the loom stage: arch, cypresses, bird, loom, rug and comb. */
export function drawLoomStage(g: CanvasRenderingContext2D, habit: RugLike, opts: StageOptions = {}): void {
  g.clearRect(0, 0, STAGE_W, STAGE_H);
  const { cx, top, hw, sp, bottom } = ARCH;
  drawCypress(g, 22, bottom, 190, 26);
  drawCypress(g, STAGE_W - 22, bottom, 190, 26);
  drawArch(g, cx, top, hw, sp, bottom);
  drawNight(g, cx, top);
  drawBird(g, cx + 2, top);
  g.fillStyle = 'rgba(28,35,80,0.35)'; g.fillRect(14, bottom, STAGE_W - 28, 1.2);

  const l = loomLayout(habit.days);
  const beamTop = l.y - 26, beamBottom = l.y + l.h + 10;
  g.fillStyle = 'rgba(138,85,48,0.85)';
  g.fillRect(l.x - 16, beamTop - 8, 4, beamBottom - beamTop + 22);
  g.fillRect(l.x + l.w + 12, beamTop - 8, 4, beamBottom - beamTop + 22);
  g.fillStyle = 'rgba(180,122,69,0.95)';
  g.fillRect(l.x - 22, beamTop, l.w + 44, 5);
  g.fillRect(l.x - 22, beamBottom, l.w + 44, 5);
  g.fillStyle = 'rgba(28,35,80,0.2)';
  for (let x = 0; x < RUG_WIDTH; x += 2) g.fillRect(l.x + x * l.k + l.k / 2 - 0.4, beamTop + 5, 0.8, l.y - beamTop - 5);
  drawKnotRug(g, habit, l.x, l.y, l.k, { revealDay: opts.revealDay, revealCols: opts.revealCols, warp: true });

  const firstOpen = habit.rows.indexOf('open') + 1;
  const combDay = opts.combDay ?? (firstOpen || 0);
  if (combDay >= 1 && combDay <= habit.days) {
    const y = dayTop(l, habit.days, combDay);
    g.fillStyle = SAFFRON;
    g.fillRect(l.x - 18, y - 5, l.w + 36, 3);
    for (let x = l.x - 14; x < l.x + l.w + 14; x += 4) g.fillRect(x, y - 2, 1.2, 2.5);
    if (opts.shuttle !== undefined) g.fillRect(l.x + Math.min(RUG_WIDTH - 2, opts.shuttle) * l.k, y + 1, 7, Math.max(2, l.rowH * l.k - 1));
  }
}

// "My rugs": up to three rugs hanging from a cord between faint arches.
export const HALL_W = 390;
export const HALL_H = 300;

export function drawHall(g: CanvasRenderingContext2D, rugs: HabitView[]): void {
  g.clearRect(0, 0, HALL_W, HALL_H);
  g.strokeStyle = 'rgba(28,35,80,0.22)'; g.lineWidth = 1.2;
  for (const cx of [65, 195, 325]) { archPath(g, cx, 6, 56, 70, HALL_H - 4); g.stroke(); }
  g.fillStyle = 'rgba(28,35,80,0.35)'; g.fillRect(12, HALL_H - 4, HALL_W - 24, 1.2);
  const cord = (x: number) => 34 + 10 * Math.sin((x / HALL_W) * Math.PI);
  g.strokeStyle = NAVY; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, cord(0));
  for (let x = 6; x <= HALL_W; x += 6) g.lineTo(x, cord(x));
  g.stroke();
  const shown = rugs.slice(0, 3);
  const centres = shown.length === 1 ? [195] : shown.length === 2 ? [125, 265] : [65, 195, 325];
  shown.forEach((rug, i) => {
    const { k, w } = rugLayout(rug.days, 104, 226);
    const ox = centres[i] - w / 2, oy = cord(centres[i]) + 16;
    drawKnotRug(g, rug, ox, oy, k, { fringeTop: rug.status === 'finished' });
    g.fillStyle = SAFFRON;
    g.fillRect(ox + 2, oy - 16, 5, 11); g.fillRect(ox + w - 7, oy - 16, 5, 11);
  });
}

/** A small picture of a rug for lists and choices, drawn into its own sharp canvas. */
export function rugThumb(rug: RugLike, maxW: number, maxH: number, className: string, warp = false): HTMLCanvasElement {
  const { k, w, h } = rugLayout(rug.days, maxW, maxH);
  const c = document.createElement('canvas');
  c.className = className;
  c.setAttribute('aria-hidden', 'true');
  c.style.width = `${w}px`; c.style.height = `${h}px`;
  const g = sharpCanvas(c, w, h);
  if (g) {
    if (warp) {
      g.fillStyle = 'rgba(28,35,80,0.25)';
      for (let x = 0; x < RUG_WIDTH; x += 4) g.fillRect(x * k + k / 2, 0, 0.6, h);
    }
    drawKnotRug(g, rug, 0, 0, k, { warp: false });
  }
  return c;
}
