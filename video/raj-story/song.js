// A quiet placeholder soundtrack, so the timing can be checked; the real song is made elsewhere at 80 BPM.
// A low drone in D (Shur), a plucked string for every row of your rug, a bell when the rug is cut free,
// silence for the missed day, a brighter note when you come back, and a held chord under رج.
const path = require('path');
const { SR, Bus, reverb, pingpong } = require('./engine/audio/dsp');
const I = require('./engine/audio/instruments');
const MIX = require('./engine/audio/mix');
const sc = require('./score');
const { T, BEAT, DURATION, m, ev, rows } = sc;

const N = Math.ceil(DURATION * SR);
const bus = () => new Bus(N);
const drone = bus(), pluck = bus(), bells = bus(), verb = bus(), dly = bus();

// the drone: D and A, swelling as the year goes by, warmer after the cut, resolving under the name
const padAt = (notes, t0, t1, opts, g) => { for (const n of notes) { const { L, R } = I.padNote(m(n), t1 - t0, opts); drone.addStereo(L, R, t0, g); verb.addStereo(L, R, t0, g * 0.5); } };
padAt(['D2', 'A2', 'D3'], 0.2, T(2), { cutoff: 700, attack: 2.5, release: 1.5 }, 0.10);
padAt(['D2', 'A2', 'F3', 'A3'], T(2), T(4, 1), { cutoff: 1100, attack: 0.3, release: 1.5 }, 0.09);
padAt(['Bb1', 'F2', 'D3'], T(4, 1), T(4, 2), { cutoff: 600, attack: 0.1, release: 0.6 }, 0.05);
padAt(['D2', 'A2', 'D3', 'F3'], T(4, 2), T(6), { cutoff: 1000, attack: 0.2, release: 1.2 }, 0.09);
padAt(['D2', 'A2', 'D3', 'F#3', 'A3'], T(6), DURATION, { cutoff: 1400, attack: 0.05, release: 2 }, 0.10);

// the year: a quiet shimmer of high plucks, faster and faster with the rows
for (let i = 0; i < 40; i++) {
  const u = i / 39, t = ev.yearFrom + (ev.yearTo - ev.yearFrom) * Math.cbrt(u * 2 - 1) * 0.5 + (ev.yearTo - ev.yearFrom) * 0.5;
  const n = ['D5', 'F5', 'A5', 'G5', 'Eb5', 'D5'][i % 6];
  const x = I.guitar(m(n), 0.6, { bright: 0.7, sustain: 0.3, seed: i });
  pluck.addMono(x, t, 0.05 + 0.05 * u, (i % 2 ? -0.4 : 0.4)); dly.addMono(x, t, 0.04);
}

// the cut: a deep bell and a low breath
const cutBell = I.bell(146.8, 3.5, 2.1, 1.41);
bells.addMono(cutBell, ev.cut, 0.5); verb.addMono(cutBell, ev.cut, 0.4);
bells.addMono(I.subBoom(1.8, 70, 38), ev.cut, 0.35);

// your rug: a plucked note for each row; the gap plays nothing; the row after it rings
for (const r of rows) {
  if (r.midi == null) continue;
  const back = r.row === sc.GAP_ROW + 1;
  const x = I.guitar(r.midi + (back ? 12 : 0), back ? 2.2 : 1.2, { bright: back ? 0.8 : 0.55, sustain: back ? 0.8 : 0.45, seed: r.row });
  pluck.addMono(x, r.t, back ? 0.5 : 0.32, ((r.row % 5) - 2) * 0.15);
  verb.addMono(x, r.t, back ? 0.35 : 0.15); dly.addMono(x, r.t, back ? 0.2 : 0.07);
}

// رج: a bright bell and the low D
const endBell = I.bell(587.3, 4, 1.6, 2.01);
bells.addMono(endBell, ev.logo, 0.42); verb.addMono(endBell, ev.logo, 0.45);
bells.addMono(I.bell(146.8, 4, 2.1, 1.41), ev.logo, 0.35);

const stems = {
  drone, pluck, bells,
  verb: reverb(verb, { room: 0.9, damp: 0.4 }),
  dly: pingpong(dly, BEAT * 0.75, 0.42, 3000),
};
const GAIN = { drone: 1.6, pluck: 7, bells: 0.6, verb: 1, dly: 3 };
const out = path.join(__dirname, 'out');
const mix = MIX.mixdown(stems, GAIN, { stemDir: process.env.STEMS ? out : null });
MIX.highpass(mix, 25);
MIX.fadeOut(mix, DURATION - 1.2, DURATION);
const M = MIX.master(mix, 0.6, undefined, { lufs: process.env.LUFS ? parseFloat(process.env.LUFS) : -16 });
MIX.writeWav(path.join(out, 'music.wav'), mix);
console.log(`wrote out/music.wav (${DURATION.toFixed(2)}s, ${M.lufs.toFixed(1)} LUFS)`);
