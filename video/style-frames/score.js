// Style frames: one scene (an arch, a loom with a half-woven rug, a cypress, a bird) in three looks.
// t in [0,1) = look A, [1,2) = look B, [2,3) = look C.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const FPS = 30, FORMAT = U.pickFormat('9:16');
  const [W, H] = U.formatSize(FORMAT);
  const clock = MU.makeClock({ bpm: 80, offset: 0 });
  const SCORE = { FPS, FORMAT, W, H, SAFE: U.safeArea(W, H), DURATION: 3, clock, T: clock.T, BEAT: clock.BEAT, S: { a: [0, 1], b: [1, 2], c: [2, 3] }, markers: {} };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
