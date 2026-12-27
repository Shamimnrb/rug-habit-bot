// Cobwebs: a rug its weaver left. The rules live in shared/rules.ts; this decides and records, without messages
// (the clock module sends those), so both the API and the clock can use it.
import { secured80, shouldCobweb } from '../shared/rules';
import * as db from './db';
import { toHabitView } from './views';

/** Rows of a rug as they stand now, as if it were still on the loom (a cobwebbed rug's open rows included). */
export async function liveRows(d: D1Database, row: db.HabitRow, tz: string, now: number) {
  const checkins = (await db.getCheckins(d, [row.id])).get(row.id)!;
  return toHabitView({ ...row, status: 'weaving' }, checkins, tz, now).rows;
}

/** A rug on the loom with days left, left by its weaver: give it cobwebs. True when it just gathered them. */
export async function cobwebIfLeft(d: D1Database, row: db.HabitRow, tz: string, now: number): Promise<boolean> {
  if (row.status !== 'weaving' || row.deleted) return false;
  const rows = await liveRows(d, row, tz, now);
  if (!rows.some((r) => r === 'open' || r === 'future')) return false; // days over: that's for finishing to decide
  return shouldCobweb(rows, row.dusted_row ?? 1) && db.abandonHabit(d, row.id, now);
}

/** Its days are over: a real rug with 80% woven, or cobwebs. */
export const verdict = (rows: Parameters<typeof secured80>[0]): 'finished' | 'abandoned' => (secured80(rows) ? 'finished' : 'abandoned');
