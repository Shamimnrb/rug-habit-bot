// Garden test: a Persian-miniature garden in layers, ink outlines and gouache colour, the camera moving in.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const FPS = 30, FORMAT = U.pickFormat('9:16');
  const [W, H] = U.formatSize(FORMAT);
  const clock = MU.makeClock({ bpm: 80, offset: 0 });
  const SCORE = { FPS, FORMAT, W, H, SAFE: U.safeArea(W, H), DURATION: 6, clock, T: clock.T, BEAT: clock.BEAT, S: { all: [0, 6] }, markers: {} };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
