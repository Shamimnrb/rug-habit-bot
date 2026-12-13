// Every rug design: the four classic colourways of the first pattern, and thirty more in ten habit categories.
// A design is a colour for knot (x, y) of a w×h rug: 52 knots wide, as tall as its rows need (42 to 90 knots),
// so it can be drawn at any length and woven row by row. Repeating designs fit a whole number of repeats to the length.
import { RUG_PALETTES } from './palette';
import { patternColor } from './pattern';
import { COLORWAYS } from './types';
import { Pic, bookInBloom, qanun, rider } from './emblems';

export const CATEGORIES = ['movement', 'health', 'diet', 'music', 'study', 'coding', 'language', 'reading', 'writing', 'prayer'] as const;
export type DesignCategory = (typeof CATEGORIES)[number];

export interface Design {
  id: string;
  category: DesignCategory | 'classic';
  name: { en: string; fa: string };
  color(x: number, y: number, w: number, h: number): string;
}

type Color = (x: number, y: number, w: number, h: number) => string;
type Field = (fx: number, fy: number, fw: number, fh: number) => string;
/** a: position along the edge, c: 0 (outer) … cw-1 (inner) across the band. */
type Border = (a: number, c: number, cw: number) => string;

// ---- Colours: plant dyes, as on the classic rugs ------------------------------------------------------------
const C = {
  ink: '#2b1a17', black: '#1a1424', ivory: '#efe2c6', cream: '#e6d5b0', beige: '#d6bf93', red: '#a3302a', dred: '#7a201c',
  wine: '#5e1a1f', navy: '#253a74', dnavy: '#1c2c5a', sky: '#6f95c4', gold: '#e3a83b', ochre: '#c98a2b', teal: '#3fa69a',
  dteal: '#25756e', green: '#5f7d3a', dgreen: '#3d5a2a', brown: '#7a4a2a', walnut: '#4a2f1e', pink: '#d98a8a',
  rose: '#c4505a', orange: '#d0722e', plum: '#5d3550', turq: '#2f9c9a', brick: '#b0532f',
};

// ---- Building blocks ---------------------------------------------------------------------------------------
/** Outer ink line, guard stripes, a border band and an inner line around a field. bw = distance to the field's edge. */
function framed(o: { bw: number; ink: string; guard: string; inner?: string; border: Border; field: Field }): Color {
  return (x, y, w, h) => {
    const bx = Math.min(x, w - 1 - x), by = Math.min(y, h - 1 - y), b = Math.min(bx, by);
    if (b === 0) return o.ink;
    if (b === 1 || b === o.bw) return o.guard;
    if (b < o.bw) return o.border(bx <= by ? y : x, b - 2, o.bw - 2);
    if (b === o.bw + 1) return o.inner ?? o.ink;
    const m = o.bw + 2;
    return o.field(x - m, y - m, w - 2 * m, h - 2 * m);
  };
}

/** Split a length into a whole number of cells close to `target`; where n falls. */
function cells(n: number, size: number, target: number) {
  const count = Math.max(1, Math.round(size / target)), len = size / count;
  const i = Math.min(count - 1, Math.floor(n / len));
  return { i, l: n - i * len, len, count };
}

/** Columns for staggered rows: odd rows shift half a cell and drop the cut-off cell at each end. null = between motifs. */
function staggered(fx: number, fw: number, target: number, odd: boolean) {
  const base = cells(0, fw, target);
  if (!odd) return cells(fx, fw, target);
  const x = fx - base.len / 2, w = fw - base.len;
  if (base.count < 2 || x < 0 || x >= w) return null;
  return cells(x, w, target);
}

const hash = (a: number, b: number) => { let v = (a * 374761393 + b * 668265263) | 0; v = (v ^ (v >>> 13)) * 1274126177; return (v ^ (v >>> 16)) >>> 0; };
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A little picture drawn with letters; '.' is see-through. */
function sprite(rows: string[], map: Record<string, string>) {
  const h = rows.length, w = rows[0].length;
  return {
    w, h,
    at(sx: number, sy: number, flip = false): string | null {
      sx = Math.floor(sx); sy = Math.floor(sy);
      if (sx < 0 || sy < 0 || sx >= w || sy >= h) return null;
      const ch = rows[sy][flip ? w - 1 - sx : sx];
      return ch === '.' ? null : map[ch] ?? null;
    },
    /** Drawn in the middle of a cell of the given size. */
    centred(lx: number, ly: number, cw: number, ch: number, flip = false) { return this.at(lx - (cw - w) / 2, ly - (ch - h) / 2, flip); },
  };
}

// Borders
const bDiamonds = (bg: string, m1: string, m2: string, p = 8): Border => (a, c, cw) => {
  const m = Math.abs(mod(a, p) - (p - 1) / 2) + Math.abs(c - (cw - 1) / 2);
  return m < 1.6 ? m1 : m < 3 ? m2 : bg;
};
const bRosettes = (bg: string, petal: string, eye: string, p = 7): Border => (a, c, cw) => {
  const da = Math.abs(mod(a, p) - (p - 1) / 2), dc = Math.abs(c - (cw - 1) / 2);
  if (da < 0.6 && dc < 0.6) return eye;
  return Math.max(da, dc) < 1.6 && da + dc < 2.6 ? petal : bg;
};
const bZigzag = (bg: string, fg: string, p = 6): Border => (a, c, cw) => {
  const t = Math.abs(mod(a, p) - p / 2) / (p / 2);
  return Math.round(t * (cw - 1)) === c ? fg : bg;
};
const bTeeth = (a1: string, a2: string, p = 6): Border => (a, c, cw) => {
  const t = Math.abs(mod(a, p) - p / 2) / (p / 2);
  return c + 0.5 < t * cw ? a1 : a2;
};
const bStripes = (...cols: string[]): Border => (_a, c) => cols[c % cols.length];
const bMeander = (bg: string, fg: string): Border => (a, c, cw) => {
  const u = mod(a, 6), v = c;
  if (cw < 3) return (u + v) % 3 === 0 ? fg : bg;
  if (v === 0 || v === cw - 1) return u < 3 === (v === 0) ? fg : bg;
  return u === 0 || u === 3 ? fg : bg;
};

/** 1 inside a stepped diamond, more outside: the angular medallions of village rugs. */
const diamond = (dx: number, dy: number, rx: number, ry: number) => Math.abs(dx) / rx + Math.abs(dy) / ry;
const ellipse = (dx: number, dy: number, rx: number, ry: number) => Math.hypot(dx / rx, dy / ry);
const octagon = (dx: number, dy: number, rx: number, ry: number) => {
  const a = Math.abs(dx) / rx, b = Math.abs(dy) / ry;
  return Math.max(a, b, (a + b) / 1.45);
};

type Small = { w: number; h: number; at(x: number, y: number, flip?: boolean): string | null };

/** A rug with one picture in the middle of its field. On longer rugs, rows of small motifs fill the field above
 * and below it. `bg` paints the rest (near = within 2 knots of a picture, kept plain). */
function emblemRug(o: { bw: number; ink: string; guard: string; inner?: string; border: Border; pic: Pic; extras?: Small[]; bg: (fx: number, fy: number, fw: number, fh: number, near: boolean) => string }): Color {
  const gap = 3;
  return framed({ ...o, field: (fx, fy, fw, fh) => {
    const ox = Math.floor((fw - o.pic.w) / 2), oy = Math.floor((fh - o.pic.h) / 2);
    const c = o.pic.get(fx - ox, fy - oy);
    if (c) return c;
    let near = fx >= ox - 2 && fx < ox + o.pic.w + 2 && fy >= oy - 2 && fy < oy + o.pic.h + 2;
    const ex = o.extras;
    if (ex?.length && !near) {
      const eh = Math.max(...ex.map((e) => e.h)), ew = Math.max(...ex.map((e) => e.w));
      const above = fy < oy, d = above ? oy - gap - 1 - fy : fy - (oy + o.pic.h + gap);
      const room = above ? oy - gap : fh - (oy + o.pic.h + gap);
      const rows = Math.floor((room + gap - 1) / (eh + gap));
      const k = Math.floor(d / (eh + gap));
      if (d >= 0 && k < rows) {
        const ly = d - k * (eh + gap), n = Math.max(1, Math.min(3, Math.floor((fw + gap) / (ew + gap)) - (k % 2)));
        const slot = fw / n, i = Math.min(n - 1, Math.floor(fx / slot));
        const e = ex[(k + i + (above ? 0 : 1)) % ex.length];
        const lx = fx - Math.round(i * slot + (slot - e.w) / 2);
        const yy = above ? eh - 1 - ly : ly;
        const pick = e.at(lx, yy - (eh - e.h), (i + k) % 2 === 1);
        if (pick) return pick;
        if (lx >= -1 && lx <= e.w && ly >= -1 && ly <= eh) near = true;
      }
    }
    return o.bg(fx, fy, fw, fh, near);
  } });
}

/** Small diamond florets on a plain ground, kept clear of the picture. */
const florets = (ground: string, a: string, b: string, p = 7) => (fx: number, fy: number, _w: number, fh: number, near: boolean) => {
  if (near) return ground;
  const odd = mod(Math.floor((fy - fh) / p), 2) === 1;
  const u = mod(fx + (odd ? Math.floor(p / 2) : 0), p) - Math.floor(p / 2), v = mod(fy - fh, p) - Math.floor(p / 2);
  const r = Math.abs(u) + Math.abs(v);
  return r === 0 ? a : r === 1 ? b : ground;
};

// ---- Sprites -------------------------------------------------------------------------------------------------
const DEER = sprite([
  '.......c.c',
  '........c.',
  '.......aa.',
  '.aaaaaaaa.',
  'aaaaaaaa..',
  '.a.a..a.a.',
  '.a..a.a..a',
], { a: C.gold, c: C.ivory });
const HORSE = sprite([
  '.......aa.',
  '......aaaa',
  '.....aaa..',
  'aaaaaaaa..',
  'a.aaaaaa..',
  '..a.a.a.a.',
  '..a..a.a..',
], { a: C.ivory });
const CYPRESS = sprite([
  '...g...',
  '..ggg..',
  '..gdg..',
  '.ggggg.',
  '.gdggg.',
  'ggggdgg',
  'ggggggg',
  '...b...',
], { g: C.green, d: C.dgreen, b: C.brown });
const POMEGRANATE = sprite([
  '..d.d..',
  '...d...',
  '.rrrrr.',
  'rrrsrrr',
  'rrsrsrr',
  'rrrsrrr',
  '.rrrrr.',
  '..rrr..',
], { r: C.red, s: C.gold, d: C.dgreen });
const BOTEH = sprite([
  '.....a.',
  '....aa.',
  '...aba.',
  '..abba.',
  '.abbbba',
  'abbcbba',
  'abbbbba',
  '.abbba.',
  '..aaa..',
], { a: C.ink, b: C.red, c: C.gold });
const BIRD = sprite([
  '..bb....',
  '.bbwb...',
  'obbbbbb.',
  '..bbbbbb',
  '...bb..b',
  '...y.y..',
], { b: C.navy, w: C.ivory, o: C.gold, y: C.brown });
const ROSE = sprite([
  '..ppp..',
  '.prrrp.',
  'prrqrrp',
  'prqqqrp',
  'prrqrrp',
  '.prrrp.',
  '..ppp..',
], { p: C.pink, r: C.rose, q: C.wine });
const VASE = sprite([
  '..aaaaa..',
  '...aba...',
  '..aabaa..',
  '.aabbbaa.',
  'aabbcbbaa',
  'aabbbbbaa',
  '.aabbbaa.',
  '..aaaaa..',
], { a: C.gold, b: C.navy, c: C.ivory });
const LAMP = sprite([
  '...a...',
  '...a...',
  '..aaa..',
  '.abcba.',
  'aabbbaa',
  '.aaaaa.',
  '..a.a..',
], { a: C.gold, b: C.ochre, c: C.ivory });
const FLOWER = sprite([
  'l..P..l',
  '.lPPPl.',
  'PPPyPPP',
  '.PyqyP.',
  'PPPyPPP',
  '.lPPPl.',
  'l..P..l',
], { P: 'P', y: C.gold, q: C.red, l: C.green });
const FLOWER_RED = { w: 7, h: 7, at: (x: number, y: number, f?: boolean) => { const c = FLOWER.at(x, y, f); return c === 'P' ? C.rose : c; } };
const BIRD_GOLD = { w: 8, h: 6, at: (x: number, y: number, f?: boolean) => { const c = BIRD.at(x, y, f); return c === C.navy ? C.gold : c === C.gold ? C.red : c; } };
const KUFIC = sprite([
  'tttttttt.',
  't......t.',
  't.tttt.t.',
  't.t..t.t.',
  't.t.tt.t.',
  't.t....t.',
  't.tttttt.',
  't........',
  'ttttttttt',
], { t: 'T' });

// ---- The thirty designs ------------------------------------------------------------------------------------
const d = (id: string, category: DesignCategory, en: string, fa: string, color: Color): Design => ({ id, category, name: { en, fa }, color });

const FRESH: Design[] = [
  // Movement: horsemen and deer of the hunting rugs; a bold Qashqai; a field of Turkmen guls.
  d('shekargah', 'movement', 'Hunting rug', 'شکارگاه', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.navy, C.gold, C.red), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 18), row = cells(fy, fh, 12);
    const kind = (col.i + row.i) % 3;
    const s = kind === 0 ? DEER : kind === 1 ? CYPRESS : HORSE;
    const c = s.centred(col.l, row.l, col.len, row.len, (row.i % 2) === 1);
    if (c) return c;
    return hash(fx, fy) % 23 === 0 ? C.gold : hash(fx + 7, fy) % 29 === 0 ? C.ivory : C.dred;
  } })),
  d('qashqai', 'movement', 'Qashqai', 'قشقایی', framed({ bw: 6, ink: C.black, guard: C.gold, border: bTeeth(C.navy, C.ivory), field: (fx, fy, fw, fh) => {
    const row = cells(fy, fh, 24);
    const m = diamond(fx - (fw - 1) / 2, row.l - (row.len - 1) / 2, fw * 0.36, row.len * 0.46);
    if (m < 0.22) return C.gold;
    if (m < 0.45) return C.navy;
    if (m < 0.56) return mod(fx + fy, 2) ? C.ivory : C.navy;
    if (m < 0.7) return C.teal;
    if (m < 0.8) return C.ivory;
    if (m < 1) return C.dred;
    const star = (mod(fx, 9) === 4 && Math.abs(mod(fy, 8) - 4) <= 1) || (mod(fy, 8) === 4 && Math.abs(mod(fx, 9) - 4) <= 1);
    return star ? (mod(fx + fy, 3) === 0 ? C.gold : C.ivory) : C.red;
  } })),
  d('torkaman', 'movement', 'Turkmen guls', 'ترکمن', framed({ bw: 5, ink: C.black, guard: C.ivory, inner: C.black, border: bDiamonds(C.wine, C.ivory, C.navy, 6), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 12), row = cells(fy, fh, 12);
    const dx = col.l - (col.len - 1) / 2, dy = row.l - (row.len - 1) / 2;
    const m = octagon(dx, dy, col.len * 0.44, row.len * 0.44);
    if (m < 0.25) return C.gold;
    if (m < 0.85) return (dx < 0) === (dy < 0) ? C.navy : C.ivory;
    if (m < 1) return C.ivory;
    const corner = diamond(Math.min(col.l, col.len - 1 - col.l), Math.min(row.l, row.len - 1 - row.l), 1.6, 1.6);
    return corner < 1 ? C.navy : C.dred;
  } })),

  // Health: the tree of life, a vase of flowers, the calm blue and ivory of Nain.
  d('derakht', 'health', 'Tree of life', 'درخت زندگی', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.dgreen, C.ivory, C.red, 8), field: (fx, fy, fw, fh) => {
    const cx = (fw - 1) / 2, dx = Math.abs(fx - cx);
    if (fy >= fh - 2) return C.green;
    if (dx < 1 && fy > 3) return C.brown;
    for (let by = fh - 6; by > 3; by -= 6) {
      const len = (fw / 2 - 3) * (0.45 + 0.55 * (by / fh));
      const lift = by - fy;
      if (dx >= 1 && dx <= len && Math.abs(lift - Math.floor(dx * 0.5)) < 0.6) return C.brown;
      if (dx >= 2 && dx <= len && lift - Math.floor(dx * 0.5) === 1 && mod(Math.round(dx), 2) === 0) return C.green;
      if (Math.abs(dx - len) <= 1 && Math.abs(lift - Math.floor(len * 0.5)) <= 1) return dx === Math.round(len) && lift === Math.floor(len * 0.5) ? C.gold : C.red;
    }
    if (fy <= 4 && dx < 3) return C.green;
    return hash(fx, fy) % 31 === 0 ? C.red : C.cream;
  } })),
  d('goldani', 'health', 'Vase of flowers', 'گلدانی', framed({ bw: 6, ink: C.ink, guard: C.gold, border: bDiamonds(C.red, C.ivory, C.gold), field: (fx, fy, fw, fh) => {
    const cx = (fw - 1) / 2, dx = Math.abs(fx - cx), top = fh - 9;
    const v = VASE.at(fx - (cx - 4), fy - top);
    if (v) return v;
    if (fy >= top || fy < 1) return C.navy;
    // the main stem, then pairs of curving branches that each end in a flower
    if (dx < 0.6 && fy > 3) return C.green;
    const reach = fw / 2 - 4, step = 9;
    for (let by = top - 4, k = 0; by > 4; by -= step, k++) {
      const len = Math.max(4, reach * (0.55 + 0.45 * (by / top)));
      const t = dx / len, lift = Math.round(Math.sin(t * Math.PI * 0.5) * 4);
      if (dx >= 1 && dx < len - 1 && by - fy === lift) return C.green;
      if (dx >= 2 && dx < len - 2 && by - fy === lift - 1 && mod(Math.round(dx), 3) === 0) return C.dgreen;
      const f = FLOWER.at(dx - (len - 3), fy - (by - 4 - 3));
      if (f) return f === 'P' ? [C.red, C.ivory, C.pink][k % 3] : f;
    }
    const crown = FLOWER.at(fx - (cx - 3), fy - 0);
    if (crown) return crown === 'P' ? C.red : crown;
    return C.navy;
  } })),
  d('naein', 'health', 'Nain', 'نائین', framed({ bw: 6, ink: C.dnavy, guard: C.ivory, inner: C.sky, border: bDiamonds(C.sky, C.navy, C.ivory), field: (fx, fy, fw, fh) => {
    const dx = fx - (fw - 1) / 2, dy = fy - (fh - 1) / 2;
    const ang = Math.atan2(dy, dx);
    const m = ellipse(dx, dy, fw * 0.36, Math.min(fh * 0.3, fw * 0.42)) - 0.06 * Math.cos(12 * ang);
    if (m < 0.2) return C.navy;
    if (m < 0.32) return C.ivory;
    if (m < 0.78) return Math.abs(mod(Math.round(ang * 6 / Math.PI * 2), 4) - 2) < 1 && m > 0.45 ? C.ivory : C.sky;
    if (m < 0.9) return C.navy;
    if (m < 1) return C.ivory;
    if (Math.abs(dx) < 1.6 && Math.abs(Math.abs(dy) - Math.min(fh * 0.3, fw * 0.42) - 2) < 2) return C.navy;
    const p = 12, q = 14, t = mod(fy, q) / q, xx = mod(fx, p);
    const cv = p / 2 + (p / 2 - 1) * Math.sin(2 * Math.PI * t);
    if (Math.abs(xx - cv) < 0.7 || Math.abs(xx - (p - cv)) < 0.7) return C.navy;
    return mod(fx * 3 + fy, 17) === 0 ? C.sky : C.ivory;
  } })),

  // Diet: pomegranates, Bakhtiari garden panels, flowers and leaves.
  d('anar', 'diet', 'Pomegranates', 'انار', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bDiamonds(C.dgreen, C.red, C.gold), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 12), row = cells(fy, fh, 12);
    const c2 = staggered(fx, fw, 12, row.i % 2 === 1);
    void col;
    if (c2) {
      const s = POMEGRANATE.centred(c2.l, row.l, c2.len, row.len);
      if (s) return s;
      const lx = c2.l - (c2.len - 1) / 2, ly = row.l - (row.len - 1) / 2;
      if (Math.abs(ly + 3) < 0.6 && Math.abs(lx) >= 2 && Math.abs(lx) <= 3) return C.green;
    }
    return mod(fx + fy * 2, 9) === 0 ? C.beige : C.ivory;
  } })),
  d('kheshti', 'diet', 'Garden panels', 'خشتی بختیاری', framed({ bw: 5, ink: C.ink, guard: C.gold, border: bRosettes(C.ivory, C.red, C.navy, 6), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 12), row = cells(fy, fh, 13);
    if (col.l < 1 || row.l < 1) return C.ink;
    const bgs = [C.red, C.navy, C.cream, C.dgreen, C.ochre];
    const bg = bgs[(col.i * 2 + row.i * 3) % bgs.length];
    const lx = col.l - 1, ly = row.l - 1, cw = col.len - 1, ch = row.len - 1;
    const kind = (col.i + row.i) % 3;
    if (kind === 0) { const s = CYPRESS.centred(lx, ly, cw, ch); if (s) return bg === C.dgreen ? (s === C.green ? C.gold : s) : s; }
    else if (kind === 1) { const s = POMEGRANATE.centred(lx, ly, cw, ch); if (s) return bg === C.red ? (s === C.red ? C.ivory : s) : s; }
    else { const m = diamond(lx - (cw - 1) / 2, ly - (ch - 1) / 2, cw * 0.38, ch * 0.38); if (m < 0.35) return C.gold; if (m < 1 && m > 0.75) return C.ivory; }
    return bg;
  } })),
  d('golobarg', 'diet', 'Flowers and leaves', 'گل و برگ', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bZigzag(C.red, C.ivory), field: (fx, fy, fw, fh) => {
    const row = cells(fy, fh, 10), col = staggered(fx, fw, 11, row.i % 2 === 1);
    if (col) {
      const petals = [C.rose, C.ivory, C.gold][(row.i + col.i) % 3];
      const f = FLOWER.centred(col.l, row.l, col.len, row.len);
      if (f) return f === 'P' ? petals : f;
    }
    const v = mod(fx + fy, 10), u = mod(fx - fy, 10);
    if ((v === 0 || u === 0) && mod(fy, 2) === 0) return C.dgreen;
    return C.dnavy;
  } })),

  // Music: angular Heriz, golden arabesques, the flower net of Mina Khani.
  d('heriz', 'music', 'Heriz', 'هریس', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.navy, C.gold, C.red, 9), field: (fx, fy, fw, fh) => {
    const dx = fx - (fw - 1) / 2, dy = fy - (fh - 1) / 2;
    const m = diamond(Math.round(dx / 2) * 2, Math.round(dy / 2) * 2, fw * 0.42, fh * 0.42);
    if (m < 0.18) return C.red;
    if (m < 0.3) return C.gold;
    if (m < 0.55) return mod(Math.round(dx) + Math.round(dy), 4) === 0 ? C.ivory : C.navy;
    if (m < 0.65) return C.ivory;
    if (m < 0.95) return C.navy;
    if (m < 1.05) return mod(fx + fy, 2) ? C.ivory : C.red;
    const sx = Math.min(fx, fw - 1 - fx), sy = Math.min(fy, fh - 1 - fy);
    if (sx + sy < fw * 0.28) return sx + sy > fw * 0.28 - 1.5 ? C.ivory : C.navy;
    const u = mod(fx, 8) - 4, v = mod(fy, 8) - 4;
    if (Math.abs(u) + Math.abs(v) <= 1) return C.ivory;
    if ((u === 0 || v === 0) && Math.abs(u) + Math.abs(v) <= 2) return C.teal;
    return C.red;
  } })),
  d('eslimi', 'music', 'Arabesques', 'اسلیمی', framed({ bw: 6, ink: C.black, guard: C.gold, border: bMeander(C.dteal, C.gold), field: (fx, fy) => {
    const p = 14, q = 16, t = mod(fy, q) / q, xx = mod(fx, p);
    const cv = p / 2 + (p / 2 - 1.5) * Math.sin(2 * Math.PI * t);
    const on1 = Math.abs(xx - cv) < 0.75, on2 = Math.abs(xx - (p - cv)) < 0.75;
    if (on1 || on2) return C.gold;
    const nx = mod(fx + p / 2, p) - p / 2, ny = mod(fy, q) - q / 2;
    const r = Math.abs(nx) + Math.abs(ny);
    if (r <= 1) return C.ivory;
    if (r <= 3 && (Math.abs(nx) <= 1 || Math.abs(ny) <= 1)) return C.red;
    const cx = mod(fx, p) - p / 2, cy = mod(fy + q / 2, q) - q / 2;
    if (Math.abs(cx) + Math.abs(cy) <= 1) return C.red;
    return C.dteal;
  } })),
  d('minakhani', 'music', 'Mina Khani', 'مینا‌خانی', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.red, C.gold, C.ivory), field: (fx, fy) => {
    const p = 12, u = mod(fx, p) - p / 2, v = mod(fy, p) - p / 2;
    const r = Math.abs(u) + Math.abs(v), ch = Math.max(Math.abs(u), Math.abs(v));
    if (ch <= 0.5) return C.red;
    if (r <= 2.5) return C.ivory;
    const u2 = mod(fx + p / 2, p) - p / 2, v2 = mod(fy + p / 2, p) - p / 2;
    if (Math.abs(u2) + Math.abs(v2) <= 1.5) return Math.abs(u2) + Math.abs(v2) < 0.6 ? C.red : C.gold;
    if (Math.abs(Math.abs(u) - Math.abs(v)) < 0.5 && r > 3) return C.sky;
    return C.navy;
  } })),

  // Study: a Kashan medallion, the fish pattern of Tabriz, corners and a round medallion.
  d('kashan', 'study', 'Kashan medallion', 'ترنج کاشان', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bDiamonds(C.navy, C.gold, C.red), field: (fx, fy, fw, fh) => {
    const dx = fx - (fw - 1) / 2, dy = fy - (fh - 1) / 2;
    const ang = Math.atan2(dy, dx);
    const m = ellipse(dx, dy, fw * 0.3, fh * 0.3) - 0.07 * Math.cos(8 * ang);
    if (m < 0.25) return C.ivory;
    if (m < 0.45) return C.red;
    if (m < 0.85) return mod(fx + fy, 4) === 0 ? C.gold : C.navy;
    if (m < 1) return C.ivory;
    if (Math.abs(dx) < 1.5 && Math.abs(Math.abs(dy) - fh * 0.36) < 2) return C.navy;
    const sx = Math.min(fx, fw - 1 - fx), sy = Math.min(fy, fh - 1 - fy);
    if (ellipse(sx, sy, fw * 0.25, fh * 0.2) < 1) return ellipse(sx, sy, fw * 0.25, fh * 0.2) > 0.85 ? C.navy : C.ivory;
    return hash(fx, fy) % 13 === 0 ? C.gold : C.red;
  } })),
  d('mahi', 'study', 'Fish pattern', 'ماهی‌درهم', framed({ bw: 6, ink: C.ink, guard: C.gold, border: bRosettes(C.red, C.ivory, C.navy, 8), field: (fx, fy) => {
    const p = 10, u = mod(fx, p) - p / 2, v = mod(fy, p) - p / 2;
    const r = Math.abs(u) + Math.abs(v);
    if (r <= 1) return C.red;
    if (r <= 2) return C.ivory;
    if (Math.abs(r - 5) < 0.6) return C.gold;
    const leaf = Math.abs(Math.abs(u) - 2.5) < 1 && Math.abs(Math.abs(v) - 2.5) < 1 && Math.sign(u) === Math.sign(v);
    if (leaf) return C.teal;
    const leaf2 = Math.abs(Math.abs(u) - 2.5) < 1 && Math.abs(Math.abs(v) - 2.5) < 1;
    if (leaf2) return C.sky;
    return C.dnavy;
  } })),
  d('lachak', 'study', 'Corners and medallion', 'لچک‌ترنج', framed({ bw: 6, ink: C.ink, guard: C.navy, border: bZigzag(C.ivory, C.red), field: (fx, fy, fw, fh) => {
    const dx = fx - (fw - 1) / 2, dy = fy - (fh - 1) / 2;
    const rr = Math.min(fw * 0.3, fh * 0.32);
    const m = Math.hypot(dx, dy * Math.max(1, rr / (fh * 0.32))) / rr;
    if (m < 0.3) return C.gold;
    if (m < 0.45) return C.red;
    if (m < 0.85) return mod(Math.round(Math.atan2(dy, dx) * 4), 2) ? C.navy : C.dnavy;
    if (m < 1) return C.red;
    const sx = Math.min(fx, fw - 1 - fx), sy = Math.min(fy, fh - 1 - fy);
    const q = Math.hypot(sx, sy) / (fw * 0.32);
    if (q < 1) return q > 0.82 ? C.red : C.navy;
    return mod(fx, 6) === 3 && mod(fy, 6) === 3 ? C.navy : C.ivory;
  } })),

  // Coding: interlaced girih stars, khatam inlay, and the stripes of a jajim.
  d('gereh', 'coding', 'Girih', 'گره‌چینی', framed({ bw: 5, ink: C.black, guard: C.gold, border: bMeander(C.black, C.turq), field: (fx, fy) => {
    const p = 12, u = mod(fx, p) - p / 2 + 0.5, v = mod(fy, p) - p / 2 + 0.5;
    const au = Math.abs(u), av = Math.abs(v);
    const star = (au <= 3.5 && av <= 3.5) && (au + av <= 5) || (au + av <= 4.6 && Math.max(au, av) <= 4.5);
    if (au + av <= 1.5) return C.ivory;
    if (star) return au + av <= 3 ? C.turq : C.gold;
    if (au < 0.6 || av < 0.6) return C.ivory;
    if (Math.abs(au - av) < 0.6) return C.brick;
    return C.dnavy;
  } })),
  d('khatam', 'coding', 'Khatam inlay', 'خاتم', framed({ bw: 5, ink: C.black, guard: C.ivory, border: bTeeth(C.walnut, C.gold, 4), field: (fx, fy) => {
    const p = 8, u = mod(fx, p) - 3.5, v = mod(fy, p) - 3.5;
    const au = Math.abs(u), av = Math.abs(v);
    if (au + av <= 1) return C.gold;
    if (au + av <= 3 && Math.min(au, av) <= 0.5) return C.turq;
    if (Math.max(au, av) <= 2.5 && au + av <= 4) return C.ivory;
    const u2 = mod(fx + 4, p) - 3.5, v2 = mod(fy + 4, p) - 3.5;
    if (Math.abs(u2) + Math.abs(v2) <= 1) return C.red;
    return mod(Math.floor(fx / p) + Math.floor(fy / p), 2) ? C.walnut : C.black;
  } })),
  d('jajim', 'coding', 'Jajim stripes', 'جاجیم', framed({ bw: 3, ink: C.ink, guard: C.ivory, border: bStripes(C.red), field: (fx, fy) => {
    const bands: [number, (x: number, y: number) => string][] = [
      [3, () => C.red],
      [1, () => C.ivory],
      [4, (x, y) => (Math.abs(mod(x, 6) - 3) + Math.abs(y - 1.5) <= 2 ? C.gold : C.navy)],
      [1, () => C.ivory],
      [2, (x, y) => (mod(x + y, 2) ? C.teal : C.dteal)],
      [3, () => C.dred],
      [1, () => C.gold],
      [3, (x, y) => (mod(x, 4) === y ? C.ivory : C.green)],
      [1, () => C.gold],
      [2, () => C.navy],
    ];
    const T = bands.reduce((s, b) => s + b[0], 0);
    let y = mod(fy, T);
    for (const [hgt, f] of bands) { if (y < hgt) return f(fx, y); y -= hgt; }
    return C.red;
  } })),

  // Language: square Kufic in glazed brick, a fine Senneh, rows of boteh.
  d('kufi', 'language', 'Square Kufic', 'کوفی بنایی', framed({ bw: 5, ink: C.walnut, guard: C.turq, border: bMeander(C.brick, C.ivory), field: (fx, fy) => {
    const tx = Math.floor(fx / 10), ty = Math.floor(fy / 10);
    const s = KUFIC.at(mod(fx, 10), mod(fy, 10), (tx + ty) % 2 === 1);
    if (s) return (tx + ty) % 2 ? C.turq : C.navy;
    return mod(fx + fy, 2) === 0 ? C.brick : C.orange;
  } })),
  d('senneh', 'language', 'Senneh', 'سنه', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bDiamonds(C.navy, C.red, C.gold, 6), field: (fx, fy, fw, fh) => {
    const dx = fx - (fw - 1) / 2, dy = fy - (fh - 1) / 2;
    const m = diamond(dx, dy, fw * 0.4, fh * 0.42);
    if (m < 1) {
      const ring = Math.floor(m * 6);
      return [C.gold, C.navy, C.ivory, C.red, C.sky, C.navy][ring];
    }
    const u = mod(fx, 6) - 2.5, v = mod(fy, 6) - 2.5;
    if (Math.abs(u) + Math.abs(v) <= 1) return C.gold;
    if (Math.abs(Math.abs(u) + Math.abs(v) - 2.5) < 0.5) return C.ivory;
    return C.red;
  } })),
  d('boteh', 'language', 'Boteh rows', 'بته‌جقه', framed({ bw: 6, ink: C.ink, guard: C.gold, border: bRosettes(C.navy, C.ivory, C.red), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 9), row = cells(fy, fh, 11);
    const s = BOTEH.centred(col.l, row.l, col.len, row.len, row.i % 2 === 1);
    const fills = [C.navy, C.gold, C.teal, C.ivory];
    if (s) return s === C.red ? fills[(col.i + row.i) % fills.length] : s === C.gold ? C.red : s;
    return C.red;
  } })),

  // Reading: large Kerman botehs, scattered flowers, the roses of Qajar-era rugs.
  d('kerman', 'reading', 'Kerman boteh', 'بته‌جقهٔ کرمان', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.rose, C.ivory, C.gold, 8), field: (fx, fy, fw, fh) => {
    const row = cells(fy, fh, 14);
    const col = staggered(fx, fw, 18, row.i % 2 === 1);
    if (!col) return mod(fx * 5 + fy * 3, 23) === 0 ? C.pink : C.ivory;
    const lx = (col.l - (col.len - 7 * 1.6) / 2) / 1.6, ly = (row.l - (row.len - 9 * 1.4) / 2) / 1.4;
    const s = BOTEH.at(lx, ly, row.i % 2 === 0);
    if (s) return s === C.ink ? C.navy : s === C.red ? [C.pink, C.sky, C.green][(row.i + col.i) % 3] : C.rose;
    return mod(fx * 5 + fy * 3, 23) === 0 ? C.pink : C.ivory;
  } })),
  d('afshan', 'reading', 'Scattered flowers', 'افشان', framed({ bw: 6, ink: C.black, guard: C.gold, border: bDiamonds(C.red, C.ivory, C.navy, 7), field: (fx, fy) => {
    const p = 7, gx = Math.floor(fx / p), gy = Math.floor(fy / p);
    const hsh = hash(gx, gy);
    const ox = 2 + (hsh % 3), oy = 2 + ((hsh >> 3) % 3);
    const u = mod(fx, p) - ox, v = mod(fy, p) - oy;
    const cols = [C.red, C.ivory, C.gold, C.teal, C.pink];
    if (u === 0 && v === 0) return C.gold;
    if (Math.abs(u) + Math.abs(v) === 1) return cols[hsh % cols.length];
    const tendril = Math.abs(Math.sin((fx + fy * 0.6) * 0.45) * 3 - mod(fy, 6) + 1.5) < 0.4;
    if (tendril) return C.dgreen;
    return C.dnavy;
  } })),
  d('golfarang', 'reading', 'Roses', 'گل‌فرنگ', framed({ bw: 6, ink: C.ink, guard: C.pink, border: bRosettes(C.ivory, C.rose, C.green, 8), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 18), row = cells(fy, fh, 14);
    const shift = row.i % 2 ? 4 : -4;
    const s = ROSE.centred(col.l + (col.i % 2 ? shift : -shift) / 2, row.l, col.len, row.len);
    if (s) return s;
    const lx = col.l - col.len / 2, ly = row.l - row.len / 2;
    if (Math.abs(Math.abs(lx) - 5) < 1.2 && Math.abs(ly - lx * 0.4) < 1) return C.green;
    if (Math.abs(Math.abs(lx) - 6) < 1 && Math.abs(ly + 2) < 1) return C.dgreen;
    return C.walnut;
  } })),

  // Writing and art: birds and flowers, Zell-e-Soltan vases, a block-printed qalamkar.
  d('golomorgh', 'writing', 'Birds and flowers', 'گل و مرغ', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bZigzag(C.dgreen, C.gold), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 18), row = cells(fy, fh, 13);
    const flip = (col.i + row.i) % 2 === 1;
    const b = BIRD.centred(col.l, row.l - 2, col.len, row.len, flip);
    if (b) return b;
    const lx = col.l - col.len / 2, ly = row.l - row.len / 2;
    if (Math.abs(ly - 2) < 0.6 && Math.abs(lx) < 6) return C.brown;
    if (Math.abs(ly - 3) < 0.6 && Math.abs(Math.abs(lx) - 5) < 1) return C.green;
    if (Math.abs(ly - 1) < 1.1 && Math.abs(Math.abs(lx) - 6) < 1.1) return C.red;
    return hash(fx, fy) % 37 === 0 ? C.rose : C.cream;
  } })),
  d('zellesoltan', 'writing', 'Zell-e-Soltan', 'ظل‌السلطان', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bRosettes(C.navy, C.pink, C.gold, 8), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 12), row = cells(fy, fh, 16);
    const lx = col.l - (col.len - 9) / 2, ly = row.l - (row.len - 15) / 2;
    const v = VASE.at(lx, ly - 7);
    if (v) return v;
    const r = ROSE.at(lx + 1, ly);
    if (r) return r;
    if (ly >= 6 && ly < 7.5 && (Math.floor(lx) === 1 || Math.floor(lx) === 7)) return C.green;
    return C.ivory;
  } })),
  d('ghalamkar', 'writing', 'Qalamkar print', 'قلمکار', framed({ bw: 6, ink: C.walnut, guard: C.cream, border: bTeeth(C.brick, C.cream, 5), field: (fx, fy, fw, fh) => {
    const col = cells(fx, fw, 12), row = cells(fy, fh, 12);
    if (Math.abs(col.l) < 0.6 && mod(fy, 2) === 0) return C.brick;
    const cy = (row.i + col.i) % 2 === 0;
    const s = cy ? CYPRESS.centred(col.l, row.l, col.len, row.len) : BOTEH.centred(col.l, row.l, col.len, row.len, col.i % 2 === 1);
    if (s) return s === C.green ? C.walnut : s === C.dgreen ? C.brick : s === C.red ? C.brick : s === C.ink ? C.walnut : s === C.gold ? C.ochre : C.navy;
    return C.cream;
  } })),

  // Prayer and calm: the prayer arch with its lamp, the pillared arch, the sun (shamseh).
  d('mehrabi', 'prayer', 'Prayer arch', 'محرابی', framed({ bw: 6, ink: C.ink, guard: C.ivory, border: bDiamonds(C.navy, C.gold, C.ivory), field: (fx, fy, fw, fh) => {
    const cx = (fw - 1) / 2, rx = fw / 2, archH = Math.min(fh * 0.4, 18);
    const t = Math.min(1, Math.abs(fx - cx) / rx);
    const archY = archH * (1 - Math.sqrt(1 - t * t)) + archH * 0.15 * (1 - t);
    if (fy < archY - 1) return mod(fx + fy, 5) === 0 ? C.gold : C.navy;
    if (fy < archY) return C.ivory;
    const l = LAMP.at(fx - (cx - 3), fy - archH * 0.3 - 1);
    if (l) return l;
    if (Math.abs(fx - cx) < 0.6 && fy < archH * 0.3 + 1 && fy >= archY) return C.gold;
    if (fy > fh - 4) return mod(fx, 4) < 2 ? C.gold : C.dred;
    const u = mod(fx - Math.round(cx) + 4, 9) - 4, v = mod(fy - fh, 9) - 4, r = Math.abs(u) + Math.abs(v);
    if (r === 0) return C.gold;
    if (r <= 2 && (u === 0 || v === 0)) return C.dred;
    return C.red;
  } })),
  d('sotoondar', 'prayer', 'Pillared arch', 'محرابی ستون‌دار', framed({ bw: 6, ink: C.ink, guard: C.gold, border: bRosettes(C.red, C.ivory, C.navy, 8), field: (fx, fy, fw, fh) => {
    const cx = (fw - 1) / 2, archH = Math.min(fh * 0.35, 14), rx = fw / 2 - 4;
    const inCol = Math.abs(fx - 3) < 1.1 || Math.abs(fx - (fw - 4)) < 1.1;
    if (inCol && fy >= archH) return mod(fy, 6) === 0 ? C.gold : C.navy;
    const t = Math.min(1, Math.abs(fx - cx) / rx);
    const archY = archH * (1 - Math.sqrt(1 - t * t)) + 1;
    if (Math.abs(fx - cx) <= rx && Math.abs(fy - archY) < 0.8) return C.red;
    if (fy < archY || Math.abs(fx - cx) > rx + 1) return mod(fx + fy, 4) === 0 ? C.gold : C.ivory;
    const l = LAMP.at(fx - (cx - 3), fy - archH * 0.35 - 1);
    if (l) return l;
    if (Math.abs(fx - cx) < 0.6 && fy >= archY && fy < archH * 0.35 + 1) return C.gold;
    // a vase of three flowers on the floor of the arch
    const vTop = fh - 9;
    const v = VASE.at(fx - (cx - 4), fy - vTop);
    if (v) return v;
    const bunch = vTop - 15;
    if (bunch > archH * 0.35 + 8) {
      for (const [ox, oy, col] of [[0, 0, C.red], [-7, 4, C.pink], [7, 4, C.navy]] as [number, number, string][]) {
        const f = FLOWER.at(fx - (cx - 3 + ox), fy - (bunch + oy));
        if (f) return f === 'P' ? col : f;
        const y0 = bunch + oy + 7, k = (vTop - fy) / (vTop - y0);
        if (fy >= y0 && fy < vTop && Math.abs(fx - (cx + ox * k)) < 0.7) return C.green;
      }
    }
    const u = mod(fx - Math.round(cx) + 4, 9) - 4, w = mod(fy - fh, 9) - 4;
    if (Math.abs(u) + Math.abs(w) === 0 && fy < bunch - 2) return C.beige;
    return C.cream;
  } })),
  d('shamseh', 'prayer', 'Shamseh sun', 'شمسه', framed({ bw: 6, ink: C.black, guard: C.gold, border: bMeander(C.dnavy, C.gold), field: (fx, fy, fw, fh) => {
    const row = cells(fy, fh, fw * 0.95);
    const dx = fx - (fw - 1) / 2, dy = row.l - (row.len - 1) / 2;
    const r = Math.hypot(dx, dy), R = Math.min(fw, row.len) * 0.42;
    const ang = Math.atan2(dy, dx);
    const ray = R * (0.72 + 0.28 * Math.max(0, Math.cos(8 * ang)));
    if (r < R * 0.22) return C.ivory;
    if (r < R * 0.4) return C.gold;
    if (r < R * 0.46) return C.red;
    if (r < ray) return mod(Math.round(ang * 8 / Math.PI), 2) ? C.gold : C.ochre;
    if (r < ray + 1) return C.ivory;
    return hash(fx, fy) % 29 === 0 ? C.gold : C.navy;
  } })),
];

export const SAMPLES: Design[] = [
  d('savar', 'movement', 'Horse rider', 'سوارکار', emblemRug({ bw: 4, ink: C.ink, guard: C.ivory, border: bRosettes(C.navy, C.gold, C.ivory, 7), pic: rider(), extras: [DEER, CYPRESS], bg: florets(C.red, C.gold, C.dred) })),
  d('ketabgol', 'reading', 'Book in bloom', 'کتاب و گل', emblemRug({ bw: 4, ink: C.ink, guard: C.red, border: bZigzag(C.dgreen, C.gold), pic: bookInBloom(), extras: [FLOWER_RED, BIRD], bg: florets(C.cream, C.green, C.beige, 8) })),
  d('ghanun', 'music', 'Qanun', 'قانون', emblemRug({ bw: 4, ink: C.ink, guard: C.gold, border: bDiamonds(C.red, C.ivory, C.gold, 6), pic: qanun(), extras: [BIRD_GOLD, FLOWER_RED], bg: florets(C.navy, C.gold, C.dnavy) })),
];

const CLASSIC_NAMES: Record<string, { en: string; fa: string }> = {
  madder: { en: 'Madder red', fa: 'روناسی' }, ivory: { en: 'Ivory', fa: 'شیری' }, indigo: { en: 'Indigo', fa: 'نیلی' }, firuzeh: { en: 'Turquoise', fa: 'فیروزه‌ای' },
};

export const DESIGNS: Design[] = [
  ...COLORWAYS.map((c): Design => ({ id: c, category: 'classic', name: CLASSIC_NAMES[c], color: (x, y, w, h) => patternColor(x, y, w, h, RUG_PALETTES[c]) })),
  ...FRESH,
  ...SAMPLES,
];

const BY_ID = new Map(DESIGNS.map((x) => [x.id, x]));
export const isDesign = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);
export const designOf = (id: string): Design => BY_ID.get(id) ?? BY_ID.get('madder')!;
export const designColor = (id: string, x: number, y: number, w: number, h: number): string => designOf(id).color(x, y, w, h);
