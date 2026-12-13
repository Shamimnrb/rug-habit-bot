// The picture for the bot's profile (BotFather → Edit Description Picture): landscape 640×360, drawn at 2× and
// scaled down. The finished rug on one side; the line and the bot's name on the other, in the app's look.
import { shade } from '../../shared/palette';
import { NAVY } from '../../web/src/poster';
import { COVER, type Lang } from './score';
import { rugPattern } from './rug';

const W = 1280, H = 720, PAPER = '#f0e4c9';

export async function drawBotPic(c: HTMLCanvasElement, lang: Lang): Promise<void> {
  await Promise.all(['80px Lalezar', '40px Lalezar'].map((f) => document.fonts.load(f, 'aآ')));
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
  const r = rugPattern(lang), k = 4.4, rw = r.w * k, rh = r.h * k;
  const rx = lang === 'fa' ? W - 90 - rw : 90, ry = (H - rh) / 2;
  g.fillStyle = 'rgba(28,35,80,0.18)'; g.fillRect(rx + 10, ry + 12, rw, rh);
  for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
    const col = r.color(x, y), px = rx + x * k, py = ry + y * k;
    g.fillStyle = shade(col, 0.78); g.fillRect(px, py, k, k);
    g.fillStyle = col; g.fillRect(px + 0.5, py + 0.5, k - 1, k - 1);
  }
  g.fillStyle = 'rgba(28,35,80,0.35)'; // fringe
  for (let x = 1; x < r.w; x += 2) { g.fillRect(rx + x * k + k / 2 - 1, ry - 14, 2, 14); g.fillRect(rx + x * k + k / 2 - 1, ry + rh, 2, 14); }
  const tx = lang === 'fa' ? (W - 90 - rw) / 2 : 90 + rw + (W - 90 - rw) / 2;
  g.textAlign = 'center'; g.direction = lang === 'fa' ? 'rtl' : 'ltr'; g.fillStyle = NAVY;
  g.font = '84px Lalezar';
  const words = COVER[lang].split(' '), half = Math.ceil(words.length / 2);
  const lines = lang === 'fa' ? [words.slice(0, 2).join(' '), words.slice(2).join(' ')] : [words.slice(0, half).join(' '), words.slice(half).join(' ')];
  lines.forEach((l, i) => g.fillText(l, tx, 290 + i * 110));
  const pw = 500, ph = 96, px = tx - pw / 2, py = 470;
  g.beginPath(); g.roundRect(px, py, pw, ph, ph / 2); g.fill();
  g.fillStyle = PAPER; g.font = '52px Lalezar'; g.direction = 'ltr';
  g.fillText('@RajHabitBot', tx, py + ph / 2 + 19);
}

declare global { interface Window { drawBotPic: typeof drawBotPic } }
window.drawBotPic = drawBotPic;
