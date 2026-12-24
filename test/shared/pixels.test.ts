import { describe, expect, it } from 'vitest';
import { createGrid, drawLoomPicture, drawRug, getColor, pictureLayout, rugGeometry } from '../../shared/pixels';
import { RUG_PALETTES } from '../../shared/palette';
import { COLORWAYS } from '../../shared/types';
import type { RowStatus } from '../../shared/rules';

const rowsOf = (done: number, open: number, total: number): RowStatus[] =>
  Array.from({ length: total }, (_, i) => (i < done ? 'done' : i < done + open ? 'open' : 'future'));

describe('rug geometry', () => {
  it('sizes rows so short rugs stay chunky and long rugs fit', () => {
    expect(rugGeometry(7)).toEqual({ width: 52, rowH: 6 });
    expect(rugGeometry(30)).toEqual({ width: 52, rowH: 3 });
    expect(rugGeometry(90)).toEqual({ width: 52, rowH: 1 });
  });
});

describe('drawRug', () => {
  const bottom = 99;
  const grid = createGrid(60, 100);
  drawRug(grid, 0, bottom, 30, rowsOf(11, 1, 30), 'madder');
  const H = 90;
  const yOf = (dayIndexFromBottom: number, line: number) => bottom - (dayIndexFromBottom * 3 + line);

  it('weaves the first day at the bottom', () => {
    expect(getColor(grid, 5, bottom)).not.toBeNull();
  });
  it('shows today as golden warp on even columns only', () => {
    for (let line = 0; line < 3; line++) {
      const y = yOf(11, line);
      expect(getColor(grid, 4, y)).toBe('#f0c76a');
      expect(getColor(grid, 5, y)).toBeNull();
    }
  });
  it('leaves future rows empty', () => {
    expect(getColor(grid, 4, bottom - H + 1)).toBeNull();
  });
  it('draws a gap as ivory warp between inked edges', () => {
    const g = createGrid(60, 100);
    const rows: RowStatus[] = rowsOf(30, 0, 30);
    rows[2] = 'gap';
    drawRug(g, 0, bottom, 30, rows, 'indigo');
    const y = yOf(2, 1);
    expect(getColor(g, 4, y)).toBe('#efe2c6');
    expect(getColor(g, 5, y)).toBeNull();
    expect(getColor(g, 0, y)).toBe(RUG_PALETTES.indigo.ink);
  });
  it('reveals only the first columns of the weaving day during the animation', () => {
    const g = createGrid(60, 100);
    drawRug(g, 0, bottom, 30, rowsOf(11, 1, 30), 'madder', { revealDay: 12, revealCols: 10 });
    const y = yOf(11, 1);
    expect(getColor(g, 5, y)).not.toBeNull(); // woven part
    expect(getColor(g, 21, y)).toBeNull(); // still bare (odd column)
    expect(getColor(g, 20, y)).toBe('#f0c76a');
  });
});

describe('drawLoomPicture', () => {
  it('stays within 255 palette colours for every colourway at 90 days', () => {
    for (const c of COLORWAYS) {
      const g = drawLoomPicture(rowsOf(60, 1, 90), 90, c);
      expect(g.palette.length).toBeLessThanOrEqual(256);
    }
  });
  it('lays the rug out knot by knot, three picture pixels to a knot, under an arch', () => {
    const l = pictureLayout(30);
    expect(l).toMatchObject({ w: 260, k: 3, ox: 52, rugTop: 84, rugH: 270 });
    expect(pictureLayout(7).rugH).toBe(42 * 3);
    expect(pictureLayout(90).h).toBe(pictureLayout(30).h);
  });
  it('gives every rug the same picture size, so the chat looks tidy; short rugs get more sky, all stand on one floor', () => {
    const big = pictureLayout(90);
    for (const days of [7, 8, 21, 30, 66, 90]) {
      const l = pictureLayout(days);
      expect([l.w, l.h, l.floor]).toEqual([big.w, big.h, big.floor]);
      expect(l.rugTop + l.rugH + 22).toBe(l.floor);
    }
  });

  it('paints cream paper, knots with dark seams, gaps left open and the saffron comb', () => {
    const rows = rowsOf(11, 1, 30).map((r, i) => (i === 4 ? 'gap' : r));
    const g = drawLoomPicture(rows, 30, 'madder');
    const l = pictureLayout(30);
    const counts = new Map<string, number>();
    for (let i = 0; i < g.px.length; i++) counts.set(g.palette[g.px[i]], (counts.get(g.palette[g.px[i]]) ?? 0) + 1);
    expect(getColor(g, 0, 0)).toBe('#f0e4c9');
    expect(counts.get('#f0e4c9')!).toBeGreaterThan(g.px.length * 0.2);
    const bottom = l.rugTop + l.rugH - 1;
    expect(getColor(g, l.ox + 2, bottom - 1)).toBe('#2a1512');
    expect(getColor(g, l.ox, bottom - 2)).not.toBe('#2a1512');
    const day5Top = bottom + 1 - 5 * 3 * 3;
    expect(getColor(g, l.ox + 3 * 9 + 1, day5Top + 4)).not.toBe('#2a1512');
    const openTop = bottom + 1 - 12 * 3 * 3;
    expect(getColor(g, l.ox + 20, openTop - 3)).toBe('#e2a23a');
  });

  it('draws each rug in its own setting, the rug itself unchanged', () => {
    const rows = rowsOf(12, 1, 30);
    const pics = [0, 1, 2, 3].map((scene) => drawLoomPicture(rows, 30, 'madder', scene));
    const key = (g: ReturnType<typeof drawLoomPicture>) => Array.from(g.px, (i) => g.palette[i]).join();
    expect(new Set(pics.map(key)).size).toBe(4);
    const l = pictureLayout(30), y = l.rugTop + l.rugH - 2;
    for (const g of pics) expect(getColor(g, l.ox, y)).toBe(getColor(pics[0], l.ox, y));
    expect(key(drawLoomPicture(rows, 30, 'madder'))).toBe(key(pics[0]));
  });

  it('is deterministic', () => {
    const a = drawLoomPicture(rowsOf(12, 1, 30), 30, 'firuzeh');
    const b = drawLoomPicture(rowsOf(12, 1, 30), 30, 'firuzeh');
    expect(Array.from(a.px)).toEqual(Array.from(b.px));
    expect(a.palette).toEqual(b.palette);
  });
});

describe('kilim', () => {
  const rows: RowStatus[] = Array.from({ length: 21 }, (_, i) => (i < 7 ? 'kilim' : 'future'));
  it('drawRug paints kilim rows ivory', async () => {
    const { KILIM } = await import('../../shared/pixels');
    const grid = createGrid(60, 200);
    const { rowH } = rugGeometry(21);
    drawRug(grid, 0, 199, 21, rows, 'madder');
    expect(getColor(grid, 20, 199)).toBe(KILIM);
    expect(getColor(grid, 20, 199 - 7 * rowH - 1)).not.toBe(KILIM);
  });
  it('drawLoomPicture shows kilim', async () => {
    const { KILIM } = await import('../../shared/pixels');
    expect(drawLoomPicture(rows, 21, 'madder').palette).toContain(KILIM);
    expect(drawLoomPicture(rowsOf(3, 1, 21), 21, 'madder').palette).not.toContain(KILIM);
  });
});
