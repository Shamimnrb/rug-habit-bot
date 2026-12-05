import { describe, expect, it } from 'vitest';
import { createGrid, drawLoomPicture, drawRug, getColor, rugGeometry } from '../../shared/pixels';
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
  it('is deterministic', () => {
    const a = drawLoomPicture(rowsOf(12, 1, 30), 30, 'firuzeh');
    const b = drawLoomPicture(rowsOf(12, 1, 30), 30, 'firuzeh');
    expect(Array.from(a.px)).toEqual(Array.from(b.px));
    expect(a.palette).toEqual(b.palette);
  });
});
