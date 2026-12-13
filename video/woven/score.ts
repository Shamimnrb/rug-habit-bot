// The intro video's timing: one rug of DAYS rows woven from WEAVE_FROM to WEAVE_TO seconds, seven captions,
// the cover on the first frame and the cheering at the end. Everything else (frames, sound) reads from here.

export const DAYS = 35;
export const GAP_DAY = 24;
export const FPS = 30;
export const DURATION = 31;
export const WEAVE_FROM = 0.6;
export const WEAVE_TO = 26;
export const WIDTH = 100;
export const ROWS_PER_DAY = 4;

export type Lang = 'en' | 'fa';
export interface Part { from: number; to: number; en: string; fa: string }

export const PARTS: Part[] = [
  { from: 2, to: 6.6, en: 'Do a good thing again and again, until it becomes a habit', fa: 'کار‌های خوب باید انقدر تکرار شن که یه عادت بشن' },
  { from: 6.6, to: 9.4, en: 'Pick one small thing', fa: 'یه کار کوچیک انتخاب کن' },
  { from: 9.4, to: 12.4, en: 'Do it, weave a row', fa: 'انجامش بده، یه رج بباف' },
  { from: 12.4, to: 15.6, en: 'Every day', fa: 'هر روز' },
  { from: 16.3, to: 20.7, en: 'Missed a day? The rug goes on. So does life', fa: 'یه روز جا موند؟ قالی ادامه داره، زندگی هم همینطور' },
  { from: 20.7, to: 25.2, en: 'Day by day, row by row', fa: 'روز به روز، رج به رج' },
  { from: 26.2, to: DURATION + 1, en: 'Your rug is woven', fa: 'قالیت بافته شد' },
];

/** The missed day takes longer than the others: the comb waits over the empty row while the music falls silent. */
export const GAP_SECONDS = 1.6;
const SEC_PER_DAY = (WEAVE_TO - WEAVE_FROM - GAP_SECONDS) / (DAYS - 1);
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** When a day's row is finished, in seconds. */
export const dayDoneAt = (day: number): number =>
  WEAVE_FROM + day * SEC_PER_DAY + (day >= GAP_DAY ? GAP_SECONDS - SEC_PER_DAY : 0);

/** The stretch of time spent on the missed day. */
export const gapWindow = (): { from: number; to: number } => ({ from: dayDoneAt(GAP_DAY - 1), to: dayDoneAt(GAP_DAY) });

/** Days fully woven at time t, and how many knots across the next row the weaving has reached. */
export function rugAt(t: number): { day: number; col: number } {
  if (t >= WEAVE_TO) return { day: DAYS, col: 0 };
  if (t <= WEAVE_FROM) return { day: 0, col: 0 };
  const gap = gapWindow();
  let d: number;
  if (t < gap.from) d = (t - WEAVE_FROM) / SEC_PER_DAY;
  else if (t < gap.to) d = GAP_DAY - 1 + (t - gap.from) / GAP_SECONDS;
  else d = GAP_DAY + (t - gap.to) / SEC_PER_DAY;
  const day = Math.min(DAYS, Math.floor(d + 1e-9));
  return { day, col: day === DAYS ? 0 : Math.floor(clamp01(d - day) * WIDTH) };
}

export function partAt(t: number): number {
  return PARTS.findIndex((p) => t >= p.from && t < p.to);
}

export function captionAt(t: number, lang: Lang): string | null {
  const i = partAt(t);
  return i < 0 ? null : PARTS[i][lang];
}

/** The first frame is a cover (Telegram and Instagram show it before the video plays): the finished rug and a line. */
export const COVER: Record<Lang, string> = { en: 'Weave your habits, row by row', fa: 'عادت‌هات رو رج به رج بباف' };
export const isCover = (t: number): boolean => t < 0.5 / FPS;

/** 0..1: the cheering at the end, from the last caption on. */
export function cheerAt(t: number): number {
  return clamp01((t - PARTS[PARTS.length - 1].from) / 0.5);
}
