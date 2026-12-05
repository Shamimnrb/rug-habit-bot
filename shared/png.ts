// A small 8-bit indexed (palette) PNG encoder. Pixels are scaled up with nearest-neighbour, so they stay crisp.
import type { PixelGrid } from './pixels';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1, b = 0;
  for (let i = 0; i < bytes.length; ) {
    const end = Math.min(bytes.length, i + 5552); // largest run without overflow before the modulo
    for (; i < end; i++) { a += bytes[i]; b += a; }
    a %= 65521; b %= 65521;
  }
  return ((b << 16) | a) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out, 4, 8 + data.length));
  return out;
}

function storedZlib(raw: Uint8Array): Uint8Array {
  const blocks = Math.max(1, Math.ceil(raw.length / 65535));
  const out = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  out[0] = 0x78; out[1] = 0x01;
  let o = 2;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, Math.min(raw.length, (i + 1) * 65535));
    out[o] = i === blocks - 1 ? 1 : 0;
    out[o + 1] = part.length & 255; out[o + 2] = part.length >> 8;
    out[o + 3] = ~part.length & 255; out[o + 4] = (~part.length >> 8) & 255;
    out.set(part, o + 5);
    o += 5 + part.length;
  }
  new DataView(out.buffer).setUint32(o, adler32(raw));
  return out;
}

async function deflateZlib(raw: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([raw as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export async function encodePng(grid: PixelGrid, scale: number, opts: { compress?: boolean } = {}): Promise<Uint8Array> {
  const W = grid.w * scale, H = grid.h * scale, stride = W + 1;
  const raw = new Uint8Array(stride * H);
  for (let y = 0; y < grid.h; y++) {
    const line = raw.subarray(y * scale * stride, y * scale * stride + stride); // filter byte 0 already
    for (let x = 0; x < grid.w; x++) line.fill(grid.px[y * grid.w + x], 1 + x * scale, 1 + (x + 1) * scale);
    for (let k = 1; k < scale; k++) raw.copyWithin((y * scale + k) * stride, y * scale * stride, y * scale * stride + stride);
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 3; // bit depth 8, colour type 3 (palette)
  const plte = new Uint8Array(grid.palette.length * 3);
  grid.palette.forEach((c, i) => { if (c) plte.set(hexToRgb(c), i * 3); });
  const idat = opts.compress === false ? storedZlib(raw) : await deflateZlib(raw);
  const parts = [
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('PLTE', plte), chunk('tRNS', new Uint8Array([0])), chunk('IDAT', idat), chunk('IEND', new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
