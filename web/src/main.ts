// The app's heart: load your rugs once, pick the screen from the address, redraw when something changes.
import type { HabitView, UserView } from '../../shared/views';
import { api, ApiError } from './api';
import { applyLang, tr } from './lang';
import { backPath, go, journey, parseRoute, type Route } from './router';
import { sound } from './sound';
import { webApp } from './telegram';

export const state: { user: UserView | null; habits: HabitView[] } = { user: null, habits: [] };

/** Each screen draws itself into the page; the screen modules fill this in. */
export const screens: Partial<Record<Route['screen'], (root: HTMLElement, route: Route) => void | (() => void)>> = {};

let cleanup: void | (() => void);

export async function refresh(): Promise<void> {
  const r = await api.get<{ user: UserView; habits: HabitView[] }>('/api/me');
  state.user = r.user;
  state.habits = r.habits;
  applyLang(r.user.lang);
}

// Phones only let sound start from a tap: the first touch anywhere wakes the audio for the weaving and the applause.
if (typeof document !== 'undefined') document.addEventListener('pointerdown', () => sound.unlock(), { once: true, capture: true });

export function render(): void {
  const root = document.getElementById('app');
  if (!root) return;
  const route = parseRoute(location.hash);
  const back = webApp()?.BackButton;
  if (route.screen === 'rugs') back?.hide(); else back?.show();
  if (typeof cleanup === 'function') cleanup();
  root.replaceChildren();
  root.dataset.screen = route.screen;
  cleanup = screens[route.screen]?.(root, route);
}

export function showError(message: string): void {
  const root = document.getElementById('app');
  if (!root) return;
  const p = document.createElement('p');
  p.className = 'notice';
  p.textContent = message;
  root.replaceChildren(p);
}

export async function boot(): Promise<void> {
  const tg = webApp();
  tg?.ready();
  tg?.expand();
  tg?.setHeaderColor?.('#f0e4c9');
  tg?.setBackgroundColor?.('#f0e4c9');
  tg?.BackButton.onClick(() => go(backPath(parseRoute(location.hash), state.habits))); // a finished rug sits in the gallery; the rest one step from "My rugs"
  try {
    await refresh();
    if (state.user && !state.user.tzSet) {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (tz) {
        await api.patch('/api/me', { tz });
        await refresh(); // "today" may be a different day in the new time zone
      }
    }
  } catch (e) {
    showError(e instanceof ApiError && e.status === 401 ? tr('err_open_in_telegram') : tr('err_generic'));
    return;
  }
  addEventListener('hashchange', () => { journey.inApp = true; render(); });
  render();
}
