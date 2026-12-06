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
