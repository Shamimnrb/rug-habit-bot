// The shapes the Worker sends to the screens: shared so both sides agree on every field.
import type { RowStatus } from './rules';
import type { Colorway, Kind, Lang } from './types';

export interface HabitView {
  id: number; step: string; days: number; startDate: string; reminder: string; colorway: Colorway; kind: Kind;
  status: 'weaving' | 'finished'; today: number; rows: RowStatus[]; checkable: number[];
  woven: number; gaps: number; toGo: number; finishedAt: number | null;
  /** Which setting the rug is shown in (see SCENES). */
  scene: number;
}

export interface UserView {
  lang: Lang; tz: string; tzSet: boolean; lastCall: boolean;
  /** The weaver's invite code (for t.me/<bot>?start=inv_<code>) and how many friends joined through it. */
  invite?: string; invited?: number;
  /** True only for the owner, who can open the dashboard. */
  admin?: boolean;
}
