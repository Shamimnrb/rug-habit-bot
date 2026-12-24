# Group Habits (Workshops) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A few people weave the same habit side by side, each on their own rug; late joiners start at the group's row with the earlier rows woven as kilim.

**Architecture:** A `workshops` row ties several `habits` rows together; each member's habit copies the shared fields and records `joined_on`. A new row status `kilim` (rows dated before `joined_on`) flows through the shared rules, every renderer and the views. The bot learns a `/start ws_<code>` payload; the app gets a join screen, a group wizard mode, a workshop strip on the loom and a Share/Leave section in settings.

**Tech Stack:** Cloudflare Worker + D1 (grammY), vanilla-TS mini app bundled by `npm run build:web`, vitest (worker / web jsdom / shared projects).

**Spec:** `docs/superpowers/specs/2026-12-24-group-habits-design.md`

## Global Constraints

- The solo path does not change: no new question in the new-rug wizard; the only additions are a secondary button on "My rugs" and a Share section in a rug's settings.
- Never show who is behind: the strip leads with "Today N of M wove"; no ranking, no list of who didn't.
- One member's gap, deletion or leaving never changes another member's rug.
- No new recurring message types. New one-off messages: the invitation (on `/start ws_…`) and the "joined" line. The daily reminder only gains a line.
- Every text in English and Persian (`shared/i18n.ts`, both `en` and `fa`; `fa` is typed `Record<keyof typeof en, string>`, so a missing key fails typecheck).
- Privacy: members see each other's first name, the shared habit text and the group rug's rows only. The dashboard and data files never show names, Telegram ids or habit text.
- No cap on group size. Joining closes when fewer than 3 rows are left to weave (counting today).
- Shared fields (step, days, weekdays/schedule, start date, kind) lock once a second live member exists; reminder, design (colorway) and scene stay per person.
- Invite code: 8 chars from the existing `CODE_CHARS` in `worker/db.ts`; payload `ws_<code>`.
- Commit trailer on every commit:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_0165UM4Wa5hEFAyvJXLSqZnX
  ```
- Checks before each commit: `npm run -s typecheck` and the task's vitest command; before the last task, `npm test`.

## Review Focus

1. **Members in different time zones.** A joiner whose local date is still before the group's `start_date` (e.g. Los Angeles vs Tehran) gets no kilim and row 1 opens on their own day; a joiner a day ahead gets one more kilim row. Pinned in Task 4 (`join across time zones`).
2. **Joining on a rest day** of a weekday schedule: kilim covers rows dated before today only; the next weaving day is the joiner's first row. Pinned in Task 1 (`kilim on a rest day`).
3. **Opening a link you are already in** (starter or member, again): no second rug; the bot answers with an Open-my-rug button and the join API returns 409 `already_member` with the habit id. Pinned in Tasks 4 and 5.
4. **A workshop with no live member left** (everyone deleted their rug): the link answers "closed" instead of letting someone join a dead group. Pinned in Task 4 (`closed when nobody is left`).
5. **Lock after the second join:** renaming or changing weekdays answers 409 `shared_locked` for every member, while the reminder time still saves. Pinned in Task 4 (`shared fields lock`).

---

### Task 1: Kilim in the rug's rules

**Files:**
- Modify: `shared/rules.ts`
- Test: `test/shared/rules.test.ts`

**Interfaces:**
- Produces: `RowStatus = 'done' | 'gap' | 'open' | 'future' | 'kilim'`; `HabitCore.joinedOn?: LocalDate`; `rowStatuses`, `checkableDays`, `summary`, `isHalfwayRow` respect kilim; `ownRows(rows: readonly string[]): number` (rows minus kilim); `firstOwnRow(rows: readonly string[]): number` (1-based index of the first non-kilim row; 1 when none).

- [ ] **Step 1: Write the failing tests** in `test/shared/rules.test.ts`, `describe('kilim')`:
  - `rows dated before joinedOn are kilim`: 21-day daily rug starting `2026-12-01`, `joinedOn: '2026-12-08'`, at 10:00 Tehran on `2026-12-08` → `rows.slice(0,7)` all `'kilim'`, `rows[7] === 'open'`.
  - `kilim is never checkable`: same rug at 09:00 on `2026-12-08` (inside noon grace) → `checkableDays` is `[8]` (not `[7, 8]`).
  - `summary skips kilim`: rows `['kilim','kilim','done','gap','open']` → `{ woven: 1, gaps: 1, toGo: 1 }`.
  - `halfway counts own rows`: days 21, first 7 kilim → `isHalfwayRow` true for row 14 when it is the first done row ≥ 14 (half = 7 + ceil(14/2) = 14), false for row 11.
  - `kilim on a rest day`: Mon/Wed/Fri rug (mask `0b0101010`) started `2026-12-07` (Mon), `joinedOn '2026-12-10'` (Thu) → rows 1–2 (Mon, Wed) kilim, row 3 (Fri 12-11) `'future'` at 10:00 on the 10th.
  - `no joinedOn means no kilim`: existing solo rug → no `'kilim'` in rows.
  - `ownRows / firstOwnRow`: `['kilim','kilim','done']` → 1 and 3.

- [ ] **Step 2: Run** `npx vitest run test/shared/rules.test.ts` — Expected: FAIL (`'kilim'` not produced).

- [ ] **Step 3: Implement in `shared/rules.ts`.** In `rowStatuses`, a row whose date `< h.joinedOn` is `'kilim'` (checked first, before `done`). `checkableDays` drops rows whose date `< joinedOn`. `summary` ignores `'kilim'`. `isHalfwayRow`: `half = (k) + Math.ceil((h.days - k) / 2)` where `k` = count of leading `'kilim'` in `h.rows`, and its loop starts at `half`. Add `ownRows`, `firstOwnRow`.

- [ ] **Step 4: Run** `npx vitest run test/shared/rules.test.ts` — Expected: PASS. Then `npm run -s typecheck` — fix any exhaustive `RowStatus` switches it flags.

- [ ] **Step 5: Commit** `Rules: kilim rows for weavers who join a rug late`.

### Task 2: Drawing kilim

**Files:**
- Modify: `shared/pixels.ts` (`drawRug`, `drawLoomPicture`), `web/src/poster.ts` (`drawKnotRug`, `drawFineRug`), `worker/views.ts` (finished rugs keep kilim)
- Test: `test/shared/pixels.test.ts`, `test/web/knots.test.ts`

**Interfaces:**
- Consumes: `RowStatus` with `'kilim'` (Task 1).
- Produces: exported `KILIM = '#efe3c6'` from `shared/pixels.ts`. Kilim look in every renderer: every pixel/knot of a kilim row filled flat with `KILIM` (no knot shading, no seam), plus two 1-pixel stripes across the band in the rug's ink colour (the same `ink` `drawRug` uses for gap edges) on the band's 2nd and 4th pixel lines counted down from its top edge; bands shorter than 5 pixel lines get one stripe on the 2nd line.

- [ ] **Step 1: Write failing tests.**
  - `test/shared/pixels.test.ts` › `drawRug paints kilim rows ivory`: 21 rows, first 7 `'kilim'`, rest `'future'` → `getColor` at the middle of row 1 is `KILIM`; a pixel in row 8 is not `KILIM`.
  - same file › `drawLoomPicture shows kilim`: same rows → some pixel of the rug area equals `KILIM`'s palette entry (use `getColor`).
  - `test/web/knots.test.ts` › `drawKnotRug fills kilim rows` and `drawFineRug fills kilim rows`: with the jsdom canvas stub the file already uses, assert `fillStyle` was set to `KILIM` at least once for a rug with kilim rows and never for one without.
  - `test/worker/api.test.ts` › `a finished rug keeps its kilim`: a finished view built by `toHabitView` from rows with `joined_on` still has `'kilim'` (not `'gap'`) in its first rows.

- [ ] **Step 2: Run** `npx vitest run test/shared/pixels.test.ts test/web/knots.test.ts` — Expected: FAIL.

- [ ] **Step 3: Implement.** Add a `'kilim'` branch to the four renderers as specified above. In `worker/views.ts` `toHabitView`, the finished mapping becomes `r === 'done' || r === 'kilim' ? r : 'gap'`, and `HabitCore` gets `joinedOn: row.joined_on ?? undefined` (the column arrives in Task 3; until then read it as `(row as any).joined_on`—Task 3 removes the cast).

- [ ] **Step 4: Run** the two files plus `npx vitest run test/worker/api.test.ts` — Expected: PASS. Build `npm run build:web` and look at one screenshot of a kilim rug on the loom with the existing Playwright scratch script (`/tmp/claude-0/s/110257311489/loom.cjs`, mock a habit whose rows start with 7 `'kilim'`); it must read as a plain ivory band with two thin stripes, not as a gap.

- [ ] **Step 5: Commit** `Draw kilim: a plain flat-woven band before a late joiner's first row`.

### Task 3: Workshops in the database and views

**Files:**
- Create: `migrations/0011_workshops.sql`
- Modify: `worker/db.ts`, `worker/views.ts`, `shared/views.ts`
- Test: `test/worker/db.test.ts`

**Interfaces:**
- Produces (SQL): `CREATE TABLE workshops (id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL UNIQUE, created_by INTEGER NOT NULL REFERENCES users(id), created_at INTEGER NOT NULL)`; `ALTER TABLE habits ADD COLUMN workshop_id INTEGER`; `ALTER TABLE habits ADD COLUMN joined_on TEXT`; `ALTER TABLE users ADD COLUMN first_name TEXT`; `CREATE INDEX habits_workshop ON habits(workshop_id) WHERE deleted = 0`.
- Produces (db.ts): `HabitRow.workshop_id: number | null; joined_on: string | null`; `User.first_name?: string | null`;
  `createWorkshop(db, createdBy: number, habitId: number, now: number): Promise<{ id: number; code: string }>` (sets the habit's `workshop_id`);
  `workshopByCode(db, code: string): Promise<{ id: number; code: string; created_by: number } | null>`;
  `workshopOf(db, workshopId: number): Promise<{ id: number; code: string } | null>`;
  `workshopMembers(db, workshopId: number): Promise<(HabitRow & { tz: string; first_name: string | null; blocked: number; lang: Lang })[]>` (live habits only, joined with users, ordered by habit id);
  `leaveWorkshop(db, habitId: number): Promise<void>` (sets `workshop_id = NULL`, keeps `joined_on`);
  `setFirstName(db, userId: number, name: string): Promise<void>` (trimmed, at most 32 chars);
  `NewHabit` gains optional `workshop_id`, `joined_on`, `scene`; `HabitPatch` unchanged.
- Produces (shared/views.ts): `MemberView { name: string; mine: boolean; days: number; rows: RowStatus[]; colorway: Colorway; wovenToday: boolean }`; `HabitView.joinedRow: number` (first own row; 1 for anyone not joined late) and `HabitView.workshop?: { code: string; members: MemberView[]; wove: number }` (`wove` = members with `wovenToday`).
- Produces (worker/views.ts): `toHabitView(row, checkins, tz, now)` fills `joinedRow`; a new `withWorkshop(env, view: HabitView, row: HabitRow, userId: number, now: number): Promise<HabitView>` in `worker/api.ts` (Task 4) fills `workshop` — this task only adds the types.

- [ ] **Step 1: Write failing tests** in `test/worker/db.test.ts` › `describe('workshops')`: `createWorkshop` returns an 8-char code and links the habit; `workshopByCode` finds it; `workshopMembers` lists two members' live habits with their `tz` and `first_name`, and drops a soft-deleted one; `leaveWorkshop` clears `workshop_id` but keeps `joined_on`; `setFirstName` stores `'Sara'` and cuts a 40-char name to 32.
- [ ] **Step 2: Run** `npx vitest run test/worker/db.test.ts` — Expected: FAIL (no table / functions).
- [ ] **Step 3: Implement** the migration (the worker test setup applies `migrations/` automatically — confirm in `test/worker/setup.ts`) and the db functions; reuse the code generator from `inviteCode` by extracting `newCode(): string`.
- [ ] **Step 4: Run** the db tests and `npm run -s typecheck` — Expected: PASS. Remove Task 2's `as any` cast.
- [ ] **Step 5: Commit** `Workshops table, members and first names`.

### Task 4: Workshop API

**Files:**
- Modify: `worker/api.ts`
- Create: `test/worker/workshop.test.ts`

**Interfaces:**
- Consumes: Task 3 db functions; `rowDates`, `firstOwnRow` (Task 1).
- Produces (HTTP, all under the existing auth):
  - `POST /api/habits/:id/workshop` → `201 { code }`; 409 `finished` for a finished rug; 409 `already_shared` if it already has a workshop. Also stores the caller's first name (see below).
  - `GET /api/workshops/:code` → `200 JoinInfo` where `JoinInfo = { step: string; days: number; weekdays: number; every: number; startDate: string; joinRow: number; members: number; inviter: string; canJoin: boolean; closed?: 'nearly_done' | 'empty'; mine?: number }` (`mine` = caller's habit id when already a member; `joinRow` computed in the caller's tz). Export `JoinInfo` from `shared/views.ts`. 404 `not_found` for an unknown code.
  - `POST /api/workshops/:code/join` body `{ reminder: 'HH:MM', colorway }` → `201 HabitView`; 409 `already_member` `{ error, habit }`; 409 `closed`.
  - `POST /api/habits/:id/leave` → `200 HabitView` (solo now).
  - `PATCH /api/habits/:id`: `step` or `weekdays`/`every` on a habit whose workshop has ≥ 2 live members → 409 `shared_locked`. `reminder` still allowed.
  - `GET /api/me` and every endpoint that returns a `HabitView` for a group rug include `workshop` via `withWorkshop`.
  - First name: `validateInitData` (in `worker/auth.ts`) also returns `firstName?: string` from the init data's `user.first_name`; `handleApi` calls `db.setFirstName` when it differs from the stored one.
- Rules the joiner's habit follows: `step, days, start_date, schedule, kind` copied from the workshop's earliest live habit; `joined_on` = caller's `localDate(tz, now)` when that is after the start date, else `null`; `next_reminder_at` and `finish_at` computed as in `POST /api/habits`; `workshop_id` set. Closed (`'nearly_done'`) when the earliest live habit's view, in the caller's tz, has fewer than 3 rows that are `'open'` or `'future'`; closed (`'empty'`) when no live member exists.
- Joined lines: after a join, `ctx.waitUntil` a call to `notifyJoined(env, workshopId, joinerHabitId, now)` (implemented in Task 5; this task calls through a hook object `workshopHooks.onJoined` like `checkinHooks`, default empty).

- [ ] **Step 1: Write failing tests** in `test/worker/workshop.test.ts` (copy `call`/auth setup from `test/worker/api.test.ts`; two signed users):
  - `share a rug and read the invitation` — user 1 creates a 21-day rug on 12-01, shares it on 12-08 → code; user 2 `GET`s it → `{ step, days: 21, joinRow: 8, members: 1, canJoin: true, inviter: 'Sara' }` (user 1's init data has `first_name: 'Sara'`).
  - `join starts at the group's row` — user 2 joins with `{ reminder: '21:00', colorway: 'madder' }` → habit with `rows.slice(0,7)` all `'kilim'`, `rows[7] === 'open'`, same `step`, `startDate`; user 1's `/api/me` habit now has `workshop.members.length === 2`, `wove === 0`, second member `{ name: 'Ali', mine: false }`.
  - `wove counts today's woven rows` — user 2 weaves row 8 → user 1 sees `wove === 1`.
  - `already a member` — user 2 joins again → 409 `already_member` with the habit id; `GET` returns `mine`.
  - `join across time zones` — user 2 has tz `America/Los_Angeles`; at 01:00 Tehran on 12-08 (still 12-07 in LA) joins → kilim rows 1–6, row 7 open for them.
  - `closed near the end` — on 12-20 of a 21-row rug (2 rows left) → `canJoin: false, closed: 'nearly_done'`; join → 409 `closed`.
  - `closed when nobody is left` — user 1 deletes the only rug → `canJoin: false, closed: 'empty'`.
  - `shared fields lock` — after the join, user 1 `PATCH { step: 'x' }` → 409 `shared_locked`; `PATCH { reminder: '07:00' }` → 200.
  - `leave keeps the rug` — user 2 leaves → their habit has no `workshop`, still has kilim rows; user 1 sees one member.
  - `cannot share twice or share a finished rug` → 409 `already_shared` / `finished`.
- [ ] **Step 2: Run** `npx vitest run test/worker/workshop.test.ts` — Expected: FAIL (404s).
- [ ] **Step 3: Implement** the routes and `withWorkshop` in `worker/api.ts` (members' `MemberView` built with each member's own `tz`; `name` = `first_name ?? '🧶'`; the caller's own member first). Keep `parts[0] === 'workshops'` routing beside `habits`.
- [ ] **Step 4: Run** the new file, then `npx vitest run test/worker` — Expected: PASS (existing tests still green).
- [ ] **Step 5: Commit** `API: share a rug as a group habit, join it, leave it`.

### Task 5: Bot and messages

**Files:**
- Modify: `worker/bot.ts`, `worker/cron.ts`, `worker/db.ts` (`MessageKind` gains `'joined'`), `shared/i18n.ts`
- Create: `test/worker/workshop-bot.test.ts`

**Interfaces:**
- Consumes: `workshopByCode`, `workshopMembers`, `setInvitedBy`, `setFirstName`; `workshopHooks.onJoined` (Task 4); the join-info computation from Task 4, exported as `joinInfo(env, code: string, user: db.User, now: number): Promise<JoinInfo | null>`.
- Produces: `/start ws_<code>`; `notifyJoined(env, workshopId, joinerHabitId, now)` registered on `workshopHooks.onJoined`; reminder and finished lines.
- i18n keys (exact copy):

  | key | en | fa |
  |---|---|---|
  | `ws_invite` | `{name} invited you to weave together: «{step}», {days} rows. You'd start at row {row}.` | `{name} دعوتت کرده با هم ببافید: «{step}»، {days} رج. از رج {row} شروع می‌کنی.` |
  | `ws_join_button` | `Join` | `بپیوند` |
  | `ws_already` | `You're already weaving «{step}» with this group.` | `تو همین الان «{step}» رو با این گروه می‌بافی.` |
  | `ws_closed` | `This group habit is nearly finished, so it can't take new weavers. Start a rug of your own?` | `این عادت گروهی دیگه نزدیک تمومه و کسی نمی‌تونه بهش بپیونده. یه قالی برای خودت شروع کنی؟` |
  | `ws_joined` | `{name} joined «{step}» 🧶` | `{name} به «{step}» پیوست 🧶` |
  | `ws_group_wove` | `{n} of your group already wove today.` | `امروز {n} نفر از گروهت بافتن.` |
  | `ws_group_wove_step` | `«{step}»: {n} of your group already wove today.` | `«{step}»: امروز {n} نفر از گروهت بافتن.` |
  | `ws_group_finished` | `{n} of {m} rugs in your group are finished.` | `{n} از {m} قالی گروهت تموم شده.` |
  | `finished_own` | `{woven} of {own} rows woven. Here's your rug.` | `{woven} رج از {own} رو بافتی. اینم قالیت.` |

- Behaviour:
  - `/start ws_<code>` for anyone: store first name (`ctx.from.first_name`); an unknown code falls through to the normal welcome. A newcomer also gets `setInvitedBy(…, workshop.created_by)`, and their message is the intro film (`sendIntro`) with `ws_invite` as caption instead of `welcome` (give `sendIntro` an optional `caption` parameter). An existing user gets `ws_invite` as a plain message. The button is `ws_join_button` → `appLink(env, 'join/<code>')`. Already a member → `ws_already` with `open_rug` → `rug/<id>`. Closed → `ws_closed` with `new_rug_in_app`'s button to `new`. The existing `inv_` path is unchanged.
  - `/start` (any payload) also calls `setFirstName`.
  - `notifyJoined`: every other live member who is not `blocked` gets `ws_joined` (joiner's first name, step) by `sendMessage`, through cron's `forUser` (export it) with kind `'joined'`.
  - Reminders (`sendReminders`): for each group rug in `items` with `n` = other members who wove their today's row and `n ≥ 1`, append `ws_group_wove` (one step) or one `ws_group_wove_step` line per such rug (several steps), after a blank line.
  - Finished (`announceFinished`): text is `finished_own` with `own = ownRows(view.rows)` when `view.joinedRow > 1`, else the current `finished`; for a group rug add `\n` + `ws_group_finished` (`n` finished live members incl. this one, `m` live members).
- [ ] **Step 1: Write failing tests** in `test/worker/workshop-bot.test.ts` (copy the update/transformer harness from `test/worker/bot.test.ts`; capture `sendMessage`/`sendVideo` payloads):
  - `a newcomer gets the invitation on the intro film` — caption equals `t('en','ws_invite',{name:'Sara',step,days:21,row:8})`, button URL ends `#/join/<code>`, and `invited_by` is user 1.
  - `an existing weaver gets the invitation as a message`.
  - `a member opening the link again gets Open my rug`.
  - `a closed group says so`.
  - `others hear when someone joins, the joiner does not` — after user 3 joins (via API), user 1 and user 2 each get `ws_joined` once; user 3 none; a blocked member none.
  - `the reminder tells how many of the group wove` — user 2 wove today; user 1's reminder text ends with `ws_group_wove` `{n: 1}`.
  - `a late joiner's finished line counts own rows` — joined at row 8 of 21, wove 10 → `finished_own` `{woven:10, own:14}` plus `ws_group_finished`.
- [ ] **Step 2: Run** `npx vitest run test/worker/workshop-bot.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as above. `test/shared/i18n.test.ts` must still pass (it checks placeholders match between languages).
- [ ] **Step 4: Run** `npx vitest run test/worker test/shared` — Expected: PASS.
- [ ] **Step 5: Commit** `Bot: invitations, joined lines, the group line in reminders and on finishing`.

### Task 6: Starting and joining in the app

**Files:**
- Create: `web/src/choices.ts`, `web/src/screens/join.ts`
- Modify: `web/src/router.ts`, `web/src/screens.ts`, `web/src/screens/newRug.ts`, `web/src/screens/rugs.ts`, `web/src/main.ts` (no Back hide change; `join` shows Back), `shared/i18n.ts`, `web/styles.css`
- Test: `test/web/screens.test.ts`, `test/web/main.test.ts` (router)

**Interfaces:**
- Consumes: Task 4 endpoints and `JoinInfo`.
- Produces: routes `{ screen: 'new'; group?: true }` for `#/new/group` and `{ screen: 'join'; code: string }` for `#/join/<code>` (code `[a-z0-9]{8}`); `reminderChoices(current: string, onPick: (hhmm: string) => void): HTMLElement` and `designChoices(current: Colorway, onPick: (c: Colorway) => void): HTMLElement[]` in `web/src/choices.ts`, moved out of `newRug.ts` unchanged in look and behaviour.
- i18n keys:

  | key | en | fa |
  |---|---|---|
  | `start_group` | `🧶 Start a group habit` | `🧶 یه عادت گروهی شروع کن` |
  | `start_group_weaving` | `Start and get the invite link` | `شروع کن و لینک دعوت رو بگیر` |
  | `join_title` | `Weave together` | `با هم ببافیم` |
  | `join_from` | `{name} invited you · you start at row {row}` | `{name} دعوتت کرده · از رج {row} شروع می‌کنی` |
  | `join_kilim_note` | `Rows before you joined are woven as kilim, a plain band like the ends of a real rug. They don't count as gaps.` | `رج‌های قبل از اومدنت گلیم بافته می‌شن، یه نوار ساده مثل دو سر یه قالی واقعی. جای خالی حساب نمی‌شن.` |
  | `join_button` | `Join and weave` | `بپیوند و ببافیم` |
  | `join_closed` | `This group habit is nearly finished and can't take new weavers.` | `این عادت گروهی نزدیک تمومه و کسی نمی‌تونه بهش بپیونده.` |

- Behaviour:
  - My rugs: under the red "+ New rug", a `btn secondary` link `href="#/new/group"` with `start_group`, shown only when the weaver has at least one rug (a first-time weaver sees exactly today's screen).
  - Wizard in group mode: identical steps; last button `start_group_weaving`; after `POST /api/habits` it calls `POST /api/habits/:id/workshop`, updates the habit in `state.habits` from `GET /api/me` (via `refresh()`), and goes to `rug/<id>`.
  - Join screen: `GET /api/workshops/:code`. `mine` → `go('rug/<mine>')`. `canJoin: false` → `join_closed` and a `new_rug` button. Otherwise: heading `join_title`, the step (read-only, `dir=auto`), `join_from`, a preview `rugThumb` whose rows are `'kilim'` for rows `< joinRow` and `'future'` after, `join_kilim_note`, `reminderChoices`, `designChoices` (preview recolours on pick), and `join_button` → `POST …/join` → push to `state.habits`, `go('rug/<id>')`. A 409 `already_member` goes to that rug.
- [ ] **Step 1: Write failing tests**: router — `#/join/ab12cd34` and `#/join/ab12cd34?tgWebAppData=x` parse to the join route, `#/new/group` to group mode; screens — `my rugs shows Start a group habit only when there is a rug`; `the group wizard ends with the invite button text and shares the new rug` (mock fetch; assert the second call is `POST /api/habits/<id>/workshop`); `the join screen shows kilim rows and joins` (mock `GET` → `JoinInfo` with `joinRow: 8`; the preview's rows prop has 7 kilim; clicking `join_button` posts `{ reminder, colorway }`); `a closed group shows the closed note`; `already in the group goes to the rug`.
- [ ] **Step 2: Run** `npx vitest run test/web` — Expected: FAIL.
- [ ] **Step 3: Implement.** Extract `choices.ts` first and re-run the existing wizard tests (must stay green) before adding group mode.
- [ ] **Step 4: Run** `npx vitest run test/web` and `npm run -s typecheck` — Expected: PASS. `npm run build:web`, screenshot the join screen at 390×844 (mock `/api/workshops/*`) and check nothing overlaps and the kilim band is visible.
- [ ] **Step 5: Commit** `App: start a group habit and join one from an invite`.

### Task 7: The workshop on the loom, Share and Leave

**Files:**
- Create: `web/src/screens/workshopStrip.ts`
- Modify: `web/src/screens/loom.ts`, `web/src/screens/editRug.ts`, `web/src/screens/gallery.ts`, `shared/i18n.ts`, `web/styles.css`
- Test: `test/web/loom.test.ts`, `test/web/screens.test.ts`

**Interfaces:**
- Consumes: `HabitView.workshop`, `HabitView.joinedRow` (Task 3/4); `POST /api/habits/:id/workshop`, `POST /api/habits/:id/leave`.
- Produces: `workshopStrip(habit: HabitView): HTMLElement | null`; `inviteCard(habit: HabitView): HTMLElement | null`; `shareInvite(code: string): void` (opens Telegram's share sheet with `https://t.me/${BOT_USERNAME}?start=ws_${code}` and `ws_share_text` — same mechanics as `invite()` in `rugs.ts`, and posts the `invite` event).
- i18n keys:

  | key | en | fa |
  |---|---|---|
  | `ws_today` | `Today {n} of {m} wove` | `امروز {n} از {m} نفر بافتن` |
  | `ws_invite_card` | `Invite people to weave this with you` | `آدم‌ها رو دعوت کن که اینو با تو ببافن` |
  | `ws_send_invite` | `Send the invite` | `دعوت رو بفرست` |
  | `ws_invite_more` | `Invite` | `دعوت` |
  | `ws_share_text` | `Let's weave «{step}» together, one row a day 🧶` | `بیا «{step}» رو با هم ببافیم، روزی یه رج 🧶` |
  | `share_title` | `Share` | `اشتراک` |
  | `share_invite` | `Invite to this habit` | `دعوت به این عادت` |
  | `ws_leave` | `Leave the group` | `ترک گروه` |
  | `ws_leave_confirm` | `Leave the group? Your rug stays with you.` | `از گروه بری؟ قالیت پیش خودت می‌مونه.` |
  | `joined_at_row` | `joined at row {row}` | `از رج {row} پیوست` |

- Behaviour:
  - Strip (weaving group rugs only, under the stats): `ws_today` line, then each member's `rugThumb` (44×60, warp shown) with their name under it and a small ✓ when `wovenToday`; own rug first; scrolls sideways when wider than the panel; members are not tappable.
  - Invite card: while the group has one member and the rug can still be joined (`toGo >= 3`): `ws_invite_card` + `ws_send_invite` button. With two or more members, a small `link-btn` `ws_invite_more` at the end of the strip instead (my call, recorded in the spec's spirit: the card is for the empty workshop).
  - Settings (edit screen), weaving rugs only: a `share_title` section. Solo rug → `share_invite` button → `POST …/workshop` → `refresh()` → `go('rug/<id>')`. Group rug → `ws_invite_more` (opens the share sheet) and `ws_leave` (`btn danger` style is too loud; use `btn secondary`), confirm with `ws_leave_confirm`, `POST …/leave`, replace the habit, `go('rug/<id>')`. Name and weekdays fields are disabled with `muted` note `ws_locked_note` (`en`: `Shared by the group, so it can't change.` / `fa`: `این‌ها برای همه‌ی گروه یکیه و عوض نمی‌شه.`) when the workshop has ≥ 2 members.
  - Gallery and finished loom: when `joinedRow > 1`, the meta line adds ` · ` + `joined_at_row`.
- [ ] **Step 1: Write failing tests**: loom — `a group rug shows the strip with N of M`, `the strip puts my rug first and marks who wove` (✓ count equals `wove`), `a solo rug shows no strip`, `an empty workshop shows the invite card and Send opens the share link with ws_<code>`; screens — `settings offers Invite to this habit for a solo rug`, `settings offers Leave for a group rug and leaving keeps the rug`, `shared fields are disabled once two weave`, `the gallery says joined at row 8`.
- [ ] **Step 2: Run** `npx vitest run test/web` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run test/web` and typecheck — Expected: PASS. Build and screenshot the loom of a 4-member group rug at 390×844 (strip, ✓ marks, no overlap with the sticky Back) and of an empty workshop (invite card).
- [ ] **Step 5: Commit** `App: the workshop strip, invite card, Share and Leave`.

### Task 8: Dashboard, data files, deploy

**Files:**
- Modify: `worker/admin.ts`, `web/src/screens/dashboard.ts`
- Test: `test/worker/admin.test.ts`, `test/web/dashboard.test.ts`

**Interfaces:**
- Produces: `AdminStats.groups: { groups: number; people: number; largest: number }` (workshops with ≥ 2 live members; people = distinct users in them; owner excluded like every other stat via `isAdmin`); `RugLine.group: number | ''` (workshop id, an opaque number, never a code or name).
- [ ] **Step 1: Write failing tests**: `group stats count groups of two or more and the largest`; `the rugs file has a group column`; dashboard — `shows a Group habits tile` with text `Group habits` and `2 groups · 5 people · largest 3`.
- [ ] **Step 2: Run** `npx vitest run test/worker/admin.test.ts test/web/dashboard.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** The tile sits with the other totals tiles; English only, like the rest of the dashboard.
- [ ] **Step 4: Run** `npm test` and `npm run -s typecheck` — Expected: all pass (the 276 earlier tests plus the new ones).
- [ ] **Step 5: Commit** `Dashboard: group habits tile and group column`.
- [ ] **Step 6: Deploy, only after the owner says go** (it adds a table to the live database and changes what live users see):
  `WRANGLER_SEND_METRICS=false CLOUDFLARE_API_TOKEN=placeholder npx wrangler d1 migrations apply rug-habit-bot --remote` — Expected: `0011_workshops.sql` applied.
  `WRANGLER_SEND_METRICS=false CLOUDFLARE_API_TOKEN=placeholder npm run -s deploy` — Expected: a new version id.
  `curl -s -o /dev/null -w '%{http_code}' <APP_URL>/` — Expected: `200`. Push with the retry loop.
