// Scene A, the evening workshop: brick wall, a turquoise-tiled arch with the night sky, a lantern, a tiled floor.
import { drawLoomFrame, inArch, painter, rng, SCENE_H as H, SCENE_W as W } from './common';

export function drawWorkshop(g: CanvasRenderingContext2D): void {
  const { px, rect } = painter(g);
  const r = rng(7);
  rect(0, 0, W, H, '#1e2747');
  for (let y = 0; y < 200; y++) for (let x = 0; x < W; x++) {
    const row = Math.floor(y / 7);
    if (y % 7 === 0 || (x + (row % 2) * 6) % 12 === 0) px(x, y, '#171e39'); else if (r() < 0.05) px(x, y, '#26315a');
  }
  const cx = 65, hw = 34, sp = 70, d = 20;
  for (let y = 0; y <= 158; y++) for (let x = 0; x < W; x++) {
    if (!inArch(x, y, cx, hw + 5, sp, d)) continue;
    const inner = inArch(x, y, cx, hw, sp, d) && y <= 152, line = inArch(x, y, cx, hw + 1, sp, d) && y <= 153;
    if (inner) px(x, y, y > 96 && ((x + y) % 9 === 0 || (x - y + 300) % 9 === 0) ? '#2b3a6e' : '#0d1433');
    else if (line) px(x, y, '#efe2c6');
    else px(x, y, (x + y) % 4 === 0 ? '#e3a83b' : ((x >> 1) + (y >> 1)) % 2 ? '#2f8f86' : '#25756e');
  }
  for (let k = 0; k < 55; k++) {
    const x = Math.floor(cx - hw + r() * hw * 2), y = Math.floor(12 + r() * 84);
    if (inArch(x, y, cx, hw - 1, sp, d)) px(x, y, r() < 0.5 ? '#efe2c6' : '#8fa3dd');
  }
  for (let y = 34; y < 52; y++) for (let x = 74; x < 94; x++) if (Math.hypot(x - 84, y - 42) <= 6.5 && Math.hypot(x - 87, y - 40) > 5.5) px(x, y, '#f3e6c0');
  for (let y = 0; y < 90; y++) for (let x = 0; x < 45; x++) {
    const dd = Math.hypot(x - 16, y - 38);
    if (dd < 40 && r() < (1 - dd / 40) * 0.55) px(x, y, 'rgba(227,168,59,0.22)');
  }
  for (let y = 0; y < 31; y++) px(16, y, y % 2 ? '#5b4426' : '#8a6a3a');
  rect(12, 31, 9, 2, '#8a5530'); rect(13, 33, 7, 10, '#e3a83b'); rect(15, 35, 3, 6, '#fbe3b0'); rect(13, 33, 1, 10, '#b97d24'); rect(12, 43, 9, 2, '#8a5530'); rect(16, 45, 1, 3, '#8a5530');
  for (let y = 200; y < H; y++) for (let x = 0; x < W; x++) {
    const yy = y - 200;
    px(x, y, x % 8 === 0 || yy % 8 === 0 ? '#3f2018' : ((x >> 3) + (yy >> 3)) % 2 ? '#6b3a2a' : '#5a2e22');
  }
  rect(0, 200, W, 1, '#2a150f');
  drawLoomFrame(g, 'rgba(239,226,198,0.45)');
}
