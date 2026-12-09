// Style test: pencil line + watercolour on paper. A red thread weaves a few rows, then the rows become a boteh.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const FPS = 30;
  const FORMAT = U.pickFormat('9:16');
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = MU.makeClock({ bpm: 80, offset: 0 });
  const DURATION = 5.5;
  const ev = { warp: [0.1, 0.9], weave: [0.5, 2.7], lift: 2.7, morph: [2.8, 3.9], details: [3.7, 4.9] };
  const S = { warp: [0, 0.9], weave: [0.9, 2.7], morph: [2.7, 3.9], hold: [3.9, DURATION] };
  const SCORE = { FPS, FORMAT, W, H, SAFE, DURATION, clock, T: clock.T, BEAT: clock.BEAT, S, ev, markers: {} };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
