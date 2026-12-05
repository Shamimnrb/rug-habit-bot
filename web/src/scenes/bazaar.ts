// Scene C, the bazaar: a brick hall with three arches and a rail where your rugs hang while they grow.
// Wider than the loom scene (180 px) so three full-width rugs fit side by side.
import { createGrid, drawRug, rugGeometry, RUG_WIDTH } from '../../../shared/pixels';
import type { HabitView } from '../../../shared/views';
import { gridToCanvas } from '../paint';
import { inArch, painter, rng } from './common';

export const BAZAAR_W = 180;
export const BAZAAR_H = 168;
const RAIL_Y = 30;
const BOTTOM = 150;

function drawHall(g: CanvasRenderingContext2D): void {
  const { px, rect } = painter(g);
  const r = rng(5);
  for (let y = 0; y < BAZAAR_H; y++) for (let x = 0; x < BAZAAR_W; x++) {
    const row = Math.floor(y / 5);
    px(x, y, y % 5 === 0 || (x + (row % 2) * 4) % 8 === 0 ? '#9c6f48' : r() < 0.06 ? '#c99a6c' : '#b98a5e');
  }
  for (const cx of [30, 90, 150]) for (let y = 0; y < 158; y++) for (let x = cx - 30; x <= cx + 30; x++) {
    if (x < 0 || x >= BAZAAR_W || !inArch(x, y, cx, 28, 40, 12)) continue;
    px(x, y, inArch(x, y, cx, 26, 40, 12) ? ((x + y) % 7 === 0 ? '#6b4630' : '#7d5236') : '#d6a876');
  }
  for (let y = 0; y < 10; y++) for (let x = 0; x < BAZAAR_W; x++) px(x, y, (x + y) % 6 === 0 ? '#e3a83b' : x % 12 < 6 ? '#2f8f86' : '#25756e');
  rect(0, 10, BAZAAR_W, 1, '#3b1f1a');
  for (let y = 11; y < 160; y++) for (let x = 0; x < BAZAAR_W; x++) {
    const t = x - y * 0.55;
    if (((t >= 40 && t < 50) || (t >= 110 && t < 118)) && r() < 0.5) px(x, y, 'rgba(255,236,190,0.16)');
  }
  rect(0, RAIL_Y - 3, BAZAAR_W, 3, '#6b3f22'); rect(0, RAIL_Y - 3, BAZAAR_W, 1, '#9a6236');
  for (const x of [2, 60, 118, 176]) rect(x, RAIL_Y - 6, 2, 8, '#4a2b18');
  for (let y = 158; y < BAZAAR_H; y++) for (let x = 0; x < BAZAAR_W; x++) px(x, y, x % 10 === 0 || y === 158 ? '#3f2a1f' : '#5c4030');
}

/** Draws the hall with up to three rugs hanging from the rail; finished rugs get tied fringes at the top. */
export function drawBazaar(g: CanvasRenderingContext2D, rugs: HabitView[]): void {
  const { rect } = painter(g);
  drawHall(g);
  const shown = rugs.slice(0, 3);
  const gapX = (BAZAAR_W - shown.length * RUG_WIDTH) / (shown.length + 1);
  shown.forEach((rug, i) => {
    const ox = Math.round(gapX + i * (RUG_WIDTH + gapX));
    const H = rug.days * rugGeometry(rug.days).rowH;
    const top = BOTTOM - H + 1;
    const finished = rug.status === 'finished';
    for (let x = ox; x < ox + RUG_WIDTH; x += 2) rect(x, RAIL_Y, 1, top - RAIL_Y, finished ? '#3b1f1a' : 'rgba(239,226,198,0.7)');
    const grid = createGrid(RUG_WIDTH, H);
    drawRug(grid, 0, H - 1, rug.days, rug.rows, rug.colorway);
    const c = gridToCanvas(grid);
    if (c) g.drawImage(c, ox, top);
    for (let x = ox + 1; x < ox + RUG_WIDTH - 1; x += 2) {
      rect(x, BOTTOM + 1, 1, 4, '#efe2c6');
      if (finished) rect(x, top - 4, 1, 4, '#efe2c6');
    }
  });
}
