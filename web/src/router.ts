// Which screen to show, read from the part of the address after "#".
export type Route = { screen: 'rugs' } | { screen: 'loom'; id: number } | { screen: 'new' } | { screen: 'settings' } | { screen: 'dashboard' };

export function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'rug' && /^\d+$/.test(parts[1] ?? '')) return { screen: 'loom', id: Number(parts[1]) };
  if (parts[0] === 'new') return { screen: 'new' };
  if (parts[0] === 'settings') return { screen: 'settings' };
  if (parts[0] === 'dashboard') return { screen: 'dashboard' };
  return { screen: 'rugs' };
}

export const go = (path: string) => { location.hash = `#/${path}`; };
