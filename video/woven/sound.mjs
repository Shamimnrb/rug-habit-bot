// node video/woven/sound.mjs → out/sound.wav
// The soundtrack, made from the same score as the frames: santur-like plucks in Shur over a soft drone, a small
// "tak" each time a day's row is finished (none on the missed day), a rising run at the finish, and clapping.
import { build } from 'esbuild';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'out'), { recursive: true });
await build({ entryPoints: [join(here, 'score.ts')], bundle: true, format: 'esm', outfile: join(here, 'out', 'score.mjs'), logLevel: 'error' });
const S = await import(join(here, 'out', 'score.mjs'));

const SR = 44100, N = Math.round(S.DURATION * SR);
const L = new Float32Array(N), R = new Float32Array(N);
let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// Shur on D: D, E half-flat (koron), F, G, A, B♭, C, D
const D4 = 293.66;
const SCALE = [0, 1.5, 3, 5, 7, 8, 10, 12];
const freq = (deg, oct = 0) => {
  const o = Math.floor(deg / 7), d = ((deg % 7) + 7) % 7;
  return D4 * 2 ** (oct + o + SCALE[d] / 12);
};

function add(i, l, r) { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } }

/** A hammered double course: two slightly detuned strings, a few partials, a fast attack and a long ring. */
function santur(t, f, vel = 0.25, pan = 0, ring = 1.4) {
  const start = Math.round(t * SR), len = Math.round(ring * 3 * SR);
  const pl = Math.cos(((pan + 1) * Math.PI) / 4), pr = Math.sin(((pan + 1) * Math.PI) / 4);
  for (let n = 0; n < len; n++) {
    const s = n / SR, env = Math.min(1, s / 0.003) * Math.exp(-s / ring);
    let v = 0;
    for (const [k, a, dec] of [[1, 1, 1], [2.003, 0.45, 0.55], [3.01, 0.22, 0.35], [4.02, 0.1, 0.2]]) {
      const e = Math.exp(-s / (ring * dec));
      v += a * e * (Math.sin(2 * Math.PI * f * k * s) + Math.sin(2 * Math.PI * (f + 1.3) * k * s));
    }
    v += Math.exp(-s / 0.004) * (rand() * 2 - 1) * 0.6; // the hammer
    add(start + n, v * env * vel * 0.5 * pl, v * env * vel * 0.5 * pr);
  }
}

/** The small sound of a row finished: a muted wooden tak. */
function tak(t, vel = 0.22) {
  const start = Math.round(t * SR);
  let lp = 0;
  for (let n = 0; n < 0.08 * SR; n++) {
    const s = n / SR;
    lp += 0.35 * ((rand() * 2 - 1) - lp);
    const v = (lp * 0.7 + Math.sin(2 * Math.PI * 820 * s) * 0.5) * Math.exp(-s / 0.012) * vel;
    add(start + n, v, v);
  }
}

/** One hand clap: a short band of noise with a quick double strike. */
function clap(t, vel, pan) {
  const start = Math.round(t * SR), pl = 1 - Math.max(0, pan), pr = 1 + Math.min(0, pan);
  let a = 0, b = 0;
  for (let n = 0; n < 0.09 * SR; n++) {
    const s = n / SR, x = rand() * 2 - 1;
    a += 0.5 * (x - a); b += 0.08 * (a - b);
    const bp = a - b;
    const env = (s < 0.012 ? Math.exp(-(s % 0.006) / 0.0015) : Math.exp(-(s - 0.012) / 0.02));
    add(start + n, bp * env * vel * pl, bp * env * vel * pr);
  }
}

// the drone: D and A, breathing slowly
for (let n = 0; n < N; n++) {
  const s = n / SR;
  const fade = Math.min(1, s / 2.5) * Math.min(1, (S.DURATION - s) / 2.5);
  const breath = 0.75 + 0.25 * Math.sin(2 * Math.PI * 0.18 * s);
  const v = (Math.sin(2 * Math.PI * 73.42 * s) * 0.6 + Math.sin(2 * Math.PI * 110 * s) * 0.3 + Math.sin(2 * Math.PI * 146.83 * s) * 0.15) * 0.05 * fade * breath;
  L[n] += v; R[n] += v;
}

// the tune: eighth notes at 100 bpm, phrases that fall home to D as Shur does
const E = 0.3;
const PHRASES = [
  [4, 3, 2, 1, 2, 1, 0, null],
  [0, 1, 2, 3, 4, 3, 2, null],
  [4, 5, 4, 3, 2, 3, 1, null],
  [2, 1, 0, 1, 0, null, null, null],
  [7, 6, 5, 4, 5, 4, 3, null],
  [3, 4, 5, 4, 3, 2, 1, null],
  [2, 3, 2, 1, 0, 1, 0, null],
  [0, null, 4, null, 0, null, null, null],
];
let t = 1.2, i = 0;
while (t < S.WEAVE_TO - 0.4) {
  const ph = PHRASES[i % PHRASES.length];
  santur(t, freq(0, -1), 0.16, -0.3, 2.2); // the low D at each bar
  for (const deg of ph) {
    if (deg !== null && t < S.WEAVE_TO - 0.4) santur(t, freq(deg), 0.2 + rand() * 0.05, 0.25, 1.1);
    t += E;
  }
  i++;
}

// a tak for every finished row, except the missed day
for (let d = 1; d <= S.DAYS; d++) if (d !== S.GAP_DAY) tak(S.dayDoneAt(d));

// the finish: a quick rising run (a santur tremolo), then a ringing D
const F = S.WEAVE_TO;
[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].forEach((deg, k) => santur(F - 0.75 + k * 0.05, freq(deg), 0.16, k / 14 - 0.5, 0.9));
santur(F, freq(0, 1), 0.32, 0, 3); santur(F, freq(4), 0.22, -0.3, 3); santur(F, freq(0), 0.26, 0.3, 3);
// gentle notes over the clapping
[[F + 2.2, 4], [F + 2.5, 3], [F + 2.8, 2], [F + 3.1, 1], [F + 3.4, 0]].forEach(([tt, deg]) => santur(tt, freq(deg), 0.15, 0, 1.6));

// five people clapping, six claps a second each, a little out of step, fading at the end
const C0 = S.PARTS[5].from;
for (let p = 0; p < 5; p++) {
  for (let c = C0 + 0.15 + p * 0.03; c < S.DURATION - 0.6; c += 1 / 6 + (rand() - 0.5) * 0.02) {
    const fade = Math.min(1, (c - C0) / 0.4) * Math.min(1, (S.DURATION - 0.6 - c) / 1.8);
    clap(c, 0.16 * fade * (0.8 + rand() * 0.4), (p - 2) / 2.5);
  }
}

// a small room: a few feedback delays
const room = (buf, delays) => {
  const out = Float32Array.from(buf);
  for (const [d, g] of delays) {
    const k = Math.round(d * SR), line = new Float32Array(N);
    for (let n = k; n < N; n++) line[n] = buf[n - k] * g + line[n - k] * g * 0.6;
    for (let n = 0; n < N; n++) out[n] += line[n] * 0.35;
  }
  return out;
};
const Lw = room(L, [[0.029, 0.4], [0.043, 0.33], [0.061, 0.25]]);
const Rw = room(R, [[0.031, 0.4], [0.047, 0.33], [0.067, 0.25]]);

// end fade and normalise to -1 dBFS
let peak = 0;
for (let n = 0; n < N; n++) {
  const f = Math.min(1, (S.DURATION - n / SR) / 1.2);
  Lw[n] *= f; Rw[n] *= f;
  peak = Math.max(peak, Math.abs(Lw[n]), Math.abs(Rw[n]));
}
const gain = 0.89 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let n = 0; n < N; n++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, Lw[n] * gain)) * 32767), 44 + n * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, Rw[n] * gain)) * 32767), 46 + n * 4);
}
writeFileSync(join(here, 'out', 'sound.wav'), buf);
console.log('wrote out/sound.wav', (N / SR).toFixed(2), 's');
