import { describe, expect, it } from 'vitest';
import { DAYS, GAP_DAY, FPS, DURATION, PARTS, COVER, WEAVE_TO, dayDoneAt, gapWindow, rugAt, captionAt, cheerAt, isCover } from '../../video/woven/score';
import { rugPattern } from '../../video/woven/rug';

const frames = Math.round(DURATION * FPS);

describe('the video score', () => {
  it('weaves for two seconds before the first caption', () => {
    expect(captionAt(1.9, 'en')).toBeNull();
    expect(captionAt(2.1, 'en')).toBe(PARTS[0].en);
    expect(rugAt(2).day).toBeGreaterThan(0);
  });

  it('ends no caption with a full stop', () => {
    for (const p of PARTS) for (const text of [p.en, p.fa]) expect(text.endsWith('.')).toBe(false);
    expect(COVER.en.endsWith('.')).toBe(false);
    expect(COVER.fa.endsWith('.')).toBe(false);
  });

  it('lingers on the missed day, a silence long enough to notice', () => {
    const { from, to } = gapWindow();
    expect(from).toBeCloseTo(dayDoneAt(GAP_DAY - 1));
    expect(to).toBeCloseTo(dayDoneAt(GAP_DAY));
    expect(to - from).toBeGreaterThanOrEqual(1.5);
    const normal = dayDoneAt(5) - dayDoneAt(4);
    expect(to - from).toBeGreaterThan(2 * normal);
    expect(dayDoneAt(DAYS)).toBeCloseTo(WEAVE_TO);
    expect(rugAt((from + to) / 2).day).toBe(GAP_DAY - 1);
  });

  it('leaves the missed row a third of the way from an edge, not through the middle of the medallion', () => {
    expect(Math.abs(GAP_DAY / DAYS - 0.5)).toBeGreaterThanOrEqual(0.15);
  });

  it('says "every day" on its own, after "do it, weave a row"', () => {
    const i = PARTS.findIndex((p) => p.en === 'Do it, weave a row');
    expect(i).toBeGreaterThan(0);
    expect(PARTS[i + 1].en).toBe('Every day');
    expect(PARTS[i + 1].from).toBe(PARTS[i].to);
  });

  it('lasts 31 seconds', () => {
    expect(DURATION).toBe(31);
  });

  it('starts on an empty loom and ends with every day woven', () => {
    expect(rugAt(0)).toEqual({ day: 0, col: 0 });
    expect(rugAt(DURATION).day).toBe(DAYS);
    expect(rugAt((frames - 1) / FPS).day).toBe(DAYS);
  });

  it('never unweaves', () => {
    let last = -1;
    for (let f = 0; f < frames; f++) {
      const { day, col } = rugAt(f / FPS);
      const v = day * 1000 + col;
      expect(v).toBeGreaterThanOrEqual(last);
      last = v;
    }
  });

  it('keeps every caption on screen long enough to read, in both languages', () => {
    expect(PARTS).toHaveLength(7);
    for (const lang of ['en', 'fa'] as const) {
      for (const p of PARTS) {
        let shown = 0;
        for (let f = 0; f < frames; f++) if (captionAt(f / FPS, lang) === p[lang]) shown++;
        expect(shown / FPS).toBeGreaterThanOrEqual(2.5);
      }
    }
  });

  it('gives each caption time for its words, and none outstays its welcome', () => {
    for (const p of PARTS.slice(0, -1)) {
      const words = Math.max(p.en.split(' ').length, p.fa.split(' ').length);
      expect(p.to - p.from).toBeGreaterThanOrEqual(Math.max(2.5, 0.8 + 0.3 * words));
      expect(p.to - p.from).toBeLessThanOrEqual(6);
    }
  });

  it('uses the owner’s Persian captions', () => {
    expect(PARTS.map((p) => p.fa)).toEqual([
      'کار‌های خوب باید انقدر تکرار شن که یه عادت بشن',
      'یه کار کوچیک انتخاب کن',
      'انجامش بده، یه رج بباف',
      'هر روز',
      'یه روز جا موند؟ قالی ادامه داره، زندگی هم همینطور',
      'روز به روز، رج به رج',
      'قالیت بافته شد',
    ]);
  });

  it('weaves the gap day while its caption is on screen', () => {
    const t = PARTS.find((p) => p.en.startsWith('Missed a day'))!;
    const days = [t.from, t.to].map((s) => rugAt(s).day);
    expect(days[0]).toBeLessThan(GAP_DAY);
    expect(days[1]).toBeGreaterThanOrEqual(GAP_DAY);
  });

  it('shows the cheer only at the end', () => {
    expect(cheerAt(10)).toBe(0);
    expect(cheerAt(DURATION)).toBe(1);
    expect(cheerAt(PARTS[PARTS.length - 1].from - 0.01)).toBe(0);
  });

  it('puts the cover on the first frame only, with a line in each language', () => {
    expect(isCover(0)).toBe(true);
    expect(isCover(1 / FPS)).toBe(false);
    expect(COVER.en).toBe('Weave your habits, row by row');
    expect(COVER.fa).toBe('عادت‌هات رو رج به رج بباف');
  });
});

describe('the video rug', () => {
  const hex = /^#[0-9a-f]{6}$/;
  it('is 100 knots wide and four knot-rows a day', () => {
    const r = rugPattern('en');
    expect(r.w).toBe(100);
    expect(r.h).toBe(DAYS * 4);
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) expect(r.color(x, y)).toMatch(hex);
  });

  it('is the same rug in both languages, with no words woven in', () => {
    const en = rugPattern('en'), fa = rugPattern('fa');
    for (let y = 0; y < en.h; y++) for (let x = 0; x < en.w; x++) expect(fa.color(x, y)).toBe(en.color(x, y));
  });

  it('is a classic medallion rug: mirrored left-right and top-bottom, a gold heart in the middle, a red field', () => {
    const r = rugPattern('en');
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) {
      expect(r.color(r.w - 1 - x, y)).toBe(r.color(x, y));
      expect(r.color(x, r.h - 1 - y)).toBe(r.color(x, y));
    }
    expect(r.color(49, 69)).toBe('#e3a83b');
    let red = 0;
    for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) if (r.color(x, y) === '#a3302a') red++;
    expect(red / (r.w * r.h)).toBeGreaterThan(0.2);
  });
});
