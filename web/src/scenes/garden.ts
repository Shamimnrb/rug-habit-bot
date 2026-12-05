// Scene B, the morning garden: a dawn sky through a tiled arch, cypress trees, a pool.
import { drawLoomFrame, inArch, painter, SCENE_H as H, SCENE_W as W } from './common';

const BANDS = ['#7fa6c4', '#93b2c6', '#b3bcc0', '#d6c2ad', '#ecc69b', '#f5d3a2', '#f8dfb3'];

export function drawGarden(g: CanvasRenderingContext2D): void {
  const { px, rect } = painter(g);
  for (let y = 0; y < 205; y++) {
    const t = Math.min(BANDS.length - 1, (y / 150) * (BANDS.length - 1)), i = Math.floor(t), f = t - i;
    for (let x = 0; x < W; x++) px(x, y, BANDS[i < BANDS.length - 1 && ((x * 7 + y * 13) % 10) / 10 < f ? i + 1 : i]);
  }
  for (let y = 110; y < 150; y++) for (let x = 75; x < 115; x++) {
    const dd = Math.hypot(x - 96, y - 132);
    if (dd <= 8) px(x, y, '#fff0c8'); else if (dd <= 12 && (x + y) % 2 === 0) px(x, y, '#fbe3b0');
  }
  const cypress = (cx: number, base: number, h: number, w: number, col: string) => {
    for (let y = base - h; y < base; y++) {
      const t = (y - (base - h)) / h, hw = Math.max(0, Math.round(w * Math.sin((Math.min(1, t * 1.6) * Math.PI) / 2) * (1 - t * 0.15)));
      for (let x = cx - hw; x <= cx + hw; x++) px(x, y, (x + y) % 5 === 0 ? '#3d6e45' : col);
    }
    rect(cx, base, 1, 4, '#5b4426');
  };
  cypress(22, 196, 120, 6, '#2f5d3a'); cypress(108, 196, 120, 6, '#2f5d3a'); cypress(10, 198, 80, 4, '#284f33'); cypress(120, 198, 80, 4, '#284f33');
  for (let y = 196; y < 205; y++) for (let x = 0; x < W; x++) px(x, y, (x + y) % 6 === 0 ? '#c9b48a' : '#e4d6b8');
  for (let y = 205; y < H; y++) for (let x = 0; x < W; x++) { const yy = y - 205; px(x, y, yy % 6 === 0 && (x + yy) % 11 < 6 ? '#7cc0d8' : '#3f8fb3'); }
  rect(0, 205, W, 1, '#1f5f7a');
  const cx = 65, hw = 54, sp = 80, d = 34;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (inArch(x, y, cx, hw, sp, d)) {
      if (!inArch(x, y, cx, hw - 1, sp, d)) px(x, y, '#efe2c6'); else if (!inArch(x, y, cx, hw - 2, sp, d)) px(x, y, '#e3a83b');
      continue;
    }
    const mx = x % 8, my = y % 8, dd = (mx - 4) * (mx - 4) + (my - 4) * (my - 4);
    px(x, y, mx === 0 || my === 0 ? '#173f55' : dd < 2 ? '#efe2c6' : dd < 7 ? '#3fa69a' : (mx + my) % 2 ? '#1f5f7a' : '#1c5670');
  }
  drawLoomFrame(g, 'rgba(255,248,230,0.55)');
}
