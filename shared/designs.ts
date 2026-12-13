// Every rug design: the four classic colourways of the first pattern, and thirty more in ten habit categories.
// A design is a colour for knot (x, y) of a w×h rug: 52 knots wide, as tall as its rows need (42 to 90 knots),
// so it can be drawn at any length and woven row by row. Repeating designs fit a whole number of repeats to the length.
import { RUG_PALETTES } from './palette';
import { patternColor } from './pattern';
import { COLORWAYS } from './types';
import * as E from './emblems';
import type { Pic } from './emblems';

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

const STAR = { w: 5, h: 5, at: (x: number, y: number) => sprite(['..y..', '.yiy.', 'yiiiy', '.yiy.', '..y..'], { y: C.gold, i: C.ivory }).at(x, y) };
const BIRD_RED = { w: 8, h: 6, at: (x: number, y: number, f?: boolean) => { const c = BIRD.at(x, y, f); return c === C.navy ? C.red : c; } };

type Opts = { ground: string; dot: string; ring: string; border: Border; guard: string; extras: Small[]; ink?: string };
const rug = (pic: Pic, o: Opts): Color =>
  emblemRug({ bw: 4, ink: o.ink ?? C.ink, guard: o.guard, border: o.border, pic, extras: o.extras, bg: florets(o.ground, o.dot, o.ring) });

const FRESH: Design[] = [
  // Movement
  d('savar', 'movement', 'Horse rider', 'سوارکار', rug(E.rider(), { ground: C.red, dot: C.gold, ring: C.dred, guard: C.ivory, border: bRosettes(C.navy, C.gold, C.ivory, 7), extras: [DEER, CYPRESS] })),
  d('pahlevan', 'movement', 'Zurkhaneh athlete', 'پهلوان زورخانه', rug(E.pahlevan(), { ground: C.dteal, dot: C.gold, ring: C.teal, guard: C.gold, border: bDiamonds(C.red, C.ivory, C.gold, 6), extras: [FLOWER_RED, BOTEH] })),
  d('chogan', 'movement', 'Polo player', 'چوگان', rug(E.rider({ horse: C.brown, mane: C.ink, coat: C.red, hat: C.navy, polo: true }), { ground: C.dgreen, dot: C.gold, ring: C.green, guard: C.gold, border: bTeeth(C.red, C.ivory), extras: [DEER, FLOWER_RED] })),
  // Health
  d('derakht', 'health', 'Tree of life', 'درخت زندگی', rug(E.treeOfLife(), { ground: C.cream, dot: C.red, ring: C.beige, guard: C.red, border: bRosettes(C.dgreen, C.ivory, C.red, 8), extras: [BIRD, POMEGRANATE] })),
  d('bagh', 'health', 'Persian garden', 'باغ ایرانی', rug(E.garden(), { ground: C.ivory, dot: C.green, ring: C.beige, guard: C.green, border: bDiamonds(C.dgreen, C.gold, C.ivory, 6), extras: [CYPRESS, FLOWER_RED] })),
  d('kuzeh', 'health', 'Water jug', 'کوزه و جام', rug(E.jug(), { ground: C.wine, dot: C.gold, ring: C.dred, guard: C.gold, border: bRosettes(C.navy, C.ivory, C.gold, 7), extras: [FLOWER_RED, BIRD_GOLD] })),
  // Diet
  d('anar', 'diet', 'Pomegranates', 'انار', rug(E.pomegranates(), { ground: C.ivory, dot: C.green, ring: C.beige, guard: C.red, border: bDiamonds(C.dgreen, C.red, C.gold), extras: [POMEGRANATE, FLOWER_RED] })),
  d('sabad', 'diet', 'Fruit basket', 'سبد میوه', rug(E.fruitBasket(), { ground: C.navy, dot: C.gold, ring: C.dnavy, guard: C.gold, border: bRosettes(C.red, C.gold, C.ivory, 7), extras: [POMEGRANATE, FLOWER_RED] })),
  d('hendevaneh', 'diet', 'Yalda watermelon', 'هندوانهٔ یلدا', rug(E.watermelon(), { ground: C.dnavy, dot: C.gold, ring: C.navy, guard: C.red, border: bZigzag(C.dgreen, C.red), extras: [POMEGRANATE, STAR] })),
  // Music
  d('ghanun', 'music', 'Qanun', 'قانون', rug(E.qanun(), { ground: C.navy, dot: C.gold, ring: C.dnavy, guard: C.gold, border: bDiamonds(C.red, C.ivory, C.gold, 6), extras: [BIRD_GOLD, FLOWER_RED] })),
  d('tar', 'music', 'Tar', 'تار', rug(E.tar(), { ground: C.red, dot: C.gold, ring: C.dred, guard: C.ivory, border: bRosettes(C.dnavy, C.gold, C.ivory, 7), extras: [BIRD, BOTEH] })),
  d('daf', 'music', 'Daf', 'دف', rug(E.daf(), { ground: C.dteal, dot: C.gold, ring: C.teal, guard: C.ivory, border: bTeeth(C.walnut, C.gold), extras: [FLOWER_RED, BIRD_GOLD] })),
  // Study
  d('sham', 'study', 'Candle and books', 'کتاب و شمع', rug(E.candleBooks(), { ground: C.dnavy, dot: C.gold, ring: C.navy, guard: C.gold, border: bRosettes(C.red, C.gold, C.ivory, 7), extras: [STAR, LAMP] })),
  d('ostorlab', 'study', 'Astrolabe', 'اسطرلاب', rug(E.astrolabe(), { ground: C.navy, dot: C.ivory, ring: C.dnavy, guard: C.gold, border: bMeander(C.dnavy, C.gold), extras: [STAR, FLOWER_RED] })),
  d('joghd', 'study', 'Owl on books', 'جغد دانا', rug(E.owl(), { ground: C.cream, dot: C.green, ring: C.beige, guard: C.navy, border: bDiamonds(C.navy, C.gold, C.ivory, 6), extras: [FLOWER_RED, BOTEH] })),
  // Coding
  d('laptop', 'coding', 'Laptop and tea', 'لپ‌تاپ و چای', rug(E.laptop(), { ground: C.cream, dot: C.teal, ring: C.beige, guard: C.teal, border: bMeander(C.black, C.turq), extras: [BOTEH, FLOWER_RED] })),
  d('code', 'coding', 'Code star', 'ستارهٔ کد', rug(E.codeStar(), { ground: C.dnavy, dot: C.turq, ring: C.navy, guard: C.turq, border: bTeeth(C.walnut, C.gold, 4), extras: [STAR, FLOWER_RED] })),
  d('chortke', 'coding', 'Abacus', 'چرتکه', rug(E.abacus(), { ground: C.red, dot: C.gold, ring: C.dred, guard: C.gold, border: bDiamonds(C.navy, C.ivory, C.gold, 6), extras: [BIRD, STAR] })),
  // Language
  d('alefba', 'language', 'Alphabet', 'الفبا', rug(E.alphabet(), { ground: C.dteal, dot: C.gold, ring: C.teal, guard: C.ivory, border: bRosettes(C.red, C.ivory, C.gold, 7), extras: [BIRD_GOLD, FLOWER_RED] })),
  d('kore', 'language', 'Globe', 'کرهٔ زمین', rug(E.globe(), { ground: C.cream, dot: C.navy, ring: C.beige, guard: C.navy, border: bZigzag(C.navy, C.gold), extras: [BIRD, FLOWER_RED] })),
  d('goftogu', 'language', 'Two birds talking', 'دو پرندهٔ هم‌صحبت', rug(E.twoBirds(), { ground: C.ivory, dot: C.rose, ring: C.beige, guard: C.red, border: bDiamonds(C.dgreen, C.ivory, C.red, 6), extras: [FLOWER_RED, BIRD_RED] })),
  // Reading
  d('ketabgol', 'reading', 'Book in bloom', 'کتاب و گل', rug(E.bookInBloom(), { ground: C.cream, dot: C.green, ring: C.beige, guard: C.red, border: bZigzag(C.dgreen, C.gold), extras: [FLOWER_RED, BIRD] })),
  d('ghafase', 'reading', 'Bookshelf', 'قفسهٔ کتاب', rug(E.bookshelf(), { ground: C.dgreen, dot: C.gold, ring: C.green, guard: C.gold, border: bRosettes(C.red, C.ivory, C.gold, 7), extras: [FLOWER_RED, BIRD_GOLD] })),
  d('eynak', 'reading', 'Glasses on a book', 'عینک و کتاب', rug(E.glasses(), { ground: C.navy, dot: C.gold, ring: C.dnavy, guard: C.ivory, border: bTeeth(C.red, C.ivory), extras: [STAR, BOTEH] })),
  // Writing and art
  d('ghalam', 'writing', 'Reed pen and ink', 'قلم و دوات', rug(E.penInk(), { ground: C.red, dot: C.gold, ring: C.dred, guard: C.ivory, border: bDiamonds(C.navy, C.gold, C.ivory, 6), extras: [BIRD, ROSE] })),
  d('palet', 'writing', 'Paint palette', 'پالت رنگ', rug(E.palette(), { ground: C.dteal, dot: C.gold, ring: C.teal, guard: C.gold, border: bRosettes(C.walnut, C.gold, C.rose, 7), extras: [FLOWER_RED, BIRD_GOLD] })),
  d('golobolbol', 'writing', 'Rose and nightingale', 'گل و بلبل', rug(E.nightingale(), { ground: C.cream, dot: C.green, ring: C.beige, guard: C.rose, border: bZigzag(C.dgreen, C.pink), extras: [ROSE, BIRD] })),
  // Prayer and calm
  d('mehrab', 'prayer', 'Prayer niche', 'محراب و قندیل', rug(E.mihrab(), { ground: C.red, dot: C.gold, ring: C.dred, guard: C.ivory, border: bDiamonds(C.navy, C.gold, C.ivory), extras: [LAMP, STAR] })),
  d('tasbih', 'prayer', 'Prayer beads', 'تسبیح', rug(E.tasbih(), { ground: C.cream, dot: C.rose, ring: C.beige, guard: C.teal, border: bRosettes(C.dteal, C.ivory, C.gold, 7), extras: [FLOWER_RED, BIRD] })),
  d('mah', 'prayer', 'Moon and stars', 'ماه و ستاره', rug(E.moonStars(), { ground: C.dnavy, dot: C.gold, ring: C.navy, guard: C.gold, border: bMeander(C.dnavy, C.gold), extras: [STAR, BIRD_GOLD] })),
];

const CLASSIC_NAMES: Record<string, { en: string; fa: string }> = {
  madder: { en: 'Madder red', fa: 'روناسی' }, ivory: { en: 'Ivory', fa: 'شیری' }, indigo: { en: 'Indigo', fa: 'نیلی' }, firuzeh: { en: 'Turquoise', fa: 'فیروزه‌ای' },
};

export const DESIGNS: Design[] = [
  ...COLORWAYS.map((c): Design => ({ id: c, category: 'classic', name: CLASSIC_NAMES[c], color: (x, y, w, h) => patternColor(x, y, w, h, RUG_PALETTES[c]) })),
  ...FRESH,
];

const BY_ID = new Map(DESIGNS.map((x) => [x.id, x]));
export const isDesign = (id: unknown): id is string => typeof id === 'string' && BY_ID.has(id);
export const designOf = (id: string): Design => BY_ID.get(id) ?? BY_ID.get('madder')!;
export const designColor = (id: string, x: number, y: number, w: number, h: number): string => designOf(id).color(x, y, w, h);
