import { env, createExecutionContext } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import { handleApi } from '../../worker/api';
import { adminDetails, toCsv } from '../../worker/admin';
import { telegramTestHooks } from '../../worker/telegram';
import { zonedTimeToUtc } from '../../shared/time';
import { signInitData, TOKEN } from './helpers';

const TZ = 'Asia/Tehran';
const at = (date: string, hour: number) => zonedTimeToUtc(TZ, date, hour * 60);
const NOW = at('2026-12-10', 12);

async function get(path: string, userId: number) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(NOW / 1000));
  return handleApi(new Request(`https://rug.example${path}`, { headers: { 'X-Telegram-Init-Data': auth } }), env as any, createExecutionContext(), NOW);
}

async function seed() {
  await env.DB.exec('DELETE FROM checkins; DELETE FROM habits; DELETE FROM workshops; DELETE FROM users; DELETE FROM events;');
  const user = (id: number, joined: number, lang = 'en', invitedBy: number | null = null) =>
    env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at, invited_by) VALUES (?, ?, ?, 1, ?, ?)').bind(id, lang, TZ, joined, invitedBy).run();
  // User 1 is the owner (ADMIN_ID in the test setup): their own weaving is left out of every number and file.
  await user(1, at('2026-11-30', 9));
  await user(4, at('2026-12-01', 9));
  await user(2, at('2026-12-09', 9), 'fa', 1);
  await user(3, at('2026-12-10', 8), 'en', 1);
  const habit = async (userId: number, status = 'weaving', deleted = 0, created = 0) => (await env.DB.prepare(
    `INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, status, finish_at, created_at, deleted)
     VALUES (?, 'Secret habit text', 30, '2026-12-01', 480, 'madder', 'reading', ?, 0, ?, ?) RETURNING id`).bind(userId, status, created, deleted).first<{ id: number }>())!.id;
  const owners = await habit(1, 'weaving', 0, at('2026-12-10', 6));
  const h1 = await habit(4, 'weaving', 0, at('2026-12-01', 10));
  await habit(4, 'finished', 0, at('2026-12-01', 11));
  await habit(4, 'weaving', 1, at('2026-12-10', 12)); // deleted: not counted as a rug, but it was started that day
  const h2 = await habit(2, 'weaving', 0, at('2026-12-09', 10));
  const row = (h: number, day: number, when: number) => env.DB.prepare('INSERT INTO checkins (habit_id, day, at) VALUES (?, ?, ?)').bind(h, day, when).run();
  await row(h1, 1, at('2026-12-01', 20));
  await row(h1, 9, at('2026-12-09', 20));
  await row(h1, 10, at('2026-12-10', 9));
  await row(h2, 2, at('2026-12-10', 10));
  await row(owners, 10, at('2026-12-10', 7));
  await env.DB.prepare('INSERT OR IGNORE INTO visits (user_id, date) VALUES (1, ?)').bind('2026-12-10').run();
}

describe('the owner dashboard', () => {
  beforeEach(seed);

  it('is only for the owner', async () => {
    expect((await get('/api/admin', 2)).status).toBe(403);
    expect((await (await get('/api/me', 2)).json<any>()).user.admin).toBe(false);
    expect((await (await get('/api/me', 1)).json<any>()).user.admin).toBe(true);
  });

  it('counts people, rugs and rows, with days in the owner\'s time zone', async () => {
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.totals).toEqual({ users: 3, newToday: 1, activeToday: 2, active7: 2, weaving: 2, finished: 1, cobwebbed: 0, rows: 4, rowsToday: 2, rows7: 3, invited: 2, blocked: 0 });
    expect(s.days).toHaveLength(14);
    // New rugs count every rug started that day, even one deleted later; the owner's own are left out.
    // firstRugs: how many of them were someone's very first rug. newUsersWithRug: of the people who joined that day, those who have started a rug.
    expect(s.days[13]).toEqual({ date: '2026-12-10', newUsers: 1, newUsersWithRug: 0, newRugs: 1, firstRugs: 0, rows: 2, active: 2 });
    expect(s.days[12]).toEqual({ date: '2026-12-09', newUsers: 1, newUsersWithRug: 1, newRugs: 1, firstRugs: 1, rows: 1, active: 1 });
    expect(s.days.find((d: any) => d.date === '2026-12-01')).toMatchObject({ newUsers: 1, newUsersWithRug: 1, newRugs: 2, firstRugs: 1 });
    expect(s.days[0].date).toBe('2026-11-27');
  });

  it('counts rugs by category and design, most chosen first (the owner and deleted rugs left out)', async () => {
    await env.DB.prepare(`INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, status, finish_at, created_at)
      VALUES (3, 'x', 7, '2026-12-10', 480, 'savar', 'movement', 'weaving', 0, 0)`).run();
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.categories).toEqual([{ category: 'reading', rugs: 3 }, { category: 'movement', rugs: 1 }]);
    expect(s.designs).toEqual([{ design: 'madder', rugs: 3 }, { design: 'savar', rugs: 1 }]);
    const { rugs } = await adminDetails(env as any, TZ, NOW);
    expect(rugs.find((r) => r.person === 3)).toMatchObject({ category: 'movement', design: 'savar' });
  });

  it('counts who brought in someone who joined, and who pressed Invite (the owner\'s own invites left out)', async () => {
    await env.DB.exec('DELETE FROM events;');
    // #1 (user 4) brings in user 5; #2 (user 2) presses Invite twice but nobody joins yet; the owner's 2 invites don't count.
    await env.DB.prepare('INSERT INTO users (id, lang, tz, tz_set, created_at, invited_by) VALUES (5, ?, ?, 1, ?, 4)').bind('en', TZ, at('2026-12-10', 9)).run();
    await env.DB.prepare("INSERT INTO events (user_id, kind, at) VALUES (2, 'invite', 0), (2, 'invite', 1), (1, 'invite', 2), (2, 'share', 3)").run();
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.signals).toMatchObject({ invitedSomeone: 1, pressedInvite: 1 });
  });

  it('counts people who blocked the bot apart, and leaves them out of the people count and the funnel', async () => {
    await env.DB.prepare('UPDATE users SET blocked = 1 WHERE id = 4').run();
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.totals).toMatchObject({ users: 2, blocked: 1 });
    expect(s.signals).toMatchObject({ startedRug: 1, noRug: 1, wove1: 1, rows3: 0, finishedRug: 0 });
  });

  it('gives the funnel: who wove a first row, who reached three rows on a rug, who finished one (the owner left out)', async () => {
    const s = await (await get('/api/admin', 1)).json<any>();
    // #1 (user 4) wove 3 rows on one rug and has a finished rug; #2 wove 1 row; #3 has no rug. The owner wove too, but doesn't count.
    expect(s.signals).toMatchObject({ startedRug: 2, wove1: 2, rows3: 1, finishedRug: 1 });
  });

  it('gives the signals that matter: who started a rug, who is weaving, who went quiet', async () => {
    await env.DB.exec('DELETE FROM visits;');
    await env.DB.prepare('INSERT INTO visits (user_id, date) VALUES (2, ?), (3, ?)').bind('2026-12-10', '2026-12-09').run();
    const s = await (await get('/api/admin', 1)).json<any>();
    // #1 and #2 made rugs, #3 hasn't; both rug makers wove in the last 3 days, so nobody has gone quiet.
    // Opened today: only #2. The owner opening the dashboard doesn't count.
    expect(s.signals).toMatchObject({ startedRug: 2, noRug: 1, wove3: 2, quiet: 0, openedToday: 1, invitedSomeone: 0, pressedInvite: 0 });
    expect(s.people).toBeUndefined(); // the details live in the data files, not on the dashboard
    // Four days later with no new rows, both people with a rug on the loom have gone quiet.
    const later = await call('GET', '/api/admin', 1, undefined, at('2026-12-14', 12));
    expect((await later.json<any>()).signals).toMatchObject({ wove3: 0, quiet: 2 });
  });
});

async function call(method: string, path: string, userId: number, body?: unknown, when = NOW) {
  const auth = await signInitData({ id: userId }, TOKEN, Math.floor(when / 1000));
  return handleApi(new Request(`https://rug.example${path}`, { method, headers: { 'X-Telegram-Init-Data': auth, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }), env as any, createExecutionContext(), when);
}

describe('what the app remembers about how it is used', () => {
  beforeEach(async () => { await seed(); await env.DB.exec('DELETE FROM visits; DELETE FROM events;'); });

  it('notes when someone last opened the app, and on how many different days', async () => {
    await call('GET', '/api/me', 2, undefined, at('2026-12-09', 21));
    await call('GET', '/api/me', 2, undefined, at('2026-12-10', 8));
    await call('GET', '/api/me', 2, undefined, at('2026-12-10', 11));
    const { people } = await adminDetails(env as any, TZ, NOW);
    expect(people.find((p) => p.person === 2)).toMatchObject({ last_seen: '2026-12-10 11:00', days_opened: 2 });
    expect(people.find((p) => p.person === 3)!.last_seen).toBe('');
  });

  it('notes how each row was woven: from the reminder, in the app, or in the chat', async () => {
    const h = (await (await call('POST', '/api/habits', 3, { step: 'x', days: 21, reminder: '08:00', colorway: 'madder', kind: 'movement' }, at('2026-12-10', 7))).json<any>());
    await call('POST', `/api/habits/${h.id}/checkins`, 3, { day: 1, source: 'reminder' }, at('2026-12-10', 8.5));
    const row = await env.DB.prepare('SELECT source FROM checkins WHERE habit_id = ?').bind(h.id).first<any>();
    expect(row.source).toBe('reminder');
    await call('DELETE', `/api/habits/${h.id}/checkins/1`, 3, undefined, at('2026-12-10', 8.6));
    await call('POST', `/api/habits/${h.id}/checkins`, 3, { day: 1, source: 'nonsense' }, at('2026-12-10', 8.7));
    expect((await env.DB.prepare('SELECT source FROM checkins WHERE habit_id = ?').bind(h.id).first<any>()).source).toBe('app');
  });

  it('counts invites tapped, and accepts no other kind of note', async () => {
    expect((await call('POST', '/api/events', 2, { kind: 'invite' })).status).toBe(204);
    expect((await call('POST', '/api/events', 2, { kind: 'anything' })).status).toBe(400);
    const { people } = await adminDetails(env as any, TZ, NOW);
    expect(people.find((p) => p.person === 2)).toMatchObject({ invite_taps: 1, shares: 0 });
  });
});

describe('the data files', () => {
  beforeEach(async () => { await seed(); await env.DB.exec('DELETE FROM visits; DELETE FROM events;'); });

  it('lists people by join number: who invited whom, also by number ("you" for the owner), never by name or ID', async () => {
    const { people } = await adminDetails(env as any, TZ, NOW);
    expect(people.map((p) => [p.person, p.joined, p.language, p.invited_by, p.rugs, p.rows_woven, p.last_woven])).toEqual([
      [1, '2026-12-01', 'en', '', 2, 3, '2026-12-10'],
      [2, '2026-12-09', 'fa', 'you', 1, 1, '2026-12-10'],
      [3, '2026-12-10', 'en', 'you', 0, 0, ''],
    ]);
  });

  it('says when a block was found and the last message that reached them before it', async () => {
    await env.DB.prepare("UPDATE users SET blocked = 1, blocked_at = ?, last_msg_kind = 'nudge', last_msg_at = ? WHERE id = 3").bind(at('2026-12-10', 20), at('2026-12-10', 12)).run();
    const { people } = await adminDetails(env as any, TZ, NOW);
    expect(people.find((p) => p.person === 3)).toMatchObject({ blocked: 'yes', blocked_found: '2026-12-10 20:00', last_message: 'nudge', last_message_at: '2026-12-10 12:00' });
    expect(people.find((p) => p.person === 2)).toMatchObject({ blocked: '', blocked_found: '', last_message: '', last_message_at: '' });
  });

  it("lists each rug's category, settings and row-by-row pattern, never its text", async () => {
    const { rugs } = await adminDetails(env as any, TZ, NOW);
    expect(rugs).toHaveLength(4); // the deleted rug too, marked as deleted
    const rug = rugs.find((r) => r.person === 1 && r.status === 'weaving')!;
    expect(rug).toMatchObject({ rug: 1, category: 'reading', rows: 30, weekdays: 'every day', reminder: '08:00', started: '2026-12-01', woven: 3, missed: 7, streak: 2, best_streak: 2 });
    // Rows 1, 9 and 10 woven; 2–8 missed; today is row 10. W woven, x missed, o today, . to come.
    expect(rug.pattern.slice(0, 11)).toBe('WxxxxxxxWW.');
    // Reminder at 08:00; woven at 20:00, 20:00 and 09:00: the middle is 12 hours after.
    expect(rug.minutes_after_reminder).toBe(720);
    expect(rugs.map((r) => r.status).sort()).toEqual(['deleted', 'finished', 'weaving', 'weaving']);
  });

  it('lists every woven row: when, how long after the reminder, and from where', async () => {
    const { rows } = await adminDetails(env as any, TZ, NOW);
    expect(rows).toHaveLength(4);
    expect(rows.some((r) => r.woven_at === '07:00')).toBe(false); // the owner's own row is not here
    expect(rows[0]).toEqual({ rug: 1, person: 1, row: 1, row_date: '2026-12-01', woven_on: '2026-12-01', woven_at: '20:00', minutes_after_reminder: 720, from: 'unknown' });
  });

  it('writes spreadsheet files that keep commas and quotes inside their cells', () => {
    expect(toCsv([{ a: 'one, two', b: 'say "hi"', c: 3 }, { a: '', b: 'x', c: 0 }])).toBe('a,b,c\r\n"one, two","say ""hi""",3\r\n,x,0\r\n');
  });

  it("sends the three files to the owner's chat, and to nobody else", async () => {
    const sent: { method: string; payload: any }[] = [];
    telegramTestHooks.transformers = [async (_prev, method, payload) => { sent.push({ method, payload }); return { ok: true, result: { message_id: 1 } } as any; }];
    try {
      expect((await call('POST', '/api/admin/export', 2)).status).toBe(403);
      expect(sent).toHaveLength(0);
      expect((await call('POST', '/api/admin/export', 1)).status).toBe(204);
      expect(sent.map((c) => [c.method, c.payload.chat_id, (c.payload.document as any).filename])).toEqual([
        ['sendDocument', 1, 'raj-people-2026-12-10.csv'], ['sendDocument', 1, 'raj-rugs-2026-12-10.csv'], ['sendDocument', 1, 'raj-rows-2026-12-10.csv'],
      ]);
      for (const c of sent) {
        const text = await new Response((c.payload.document as any).fileData).text();
        expect(text).not.toContain('Secret habit text');
      }
    } finally { telegramTestHooks.transformers = []; }
  });

  it('group stats count groups of two or more and the largest', async () => {
    const ws = async (id: number) => env.DB.prepare("INSERT INTO workshops (id, code, created_by, created_at) VALUES (?, ?, 4, 0)").bind(id, `code000${id}`).run();
    await ws(1); await ws(2);
    const rug = (userId: number, w: number, deleted = 0) => env.DB.prepare(
      `INSERT INTO habits (user_id, step, days, start_date, reminder_min, colorway, kind, finish_at, created_at, deleted, workshop_id)
       VALUES (?, 's', 21, '2026-12-01', 480, 'madder', 'reading', 0, 0, ?, ?)`).bind(userId, deleted, w).run();
    await rug(4, 1); await rug(2, 1); await rug(3, 1);
    await rug(1, 2); await rug(4, 2); await rug(2, 2, 1); // the owner and a deleted rug leave one live weaver: not a group
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.groups).toEqual({ groups: 1, people: 3, largest: 3 });
  });

  it('the rugs file has a group column', async () => {
    await env.DB.prepare("INSERT INTO workshops (id, code, created_by, created_at) VALUES (9, 'code0009', 4, 0)").run();
    await env.DB.prepare('UPDATE habits SET workshop_id = 9 WHERE user_id = 2').run();
    const { rugs } = await adminDetails(env as any, TZ, NOW);
    expect(rugs.find((r) => r.person === 2)!.group).toBe(9);
    expect(rugs.find((r) => r.person === 1)!.group).toBe('');
  });

  it('counts cobwebbed rugs apart from those on the loom and finished', async () => {
    await env.DB.prepare("UPDATE habits SET status = 'abandoned' WHERE user_id = 2").run();
    const s = await (await get('/api/admin', 1)).json<any>();
    expect(s.totals).toMatchObject({ weaving: 1, finished: 1, cobwebbed: 1 });
  });
});
