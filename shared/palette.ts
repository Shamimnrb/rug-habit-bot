// Colourways for the one shared rug pattern. Values come from the approved mockups.
import type { Colorway } from './types';

export interface RugPalette {
  ink: string; guard: string; border: string; motif: string; motif2: string; lattice: string;
  light: string; center: string; med: string; medDot: string; spandrel: string; flower: string; field: string;
}

export const RUG_PALETTES: Record<Colorway, RugPalette> = {
  madder: { ink: '#3b1f1a', guard: '#efe2c6', border: '#253a74', motif: '#e3a83b', motif2: '#a3302a', lattice: '#7a201c',
    light: '#efe2c6', center: '#e3a83b', med: '#253a74', medDot: '#3fa69a', spandrel: '#253a74', flower: '#e3a83b', field: '#a3302a' },
  ivory: { ink: '#2a2030', guard: '#7a201c', border: '#1f4f86', motif: '#e3a83b', motif2: '#eadbb8', lattice: '#c9b48a',
    light: '#eadbb8', center: '#1f4f86', med: '#a3302a', medDot: '#e3a83b', spandrel: '#1f4f86', flower: '#3fa69a', field: '#eadbb8' },
  indigo: { ink: '#1a1424', guard: '#e3a83b', border: '#a3302a', motif: '#efe2c6', motif2: '#253a74', lattice: '#1c2c5a',
    light: '#efe2c6', center: '#efe2c6', med: '#a3302a', medDot: '#e3a83b', spandrel: '#a3302a', flower: '#efe2c6', field: '#253a74' },
  firuzeh: { ink: '#1a1424', guard: '#e3a83b', border: '#253a74', motif: '#e3a83b', motif2: '#efe2c6', lattice: '#25756e',
    light: '#efe2c6', center: '#efe2c6', med: '#a3302a', medDot: '#e3a83b', spandrel: '#253a74', flower: '#efe2c6', field: '#3fa69a' },
};

export const WARP = '#efe2c6';
export const OPEN_WARP = '#f0c76a';

/** Darken a #rrggbb colour by `factor` (0..1), returning #rrggbb. */
const shades = new Map<string, string>();

export function shade(hex: string, factor: number): string {
  const key = hex + factor;
  let out = shades.get(key);
  if (!out) { out = computeShade(hex, factor); shades.set(key, out); }
  return out;
}

function computeShade(hex: string, factor: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v * factor).toString(16).padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}
