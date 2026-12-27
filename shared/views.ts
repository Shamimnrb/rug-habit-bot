// The shapes the Worker sends to the screens: shared so both sides agree on every field.
import type { RowStatus } from './rules';
import type { Colorway, Kind, Lang } from './types';

export interface HabitView {
  id: number; step: string; days: number; startDate: string; reminder: string; colorway: Colorway; kind: Kind;
  status: 'weaving' | 'finished' | 'abandoned'; today: number; rows: RowStatus[]; checkable: number[];
  woven: number; gaps: number; toGo: number; finishedAt: number | null;
  /** A cobwebbed rug that can still be dusted off: once, with days left, while 80% is still within reach. */
  dustable: boolean;
  /** While dustable: how many more weaving days can pass before it can't be (1 = only the next). */
  dustLeft?: number;
  /** Which setting the rug is shown in (see SCENES). */
  scene: number;
  /** Weekdays it's woven on now, as bits (Sunday 0 … Saturday 6); 127 = every day. */
  weekdays: number;
  /** 2 when it's woven every other day (counted from when that began), otherwise 1. */
  every: number;
  /** Today's row number, or 0 on a rest day; yesterday's row number, or 0. `today` counts rows whose day has come. */
  todayRow: number; yesterdayRow: number;
  /** The first row the weaver weaves themselves: 1, or later for someone who joined a group habit late (the rows before are kilim). */
  joinedRow: number;
  /** For a rug woven in a group habit: the invite code and everyone weaving it, the weaver first. */
  workshop?: { code: string; members: MemberView[]; wove: number };
}

/** One weaver in a group habit, as the others see them: first name and the rug's rows, nothing else. */
export interface MemberView { name: string; mine: boolean; days: number; rows: RowStatus[]; colorway: Colorway; wovenToday: boolean; finished: boolean }

/** What the join screen and the invitation show about a group habit before joining it. */
export interface JoinInfo {
  step: string; days: number; weekdays: number; every: number; startDate: string;
  /** The row the joiner would start at, in their own time zone. */
  joinRow: number;
  members: number; inviter: string; canJoin: boolean;
  closed?: 'nearly_done' | 'empty';
  /** The caller's own rug, when they already weave in this group. */
  mine?: number;
}

export interface UserView {
  lang: Lang; tz: string; tzSet: boolean; lastCall: boolean;
  /** The weaver's invite code (for t.me/<bot>?start=inv_<code>) and how many friends joined through it. */
  invite?: string; invited?: number;
  /** True only for the owner, who can open the dashboard. */
  admin?: boolean;
}
