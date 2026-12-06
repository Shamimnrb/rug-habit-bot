// The sounds of the workshop, made on the spot with Web Audio (no files to download):
// a soft tick for each knot, the wooden thump of the beating comb, and a plucked note when the row is done.
const KEY = 'raj.sound';

let ctx: AudioContext | null = null;

function storage(): Storage | null {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

function audio(): AudioContext | null {
  if (!sound.enabled()) return null;
  if (!ctx) {
    const AC = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext;
    if (!AC) return null;
    try { ctx = new AC() as AudioContext; } catch { return null; }
  }
  return ctx;
}

/** A short burst of noise through a filter: the body of every percussive sound here. */
function noise(a: AudioContext, at: number, ms: number, type: BiquadFilterType, freq: number, q: number, level: number): void {
  const n = Math.max(1, Math.floor((a.sampleRate * ms) / 1000));
  const buf = a.createBuffer(1, n, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = type; f.frequency.setValueAtTime(freq, at); f.Q.setValueAtTime(q, at);
  const g = a.createGain();
  g.gain.setValueAtTime(level, at);
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
  src.stop(at + ms / 1000 + 0.02);
}

/** A sine voice that falls away like a plucked string. */
function tone(a: AudioContext, at: number, hz: number, level: number, decay: number, type: OscillatorType = 'sine', drop = 1): void {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(hz, at);
  if (drop !== 1) o.frequency.exponentialRampToValueAtTime(hz * drop, at + decay);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(level, at + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + decay + 0.05);
}

export const sound = {
  enabled(): boolean {
    return storage()?.getItem(KEY) !== 'off';
  },
  setEnabled(on: boolean): void {
    storage()?.setItem(KEY, on ? 'on' : 'off');
  },
  /** Call straight from a tap: phones only allow sound to start from one. */
  unlock(): void {
    const a = audio();
    if (a && a.state !== 'running') void a.resume?.().catch(() => {});
  },
  /** A knot pulled tight: a tiny, bright tick. */
  knot(): void {
    const a = audio();
    if (!a) return;
    noise(a, a.currentTime, 25, 'bandpass', 2600 + Math.random() * 900, 4, 0.18);
  },
  /** The beating comb packing the row down: a low wooden thump. */
  beat(): void {
    const a = audio();
    if (!a) return;
    const t = a.currentTime;
    tone(a, t, 120, 0.5, 0.16, 'sine', 0.5);
    noise(a, t, 70, 'lowpass', 700, 1, 0.5);
    noise(a, t, 18, 'bandpass', 1500, 2, 0.15);
  },
  /** A gallery spotlight switching on: a small dry click. */
  lamp(): void {
    const a = audio();
    if (!a) return;
    noise(a, a.currentTime, 12, 'highpass', 3000, 0.7, 0.25);
    tone(a, a.currentTime, 1800, 0.04, 0.05);
  },
  /** Applause from a handful of people: each clap is a short bright burst, everyone at their own pace, swelling then fading. */
  applause(seconds: number): void {
    const a = audio();
    if (!a) return;
    const t0 = a.currentTime;
    for (let p = 0; p < 6; p++) {
      const pace = 0.17 + Math.random() * 0.08;
      for (let at = Math.random() * 0.2; at < seconds; at += pace * (0.85 + Math.random() * 0.3)) {
        const shape = Math.min(1, at / 0.4, (seconds - at) / 0.9);
        noise(a, t0 + at, 22 + Math.random() * 14, 'bandpass', 1100 + Math.random() * 1300, 0.9, 0.09 * shape);
      }
    }
  },
  /** Halfway through the rug: three plucked notes rising, a little brighter than a row's. */
  halfway(): void {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + 0.05;
    for (const [i, hz] of [[0, 392], [1, 493.9], [2, 587.3], [3, 784]] as const) {
      const at = t + i * 0.13;
      tone(a, at, hz, i === 3 ? 0.12 : 0.09, i === 3 ? 1.8 : 1.0, 'triangle');
      tone(a, at, hz * 2, 0.03, 0.5);
    }
  },
  /** The row is done: two warm plucked notes, like a santur. */
  finish(): void {
    const a = audio();
    if (!a) return;
    const t = a.currentTime;
    for (const [i, hz] of [[0, 392], [1, 587.3]] as const) {
      const at = t + i * 0.12;
      tone(a, at, hz, 0.11, 1.4, 'triangle');
      tone(a, at, hz * 2, 0.035, 0.6);
      tone(a, at, hz * 3.01, 0.015, 0.35);
    }
  },
};
