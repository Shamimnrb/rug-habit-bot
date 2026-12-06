// The finished rug's reward: it hangs in a dark gallery, two spotlights click on, a few people come to look,
// and they clap. Drawn on the same 390×420 stage as the loom, so it takes the loom's place on screen.
import type { HabitView } from '../../shared/views';
import { drawFineRug, rugLayout, STAGE_H, STAGE_W } from './poster';
import { sound } from './sound';
import { webApp } from './telegram';

type RugLike = Pick<HabitView, 'days' | 'rows' | 'colorway'>;

/** How far along the moment is: each lamp's light, the visitors, and the clap (0 = hands apart, 1 = together). */
export interface GalleryPose { lamps: [number, number]; people: number; clap: number }
export const GALLERY_DONE: GalleryPose = { lamps: [1, 1], people: 1, clap: 0 };

const FLOOR = 352;
const LAMPS = [{ x: 128 }, { x: 262 }];

export function galleryRugBox(days: number) {
  const { k, w, h } = rugLayout(days, 168, 196);
  return { k, w, h, x: STAGE_W / 2 - w / 2, y: 104 };
}

function wall(g: CanvasRenderingContext2D): void {
  const bg = g.createLinearGradient(0, 0, 0, FLOOR);
  bg.addColorStop(0, '#171b3a'); bg.addColorStop(1, '#262a4f');
  g.fillStyle = bg; g.fillRect(0, 0, STAGE_W, FLOOR);
  // A faint carved band along the top of the wall: small lozenges, like a tile frieze.
  g.strokeStyle = 'rgba(226,162,58,0.13)'; g.lineWidth = 0.8;
  for (let x = 6; x < STAGE_W; x += 18) {
    g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 6, 16); g.lineTo(x + 12, 22); g.lineTo(x + 6, 28); g.closePath(); g.stroke();
  }
  g.fillStyle = 'rgba(226,162,58,0.16)'; g.fillRect(0, 34, STAGE_W, 0.8); g.fillRect(0, 10, STAGE_W, 0.8);
  const fl = g.createLinearGradient(0, FLOOR, 0, STAGE_H);
  fl.addColorStop(0, '#2e2a3c'); fl.addColorStop(1, '#1a1830');
  g.fillStyle = fl; g.fillRect(0, FLOOR, STAGE_W, STAGE_H - FLOOR);
  g.fillStyle = 'rgba(226,162,58,0.25)'; g.fillRect(0, FLOOR, STAGE_W, 1);
}

function lampFixture(g: CanvasRenderingContext2D, x: number, on: number): void {
  g.fillStyle = '#b98a3a'; g.fillRect(x - 0.6, 36, 1.2, 12);
  g.beginPath(); g.moveTo(x - 9, 56); g.lineTo(x - 5, 46); g.lineTo(x + 5, 46); g.lineTo(x + 9, 56); g.closePath(); g.fill();
  if (on > 0) {
    const glow = g.createRadialGradient(x, 57, 0, x, 57, 14);
    glow.addColorStop(0, `rgba(255,236,190,${0.9 * on})`); glow.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = glow; g.fillRect(x - 14, 43, 28, 28);
  }
}

/** A cone of warm light from a lamp down onto the rug and a pool on the floor. */
function beam(g: CanvasRenderingContext2D, x: number, on: number, box: ReturnType<typeof galleryRugBox>): void {
  if (on <= 0) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const cone = g.createLinearGradient(0, 56, 0, FLOOR);
  cone.addColorStop(0, `rgba(255,226,170,${0.22 * on})`); cone.addColorStop(1, `rgba(255,226,170,${0.04 * on})`);
  g.fillStyle = cone;
  g.beginPath(); g.moveTo(x - 7, 56); g.lineTo(x + 7, 56);
  const cx = STAGE_W / 2, spread = box.w / 2 + 34;
  g.lineTo(cx + (x > cx ? spread : spread * 0.25), FLOOR); g.lineTo(cx - (x < cx ? spread : spread * 0.25), FLOOR);
  g.closePath(); g.fill();
  const pool = g.createRadialGradient(STAGE_W / 2, box.y + box.h / 2, 10, STAGE_W / 2, box.y + box.h / 2, box.h * 0.8);
  pool.addColorStop(0, `rgba(255,230,180,${0.16 * on})`); pool.addColorStop(1, 'rgba(255,230,180,0)');
  g.fillStyle = pool; g.fillRect(0, 0, STAGE_W, FLOOR);
  g.restore();
}

function hungRug(g: CanvasRenderingContext2D, rug: RugLike, box: ReturnType<typeof galleryRugBox>, light: number): void {
  // The brass rod and its two cords.
  g.strokeStyle = 'rgba(185,138,58,0.8)'; g.lineWidth = 0.8;
  g.beginPath(); g.moveTo(box.x + 8, box.y - 14); g.lineTo(STAGE_W / 2, box.y - 34); g.lineTo(box.x + box.w - 8, box.y - 14); g.stroke();
  g.fillStyle = '#b98a3a'; g.fillRect(box.x - 10, box.y - 16, box.w + 20, 3);
  drawFineRug(g, rug, box.x, box.y, box.k, { warp: 'rgba(240,228,201,0.55)', fringe: 'rgba(240,228,201,0.8)', fringeLen: 11, shadow: { color: 'rgba(0,0,0,0.55)', blur: 18, y: 8 } });
  // In the dark before the lamps, the rug is only a shape.
  if (light < 1) { g.fillStyle = `rgba(14,16,38,${0.72 * (1 - light)})`; g.fillRect(box.x - 12, box.y - 40, box.w + 24, box.h + 52); }
}

/** One visitor seen from behind: head, shoulders, and hands that rise to clap. */
function visitor(g: CanvasRenderingContext2D, x: number, s: number, tone: string, scarf: string | null, clap: number, phase: number, alpha: number): void {
  if (alpha <= 0) return;
  g.save();
  g.globalAlpha = alpha;
  const base = STAGE_H + 4, shoulderY = base - 46 * s, headR = 11 * s;
  g.fillStyle = tone;
  g.beginPath();
  g.moveTo(x - 24 * s, base);
  g.bezierCurveTo(x - 24 * s, shoulderY + 10 * s, x - 18 * s, shoulderY, x, shoulderY - 2 * s);
  g.bezierCurveTo(x + 18 * s, shoulderY, x + 24 * s, shoulderY + 10 * s, x + 24 * s, base);
  g.closePath(); g.fill();
  const headY = shoulderY - headR - 1 * s;
  if (scarf) {
    g.fillStyle = scarf;
    g.beginPath(); g.moveTo(x - headR * 1.15, shoulderY + 4 * s);
    g.quadraticCurveTo(x - headR * 1.3, headY - headR * 1.3, x, headY - headR * 1.15);
    g.quadraticCurveTo(x + headR * 1.3, headY - headR * 1.3, x + headR * 1.15, shoulderY + 4 * s);
    g.closePath(); g.fill();
  } else {
    g.beginPath(); g.arc(x, headY, headR, 0, Math.PI * 2); g.fill();
  }
  // Hands up in front of the chest: they show beside the head, meeting and parting with each clap.
  const c = Math.max(0, Math.min(1, clap)) * (0.6 + 0.4 * Math.sin(phase));
  const apart = (12 - 9 * c) * s, handY = shoulderY - 6 * s;
  g.fillStyle = '#c9a27a';
  for (const side of [-1, 1]) { g.beginPath(); g.ellipse(x + side * (headR + apart * 0.4), handY - 3 * s * c, 3.2 * s, 4.2 * s, side * 0.4, 0, Math.PI * 2); g.fill(); }
  g.restore();
}

export function drawGallery(g: CanvasRenderingContext2D, rug: RugLike, pose: GalleryPose = GALLERY_DONE, t = 0): void {
  const box = galleryRugBox(rug.days);
  const light = Math.max(pose.lamps[0], pose.lamps[1]);
  g.clearRect(0, 0, STAGE_W, STAGE_H);
  wall(g);
  hungRug(g, rug, box, light);
  LAMPS.forEach((l, i) => { lampFixture(g, l.x, pose.lamps[i]); beam(g, l.x, pose.lamps[i], box); });
  const people: [number, number, string, string | null][] = [
    [62, 1.0, '#0d0f22', null], [148, 1.15, '#101329', '#4a1418'], [258, 1.05, '#0c0e20', null], [334, 0.95, '#11142b', '#123a35'],
  ];
  people.forEach(([x, s, tone, scarf], i) => {
    const a = Math.max(0, Math.min(1, pose.people * 1.6 - i * 0.2));
    visitor(g, x, s, tone, scarf, pose.clap, t / 70 + i * 1.7, a);
  });
}

// The timeline, in milliseconds.
const LAMP_ON = [500, 850], PEOPLE = [1100, 1900], CLAP = [1700, 4600], END = 4900;

export async function playCelebration(g: CanvasRenderingContext2D | null, rug: RugLike): Promise<void> {
  const haptic = webApp()?.HapticFeedback;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!g || reduce) {
    if (g) drawGallery(g, rug);
    sound.applause(2.4);
    haptic?.notificationOccurred?.('success');
    return;
  }
  let clicked = 0, clapping = false;
  await new Promise<void>((resolve) => {
    const start = performance.now();
    const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    const frame = (now: number) => {
      try {
        const t = now - start;
        while (clicked < LAMP_ON.length && t >= LAMP_ON[clicked]) {
          clicked++; sound.lamp();
          if (clicked === 1) haptic?.notificationOccurred?.('success');
        }
        if (!clapping && t >= CLAP[0]) { clapping = true; sound.applause((CLAP[1] - CLAP[0]) / 1000); }
        const clap = t < CLAP[0] ? 0 : t < CLAP[1] ? Math.min(1, (t - CLAP[0]) / 300, (CLAP[1] - t) / 500) : 0;
        drawGallery(g, rug, { lamps: [ramp(t, LAMP_ON[0], LAMP_ON[0] + 160), ramp(t, LAMP_ON[1], LAMP_ON[1] + 160)], people: ramp(t, PEOPLE[0], PEOPLE[1]), clap }, t);
        if (t < END) requestAnimationFrame(frame); else resolve();
      } catch {
        // Whatever went wrong, end on the lit gallery rather than a dark or half-drawn one.
        try { drawGallery(g, rug); } catch { /* nothing more we can do */ }
        resolve();
      }
    };
    requestAnimationFrame(frame);
  });
}

/** Kept on an object so tests can watch it being called. */
export const celebration = { play: playCelebration };
