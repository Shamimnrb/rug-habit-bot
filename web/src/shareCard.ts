// The picture people send when a rug is finished: the rug itself, large, on warm paper inside a fine gold frame,
// «رج» pressed into the paper above it, and one small line of credit below. 1080×1350 (4:5), sharp on any phone.
import type { HabitView } from '../../shared/views';
import { BOT_USERNAME, type Lang } from '../../shared/types';
import { drawFineRug, rugLayout } from './poster';

type RugLike = Pick<HabitView, 'days' | 'rows' | 'colorway'>;

export const CARD_W = 1080;
export const CARD_H = 1350;
const GOLD = '#b4893d';

function paper(g: CanvasRenderingContext2D): void {
  const bg = g.createRadialGradient(CARD_W / 2, CARD_H * 0.45, 100, CARD_W / 2, CARD_H * 0.5, CARD_H * 0.75);
  bg.addColorStop(0, '#f6ecd6'); bg.addColorStop(1, '#e6d4ad');
  g.fillStyle = bg; g.fillRect(0, 0, CARD_W, CARD_H);
  // A soft fibre of paper: tiny specks, fixed so every card looks the same.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(120,90,40,0.05)' : 'rgba(255,255,255,0.18)';
    g.fillRect(rnd() * CARD_W, rnd() * CARD_H, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
}

/** Two hairlines of gold with a small eight-point star at each corner, as on the border of a manuscript page. */
function frame(g: CanvasRenderingContext2D): void {
  g.strokeStyle = GOLD;
  g.lineWidth = 2.2; g.strokeRect(44, 44, CARD_W - 88, CARD_H - 88);
  g.lineWidth = 0.9; g.strokeRect(58, 58, CARD_W - 116, CARD_H - 116);
  for (const [cx, cy] of [[51, 51], [CARD_W - 51, 51], [51, CARD_H - 51], [CARD_W - 51, CARD_H - 51]]) {
    g.fillStyle = '#efe2c6'; g.fillRect(cx - 13, cy - 13, 26, 26);
    star(g, cx, cy, 12, 5.2);
  }
}

function star(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, inner: number): void {
  g.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (Math.PI / 8) * i - Math.PI / 2, rr = i % 2 ? inner : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
  g.fillStyle = GOLD; g.fill();
}

/** «رج» pressed into the paper: a dark edge above-left, a light edge below-right, the face a shade darker than the page. */
function carvedTitle(g: CanvasRenderingContext2D, y: number): void {
  g.save();
  g.font = '170px Lalezar, Vazirmatn, serif';
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.direction = 'rtl';
  const x = CARD_W / 2;
  g.fillStyle = 'rgba(255,251,240,1)'; g.fillText('رج', x + 3, y + 3.5);
  g.fillStyle = 'rgba(84,56,18,0.6)'; g.fillText('رج', x - 2.5, y - 3);
  g.fillStyle = '#d6bf91'; g.fillText('رج', x, y);
  g.restore();
  // A thin gold rule with a diamond under the word.
  g.fillStyle = GOLD;
  g.fillRect(CARD_W / 2 - 150, y + 78, 300, 1.6);
  g.save(); g.translate(CARD_W / 2, y + 79); g.rotate(Math.PI / 4); g.fillRect(-6, -6, 12, 12); g.restore();
}

function rug(g: CanvasRenderingContext2D, r: RugLike, top: number, bottom: number): void {
  const { k, w, h } = rugLayout(r.days, 600, bottom - top - 60);
  const x = CARD_W / 2 - w / 2, y = top + (bottom - top - h) / 2;
  drawFineRug(g, r, x, y, k, { warp: '#e3d4b2', fringe: '#d8c69f', fringeLen: 30, shadow: { color: 'rgba(70,45,10,0.38)', blur: 44, y: 18 } });
}

function credit(g: CanvasRenderingContext2D, lang: Lang): void {
  g.save();
  g.fillStyle = 'rgba(92,70,36,0.7)';
  g.font = '500 27px Vazirmatn, sans-serif';
  g.textAlign = 'center';
  g.direction = lang === 'fa' ? 'rtl' : 'ltr';
  const text = lang === 'fa' ? `رج به رج بافته شد · @${BOT_USERNAME}` : `Woven row by row · @${BOT_USERNAME}`;
  g.fillText(text, CARD_W / 2, CARD_H - 92);
  g.restore();
}

export function drawShareCard(g: CanvasRenderingContext2D, r: RugLike, lang: Lang): void {
  paper(g);
  frame(g);
  carvedTitle(g, 190);
  rug(g, r, 300, CARD_H - 150);
  credit(g, lang);
}

/** Draws the card once the fonts are ready and returns it as a JPEG (an eighth of the PNG's size, so it uploads fast on a phone), or null where a canvas can't be made. */
export async function makeShareCard(r: RugLike, lang: Lang): Promise<Blob | null> {
  const c = document.createElement('canvas');
  c.width = CARD_W; c.height = CARD_H;
  const g = c.getContext('2d');
  if (!g) return null;
  try { await Promise.all([document.fonts?.load('150px Lalezar', 'رج'), document.fonts?.load('500 27px Vazirmatn', 'رج')]); } catch { /* draw with what we have */ }
  drawShareCard(g, r, lang);
  return new Promise((resolve) => c.toBlob((b) => resolve(b), 'image/jpeg', 0.9));
}

/** Kept on an object so tests can replace it. */
export const cards = { make: makeShareCard };
