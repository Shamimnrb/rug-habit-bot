import { describe, expect, it } from 'vitest';
import { drawKnotRug } from '../../web/src/poster';
import { shade } from '../../shared/palette';

/** A stand-in canvas that remembers the colour of every rectangle filled. */
function recorder() {
  const fills: string[] = [];
  const g = { fillStyle: '', fillRect() { fills.push(this.fillStyle); } };
  return { g: g as unknown as CanvasRenderingContext2D, fills };
}

describe('a rug drawn knot by knot', () => {
  it('outlines each knot in a darker shade of its own colour, so a long rug drawn small stays bright', () => {
    const { g, fills } = recorder();
    drawKnotRug(g, { days: 90, rows: Array(90).fill('done'), colorway: 'savar' }, 0, 0, 2.2, { warp: false });
    expect(fills).not.toContain('#2a1512');
    // Each knot: its outline, then the knot itself, in the same colour darkened.
    const i = fills.indexOf('#a3302a');
    expect(fills[i - 1]).toBe(shade('#a3302a', 0.78));
  });
});
