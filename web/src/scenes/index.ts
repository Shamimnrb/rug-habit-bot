// Picks and caches the scene behind the loom: a garden for morning habits, the workshop for the rest.
import type { HabitView } from '../../../worker/views';
import { SCENE_H, SCENE_W } from './common';
import { drawGarden } from './garden';
import { drawWorkshop } from './workshop';

export type SceneName = 'garden' | 'workshop';

export function sceneFor(habit: Pick<HabitView, 'reminder'>): SceneName {
  return habit.reminder < '12:00' ? 'garden' : 'workshop';
}

const cache = new Map<SceneName, HTMLCanvasElement>();

/** The scene drawn once onto an off-screen canvas; every frame after that is a single copy. */
export function sceneCanvas(name: SceneName): HTMLCanvasElement | null {
  let c = cache.get(name);
  if (!c) {
    c = document.createElement('canvas');
    c.width = SCENE_W;
    c.height = SCENE_H;
    const g = c.getContext('2d');
    if (!g) return null;
    (name === 'garden' ? drawGarden : drawWorkshop)(g);
    cache.set(name, c);
  }
  return c;
}
