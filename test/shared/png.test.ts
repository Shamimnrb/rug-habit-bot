import { describe, expect, it } from 'vitest';
import { encodePng } from '../../shared/png';
import { createGrid, drawLoomPicture, set } from '../../shared/pixels';
import type { RowStatus } from '../../shared/rules';

const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

function chunks(png: Uint8Array): Record<string, Uint8Array[]> {
  const out: Record<string, Uint8Array[]> = {};
  let o = 8;
  while (o < png.length) {
    const len = u32(png, o);
    const type = String.fromCharCode(...png.slice(o + 4, o + 8));
    (out[type] ??= []).push(png.slice(o + 8, o + 8 + len));
    o += 12 + len;
  }
  return out;
}

describe('encodePng', () => {
  it('writes the PNG signature and scaled size', async () => {
    const g = createGrid(3, 2);
    set(g, 0, 0, '#ff0000');
    const png = await encodePng(g, 4);
    expect(Array.from(png.slice(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const ihdr = chunks(png).IHDR[0];
    expect(u32(ihdr, 0)).toBe(12);
    expect(u32(ihdr, 4)).toBe(8);
  });

  it('stores palette indices row by row, scaled with crisp pixels', async () => {
    const g = createGrid(3, 2);
    set(g, 1, 0, '#ff0000');
    set(g, 2, 1, '#00ff00');
    const png = await encodePng(g, 2, { compress: false });
    const c = chunks(png);
    expect(Array.from(c.PLTE[0])).toEqual([0, 0, 0, 255, 0, 0, 0, 255, 0]);
    expect(Array.from(c.tRNS[0])).toEqual([0]);
    const z = c.IDAT[0];
    // zlib header (2) + one stored block header (5) + data + adler (4)
    const data = z.slice(7, z.length - 4);
    expect(data.length).toBe((1 + 6) * 4);
    expect(Array.from(data.slice(0, 7))).toEqual([0, 0, 0, 1, 1, 0, 0]);
    expect(Array.from(data.slice(7, 14))).toEqual([0, 0, 0, 1, 1, 0, 0]);
    expect(Array.from(data.slice(21, 28))).toEqual([0, 0, 0, 0, 0, 2, 2]);
  });

  it('draws and encodes a rug picture well inside the CPU budget', async () => {
    for (const days of [30, 90]) {
      const rows: RowStatus[] = Array.from({ length: days }, (_, i) => (i < days / 2 ? 'done' : i === Math.floor(days / 2) ? 'open' : 'future'));
      await encodePng(drawLoomPicture(rows, days, 'madder'), 2); // warm-up
      // Best of 5 batches: other test files run in parallel, and their load is not our CPU cost.
      let ms = Infinity;
      let bytes = 0;
      for (let batch = 0; batch < 5; batch++) {
        // CPU time, not wall time: Cloudflare limits CPU, and the wall clock here mostly measures stream plumbing waiting.
        const t0 = process.cpuUsage();
        for (let i = 0; i < 10; i++) bytes = (await encodePng(drawLoomPicture(rows, days, 'madder'), 2)).length;
        const used = process.cpuUsage(t0);
        ms = Math.min(ms, (used.user + used.system) / 1000 / 10);
      }
      console.log(`rug picture ${days} days: ${ms.toFixed(2)} ms, ${bytes} bytes`);
      expect(ms).toBeLessThan(8); // Cloudflare's free plan allows 10 ms of CPU per request
    }
  });
});
