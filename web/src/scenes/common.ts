// Small drawing helpers shared by the scenes (ported from the mockups).
export const SCENE_W = 130;
export const SCENE_H = 281;
/** Where the rug sits on the loom, in scene pixels. */
export const LOOM_X = 39;
export const LOOM_BOTTOM = 195;

/** A seeded random generator: the same seed always gives the same "random" sparkle, so scenes never flicker. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Is (x, y) inside a pointed Persian arch centred on cx, half-width hw, springing at y = sp? */
export function inArch(x: number, y: number, cx: number, hw: number, sp: number, d: number): boolean {
  if (Math.abs(x - cx) > hw) return false;
  if (y >= sp) return true;
  const R = hw + d;
  return Math.hypot(x - (cx + d), y - sp) <= R && Math.hypot(x - (cx - d), y - sp) <= R;
}

export function painter(g: CanvasRenderingContext2D) {
  return {
    px(x: number, y: number, c: string) { g.fillStyle = c; g.fillRect(x, y, 1, 1); },
    rect(x: number, y: number, w: number, h: number, c: string) { g.fillStyle = c; g.fillRect(x, y, w, h); },
  };
}

/** The loom: two posts, two beams and the bare warp threads. */
export function drawLoomFrame(g: CanvasRenderingContext2D, warp: string): void {
  const { rect } = painter(g);
  rect(31, 34, 4, 170, '#6b3f22'); rect(31, 34, 1, 170, '#8a5530'); rect(95, 34, 4, 170, '#6b3f22'); rect(95, 34, 1, 170, '#8a5530');
  rect(28, 36, 74, 5, '#7a4a28'); rect(28, 36, 74, 1, '#9a6236'); rect(28, 197, 74, 5, '#7a4a28'); rect(28, 197, 74, 1, '#9a6236');
  for (let x = LOOM_X; x < LOOM_X + 52; x += 2) rect(x, 41, 1, 155, warp);
}
