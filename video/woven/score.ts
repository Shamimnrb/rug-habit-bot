// The intro video's timing: one rug of DAYS rows woven from WEAVE_FROM to WEAVE_TO seconds, six captions,
// the Telegram reminder in part 3 and the cheering at the end. Everything else (frames, sound) reads from here.

export const DAYS = 35;
export const GAP_DAY = 15;
export const FPS = 30;
export const DURATION = 31;
export const WEAVE_FROM = 0.6;
export const WEAVE_TO = 26;
export const WIDTH = 100;
export const ROWS_PER_DAY = 4;

export type Lang = 'en' | 'fa';
export interface Part { from: number; to: number; en: string; fa: string }

export const PARTS: Part[] = [
  { from: 0, to: 4.6, en: 'Do a good thing again and again, until it becomes a habit.', fa: 'کار‌های خوب باید انقدر تکرار شن که یه عادت بشن.' },
  { from: 4.6, to: 7.4, en: 'Pick one small thing.', fa: 'یه کار کوچیک انتخاب کن.' },
  { from: 7.4, to: 10.6, en: 'Do it, weave a row. Every day.', fa: 'انجامش بده، یه رج بباف. هر روز.' },
  { from: 10.6, to: 15, en: 'Missed a day? The rug goes on. So does life.', fa: 'یه روز جا موند؟ قالی ادامه داره، زندگی هم همینطور.' },
  { from: 15, to: 19.5, en: 'Day by day, row by row.', fa: 'روز به روز، رج به رج.' },
  { from: 26.2, to: DURATION + 1, en: 'Your rug is woven.', fa: 'قالیت بافته شد.' },
];

const SEC_PER_DAY = (WEAVE_TO - WEAVE_FROM) / DAYS;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Days fully woven at time t, and how many knots across the next row the weaving has reached. */
export function rugAt(t: number): { day: number; col: number } {
  const d = clamp01((t - WEAVE_FROM) / (WEAVE_TO - WEAVE_FROM)) * DAYS;
  const day = Math.min(DAYS, Math.floor(d + 1e-9));
  return { day, col: day === DAYS ? 0 : Math.floor((d - day) * WIDTH) };
}

/** When a day's row is finished, in seconds. */
export const dayDoneAt = (day: number): number => WEAVE_FROM + day * SEC_PER_DAY;

export function partAt(t: number): number {
  return PARTS.findIndex((p) => t >= p.from && t < p.to);
}

export function captionAt(t: number, lang: Lang): string | null {
  const i = partAt(t);
  return i < 0 ? null : PARTS[i][lang];
}

/** 0..1: the Telegram reminder bubble, in the middle of part 3. */
export function reminderAt(t: number): number {
  const { from, to } = PARTS[2];
  return clamp01(Math.min((t - from - 0.2) / 0.4, (to - 0.2 - t) / 0.4));
}

/** 0..1: the cheering at the end, from the last caption on. */
export function cheerAt(t: number): number {
  return clamp01((t - PARTS[5].from) / 0.5);
}
