// The reward: the new row is woven across the loom, thread by thread, while the comb and shuttle move.
import { RUG_WIDTH } from '../../shared/pixels';
import type { HabitView } from '../../shared/views';
import { drawLoomStage } from './poster';
import { webApp } from './telegram';

export async function playWeave(g: CanvasRenderingContext2D | null, habit: HabitView, day: number, ms = 900): Promise<void> {
  if (g) {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reduce ? 1 : ms;
    await new Promise<void>((resolve) => {
      const start = performance.now();
      const frame = (now: number) => {
        const p = Math.min(1, (now - start) / duration);
        const cols = Math.round(p * RUG_WIDTH);
        drawLoomStage(g, habit, { revealDay: day, revealCols: cols, combDay: day, shuttle: cols });
        if (p < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }
  webApp()?.HapticFeedback?.impactOccurred('light');
}

/** Kept on an object so tests can watch it being called. */
export const animations = { playWeave };
