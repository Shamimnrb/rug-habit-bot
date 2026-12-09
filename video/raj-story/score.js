// THE SCORE: the single source of truth for picture and sound.
// Raj (رج): weavers in Iran sat at the loom every day for a year; a little each day becomes something precious.
// 80 BPM, 4/4: 1 beat = 0.75 s, 1 bar = 3 s, 7 bars = 21 s. A song made for this film should be 80 BPM
// (or 160) so its bars fall on the scene changes: 0, 3, 6, 9, 12, 15 and 18 seconds.
(function () {
  const node = typeof require !== 'undefined';
  const U = node ? require('./engine/util') : globalThis.U;
  const MU = node ? require('./engine/music') : globalThis.MUSIC;
  const { m, makeClock } = MU;

  // 'fa' or 'en': the words on screen. Everything else is the same in both.
  const LANG = 'fa';

  const FPS = 30;
  const FORMAT = U.pickFormat('9:16');
  const [W, H] = U.formatSize(FORMAT);
  const SAFE = U.safeArea(W, H);
  const clock = makeClock({ bpm: 80, offset: 0 });
  const { T, BEAT } = clock;
  const DURATION = T(7);

  const S = {
    loom: [0, T(1)],     // a lamp, an empty loom, the first rows
    year: [T(1), T(2)],  // a year of days, row by row
    cut: [T(2), T(3)],   // the rug comes off the loom
    raj: [T(3), T(4)],   // your own small loom: a row for each day
    gap: [T(4), T(5)],   // a missed day stays, and you come back
    how: [T(5), T(6)],   // start, pick your days, weave
    end: [T(6), DURATION], // رج
  };

  // ---------- the big rug: a year on the loom ----------
  const BIG = { w: 40, h: 60, knot: 14, colorway: 'madder', cx: 540, bottom: 1480 };
  const ev = {
    warpIn: [0.25, 1.4],      // the warp threads appear, from the middle out
    yearFrom: 1.2,            // the first row
    yearTo: T(2) - 0.3,       // the last row of the year
    cut: T(2),                // the rug is cut free: a bell, a flash
    dissolve: [T(3) - 0.55, T(3) + 0.45],
    back: T(4, 2),            // the row after the gap: you came back
    logo: T(6),
  };

  // ---------- the small rug: Raj, one row for each day you weave ----------
  const SMALL = { w: 20, h: 30, knot: 24, colorway: 'indigo', cx: 540, bottom: 1470 };
  const GAP_ROW = 8;
  // [time, row]: the rows land on 8th notes; row 8 is the missed day (no row, nothing plays).
  const rowTimes = [];
  for (let i = 0; i < 6; i++) rowTimes.push(T(3, 1 + i * 0.5));        // rows 0-5
  rowTimes.push(T(4, 0), T(4, 0.5));                                    // rows 6, 7
  rowTimes.push(T(4, 1));                                               // row 8: the gap
  for (let i = 0; i < 4; i++) rowTimes.push(T(4, 2 + i * 0.5));        // rows 9-12 (9 = back)
  for (let i = 0; i < 8; i++) rowTimes.push(T(5, i * 0.5));            // rows 13-20
  const rows = rowTimes.map((t, row) => ({ t, row, gap: row === GAP_ROW }));

  // a Persian scale for the plucks (Shur on D: D Eb F G A Bb C), each row a note
  const SHUR = ['D4', 'Eb4', 'F4', 'G4', 'A4', 'Bb4', 'C5', 'D5', 'Eb5', 'F5'].map(m);
  const melody = [0, 2, 3, 4, 3, 2, 4, 5, null, 7, 5, 4, 3, 4, 5, 4, 3, 2, 3, 1, 0];
  rows.forEach((r, i) => { r.midi = melody[i] == null ? null : SHUR[melody[i]]; });

  // ---------- the words ----------
  const WORDS = {
    fa: {
      c1: 'توی ایران، بافنده‌ها یک سال، هر روز پای دار می‌نشستند.',
      day: (n) => 'روزِ ' + String(n).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d]),
      c2: 'رج به رج… تا چیزی گران‌بها از دار جدا می‌شد.',
      c3: 'کارهای تو هم، هر روز کمی، همین‌طور فرش می‌شوند.',
      c4: 'روزی جا ماند؟ جایش می‌ماند؛ نشانِ اینکه برگشتی.',
      steps: ['یک فرش شروع کن', 'روزهایت را انتخاب کن', 'و ببـاف، پیوسته'],
      name: 'رج',
      handle: '@RajHabitBot',
    },
    en: {
      c1: 'In Iran, weavers sat at the loom every day, for a year.',
      day: (n) => 'day ' + n,
      c2: 'Row by row… until something precious came off the loom.',
      c3: 'Your habits, a little each day, become a rug too.',
      c4: 'Missed a day? The gap stays. It shows you came back.',
      steps: ['Start a rug.', 'Pick your days.', 'Weave. Keep it steady.'],
      name: 'رج',
      handle: '@RajHabitBot',
    },
  };
  const words = WORDS[LANG];
  const captions = [
    { t: 0.5, end: T(2) - 0.35, text: words.c1 },
    { t: T(2) + 0.35, end: T(3) - 0.45, text: words.c2 },
    { t: T(3) + 0.35, end: T(4) - 0.3, text: words.c3 },
    { t: T(4) + 0.3, end: T(5) - 0.3, text: words.c4 },
  ];
  const steps = words.steps.map((text, i) => ({ t: T(5, i * 1.25), text }));

  const markers = {
    cut: { t: ev.cut, sync: 'av' },
    gap: rows[GAP_ROW].t,
    back: { t: ev.back, sync: 'av' },
    how: T(5),
    logo: { t: ev.logo, sync: 'av' },
  };

  const SCORE = { LANG, FPS, FORMAT, W, H, SAFE, DURATION, clock, T, BEAT, S, m, BIG, SMALL, GAP_ROW, rows, ev, words, captions, steps, markers };
  if (node) module.exports = SCORE; else globalThis.SCORE = SCORE;
})();
