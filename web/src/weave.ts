// The reward: the weaver comes to the loom, ties today's row knot by knot, beats it down twice with her comb, and goes.
// Each knot ticks, each beat thumps (with a little vibration), and a plucked note closes the row.
import { RUG_WIDTH } from '../../shared/pixels';
import type { HabitView } from '../../shared/views';
import { dayTop, drawLoomStage, drawWeaver, loomLayout } from './poster';
import { sound } from './sound';
import { webApp } from './telegram';

// The timeline, in milliseconds.
const ENTER = 350, TIE = 1500, BEAT = 2150, LEAVE = 2500;
const STRIKES = [1700, 1980];

export async function playWeave(g: CanvasRenderingContext2D | null, habit: HabitView, day: number): Promise<void> {
  const haptic = webApp()?.HapticFeedback;
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (g && !reduce) {
    const l = loomLayout(habit.days);
    const rowY = dayTop(l, habit.days, day) + (l.rowH * l.k) / 2;
    let knots = 0, strikes = 0;
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const frame = (now: number) => {
        try { step(now); } catch { resolve(); } // a drawing error must never leave the button stuck
      };
      const step = (now: number) => {
        const t = now - start;
        const p = Math.min(1, Math.max(0, (t - ENTER) / (TIE - ENTER)));
        const cols = Math.round(p * RUG_WIDTH);
        // A tick for every few knots tied.
        while (knots < Math.floor(cols / 4)) { knots++; sound.knot(); }
        // Two strikes of the comb: lifted, then brought down onto the row.
        while (strikes < STRIKES.length && t >= STRIKES[strikes]) { strikes++; sound.beat(); haptic?.impactOccurred('medium'); }
        let beaterLift: number | null = null;
        if (t >= TIE && t < BEAT) {
          const next = STRIKES.find((s) => s > t) ?? BEAT;
          const prev = [TIE, ...STRIKES].filter((s) => s <= t).pop()!;
          const q = (t - prev) / (next - prev);
          beaterLift = Math.sin(q * Math.PI) * 16;
        }
        const alpha = t < ENTER ? t / ENTER : t > BEAT ? Math.max(0, 1 - (t - BEAT) / (LEAVE - BEAT)) : 1;
        drawLoomStage(g, habit, { revealDay: day, revealCols: cols, combDay: day, shuttle: t < TIE ? cols : undefined });
        drawWeaver(g, l, rowY, { alpha, handX: l.x + Math.min(RUG_WIDTH - 1, cols) * l.k, beaterLift });
        if (t < LEAVE) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  sound.finish();
  haptic?.impactOccurred('light');
}

/** Kept on an object so tests can watch it being called. */
export const animations = { playWeave };

// ---- Halfway: a gold thread is laid across the middle of the rug, a glint runs along it, and stars twinkle round it.

const H_THREAD = 650, H_GLINT = 1350, H_END = 2000;
const STARS = Array.from({ length: 14 }, (_, i) => ({ side: i % 2 ? 1 : -1, along: ((i * 37) % 14) / 14, delay: 200 + ((i * 53) % 11) * 100, size: 5 + (i % 3) * 1.5 }));

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i - Math.PI / 2, rr = i % 2 ? r * 0.28 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath(); g.fill();
}

export async function playHalfway(g: CanvasRenderingContext2D | null, habit: HabitView, _day: number): Promise<void> {
  const haptic = webApp()?.HapticFeedback;
  sound.halfway();
  haptic?.notificationOccurred?.('success');
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!g || reduce) return;
  const l = loomLayout(habit.days);
  const mid = l.y + l.h / 2;
  await new Promise<void>((resolve) => {
    const start = performance.now();
    const frame = (now: number) => {
      try {
        const t = now - start;
        const fade = Math.max(0, Math.min(1, (H_END - t) / 350));
        drawLoomStage(g, habit);
        // The thread: drawn across from left to right, a hairline of shadow under gold.
        const p = Math.min(1, t / H_THREAD);
        g.save();
        g.globalAlpha = fade;
        g.fillStyle = 'rgba(60,40,10,0.35)'; g.fillRect(l.x - 4, mid + 1, (l.w + 8) * p, 1.4);
        g.fillStyle = '#e0b04a'; g.fillRect(l.x - 4, mid - 1, (l.w + 8) * p, 2.2);
        // The glint running along it.
        if (t > H_THREAD * 0.6 && t < H_GLINT) {
          const q = (t - H_THREAD * 0.6) / (H_GLINT - H_THREAD * 0.6);
          const gx = l.x - 4 + (l.w + 8) * q;
          const glow = g.createRadialGradient(gx, mid, 0, gx, mid, 14);
          glow.addColorStop(0, 'rgba(255,248,220,0.95)'); glow.addColorStop(1, 'rgba(255,248,220,0)');
          g.fillStyle = glow; g.fillRect(gx - 14, mid - 14, 28, 28);
        }
        // Stars twinkling at both edges of the rug, near the thread.
        g.fillStyle = '#f2c65a';
        for (const s of STARS) {
          const u = (t - s.delay) / 600;
          if (u <= 0 || u >= 1) continue;
          g.globalAlpha = fade * Math.sin(u * Math.PI);
          const x = s.side < 0 ? l.x - 12 - s.along * 10 : l.x + l.w + 12 + s.along * 10;
          star(g, x, mid - 34 + s.along * 68, s.size * (0.6 + 0.4 * Math.sin(u * Math.PI)));
        }
        g.restore();
        if (t < H_END) requestAnimationFrame(frame); else { drawLoomStage(g, habit); resolve(); }
      } catch {
        resolve(); // a drawing error must never leave the buttons stuck
      }
    };
    requestAnimationFrame(frame);
  });
}

/** Kept on an object so tests can watch it being called. */
export const milestones = { halfway: playHalfway };
