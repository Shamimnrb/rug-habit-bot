import { describe, expect, it } from 'vitest';
import { CATEGORIES, DESIGNS, designColor } from '../../shared/designs';
import { RUG_PALETTES } from '../../shared/palette';
import { patternColor } from '../../shared/pattern';
import { rugGeometry } from '../../shared/pixels';
import { COLORWAYS } from '../../shared/types';

const sizes = (days: number) => { const { width, rowH } = rugGeometry(days); return { w: width, h: days * rowH }; };

describe('rug designs', () => {
  it('draws the four current rugs exactly as before', () => {
    for (const c of COLORWAYS) for (const days of [7, 30, 90]) {
      const { w, h } = sizes(days);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) expect(designColor(c, x, y, w, h)).toBe(patternColor(x, y, w, h, RUG_PALETTES[c]));
    }
  });

  it('has thirty new designs, three in each of ten categories, each with its own id and a Persian and English name', () => {
    const fresh = DESIGNS.filter((d) => d.category !== 'classic');
    expect(fresh).toHaveLength(30);
    expect(CATEGORIES).toHaveLength(10);
    for (const c of CATEGORIES) expect(fresh.filter((d) => d.category === c)).toHaveLength(3);
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(DESIGNS.length);
    for (const d of fresh) { expect(d.name.fa).toBeTruthy(); expect(d.name.en).toBeTruthy(); }
  });

  it('gives every knot a colour at any length, 7 to 90 rows, and uses at least four colours', () => {
    for (const d of DESIGNS) for (const days of [7, 13, 40, 90]) {
      const { w, h } = sizes(days);
      const used = new Set<string>();
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = d.color(x, y, w, h);
        if (!/^#[0-9a-f]{6}$/.test(c)) throw new Error(`${d.id} ${days}d (${x},${y}) gave ${c}`);
        used.add(c);
      }
      expect(used.size, `${d.id} at ${days} days`).toBeGreaterThanOrEqual(4);
    }
  });
});
