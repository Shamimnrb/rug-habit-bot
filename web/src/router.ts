// Which screen to show, read from the part of the address after "#".
export type Route = { screen: 'rugs' } | { screen: 'loom'; id: number; weave?: number } | { screen: 'new'; group?: true } | { screen: 'join'; code: string } | { screen: 'settings' } | { screen: 'feedback' } | { screen: 'storeroom' } | { screen: 'dashboard' } | { screen: 'gallery' } | { screen: 'edit'; id: number };

export function parseRoute(hash: string): Route {
  // Telegram appends its launch data after the route ("#/rug/7?tgWebAppData=…"): the route is what comes before it.
  const path = hash.replace(/^#\/?/, '').split(/[?&]/)[0];
  const parts = (path.includes('=') ? '' : path).split('/').filter(Boolean);
  if (parts[0] === 'rug' && /^\d+$/.test(parts[1] ?? '')) {
    const id = Number(parts[1]);
    if (parts[2] === 'edit') return { screen: 'edit', id };
    // Opened from a reminder's Done button: weave this row as soon as the loom shows.
    if (parts[2] === 'weave' && /^\d+$/.test(parts[3] ?? '')) return { screen: 'loom', id, weave: Number(parts[3]) };
    return { screen: 'loom', id };
  }
  if (parts[0] === 'new') return parts[1] === 'group' ? { screen: 'new', group: true } : { screen: 'new' };
  // A group habit's invite, opened from the bot's Join button.
  if (parts[0] === 'join' && /^[a-z0-9]{8}$/.test(parts[1] ?? '')) return { screen: 'join', code: parts[1] };
  if (parts[0] === 'settings') return { screen: 'settings' };
  if (parts[0] === 'feedback') return { screen: 'feedback' };
  if (parts[0] === 'dashboard') return { screen: 'dashboard' };
  if (parts[0] === 'gallery') return { screen: 'gallery' };
  if (parts[0] === 'storeroom') return { screen: 'storeroom' };
  return { screen: 'rugs' };
}

export const go = (path: string) => { location.hash = `#/${path}`; };

/** Where Back leads: a finished rug back to the gallery, a rug past dusting to the storeroom, everything else to "My rugs". */
export function backPath(route: Route, habits: { id: number; status: string; dustable?: boolean }[]): string {
  const rug = route.screen === 'loom' ? habits.find((x) => x.id === route.id) : undefined;
  if (rug?.status === 'finished') return 'gallery';
  if (rug?.status === 'abandoned' && !rug.dustable) return 'storeroom';
  return 'rugs';
}

/** Whether the weaver has moved from screen to screen since the app opened. If not, they came straight from the chat. */
export const journey = { inApp: false };
