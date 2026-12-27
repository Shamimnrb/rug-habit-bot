// The poster look: the rug drawn knot by knot, and quiet line drawings around it (an arch, cypresses, a bird).
// The rug pattern itself comes from the shared engine, so the app and the chat picture always agree.
import { shade } from '../../shared/palette';
import { createGrid, drawRug, getColor, KILIM, kilimStripe, rugGeometry, rugInk, RUG_WIDTH, type PixelGrid, type RevealOptions } from '../../shared/pixels';
import { SCENES, type Colorway, type Scene } from '../../shared/types';
import type { HabitView } from '../../shared/views';

export const NAVY = '#1c2350';
export const MADDER = '#a8232b';
export const FIRUZEH = '#1e7a6c';
export const SAFFRON = '#e2a23a';
export const PAPER = '#f0e4c9';

type RugLike = Pick<HabitView, 'days' | 'rows' | 'colorway'> & { scene?: number; status?: HabitView['status'] };

type Box = { x: number; y: number; w: number; h: number };

/**
 * Age a rug in place: its knots lose colour and turn towards old paper. Only the given box is touched, and
 * transparent pixels stay transparent. Works on the canvas's own pixels, so the box is mapped through the transform.
 */
function ageRug(g: CanvasRenderingContext2D, b: Box): void {
  if (!g.getTransform || !g.getImageData) return;
  const m = g.getTransform();
  const x = Math.max(0, Math.floor(b.x * m.a + m.e)), y = Math.max(0, Math.floor(b.y * m.d + m.f));
  const w = Math.min(g.canvas.width - x, Math.ceil(b.w * m.a)), h = Math.min(g.canvas.height - y, Math.ceil(b.h * m.d));
  if (w <= 0 || h <= 0) return;
  const img = g.getImageData(x, y, w, h), d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    // Half the colour goes, what is left warms like sepia, then a little old paper shows through.
    const r = (d[i] + l) / 2 * 1.04 + 10, gr = (d[i + 1] + l) / 2 * 0.98 + 5, bl = (d[i + 2] + l) / 2 * 0.86;
    d[i] = r + (240 - r) * 0.38; d[i + 1] = gr + (228 - gr) * 0.38; d[i + 2] = bl + (201 - bl) * 0.38;
  }
  g.putImageData(img, x, y);
}

/**
 * A rug its weaver left: the rug in `rug` is aged, and cobwebs hang from the top corners of `web` (the loom's
 * frame on the big stage; the rug itself by default). One web is larger, in the corner where reading starts, so
 * the pair never mirrors; small pictures get only that one, faint, so the cobweb never takes the rug over.
 */
export function drawCobwebs(g: CanvasRenderingContext2D, rug: Box, o: { web?: Box; rtl?: boolean } = {}): void {
  const web = o.web ?? rug;
  const rtl = o.rtl ?? (typeof document !== 'undefined' && document.documentElement.dir === 'rtl');
  ageRug(g, rug);
  const small = web.w < 120;
  const r = Math.min(web.w, web.h) * (small ? 0.35 : 0.42);
  g.save();
  g.strokeStyle = small ? 'rgba(138, 118, 92, 0.4)' : 'rgba(138, 118, 92, 0.6)';
  g.lineWidth = small ? 0.5 : r > 60 ? 1.2 : 0.8;
  g.lineCap = 'round';
  const strand = (cx: number, cy: number, from: number, size: number, spokes: number) => {
    // Spokes stop short of the frame's edges, so no thread runs straight along a beam or a post.
    const angles = Array.from({ length: spokes }, (_, i) => from + 0.12 + (i / (spokes - 1)) * (Math.PI / 2 - 0.24));
    g.beginPath();
    for (const a of angles) { g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * size, cy + Math.sin(a) * size); }
    for (const f of spokes > 4 ? [0.3, 0.55, 0.8, 0.97] : [0.4, 0.75]) {
      angles.forEach((a, i) => {
        const px = cx + Math.cos(a) * size * f, py = cy + Math.sin(a) * size * f;
        if (!i) { g.moveTo(px, py); return; }
        const mid = (a + angles[i - 1]) / 2; // each thread sags a little towards the corner
        g.quadraticCurveTo(cx + Math.cos(mid) * size * f * 0.86, cy + Math.sin(mid) * size * f * 0.86, px, py);
      });
    }
    g.stroke();
  };
  const left = (size: number, spokes: number) => strand(web.x, web.y, 0, size, spokes);
  const right = (size: number, spokes: number) => strand(web.x + web.w, web.y, Math.PI / 2, size, spokes);
  if (rtl) { right(r, 5); if (!small) left(r * 0.6, 4); } else { left(r, 5); if (!small) right(r * 0.6, 4); }
  g.restore();
}

/** The setting a rug is shown in; anything unknown is shown at night. */
export function sceneOf(rug: { scene?: number }): Scene {
  return SCENES[rug.scene ?? 0] ?? 'night';
}

const WASH: Record<Scene, string> = {
  night: 'rgba(28,35,80,0.08)', dawn: 'rgba(226,162,58,0.16)', garden: 'rgba(30,122,108,0.13)', mountain: 'rgba(110,104,170,0.10)',
};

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
        const c = getColor(grid, x, y) ?? '#2a1512';
        // The line between knots is the knot's own colour darkened: near-black lines dulled small, long rugs.
        if (inset) { g.fillStyle = shade(c, 0.78); g.fillRect(px, py, k, k); }
        g.fillStyle = c;
        g.fillRect(px + inset, py + inset, k - inset * 2, k - inset * 2);
      } else if (status === 'kilim') {
        g.fillStyle = kilimStripe(rug.rows, rowH, H - 1 - y) ? rugInk(rug.colorway, rug.days) : KILIM;
        g.fillRect(px, py, k, k);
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

export interface FineRugOptions { warp: string; fringe: string; fringeLen: number; shadow?: { color: string; blur: number; y: number } }

/** A finished rug drawn finely, for the gallery and the shared picture: each knot a little soft lump of wool,
 *  and any skipped row left as bare warp threads, so the gaps stay honest without dark bands. */
export function drawFineRug(g: CanvasRenderingContext2D, rug: RugLike, ox: number, oy: number, k: number, o: FineRugOptions): void {
  const grid = fullPattern(rug.days, rug.colorway);
  const { rowH } = rugGeometry(rug.days);
  const W = grid.w, H = grid.h;
  const rowOf = (y: number) => Math.floor((H - 1 - y) / rowH) + 1;
  // Runs of woven rows cast one shadow together.
  if (o.shadow) {
    g.save();
    g.shadowColor = o.shadow.color; g.shadowBlur = o.shadow.blur; g.shadowOffsetY = o.shadow.y;
    g.fillStyle = '#2a1512';
    for (let y = 0; y < H;) {
      if (rug.rows[rowOf(y) - 1] !== 'done') { y++; continue; }
      let end = y;
      while (end < H && rug.rows[rowOf(end) - 1] === 'done') end++;
      g.fillRect(ox, oy + y * k, W * k, (end - y) * k);
      y = end;
    }
    g.restore();
  }
  // The warp: one thread for every second knot, running the full length and out into the fringes.
  const tw = Math.max(0.8, k * 0.22);
  g.fillStyle = o.warp;
  for (let x = 1; x < W; x += 2) g.fillRect(ox + x * k + k / 2 - tw / 2, oy - o.fringeLen, tw, H * k + o.fringeLen * 2);
  for (let y = 0; y < H; y++) {
    if (rug.rows[rowOf(y) - 1] === 'kilim') {
      g.fillStyle = kilimStripe(rug.rows, rowH, H - 1 - y) ? rugInk(rug.colorway, rug.days) : KILIM;
      g.fillRect(ox, oy + y * k, W * k + 0.3, k + 0.3);
      continue;
    }
    if (rug.rows[rowOf(y) - 1] !== 'done') continue;
    for (let x = 0; x < W; x++) {
      const px = ox + x * k, py = oy + y * k;
      g.fillStyle = getColor(grid, x, y) ?? '#2a1512';
      g.fillRect(px, py, k + 0.3, k + 0.3);
      if (k >= 3) {
        // Light catching the top of the knot, shade at its foot: wool, not tiles.
        g.fillStyle = 'rgba(255,255,255,0.10)'; g.fillRect(px + k * 0.12, py + k * 0.1, k * 0.6, k * 0.3);
        g.fillStyle = 'rgba(0,0,0,0.13)'; g.fillRect(px, py + k * 0.72, k, k * 0.28);
      }
    }
  }
  // Fringe ends, tied off.
  g.fillStyle = o.fringe;
  for (let x = 1; x < W; x += 2) {
    const fx = ox + x * k + k / 2 - tw / 2;
    g.fillRect(fx, oy - o.fringeLen, tw, o.fringeLen - 1);
    g.fillRect(fx, oy + H * k + 1, tw, o.fringeLen - 1);
  }
}

/** A pointed Persian arch: straight sides from `bottom` up to the springing line `sp`, meeting at `top`. */
export type ArchShape = 'pointed' | 'round' | 'onion';

export function archPath(g: CanvasRenderingContext2D, cx: number, top: number, hw: number, sp: number, bottom: number, shape: ArchShape = 'pointed'): void {
  g.beginPath();
  g.moveTo(cx - hw, bottom);
  if (shape === 'round') {
    const r = hw, cy = Math.max(sp, top + r);
    g.lineTo(cx - hw, cy); g.arc(cx, cy, r, Math.PI, 0);
  } else if (shape === 'onion') {
    g.lineTo(cx - hw, sp);
    const h = sp - top;
    g.bezierCurveTo(cx - hw - 14, sp - h * 0.55, cx - hw * 0.15, top + h * 0.5, cx, top);
    g.bezierCurveTo(cx + hw * 0.15, top + h * 0.5, cx + hw + 14, sp - h * 0.55, cx + hw, sp);
  } else {
    g.lineTo(cx - hw, sp);
    g.bezierCurveTo(cx - hw, sp - (sp - top) * 0.55, cx - hw * 0.35, top + (sp - top) * 0.18, cx, top);
    g.bezierCurveTo(cx + hw * 0.35, top + (sp - top) * 0.18, cx + hw, sp - (sp - top) * 0.55, cx + hw, sp);
  }
  g.lineTo(cx + hw, bottom);
}

/** The arch in fine ink: an outer line, a dotted tile line, an inner line, and the faintest wash inside. */
export function drawArch(g: CanvasRenderingContext2D, cx: number, top: number, hw: number, sp: number, bottom: number, wash: string, shape: ArchShape): void {
  archPath(g, cx, top + 12, hw - 12, sp + 4, bottom, shape); g.closePath();
  g.fillStyle = wash; g.fill();
  g.lineWidth = 1.4; g.strokeStyle = 'rgba(28,35,80,0.42)';
  archPath(g, cx, top, hw, sp, bottom, shape); g.stroke();
  g.save(); g.setLineDash([0.1, 6]); g.lineCap = 'round'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(168,35,43,0.4)';
  archPath(g, cx, top + 6, hw - 6, sp + 2, bottom, shape); g.stroke(); g.restore();
  g.lineWidth = 1; g.strokeStyle = 'rgba(28,35,80,0.24)';
  archPath(g, cx, top + 12, hw - 12, sp + 4, bottom, shape); g.stroke();
}

/** A cypress in outline, with a herringbone of branches. */
export function drawCypress(g: CanvasRenderingContext2D, cx: number, base: number, h: number, w: number): void {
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
export function drawBird(g: CanvasRenderingContext2D, x: number, y: number): void {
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

/** Dawn: a sun rising behind the loom, with soft rays. */
function drawSun(g: CanvasRenderingContext2D, cx: number, cy: number): void {
  g.strokeStyle = 'rgba(226,162,58,0.85)'; g.lineWidth = 1.4;
  g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = 'rgba(226,162,58,0.5)'; g.lineWidth = 1.1;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2, r0 = 26, r1 = i % 2 ? 34 : 40;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
}

/** Dawn: a swallow in flight, two curved strokes. */
function drawSwallow(g: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  g.strokeStyle = 'rgba(28,35,80,0.5)'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(x - 9 * s, y - 2 * s); g.quadraticCurveTo(x - 4 * s, y - 6 * s, x, y);
  g.quadraticCurveTo(x + 4 * s, y - 6 * s, x + 9 * s, y - 2 * s); g.stroke();
}

/** Dawn: a pomegranate tree in outline, with a few red fruits. */
function drawPomegranate(g: CanvasRenderingContext2D, cx: number, base: number, h: number): void {
  g.strokeStyle = 'rgba(30,122,108,0.5)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(cx, base); g.lineTo(cx, base - h * 0.45); g.moveTo(cx, base - h * 0.35); g.lineTo(cx - 8, base - h * 0.5); g.stroke();
  const cy = base - h * 0.7;
  g.beginPath();
  for (let i = 0; i <= 10; i++) {
    const a = (i / 10) * Math.PI * 2, r = (i % 2 ? 17 : 20);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 1.15;
    if (i === 0) g.moveTo(x, y); else g.quadraticCurveTo(cx + Math.cos(a - 0.3) * (r + 5), cy + Math.sin(a - 0.3) * (r + 5) * 1.15, x, y);
  }
  g.stroke();
  g.fillStyle = 'rgba(168,35,43,0.7)';
  for (const [dx, dy] of [[-7, -6], [6, 2], [-2, 10], [9, -12]]) { g.beginPath(); g.arc(cx + dx, cy + dy, 2.8, 0, Math.PI * 2); g.fill(); }
}

/** Garden: water channels running in front of the loom. */
function drawWater(g: CanvasRenderingContext2D, cx: number, bottom: number): void {
  g.strokeStyle = 'rgba(30,122,108,0.45)'; g.lineWidth = 1.1;
  for (let j = 0; j < 3; j++) {
    const y = bottom - 6 - j * 6, w = 110 - j * 18;
    g.beginPath();
    for (let x = -w; x <= w; x += 2) { const yy = y + Math.sin((x + j * 7) / 6) * 1.4; if (x === -w) g.moveTo(cx + x, yy); else g.lineTo(cx + x, yy); }
    g.stroke();
  }
}

/** Garden: a few tulips in outline at the foot of the arch. */
function drawTulips(g: CanvasRenderingContext2D, cx: number, bottom: number): void {
  for (const dx of [-132, -118, 118, 132]) {
    const x = cx + dx, y = bottom - 2;
    g.strokeStyle = 'rgba(30,122,108,0.5)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 22); g.moveTo(x, y - 8); g.quadraticCurveTo(x + 6, y - 12, x + 7, y - 18); g.stroke();
    g.strokeStyle = 'rgba(168,35,43,0.6)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x - 5, y - 32); g.lineTo(x - 5, y - 24); g.quadraticCurveTo(x, y - 18, x + 5, y - 24); g.lineTo(x + 5, y - 32);
    g.lineTo(x + 2, y - 28); g.lineTo(x, y - 33); g.lineTo(x - 2, y - 28); g.closePath(); g.stroke();
  }
}

/** Mountain: a long range of hills running behind the arch, out to both edges. */
function drawRange(g: CanvasRenderingContext2D, bottom: number): void {
  g.strokeStyle = 'rgba(28,35,80,0.28)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(0, bottom - 70);
  for (const [x, y] of [[30, 108], [58, 84], [86, 120], [120, 90], [270, 96], [300, 122], [332, 82], [362, 104], [390, 74]] as const) g.lineTo(x, bottom - y);
  g.stroke();
  g.strokeStyle = 'rgba(28,35,80,0.16)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, bottom - 36);
  for (const [x, y] of [[44, 62], [90, 40], [300, 44], [346, 66], [390, 40]] as const) g.lineTo(x, bottom - y);
  g.stroke();
}

/** Mountain: a snow-capped peak and two small clouds behind the loom. */
function drawMountain(g: CanvasRenderingContext2D, cx: number, top: number): void {
  const base = top + 118, px = cx + 8, py = top + 34;
  g.strokeStyle = 'rgba(28,35,80,0.22)'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(cx - 122, base - 8); g.lineTo(cx - 74, base - 46); g.lineTo(cx - 44, base - 26); g.stroke();
  g.strokeStyle = 'rgba(28,35,80,0.45)'; g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(cx - 112, base); g.lineTo(px, py); g.lineTo(cx + 122, base); g.stroke();
  g.strokeStyle = 'rgba(28,35,80,0.35)'; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(px - 18, py + 18); g.lineTo(px - 10, py + 12); g.lineTo(px - 2, py + 21); g.lineTo(px + 7, py + 12); g.lineTo(px + 15, py + 20); g.lineTo(px + 22, py + 15); g.stroke();
  g.strokeStyle = 'rgba(28,35,80,0.25)'; g.lineWidth = 1;
  for (const [x, y, s] of [[cx - 74, top + 64, 1], [cx + 70, top + 46, 0.8]]) {
    g.beginPath(); g.moveTo(x - 14 * s, y); g.arc(x - 6 * s, y, 8 * s, Math.PI, Math.PI * 1.9); g.arc(x + 6 * s, y, 7 * s, Math.PI * 1.15, Math.PI * 2); g.lineTo(x - 14 * s, y); g.stroke();
  }
}

// The loom stage, in CSS pixels. The canvas is drawn at this size and scaled to the screen width.
export const STAGE_W = 390;
export const STAGE_H = 420;
export const ARCH = { cx: 195, top: 26, hw: 150, sp: 132, bottom: 404 };
const RUG_BOX = { w: 232, h: 250, bottom: 372 };

export interface LoomLayout { k: number; x: number; y: number; w: number; h: number; rowH: number }

/** Where the rug sits on the loom stage. */
/** The inside of the loom's frame: between the posts, from under the top beam to the bottom beam. */
export function loomFrame(l: LoomLayout): Box {
  const beamTop = l.y - 26, beamBottom = l.y + l.h + 10;
  return { x: l.x - 12, y: beamTop + 5, w: l.w + 24, h: beamBottom - beamTop - 5 };
}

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
  const scene = sceneOf(habit);
  if (scene === 'mountain') drawRange(g, bottom);
  const shape: ArchShape = scene === 'dawn' ? 'round' : scene === 'garden' ? 'onion' : 'pointed';
  const narrow = scene === 'mountain' ? 14 : 0;
  drawArch(g, cx, top + (scene === 'dawn' ? 18 : 0), hw - narrow, sp, bottom, WASH[scene], shape);
  if (scene === 'night') {
    drawCypress(g, 22, bottom, 190, 26); drawCypress(g, STAGE_W - 22, bottom, 190, 26);
    drawNight(g, cx, top); drawBird(g, cx + 2, top);
  } else if (scene === 'dawn') {
    drawPomegranate(g, 24, bottom, 150); drawPomegranate(g, STAGE_W - 24, bottom, 120);
    drawSun(g, cx, top + 70); drawSwallow(g, cx - 66, top + 52, 1); drawSwallow(g, cx - 44, top + 66, 0.7);
  } else if (scene === 'garden') {
    drawCypress(g, 16, bottom, 210, 20); drawCypress(g, 34, bottom, 150, 18);
    drawCypress(g, STAGE_W - 16, bottom, 210, 20); drawCypress(g, STAGE_W - 34, bottom, 150, 18);
    drawWater(g, cx, bottom); drawTulips(g, cx, bottom); drawBird(g, cx + 2, top);
  } else {
    drawCypress(g, 14, bottom, 150, 10); drawCypress(g, STAGE_W - 14, bottom, 150, 10);
    drawMountain(g, cx, top);
  }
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

const HALL_SLOT = 140;

/**
 * Where each rug hangs along the cord. Up to three share the screen; with more, the hall grows wider than the
 * screen and scrolls, spaced so that part of the next rug peeks in at the edge. In Persian it runs right to left.
 */
export function hallSlots(n: number, rtl: boolean): { width: number; centres: number[]; arches: number[] } {
  if (n <= 3) {
    const centres = n === 1 ? [195] : n === 2 ? [125, 265] : n === 3 ? [65, 195, 325] : [];
    return { width: HALL_W, centres: rtl ? centres.map((x) => HALL_W - x) : centres, arches: [65, 195, 325] };
  }
  const width = 20 + HALL_SLOT * n;
  const ltr = Array.from({ length: n }, (_, i) => 80 + HALL_SLOT * i);
  const centres = rtl ? ltr.map((x) => width - x) : ltr;
  return { width, centres, arches: centres };
}

export function drawHall(g: CanvasRenderingContext2D, rugs: HabitView[], rtl = false): void {
  const { width: W, centres, arches } = hallSlots(rugs.length, rtl);
  g.clearRect(0, 0, W, HALL_H);
  g.strokeStyle = 'rgba(28,35,80,0.22)'; g.lineWidth = 1.2;
  for (const cx of arches) { archPath(g, cx, 6, 56, 70, HALL_H - 4); g.stroke(); }
  g.fillStyle = 'rgba(28,35,80,0.35)'; g.fillRect(12, HALL_H - 4, W - 24, 1.2);
  // The cord sags gently between each pair of hooks a screen apart, however long the hall is.
  const cord = (x: number) => 34 + 10 * Math.sin((x / HALL_W) * Math.PI) ** 2;
  g.strokeStyle = NAVY; g.lineWidth = 1.6;
  g.beginPath(); g.moveTo(0, cord(0));
  for (let x = 6; x <= W; x += 6) g.lineTo(x, cord(x));
  g.stroke();
  rugs.forEach((rug, i) => {
    const { k, w } = rugLayout(rug.days, 104, 226);
    const ox = centres[i] - w / 2, oy = cord(centres[i]) + 16;
    drawKnotRug(g, rug, ox, oy, k, { fringeTop: rug.status === 'finished' });
    if (rug.status === 'abandoned') drawCobwebs(g, { x: ox, y: oy, w, h: rugLayout(rug.days, 104, 226).h }, { rtl });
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
    if (rug.status === 'abandoned') drawCobwebs(g, { x: 0, y: 0, w, h });
  }
  return c;
}

export interface WeaverPose {
  /** 0 = gone, 1 = fully there. */
  alpha: number;
  /** Where her working hand is, in stage pixels, while she ties knots. */
  handX: number;
  /** While she beats the row: how high the comb is lifted above the row (0 = striking). */
  beaterLift: number | null;
}

/** The weaver, seen from behind as she sits on her plank at the loom: navy dress, a red floral headscarf whose
 * folded point hangs down her back, turquoise sleeves, hands at the row. */
export function drawWeaver(g: CanvasRenderingContext2D, l: LoomLayout, rowY: number, pose: WeaverPose): void {
  if (pose.alpha <= 0) return;
  g.save();
  g.globalAlpha = pose.alpha;
  g.beginPath(); g.rect(0, 0, STAGE_W, ARCH.bottom); g.clip(); // she sits in front of the loom, above the floor line
  const cx = l.x + l.w / 2, rise = (1 - pose.alpha) * 10;
  const headY = rowY + 40 + rise, sh = headY + 22, seat = sh + 54;
  const beating = pose.beaterLift !== null;
  const handY = beating ? rowY - (pose.beaterLift ?? 0) : rowY + 2 + Math.sin(pose.handX / 3) * 2;
  const left: [number, number] = beating ? [cx - 24, handY] : [Math.max(l.x + 6, pose.handX - 24), rowY + 4];
  const right: [number, number] = beating ? [cx + 24, handY] : [pose.handX, handY];

  // The plank she sits on, and its two props down to the floor.
  g.fillStyle = 'rgba(138,85,48,0.9)';
  g.fillRect(cx - 62, seat, 124, 5);
  g.fillRect(cx - 54, seat + 5, 3, ARCH.bottom - seat); g.fillRect(cx + 51, seat + 5, 3, ARCH.bottom - seat);
  // Her dress: shoulders, back and the skirt spreading over the plank.
  g.fillStyle = NAVY;
  g.beginPath();
  g.moveTo(cx - 8, headY + 8);
  g.quadraticCurveTo(cx - 28, sh - 2, cx - 30, sh + 8);
  g.quadraticCurveTo(cx - 34, sh + 34, cx - 44, seat + 2);
  g.lineTo(cx + 44, seat + 2);
  g.quadraticCurveTo(cx + 34, sh + 34, cx + 30, sh + 8);
  g.quadraticCurveTo(cx + 28, sh - 2, cx + 8, headY + 8);
  g.closePath(); g.fill();
  // Arms in turquoise sleeves, from the shoulders to the row.
  g.strokeStyle = FIRUZEH; g.lineWidth = 6.5; g.lineCap = 'round';
  for (const [sx, [hx, hy]] of [[cx - 25, left], [cx + 25, right]] as const) {
    g.beginPath(); g.moveTo(sx, sh + 6); g.quadraticCurveTo(sx + (hx - sx) * 0.2 + (hx < cx ? -8 : 8), (sh + hy) / 2 + 6, hx, hy + 6); g.stroke();
  }
  g.fillStyle = '#d9a27a';
  for (const [hx, hy] of [left, right]) { g.beginPath(); g.arc(hx, hy + 2.5, 3.4, 0, Math.PI * 2); g.fill(); }
  // The beating comb (daftin): a heavy wooden comb pressed onto the row.
  if (beating) {
    g.fillStyle = '#6b3f22'; g.fillRect(cx - 32, handY - 4, 64, 6);
    for (let x = cx - 30; x <= cx + 30; x += 4) g.fillRect(x, handY + 2, 1.5, 6);
  }
  // The headscarf: round over her head, its folded point hanging down her back.
  const scarf = () => {
    g.beginPath();
    g.moveTo(cx, headY - 14);
    g.bezierCurveTo(cx + 13, headY - 14, cx + 15, headY - 2, cx + 14, headY + 8);
    g.quadraticCurveTo(cx + 18, sh, cx + 21, sh + 4);
    g.lineTo(cx, sh + 36);
    g.lineTo(cx - 21, sh + 4);
    g.quadraticCurveTo(cx - 18, sh, cx - 14, headY + 8);
    g.bezierCurveTo(cx - 15, headY - 2, cx - 13, headY - 14, cx, headY - 14);
    g.closePath();
  };
  scarf(); g.fillStyle = MADDER; g.fill();
  g.save(); g.clip();
  g.fillStyle = 'rgba(240,228,201,0.9)';
  for (let y = headY - 10, row = 0; y < sh + 36; y += 7, row++) for (let x = cx - 24 + (row % 2) * 3.5; x < cx + 24; x += 7) {
    g.beginPath(); g.arc(x, y, 0.9, 0, Math.PI * 2); g.fill();
  }
  g.restore();
  scarf(); g.strokeStyle = 'rgba(28,35,80,0.5)'; g.lineWidth = 1; g.stroke();
  // A saffron border along the scarf's two lower edges.
  g.strokeStyle = SAFFRON; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(cx - 20, sh + 5); g.lineTo(cx, sh + 34); g.lineTo(cx + 20, sh + 5); g.stroke();
  g.restore();
}
