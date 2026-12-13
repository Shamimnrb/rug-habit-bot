// One frame of the intro video, drawn on a 1080×1920 canvas in the app's look: paper with the faint islimi, the
// arch and cypresses in fine ink, the loom, and the rug knot by knot. Captions are Lalezar; Persian is set right to left.
import { drawArch, drawBird, drawCypress, NAVY, SAFFRON, MADDER } from '../../web/src/poster';
import { shade } from '../../shared/palette';
import { DAYS, DURATION, GAP_DAY, ROWS_PER_DAY, WIDTH, rugAt, captionAt, reminderAt, cheerAt, partAt, PARTS, type Lang } from './score';
import { rugPattern, type RugPattern } from './rug';

export const W = 1080, H = 1920;
const K = 7; // knot size in pixels
const RUG_H = DAYS * ROWS_PER_DAY;
const RUG = { x: (W - WIDTH * K) / 2, y: 1600 - RUG_H * K, w: WIDTH * K, h: RUG_H * K };
const ARCH = { cx: W / 2, top: 430, hw: 470, sp: 600, bottom: 1700 };
const INK_SOFT = '#545a78';
const PAPER = '#f0e4c9';

const ISLIMI = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg fill='none' stroke='%231c2350' stroke-opacity='0.07' stroke-width='1' stroke-linecap='round'%3E%3Cpath d='M0 60C20 30 40 30 60 60S100 90 120 60M60 0C90 20 90 40 60 60S30 100 60 120M38 39C32 30 34 22 42 20C46 26 44 34 38 39ZM82 81C88 90 86 98 78 100C74 94 76 86 82 81ZM81 39C90 34 98 36 100 44C94 48 86 46 81 39ZM39 81C30 86 22 84 20 76C26 72 34 74 39 81Z'/%3E%3Ccircle cx='60' cy='60' r='4'/%3E%3Cpath d='M60 56C66 51 66 43 60 38C54 43 54 51 60 56ZM60 64C66 69 66 77 60 82C54 77 54 69 60 64ZM56 60C51 66 43 66 38 60C43 54 51 54 56 60ZM64 60C69 66 77 66 82 60C77 54 69 54 64 60Z'/%3E%3C/g%3E%3C/svg%3E";

const DIGITS_FA = '۰۱۲۳۴۵۶۷۸۹';
const num = (n: number, lang: Lang) => (lang === 'fa' ? String(n).replace(/\d/g, (d) => DIGITS_FA[+d]) : String(n));

let pattern: RugPattern;
let lang: Lang = 'en';
let back: HTMLCanvasElement; // paper, arch, cypresses, loom: the same in every frame

export async function setup(l: Lang): Promise<void> {
  lang = l;
  pattern = rugPattern(l);
  await Promise.all(['72px Lalezar', '40px Vazirmatn', 'bold 40px Vazirmatn'].map((f) => document.fonts.load(f, 'aآ')));
  const img = new Image(); img.src = ISLIMI; await img.decode();
  back = document.createElement('canvas'); back.width = W; back.height = H;
  const g = back.getContext('2d')!;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  g.save(); g.scale(2.2, 2.2); g.fillStyle = g.createPattern(img, 'repeat')!; g.fillRect(0, 0, W, H); g.restore();
  // the stage drawings are the app's, drawn 2.4× bigger
  const s = 2.4;
  g.save(); g.scale(s, s);
  drawArch(g, ARCH.cx / s, ARCH.top / s, ARCH.hw / s, ARCH.sp / s, ARCH.bottom / s, 'rgba(28,35,80,0.07)', 'pointed');
  drawCypress(g, 30 / s, ARCH.bottom / s, 560 / s, 54 / s); drawCypress(g, (W - 30) / s, ARCH.bottom / s, 560 / s, 54 / s);
  drawBird(g, ARCH.cx / s + 1, ARCH.top / s);
  g.fillStyle = 'rgba(28,35,80,0.35)'; g.fillRect(20 / s, ARCH.bottom / s, (W - 40) / s, 1.2);
  g.restore();
  // the loom: two posts, two beams, warp from the top beam
  const beamTop = RUG.y - 50, beamBottom = RUG.y + RUG.h + 22;
  g.fillStyle = 'rgba(138,85,48,0.85)';
  g.fillRect(RUG.x - 38, beamTop - 18, 10, beamBottom - beamTop + 52);
  g.fillRect(RUG.x + RUG.w + 28, beamTop - 18, 10, beamBottom - beamTop + 52);
  g.fillStyle = 'rgba(180,122,69,0.95)';
  g.fillRect(RUG.x - 52, beamTop, RUG.w + 104, 12);
  g.fillRect(RUG.x - 52, beamBottom, RUG.w + 104, 12);
  g.fillStyle = 'rgba(28,35,80,0.22)';
  for (let x = 0; x < WIDTH; x += 2) g.fillRect(RUG.x + x * K + K / 2 - 0.8, beamTop + 12, 1.6, RUG.y - beamTop - 12 + RUG.h);
  for (let x = 1; x < WIDTH; x += 2) g.fillRect(RUG.x + x * K + K / 2 - 0.8, RUG.y + RUG.h, 1.6, 22);
}

function knot(g: CanvasRenderingContext2D, x: number, y: number, c: string): void {
  const px = RUG.x + x * K, py = RUG.y + y * K;
  g.fillStyle = shade(c, 0.78); g.fillRect(px, py, K, K);
  g.fillStyle = c; g.fillRect(px + 0.7, py + 0.7, K - 1.4, K - 1.4);
}

/** Day of a knot-row (1 = the bottom rows). */
const dayOfRow = (y: number) => Math.floor((RUG_H - 1 - y) / ROWS_PER_DAY) + 1;
const rowTop = (day: number) => RUG.y + (DAYS - day) * ROWS_PER_DAY * K;

function drawRug(g: CanvasRenderingContext2D, t: number): void {
  const { day, col } = rugAt(t);
  for (let y = 0; y < RUG_H; y++) {
    const d = dayOfRow(y);
    if (d > day + 1 || d === GAP_DAY) continue;
    const upto = d <= day ? WIDTH : col;
    for (let x = 0; x < upto; x++) knot(g, x, y, pattern.color(x, y));
  }
  // the skipped day stays bare warp, with the faint dashes the app shows
  if (day >= GAP_DAY || (day === GAP_DAY - 1 && col > 0)) {
    const y = rowTop(GAP_DAY) + ROWS_PER_DAY * K / 2;
    g.fillStyle = 'rgba(28,35,80,0.32)';
    const end = day >= GAP_DAY ? WIDTH : col;
    for (let x = 0; x < end; x += 2) g.fillRect(RUG.x + x * K, y - 1, K * 0.8, 2.5);
  }
  if (day < DAYS) {
    // the saffron comb above the row being woven, and the shuttle at the knot being tied
    const y = rowTop(day + 1);
    g.fillStyle = SAFFRON;
    g.fillRect(RUG.x - 44, y - 12, RUG.w + 88, 7);
    for (let x = RUG.x - 36; x < RUG.x + RUG.w + 36; x += 10) g.fillRect(x, y - 5, 3, 6);
    if (day + 1 !== GAP_DAY) g.fillRect(RUG.x + Math.min(WIDTH - 2, col) * K, y + 1, 14, ROWS_PER_DAY * K - 2);
  }
}

/** Lines that fit max: a long caption breaks first after a question or a full stop, then between words. */
function wrap(g: CanvasRenderingContext2D, text: string, max: number): string[] {
  if (g.measureText(text).width > max) {
    const m = text.match(/^(.+?[?؟.،,]) (.+)$/);
    if (m && g.measureText(m[1]).width <= max && g.measureText(m[2]).width <= max) return [m[1], m[2]];
  }
  // two lines as even as possible, rather than a full line and a short orphan
  const words = text.split(' ');
  if (g.measureText(text).width <= max) return [text];
  let best: string[] = [text], bestW = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ');
    const w = Math.max(g.measureText(a).width, g.measureText(b).width);
    if (w < bestW) { bestW = w; best = [a, b]; }
  }
  return best;
}

/** Where a part's caption sits: on the bare warp just above where the rug will have reached by the part's end,
 *  so the eye reads it beside the weaving. It stays put for its part. The last caption goes above the loom. */
function captionY(i: number): number {
  if (i === PARTS.length - 1) return 250;
  const reached = rowTop(Math.min(DAYS, rugAt(PARTS[i].to).day + 1));
  return Math.max(250, reached - 190);
}

function drawCaption(g: CanvasRenderingContext2D, t: number): void {
  const text = captionAt(t, lang);
  if (!text) return;
  const i = partAt(t), p = PARTS[i];
  const fadeIn = p.from === 0 ? 1 : Math.min(1, (t - p.from) / 0.3); // the first caption is there from frame one (the cover)
  const a = Math.min(fadeIn, p.to > DURATION ? 1 : (p.to - t) / 0.3);
  const rise = (1 - fadeIn) * 16;
  g.save();
  g.globalAlpha = Math.max(0, a);
  g.textAlign = 'center'; g.direction = lang === 'fa' ? 'rtl' : 'ltr';
  const size = lang === 'fa' ? 66 : 68;
  g.font = `${size}px Lalezar`;
  const lines = wrap(g, text, 860);
  const lh = size * 1.3, cy = captionY(i) + rise;
  if (i < PARTS.length - 1) {
    // a paper card over the warp, so the words read cleanly
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 80, h = lines.length * lh + 44;
    g.fillStyle = 'rgba(28,35,80,0.18)'; g.beginPath(); g.roundRect((W - w) / 2 + 5, cy - h / 2 + 8, w, h, 26); g.fill();
    g.fillStyle = '#f7eedb'; g.beginPath(); g.roundRect((W - w) / 2, cy - h / 2, w, h, 26); g.fill();
    g.strokeStyle = 'rgba(28,35,80,0.35)'; g.lineWidth = 2; g.stroke();
  }
  g.fillStyle = NAVY;
  lines.forEach((l, j) => g.fillText(l, W / 2, cy + (j - (lines.length - 1) / 2) * lh + size * 0.35));
  g.restore();
}

/** Under the loom: which day it is, and on the skipped day, that it was missed. */
function drawDayLabel(g: CanvasRenderingContext2D, t: number): void {
  const { day, col } = rugAt(t);
  if (t < 1.2 || cheerAt(t) > 0) return;
  const d = Math.min(DAYS, day + (col > 0 || day === 0 ? 1 : 0));
  const missed = d === GAP_DAY;
  const text = lang === 'fa'
    ? `روز ${num(d, lang)} از ${num(DAYS, lang)}${missed ? '، جا موند' : ''}`
    : `Day ${d} of ${DAYS}${missed ? ' · missed' : ''}`;
  g.save();
  g.font = '44px Lalezar'; g.textAlign = 'center'; g.direction = lang === 'fa' ? 'rtl' : 'ltr';
  g.fillStyle = missed ? MADDER : NAVY;
  g.fillText(text, W / 2, 1672);
  g.restore();
}

/** A Telegram-style notification from the bot sliding down over the top of the arch, drawn in square pixels. */
function drawReminder(g: CanvasRenderingContext2D, t: number): void {
  const a = reminderAt(t);
  if (a <= 0) return;
  const w = 860, h = 150, x = (W - w) / 2, y = captionY(2) - 330 - (1 - a) * 60; // just above its caption
  g.save(); g.globalAlpha = a;
  const P = 8; // pixel corners
  const box = (bx: number, by: number, bw: number, bh: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(bx + 2 * P, by, bw - 4 * P, bh); g.fillRect(bx + P, by + P, bw - 2 * P, bh - 2 * P); g.fillRect(bx, by + 2 * P, bw, bh - 4 * P);
  };
  box(x + 6, y + 10, w, h, 'rgba(28,35,80,0.25)');
  box(x - 4, y - 4, w + 8, h + 8, NAVY);
  box(x, y, w, h, '#fbf6ea');
  // the bot's icon: a tiny knotted rug
  const ix = lang === 'fa' ? x + w - 130 : x + 24, iy = y + 27;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) {
    const c = pattern.color(Math.floor(i * 8.3), RUG_H - 1 - Math.floor(j * 3));
    g.fillStyle = c; g.fillRect(ix + i * 8, iy + j * 8, 8, 8);
  }
  g.direction = lang === 'fa' ? 'rtl' : 'ltr'; g.textAlign = lang === 'fa' ? 'right' : 'left';
  const tx = lang === 'fa' ? x + w - 152 : x + 148;
  g.fillStyle = '#2f80c8'; g.font = 'bold 34px Vazirmatn';
  g.fillText(lang === 'fa' ? 'رج' : 'Raj', tx, y + 60);
  g.fillStyle = NAVY; g.font = '38px Vazirmatn';
  g.fillText(lang === 'fa' ? 'وقت رج امروزه! انجامش دادی؟' : 'Time for today’s row. Done it?', tx, y + 112);
  g.restore();
}

// Pixel people, 12×20, two poses: hands apart and hands clapped together in front of the chest.
const BODY = [
  '....hhhh....',
  '...hhhhhh...',
  '...hssssh...',
  '...sesses...',
  '...ssssss...',
  '....smms....',
  '.....ss.....',
];
const OPEN = [
  '...cccccc...',
  '.scccccccs..',
  's.cccccccc.s',
  's.cccccccc.s',
  '..cccccccc..',
  '..cccccccc..',
];
const CLAP = [
  '..cssssssc..',
  '.cccc..cccc.',
  '.cccccccccc.',
  '..cccccccc..',
  '..cccccccc..',
  '..cccccccc..',
];
const LEGS = ['..pppppppp..', '..ppp..ppp..', '..ppp..ppp..', '..ppp..ppp..', '..bbb..bbb..'];
const PEOPLE = [
  { h: '#2b1a17', c: '#a3302a', p: '#253a74', s: '#e0b48a' },
  { h: '#3fa69a', c: '#e3a83b', p: '#4a2f1e', s: '#c98f62' },
  { h: '#4a2f1e', c: '#253a74', p: '#7a4a2a', s: '#e8c39e' },
  { h: '#a3302a', c: '#3fa69a', p: '#253a74', s: '#d9a77a' },
  { h: '#1a1424', c: '#5f7d3a', p: '#4a2f1e', s: '#b98257' },
];

function drawPerson(g: CanvasRenderingContext2D, cx: number, feet: number, p: (typeof PEOPLE)[number], clap: boolean, hop: number): void {
  const rows = [...BODY, ...(clap ? CLAP : OPEN), ...LEGS];
  const S = 9, x0 = cx - 6 * S, y0 = feet - rows.length * S - hop;
  const map: Record<string, string> = { h: p.h, s: p.s, e: '#1a1424', m: '#7a201c', c: p.c, p: p.p, b: '#2b1a17' };
  rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch === '.') return;
    g.fillStyle = map[ch]; g.fillRect(x0 + i * S, y0 + j * S, S, S);
  }));
}

function drawCheer(g: CanvasRenderingContext2D, t: number): void {
  const a = cheerAt(t);
  if (a <= 0) return;
  const since = t - PARTS[5].from;
  // confetti knots falling over the loom
  const cols = ['#e3a83b', '#a3302a', '#3fa69a', '#253a74', '#efe2c6', '#5f7d3a'];
  for (let i = 0; i < 70; i++) {
    const seed = Math.sin(i * 91.7) * 10000, r = seed - Math.floor(seed);
    const x = (i * 137.5) % W + Math.sin(since * 2 + i) * 18;
    const y = -40 + (since * (180 + r * 160) + r * 900) % 1500 + 380;
    g.fillStyle = cols[i % cols.length]; g.globalAlpha = Math.min(1, since * 2);
    g.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, 12, 12);
  }
  g.globalAlpha = 1;
  // the people come up from below the frame and clap, six claps a second, a little out of step
  const rise = (1 - Math.min(1, since / 0.5)) * 220;
  PEOPLE.forEach((p, i) => {
    const cx = 130 + i * 205;
    const phase = Math.floor(since * 12 + i * 0.6) % 2 === 0;
    drawPerson(g, cx, 1905 + rise, p, phase, phase ? 6 : 0);
  });
  // the bot's handle in a navy pill, as the app's buttons
  const pa = Math.min(1, Math.max(0, (since - 0.4) / 0.4));
  if (pa > 0) {
    g.save(); g.globalAlpha = pa;
    const w = 560, h = 104, x = (W - w) / 2, y = 362;
    g.fillStyle = NAVY; g.beginPath(); g.roundRect(x, y, w, h, h / 2); g.fill();
    g.fillStyle = PAPER; g.font = '56px Lalezar'; g.textAlign = 'center'; g.direction = 'ltr';
    g.fillText('@RajHabitBot', W / 2, y + h / 2 + 20);
    g.restore();
  }
}

export function drawFrame(g: CanvasRenderingContext2D, t: number): void {
  g.drawImage(back, 0, 0);
  drawRug(g, t);
  drawDayLabel(g, t);
  drawCaption(g, t);
  drawReminder(g, t);
  drawCheer(g, t);
  if (cheerAt(t) <= 0) {
    g.save(); g.fillStyle = INK_SOFT; g.globalAlpha = 0.8; g.font = '40px Lalezar'; g.textAlign = 'center';
    g.fillText('@RajHabitBot', W / 2, 1820); g.restore();
  }
}

declare global { interface Window { setup: typeof setup; draw: (t: number) => void } }
window.setup = setup;
window.draw = (t: number) => drawFrame((document.getElementById('c') as HTMLCanvasElement).getContext('2d')!, t);
