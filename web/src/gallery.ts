// The finished rug's reward: it hangs in a painted Persian frame, the lamps come on, the people sitting below
// look up, there is applause and petals fall. If the painting can't be loaded, a simpler drawn gallery stands in.
// Drawn on the same 390×420 stage as the loom, so it takes the loom's place on screen.
import type { HabitView } from '../../shared/views';
import { drawFineRug, rugLayout, STAGE_H, STAGE_W } from './poster';
import { sound } from './sound';
import { webApp } from './telegram';

type RugLike = Pick<HabitView, 'days' | 'rows' | 'colorway'>;

/**
 * The painted frames a finished rug hangs in: Persian-miniature borders with people sitting below, looking up.
 * Each is 1199×1312; `lamps` are where the shades hang, in the picture's own pixels (the second frame has none).
 */
const ART_W = 1199, ART_H = 1312;
export const FRAMES = [
  { src: '/art/frame-1.webp', lamps: [[323, 191], [875, 191]] },
  { src: '/art/frame-2.webp', lamps: [] },
  { src: '/art/frame-3.webp', lamps: [[355, 190], [835, 190]] },
] as const;

/** A frame ready to draw: the loaded picture and its lamps, already in stage units. */
export interface GalleryArt { img: CanvasImageSource; lamps: { x: number; y: number }[] }

const ART_K = STAGE_W / ART_W;
const ART_Y = (STAGE_H - ART_H * ART_K) / 2; // the picture is a touch taller than the stage: trim it evenly

/** The frame whose colours sit best with the rug: red borders for madder, blue for indigo, green for firuzeh. */
export function frameFor(habit: { id: number; colorway: string }): number {
  const by: Record<string, number> = { indigo: 0, madder: 1, firuzeh: 2 };
  return by[habit.colorway] ?? habit.id % FRAMES.length;
}

const loading = new Map<number, Promise<GalleryArt | null>>();
function loadArt(i: number): Promise<GalleryArt | null> {
  if (!loading.has(i)) {
    loading.set(i, new Promise((resolve) => {
      const f = FRAMES[i];
      const img = new Image();
      const timer = setTimeout(() => resolve(null), 8000);
      img.onload = () => { clearTimeout(timer); resolve({ img, lamps: f.lamps.map(([x, y]) => ({ x: x * ART_K, y: ART_Y + y * ART_K })) }); };
      img.onerror = () => { clearTimeout(timer); loading.delete(i); resolve(null); };
      img.src = f.src;
    }));
  }
  return loading.get(i)!;
}

/** Kept on an object so tests can replace it (pictures never load in the test browser). */
export const art = { load: loadArt };

/** How far along the moment is: each lamp's light, the visitors, the clap (0 = hands apart, 1 = together),
 *  and, in a painted frame, how many seconds the falling petals have been falling. */
export interface GalleryPose { lamps: [number, number]; people: number; clap: number; petals?: number }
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

export function drawGallery(g: CanvasRenderingContext2D, rug: RugLike, pose: GalleryPose = GALLERY_DONE, t = 0, frame: GalleryArt | null = null): void {
  if (frame) { drawPainted(g, rug, frame, pose); return; }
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

// ---- The painted frame -------------------------------------------------------------------------------------

export function paintedRugBox(days: number) {
  const { k, w, h } = rugLayout(days, 160, 192);
  return { k, w, h, x: STAGE_W / 2 - w / 2, y: 98 + (192 - h) / 2 };
}

const PETAL_COLOURS = ['#d9865a', '#e2a23a', '#c4574a', '#8ea2c2', '#f0d9a8', '#9bb08a'];
const PETALS = Array.from({ length: 34 }, (_, i) => {
  let seed = i * 7919 + 17;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  return { x: 70 + rnd() * 250, delay: rnd() * 1.3, speed: 85 + rnd() * 55, sway: 6 + rnd() * 12, spin: rnd() * 6, size: 2.2 + rnd() * 1.8, colour: PETAL_COLOURS[i % PETAL_COLOURS.length] };
});

/** Petals falling over the rug and the people, as when something lovely is celebrated. */
function petals(g: CanvasRenderingContext2D, seconds: number): void {
  for (const p of PETALS) {
    const s = seconds - p.delay;
    if (s <= 0) continue;
    const y = 40 + s * p.speed;
    if (y > 345) continue;
    const x = p.x + Math.sin(s * 2.2 + p.spin) * p.sway;
    g.save();
    g.globalAlpha = Math.min(1, s * 3, (345 - y) / 50) * 0.9;
    g.translate(x, y); g.rotate(p.spin + s * 2.4);
    g.fillStyle = p.colour;
    g.beginPath(); g.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
}

function drawPainted(g: CanvasRenderingContext2D, rug: RugLike, frame: GalleryArt, pose: GalleryPose): void {
  const box = paintedRugBox(rug.days);
  const light = frame.lamps.length ? Math.max(pose.lamps[0], pose.lamps[1]) : pose.lamps[0];
  g.clearRect(0, 0, STAGE_W, STAGE_H);
  g.drawImage(frame.img, 0, ART_Y, STAGE_W, ART_H * ART_K);
  // A thin gilt rod with its cord, then the rug itself, casting a soft shadow on the paper.
  g.strokeStyle = 'rgba(150,108,48,0.75)'; g.lineWidth = 0.7;
  g.beginPath(); g.moveTo(box.x + 8, box.y - 12); g.lineTo(STAGE_W / 2, box.y - 26); g.lineTo(box.x + box.w - 8, box.y - 12); g.stroke();
  g.fillStyle = '#b48a46'; g.fillRect(box.x - 8, box.y - 14, box.w + 16, 2.6);
  g.beginPath(); g.arc(box.x - 8, box.y - 12.7, 2, 0, Math.PI * 2); g.arc(box.x + box.w + 8, box.y - 12.7, 2, 0, Math.PI * 2); g.fill();
  drawFineRug(g, rug, box.x, box.y, box.k, { warp: '#e2d2ae', fringe: '#d3bf96', fringeLen: 10, shadow: { color: 'rgba(110,75,25,0.34)', blur: 14, y: 6 } });
  // Before the lamps, the room is in the dusk; as they come on it clears.
  if (light < 1) { g.fillStyle = `rgba(48,36,28,${0.55 * (1 - light)})`; g.fillRect(0, 0, STAGE_W, STAGE_H); }
  // Warm light: from each lamp down onto the rug, or (with no lamps in the picture) a glow from above.
  g.save();
  const cx = STAGE_W / 2;
  const sources = frame.lamps.length ? frame.lamps.map((l, i) => ({ ...l, on: pose.lamps[i] })) : [{ x: cx, y: 40, on: light }];
  for (const l of sources) {
    if (l.on <= 0) continue;
    const cone = g.createLinearGradient(0, l.y, 0, box.y + box.h + 30);
    cone.addColorStop(0, `rgba(255,214,140,${0.30 * l.on})`); cone.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = cone;
    g.beginPath(); g.moveTo(l.x - 5, l.y); g.lineTo(l.x + 5, l.y);
    const far = l.x < cx ? box.x + box.w + 18 : box.x - 18, near = l.x < cx ? box.x - 14 : box.x + box.w + 14;
    g.lineTo(l.x < cx ? far : near, box.y + box.h + 30); g.lineTo(l.x < cx ? near : far, box.y + box.h + 30);
    g.closePath(); g.fill();
    if (frame.lamps.length) {
      const bulb = g.createRadialGradient(l.x, l.y, 0, l.x, l.y, 11);
      bulb.addColorStop(0, `rgba(255,240,200,${0.95 * l.on})`); bulb.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = bulb; g.fillRect(l.x - 11, l.y - 11, 22, 22);
    }
  }
  const pool = g.createRadialGradient(cx, box.y + box.h / 2, 8, cx, box.y + box.h / 2, Math.max(box.w, box.h) * 0.75);
  pool.addColorStop(0, `rgba(255,226,170,${0.16 * light})`); pool.addColorStop(1, 'rgba(255,226,170,0)');
  g.fillStyle = pool; g.fillRect(0, 0, STAGE_W, STAGE_H);
  g.restore();
  if (pose.petals !== undefined && pose.petals > 0) petals(g, pose.petals);
}

// The timeline, in milliseconds.
const LAMP_ON = [500, 850], PEOPLE = [1100, 1900], CLAP = [1700, 4600], END = 4900;

export async function playCelebration(g: CanvasRenderingContext2D | null, rug: RugLike, frame: GalleryArt | null = null): Promise<void> {
  // In a painted frame the people are part of the picture, so petals fall instead, and need a little longer to land.
  const end = frame ? 6400 : END;
  const lamps = frame && !frame.lamps.length ? 1 : LAMP_ON.length;
  const haptic = webApp()?.HapticFeedback;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!g || reduce) {
    if (g) drawGallery(g, rug, GALLERY_DONE, 0, frame);
    sound.applause(2.4);
    haptic?.notificationOccurred?.('success');
    return;
  }
  let clicked = 0, clapping = false;
  await new Promise<void>((resolve) => {
    const start = performance.now();
    const ramp = (t: number, a: number, b: number) => Math.max(0, Math.min(1, (t - a) / (b - a)));
    const step = (now: number) => {
      try {
        const t = now - start;
        while (clicked < lamps && t >= LAMP_ON[clicked]) {
          clicked++; sound.lamp();
          if (clicked === 1) haptic?.notificationOccurred?.('success');
        }
        if (!clapping && t >= CLAP[0]) { clapping = true; sound.applause((CLAP[1] - CLAP[0]) / 1000); }
        const clap = t < CLAP[0] ? 0 : t < CLAP[1] ? Math.min(1, (t - CLAP[0]) / 300, (CLAP[1] - t) / 500) : 0;
        const on = frame && !frame.lamps.length ? ramp(t, LAMP_ON[0], LAMP_ON[0] + 700) : null;
        drawGallery(g, rug, {
          lamps: on !== null ? [on, on] : [ramp(t, LAMP_ON[0], LAMP_ON[0] + 160), ramp(t, LAMP_ON[1], LAMP_ON[1] + 160)],
          people: ramp(t, PEOPLE[0], PEOPLE[1]), clap, petals: (t - CLAP[0] + 300) / 1000,
        }, t, frame);
        if (t < end) requestAnimationFrame(step); else resolve();
      } catch {
        // Whatever went wrong, end on the lit gallery rather than a dark or half-drawn one.
        try { drawGallery(g, rug, GALLERY_DONE, 0, frame); } catch { /* nothing more we can do */ }
        resolve();
      }
    };
    requestAnimationFrame(step);
  });
}

/** Kept on an object so tests can watch it being called. */
export const celebration = { play: playCelebration };
