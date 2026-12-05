# Rug Habit Bot — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Telegram bot plus an in-app screen (Mini App), with bilingual (EN/FA) screens, where each habit weaves a pixel-art Persian rug one row per day, hosted on Cloudflare's free plan.

**Architecture:** One Cloudflare Worker handles three kinds of events: Telegram updates (webhook → grammY), a cron tick every minute (reminders, last call, finishing rugs), and Mini App API requests (authenticated with Telegram `initData`). It also serves the Mini App's static files. Data lives in Cloudflare D1. Rug logic and rug drawing live in `shared/` and paint into a plain pixel grid. The Mini App copies that grid onto a canvas; the Worker encodes it as a palette PNG for the chat.

**Tech Stack:** TypeScript, Cloudflare Workers + D1 + Cron Triggers + static assets (wrangler), grammY, esbuild (Mini App bundle), vitest + @cloudflare/vitest-pool-workers.

**Spec:** `docs/superpowers/specs/2026-12-05-rug-habit-bot-design.md`. Mockups: https://claude.ai/artifact/2azUqxRMVs5rGFC9L7agyz (A = workshop loom, B = garden loom, C = My rugs bazaar). The mockups' drawing code (`project/Main.dc.html`, `Garden.dc.html`, `Bazaar.dc.html`; read with the artifacts `read_file` tool) is the visual reference to port.

## Global Constraints

- Habit length: 7–90 days. Day 1 = the local date the habit was created.
- Step text: trimmed, 1–80 characters (any script, emoji allowed).
- Day boundary: local midnight in the user's IANA time zone. **Grace:** yesterday can be checked in, or undone, until 12:00 local the next day. Today's check-in can be undone all day. Older days are frozen.
- A rug finishes when day N is checked in, or at 12:00 local on day N+1, whichever comes first. Gaps never block.
- Last call: 23:00 local, a single message per user listing every habit with today unchecked; skipped if none; can be turned off.
- **Reward loop is core:** every successful check-in (chat or app) ends with the user seeing the rug one row bigger. The chat gets a PNG of the rug; the app plays the weave animation. Never cut this to save resources. If the CPU budget fails, upgrade the plan.
- Tone: gentle. No red warnings, no "failed", no streak shaming. Gaps are never labelled.
- Languages: `en` and `fa`. Default from Telegram `language_code` (`fa*` → `fa`, else `en`). Persian: `dir="rtl"`, Persian digits, «رج» for a row, dates in `fa-IR-u-ca-persian`. Fonts: Pixelify Sans and Silkscreen (EN), Vazirmatn (FA).
- Colorways: `madder`, `ivory`, `indigo`, `firuzeh`. Kinds: `reading`, `writing`, `movement`, `music`, `prayer`, `cooking`, `study`, `art`, `other`.
- Look: chunky pixel art, 3 screen px per logical px in the app, `image-rendering: pixelated`. Palette per spec §3.7. Rugs are always upright (portrait).
- Free plan: about 10 ms CPU per event, 100k requests/day, one cron trigger. The cron does **indexed "due" queries only** (never a scan of all habits).
- Secrets (`BOT_TOKEN`, `WEBHOOK_SECRET`) live only in `wrangler secret` and `.dev.vars` (gitignored).
- Every milestone task ends by appending a plain-language entry to `docs/learning-journal.md`: what piece was added, where it lives, what it talks to, why this tool. No code in the journal.

## Review Focus

1. **The user changes time zone mid-habit (travel).** Expected: no check-in is lost; day numbers follow the new zone (at most one day shifts); the next reminder is recomputed. Test in Task 6.
2. **A stale or double-tapped "Done" button** (an old reminder from a closed day, or two quick taps). Expected: idempotent; a closed day answers gently ("That day's loom has closed") with no error and no duplicate picture. Test in Task 8.
3. **The user has blocked the bot when a reminder fires.** Expected: a 403 for that user marks them `blocked=1`, clears their reminders, and every other user's reminder still goes out. Test in Task 9.
4. **Daylight-saving jumps** (a reminder at 02:30 on a spring-forward day in `Europe/Berlin`). Expected: it fires once at the next valid local time that day (03:00), never twice and never skipped for the day. Test in Task 3.
5. **Persian or very long step text, and RTL text inside the English UI.** Expected: 81+ characters rejected with a gentle message; Persian text in the EN UI renders with `dir="auto"`, so it isn't scrambled. Tests in Tasks 7 and 11.

---

## File structure

```
package.json, tsconfig.json, wrangler.toml, vitest.config.ts, .gitignore, .dev.vars.example
migrations/0001_init.sql
shared/
  types.ts        Habit, RowStatus, Colorway, Kind, Lang, HabitView
  time.ts         time-zone math: localDate, localMinutes, dayNumber, zonedTimeToUtc, nextOccurrence
  rules.ts        rowStatuses, checkableDays, finishAt, isFinished, summary
  palette.ts      colorways → rug palettes; picture palette (indexed)
  pattern.ts      patternColor(x, y, w, h, colorway) → color key
  pixels.ts       PixelGrid; rugGeometry(days); drawRug(grid, ...); drawLoomPicture(...)
  png.ts          encodePng(grid, palette, scale) → Uint8Array
  i18n.ts         t(lang, key, vars), faDigits, formatDate
worker/
  index.ts        fetch() router + scheduled() entry
  db.ts           all D1 queries
  schedule.ts     recompute next_reminder_at / next_lastcall_at / finish_at
  auth.ts         validateInitData
  api.ts          /api/* handlers
  bot.ts          grammY bot: /start, callbacks, sendRugPicture
  cron.ts         due reminders, last calls, finishing
web/
  index.html, styles.css
  src/main.ts     router (#/rugs, #/rug/:id, #/new, #/settings), Telegram WebApp init, lang/dir
  src/api.ts      fetch wrapper adding initData
  src/scenes/workshop.ts, garden.ts, bazaar.ts   ported mockup scenes (canvas 2D)
  src/screens/loom.ts, rugs.ts, newRug.ts, settings.ts
  src/weave.ts    weave animation
test/  (mirrors shared/ and worker/)
docs/learning-journal.md
```

---

## Milestone 1 — The rug engine (shared)

### Task 1: Project scaffold and time-zone math

**Files:** Create `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore` (node_modules, .dev.vars, web/dist, .wrangler), `shared/types.ts`, `shared/time.ts`, `test/shared/time.test.ts`, `docs/learning-journal.md`

**Interfaces — Produces:**
- `type LocalDate = string` ('YYYY-MM-DD')
- `localDate(tz: string, at: number): LocalDate` (at = epoch ms)
- `localMinutes(tz: string, at: number): number` (0–1439)
- `daysBetween(a: LocalDate, b: LocalDate): number` (b − a)
- `dayNumber(start: LocalDate, today: LocalDate): number` (start → 1)
- `zonedTimeToUtc(tz: string, date: LocalDate, minutes: number): number` (DST gap → next valid instant; DST overlap → first occurrence)
- `nextOccurrence(tz: string, minutes: number, after: number): number` (first instant > after where the local clock reads `minutes`, applying the DST-gap rule)
- `isValidTimeZone(tz: string): boolean`

- [ ] **Step 1:** `npm init`; install dev deps `typescript vitest wrangler @cloudflare/workers-types @cloudflare/vitest-pool-workers esbuild`, dep `grammy`. Scripts: `test`, `build:web` (esbuild → `web/dist`), `dev` (`wrangler dev`), `deploy`.
- [ ] **Step 2: Failing tests** in `test/shared/time.test.ts`:
```ts
expect(localDate('Asia/Tehran', Date.UTC(2026,11,5,21,0))).toBe('2026-12-06'); // 00:30 Tehran
expect(localMinutes('Asia/Tehran', Date.UTC(2026,11,5,4,30))).toBe(8*60);
expect(dayNumber('2026-12-01','2026-12-01')).toBe(1);
expect(dayNumber('2026-11-30','2026-12-02')).toBe(3);
// DST gap: 02:30 doesn't exist in Berlin on 2026-03-29
expect(new Date(zonedTimeToUtc('Europe/Berlin','2026-03-29',150)).toISOString()).toBe('2026-03-29T01:00:00.000Z'); // 03:00 CEST
const a = nextOccurrence('Europe/Berlin',150, Date.UTC(2026,2,28,2,0));
const b = nextOccurrence('Europe/Berlin',150, a);
expect(new Date(a).toISOString()).toBe('2026-03-29T01:00:00.000Z');
expect(new Date(b).toISOString()).toBe('2026-03-30T00:30:00.000Z');
expect(isValidTimeZone('Mars/Base')).toBe(false);
```
- [ ] **Step 3:** Run `npx vitest run test/shared/time.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 4:** Implement `shared/time.ts` with `Intl.DateTimeFormat` (`timeZone`, `hourCycle: 'h23'`) only, no date libraries. `zonedTimeToUtc`: guess UTC, correct by the observed offset, re-check twice; if the local reading ≠ the requested time (a gap), return the instant the clock jumps to.
- [ ] **Step 5:** Run the tests. Expected: PASS.
- [ ] **Step 6:** Create `docs/learning-journal.md` with entry 1, "The project and its three parts" (shared / worker / web; what TypeScript and npm are; why tests).
- [ ] **Step 7:** Commit `feat: project scaffold and time-zone math`.

### Task 2: Rug rules (row statuses, grace, finishing)

**Files:** Create `shared/rules.ts`, `test/shared/rules.test.ts`; extend `shared/types.ts`

**Interfaces:**
- Consumes: Task 1 time functions.
- Produces:
  - `type RowStatus = 'done' | 'gap' | 'open' | 'future'` ('open' = still checkable: today, or yesterday before noon)
  - `interface HabitCore { id: number; days: number; startDate: LocalDate; checkins: Set<number> }`
  - `rowStatuses(h: HabitCore, tz: string, at: number): RowStatus[]` (index 0 = day 1)
  - `checkableDays(h: HabitCore, tz: string, at: number): number[]` (days that may be checked in or undone now)
  - `finishAt(h: HabitCore, tz: string): number` (12:00 local on day N+1)
  - `isFinished(h: HabitCore, tz: string, at: number): boolean` (day N checked in, or at ≥ finishAt)
  - `summary(rows: RowStatus[]): { woven: number; gaps: number; toGo: number }` (toGo counts 'open' + 'future')

- [ ] **Step 1: Failing tests** (tz `Asia/Tehran`, habit 30 days from `2026-12-01`, checkins {1,2,4}):
  - at 2026-12-05 10:00 local: rows[0..4] = done, done, **gap**, done, **open** (day 5 = today); rows[5] = future; `checkableDays` = [4,5] (day 4: yesterday before noon, already done, so undoable).
  - at 2026-12-05 13:00 local: `checkableDays` = [5].
  - at 2026-12-06 11:59 with day 5 unchecked: rows[4] = 'open'; at 12:00 → 'gap'.
  - before day 1 (`at` < start): all 'future', `checkableDays` = [].
  - `isFinished`: false on 2026-12-30 (day 30) unchecked; true once 30 ∈ checkins; true at 2026-12-31 12:00 local regardless.
  - `summary(['done','gap','open','future'])` → { woven:1, gaps:1, toGo:2 }.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement `shared/rules.ts` from the Global Constraints rules.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: rug rules with noon grace and finishing`.

### Task 3: Pattern, palettes and the pixel grid

**Files:** Create `shared/palette.ts`, `shared/pattern.ts`, `shared/pixels.ts`, `test/shared/pixels.test.ts`

**Interfaces — Produces:**
- `type Colorway = 'madder'|'ivory'|'indigo'|'firuzeh'`
- `RUG_PALETTES: Record<Colorway, RugPalette>` with keys `ink, guard, border, motif, motif2, lattice, light, center, med, medDot, spandrel, flower, field`. madder/ivory/indigo use exactly the `P` objects from mockups A, B and the Bazaar's P3. firuzeh: field `#3fa69a`, lattice `#25756e`, border `#253a74`, motif `#e3a83b`, motif2 `#efe2c6`, med `#a3302a`, medDot `#e3a83b`, center `#efe2c6`, light `#efe2c6`, spandrel `#253a74`, flower `#efe2c6`, guard `#e3a83b`, ink `#1a1424`.
- `patternColor(x, y, w, h, p: RugPalette): string`: port of the mockups' `pat()` (border width 6 when min(w,h) ≥ 40, else 4).
- `interface PixelGrid { w: number; h: number; px: Uint8Array /* palette index, 0 = transparent */; palette: string[] }`
- `createGrid(w, h): PixelGrid`; `set(grid, x, y, color: string)` (adds the color to the palette on first use; at most 255 colors)
- `rugGeometry(days: number): { width: 52; rowH: number }` with `rowH = clamp(floor(120 / days), 1, 6)`
- `drawRug(grid, ox, bottomY, days, rows: RowStatus[], colorway, opts?: { revealCols?: number; revealDay?: number })`: rows drawn bottom-up. done = pattern plus a checker shade on (x+y) odd (precomputed darker palette color, no alpha) plus a seam on each day's top line; open = golden warp `#f0c76a` on even x; gap = ivory warp on even x plus ink edges at x=0 and x=w−1; future = nothing. `revealCols` draws only the first k columns of `revealDay` as done (for the weave animation).
- `drawLoomPicture(rows, days, colorway): PixelGrid`: the chat picture. Indigo background `#1e2747` with brick lines, loom posts and beams (`#6b3f22`/`#8a5530`), ivory warp, the rug, and the comb above the first open row. Size = rug + 10 px margin each side.

- [ ] **Step 1: Failing tests:**
  - `rugGeometry(7).rowH === 6`, `rugGeometry(30).rowH === 3`, `rugGeometry(90).rowH === 1`.
  - Drawing a 30-day rug with rows [done×11, open, future×18]: the pixel at the rug's bottom-left interior is non-transparent; every pixel in the day-12 band at odd x is transparent and at even x is `#f0c76a`.
  - Gap row: even x is `#efe2c6`; x=0 is the colorway's ink.
  - Palette never exceeds 255 colors for any colorway at 90 days.
  - `drawLoomPicture` is deterministic: same input gives an identical `px` array.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement (port from the mockups' `pat`/`drawRug`/loom code; replace every `rgba(...)` with a solid precomputed color).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: rug pattern, colorways and pixel grid`.

### Task 4: PNG encoder and the CPU-budget check

**Files:** Create `shared/png.ts`, `test/shared/png.test.ts`

**Interfaces — Produces:** `encodePng(grid: PixelGrid, scale: number): Uint8Array`, an 8-bit indexed PNG (PLTE + tRNS for index 0), with each pixel scaled up `scale`× (nearest neighbour). Compression via `CompressionStream('deflate')` when available, else stored blocks; Workers have `CompressionStream`. Make it `async`: `encodePng(...): Promise<Uint8Array>`.

- [ ] **Step 1: Failing tests:**
  - Output starts with the PNG signature `89 50 4E 47 0D 0A 1A 0A`; the IHDR width = grid.w × scale.
  - Round-trip: decode a 3×2 grid PNG with a minimal test-only inflate-free check (use stored blocks in the test via an option `{ compress: false }`); the scanlines equal the expected indices.
  - **Budget:** a 90-day and a 30-day `drawLoomPicture` + `encodePng(scale 5)`, averaged over 50 runs in Node, take **< 4 ms** each (leaves headroom under 10 ms for the bot's other work). Log the numbers.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement (CRC32 table, Adler32 for stored mode, filter type 0).
- [ ] **Step 4:** Run. Expected: PASS, with the timings printed. If the budget test fails, stop and report the numbers to the owner (spec: upgrade the plan; never drop the picture).
- [ ] **Step 5:** Journal entry 2, "How a rug becomes a picture" (pixel grid, palette, PNG; why one drawing code in two places).
- [ ] **Step 6:** Commit `feat: palette PNG encoder within CPU budget`.

## Milestone 2 — The Worker (bot, API, clock)

### Task 5: D1 schema and the database module

**Files:** Create `wrangler.toml`, `migrations/0001_init.sql`, `worker/db.ts`, `test/worker/db.test.ts`, `.dev.vars.example`

`wrangler.toml`: `name = "rug-habit-bot"`, `main = "worker/index.ts"`, `compatibility_date = "2026-11-01"`, `compatibility_flags = ["nodejs_compat"]`, `[[d1_databases]] binding = "DB"`, `[triggers] crons = ["* * * * *"]`, `[assets] directory = "web/dist"`, `run_worker_first = ["/api/*", "/telegram/*"]`.

Schema:
```sql
CREATE TABLE users (id INTEGER PRIMARY KEY, lang TEXT NOT NULL DEFAULT 'en', tz TEXT NOT NULL DEFAULT 'Asia/Tehran',
  tz_set INTEGER NOT NULL DEFAULT 0, last_call INTEGER NOT NULL DEFAULT 1, blocked INTEGER NOT NULL DEFAULT 0,
  next_lastcall_at INTEGER, stars INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);
CREATE TABLE habits (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id),
  step TEXT NOT NULL, days INTEGER NOT NULL CHECK (days BETWEEN 7 AND 90), start_date TEXT NOT NULL,
  reminder_min INTEGER NOT NULL CHECK (reminder_min BETWEEN 0 AND 1439), colorway TEXT NOT NULL, kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'weaving', next_reminder_at INTEGER, finish_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL, finished_at INTEGER, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE checkins (habit_id INTEGER NOT NULL REFERENCES habits(id), day INTEGER NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (habit_id, day));
CREATE INDEX habits_due ON habits(next_reminder_at) WHERE status='weaving' AND deleted=0;
CREATE INDEX habits_finish ON habits(finish_at) WHERE status='weaving' AND deleted=0;
CREATE INDEX users_lastcall ON users(next_lastcall_at) WHERE blocked=0 AND last_call=1;
```
(`tz` default `Asia/Tehran` is a placeholder until the Mini App reports the device zone; `tz_set=0` means "not confirmed".)

**Interfaces — Produces** (`worker/db.ts`, all `async`, first arg `db: D1Database`):
`upsertUser(db, id, lang)`, `getUser(db, id): User | null`, `updateUser(db, id, patch: Partial<{lang, tz, tz_set, last_call, blocked, next_lastcall_at}>)`, `insertHabit(db, h): number`, `getHabit(db, id): HabitRow | null`, `listHabits(db, userId): HabitRow[]` (non-deleted, weaving first, then finished by `finished_at` desc), `getCheckins(db, habitIds: number[]): Map<number, Set<number>>`, `addCheckin(db, habitId, day, at): boolean` (false if it already existed: `INSERT OR IGNORE`, check `changes`), `removeCheckin(db, habitId, day)`, `setHabitSchedule(db, id, next_reminder_at, finish_at)`, `finishHabit(db, id, at)`, `softDeleteHabit(db, id)`, `dueReminders(db, now, limit=200): HabitRow[]`, `dueFinishes(db, now, limit=200)`, `dueLastCalls(db, now, limit=200): User[]`.

- [ ] **Step 1:** `vitest.config.ts` adds a `workers` project using `@cloudflare/vitest-pool-workers` with `wrangler.toml`, applying migrations in a setup file (`applyD1Migrations`).
- [ ] **Step 2: Failing tests:** `addCheckin` twice → true then false; `dueReminders(now)` returns only weaving, non-deleted habits with `next_reminder_at ≤ now`; `listHabits` ordering; a CHECK constraint rejects `days = 91`.
- [ ] **Step 3:** Run `npx vitest run test/worker/db.test.ts`. Expected: FAIL.
- [ ] **Step 4:** Implement `worker/db.ts` with prepared statements and `db.batch` where several writes belong together.
- [ ] **Step 5:** Run. Expected: PASS.
- [ ] **Step 6:** Journal entry 3, "Where your data lives" (D1, tables as spreadsheets, why a gap is stored as nothing, what an index is and why the clock needs one).
- [ ] **Step 7:** Commit `feat: D1 schema and data access`.

### Task 6: Scheduling: next reminder, last call, finish time

**Files:** Create `worker/schedule.ts`, `test/worker/schedule.test.ts`

**Interfaces:**
- Consumes: `nextOccurrence`, `finishAt`, db functions.
- Produces:
  - `nextReminderAt(tz, reminderMin, after): number`
  - `nextLastCallAt(tz, after): number` (23:00 = 1380)
  - `rescheduleHabit(db, habit: HabitRow, tz, now)`: sets `next_reminder_at` and `finish_at`
  - `rescheduleUser(db, userId, now)`: recomputes the user's `next_lastcall_at` (null if last_call=0 or blocked) and every weaving habit's schedule. Called when tz, last_call or blocked changes.

- [ ] **Step 1: Failing tests:**
  - `nextReminderAt('Asia/Tehran', 480, <07:59 local>)` is 08:00 the same day; at 08:00 exactly it is tomorrow 08:00.
  - **Review Focus 1:** a user in `Asia/Tehran` with a habit started 2026-12-01 and checkins {1,2} changes tz to `America/Toronto` on 2026-12-03 at 02:00 Tehran time. After `rescheduleUser`, the checkins are still {1,2}; `next_reminder_at` reads 08:00 Toronto; `rowStatuses` with the new tz has no row marked done that wasn't checked in.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: reminder, last-call and finish scheduling`.

### Task 7: Mini App authentication and the API

**Files:** Create `worker/auth.ts`, `worker/api.ts`, `worker/index.ts` (fetch router; the scheduled handler is added in Task 9), `test/worker/auth.test.ts`, `test/worker/api.test.ts`

**Interfaces:**
- Produces:
  - `validateInitData(initData: string, botToken: string, now: number): { userId: number; languageCode?: string } | null`: Telegram's WebApp check: `secret = HMAC_SHA256(key="WebAppData", msg=botToken)`, `hash = hex(HMAC_SHA256(secret, data_check_string))`, where `data_check_string` is the sorted `key=value` lines without `hash`. Reject if `auth_date` is older than 24 h. Uses WebCrypto.
  - `type HabitView = { id; step; days; startDate; reminder: 'HH:MM'; colorway; kind; status: 'weaving'|'finished'; today: number; rows: RowStatus[]; checkable: number[]; woven: number; gaps: number; toGo: number; finishedAt: number|null }`
  - `toHabitView(row: HabitRow, checkins: Set<number>, tz, now): HabitView`
  - Routes (header `X-Telegram-Init-Data` required, else 401):
    - `GET /api/me` → `{ user: { lang, tz, tzSet, lastCall }, habits: HabitView[] }` (creates the user on first call)
    - `PATCH /api/me` body `{ lang?, tz?, lastCall? }` → user (invalid tz → 400); calls `rescheduleUser`
    - `POST /api/habits` body `{ step, days, reminder, colorway, kind }` → `HabitView` (201)
    - `POST /api/habits/:id/checkins` body `{ day }` → `{ habit: HabitView, newlyWoven: boolean }`. (Task 8 adds: a new check-in here also sends the chat picture via `ctx.waitUntil(sendRugPicture(...))`, so the chat and the app stay in sync.)
    - `DELETE /api/habits/:id/checkins/:day` → `HabitView`
    - `DELETE /api/habits/:id` → 204
    - Another user's habit → 404. A day not in `checkable` → 409 `{ error: 'day_closed' }`.
  - `Env = { DB: D1Database; BOT_TOKEN: string; WEBHOOK_SECRET: string; ASSETS: Fetcher }`

- [ ] **Step 1: Failing tests (auth):** a fixture signed in the test with a known token passes; a tampered `user` field → null; `auth_date` 25 h old → null.
- [ ] **Step 2: Failing tests (api):**
  - No header → 401.
  - `POST /api/habits` with `days: 6` → 400; with `step` of 81 chars → 400 `{ error: 'step_too_long' }` (**Review Focus 5**); `step: '  خواندن ۱۰ صفحه  '` → 201 with the step trimmed and stored as is.
  - Check in today → `newlyWoven: true`, `rows[today-1] === 'done'`; again → `newlyWoven: false`, 200.
  - Check in day 2 when today is day 5 → 409 `day_closed`.
  - Another user's habit id → 404.
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement (a small hand-written router in `worker/index.ts`; non-API paths fall through to `env.ASSETS.fetch`).
- [ ] **Step 5:** Run. Expected: PASS.
- [ ] **Step 6:** Journal entry 4, "How the in-app screen knows it's you" (the API, the signed note from Telegram, why we never trust the phone blindly).
- [ ] **Step 7:** Commit `feat: authenticated Mini App API`.

### Task 8: The bot: /start, check-in buttons and the rug picture

**Files:** Create `shared/i18n.ts`, `worker/bot.ts`, `test/shared/i18n.test.ts`, `test/worker/bot.test.ts`; modify `worker/index.ts` (route `POST /telegram/webhook`, checking header `X-Telegram-Bot-Api-Secret-Token === WEBHOOK_SECRET`, else 403)

**Interfaces:**
- Produces:
  - `t(lang: Lang, key: MessageKey, vars?: Record<string, string|number>): string`: numbers in `fa` are rendered with `faDigits`. Message keys and exact copy (the owner reviews the Persian before deploy):
    - `welcome`: EN "Welcome to the weaver's workshop. Each habit becomes a rug, and each day you do it, one row is woven." / FA «به کارگاه بافندگی خوش آمدی. هر عادت یک قالی می‌شود و هر روزی که انجامش بدهی، یک رج بافته می‌شود.»
    - `open_rugs`: "Open my rugs" / «قالی‌هایم را باز کن»
    - `reminder`: "Time for today's row: {step}" / «وقتِ رجِ امروز: {step}»
    - `done_button`: "Done ✓ — {step}" / «انجام شد ✓ — {step}»
    - `yesterday_button`: "I did it yesterday — {step}" / «دیروز انجامش دادم — {step}»
    - `row_woven`: "Row {day} woven." / «رج {day} بافته شد.»
    - `day_closed`: "That day's loom has closed — today's row is waiting." / «دارِ آن روز بسته شده — رجِ امروز منتظر است.»
    - `last_call`: "Your rug is waiting for today's row 🧶" / «رجِ امروزِ قالی‌ات منتظر است 🧶»
    - `finished`: "{woven} of {days} rows woven. Here's your rug." / «{woven} رج از {days} رج بافته شد. این قالیِ توست.»
  - `faDigits(s: string): string`; `formatDate(lang, date: LocalDate): string` (fa → `fa-IR-u-ca-persian`)
  - `createBot(env: Env): Bot`: grammY `Bot` with `botInfo` from a cached `getMe`, webhook mode via `webhookCallback(bot, 'cloudflare-mod')`.
  - `/start`: `upsertUser` (lang from `language_code`), reply `welcome` with an inline `web_app` button `open_rugs` → `https://<host>/#/rugs`; set the chat menu button to the web app.
  - Callback data `c:<habitId>:<day>` → check in (same rules as the API); answer the callback query; on a new check-in, call `sendRugPicture`.
  - Wire `sendRugPicture` into the API check-in route from Task 7 (on `newlyWoven`, via `ctx.waitUntil`); add an API test asserting one `sendPhoto` per new check-in.
  - `sendRugPicture(env, userId, habit: HabitView, caption: string)`: `drawLoomPicture` → `encodePng(scale 5)` → `sendPhoto` with an `InputFile` and an inline `web_app` button to `#/rug/<id>`.
  - `reminderKeyboard(lang, items: { habit: HabitView; day: number; yesterday: boolean }[])`: one button per habit.
- [ ] **Step 1: Failing tests (i18n):** `t('fa','row_woven',{day:12})` → «رج ۱۲ بافته شد.»; every key exists in both languages.
- [ ] **Step 2: Failing tests (bot)**, with outgoing API calls captured via `bot.api.config.use` (a transformer that records each call and returns a fake success):
  - `/start` from `language_code: 'fa'` → `sendMessage` text equals the FA `welcome`; a user row is created with lang 'fa'.
  - Callback `c:<id>:<today>` → one `sendPhoto` whose caption is `row_woven`, the photo bytes start with the PNG signature, and the checkin row exists.
  - **Review Focus 2:** the same callback twice → exactly one `sendPhoto` in total; a callback for a closed day → `answerCallbackQuery` with `day_closed` text, no `sendPhoto`, no throw.
  - A webhook POST without the correct secret header → 403.
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run. Expected: PASS.
- [ ] **Step 6:** Journal entry 5, "How Telegram talks to our code" (updates, webhooks, why the secret header, buttons that carry data).
- [ ] **Step 7:** Commit `feat: bot with one-tap check-in and rug picture`.

### Task 9: The clock: reminders, last call, finishing

**Files:** Create `worker/cron.ts`, `test/worker/cron.test.ts`; modify `worker/index.ts` (add `scheduled(event, env, ctx)` → `runCron(env, event.scheduledTime)`)

**Interfaces:**
- Consumes: db `due*` queries, `rescheduleHabit`/`rescheduleUser`, `reminderKeyboard`, `sendRugPicture`, `t`.
- Produces: `runCron(env: Env, now: number): Promise<{ reminders: number; lastCalls: number; finished: number }>`
  1. **Finishing:** `dueFinishes(now)` plus habits whose day N was checked in (also finished directly at check-in time in Tasks 7–8 via a shared `maybeFinish(env, habitId, now)`, which belongs in this task: export it and wire it into the check-in paths). Finishing sets status, `finished_at`, then `sendRugPicture` with the `finished` caption.
  2. **Reminders:** `dueReminders(now)`, grouped by user → one message per user (`reminder` text listing the steps, `reminderKeyboard` with a button for each habit whose today is unchecked; add a `yesterday_button` for any habit with yesterday still open). Habits already done today are skipped silently. Then `rescheduleHabit` for each.
  3. **Last call:** `dueLastCalls(now)` → for each user, the habits with today 'open' and unchecked; if any, send `last_call` with the keyboard; always set the next `next_lastcall_at`.
  - Telegram 403 ("bot was blocked") for a user → `updateUser(blocked=1)` + `rescheduleUser` (clears their schedules); continue with the others. Other send errors: log and continue; the schedule still advances.
- [ ] **Step 1: Failing tests:**
  - Two habits for one user both due at 08:00 → exactly one `sendMessage` with two buttons.
  - A habit already checked in today → no message, but `next_reminder_at` moves to tomorrow.
  - Last call at 23:00 with nothing open → no message; with one open → one message.
  - **Review Focus 3:** user A's send throws a 403 → A gets `blocked=1` and null schedules; user B's reminder is still sent.
  - Finishing: a 7-day habit at day 8 12:00 local → status 'finished' and one `sendPhoto` with the `finished` caption.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Journal entry 6, "The clock that never sleeps" (Cron Triggers, UTC vs local time, why we store the 'next time' instead of checking everyone).
- [ ] **Step 6:** Commit `feat: cron for reminders, last call and finishing`.

## Milestone 3 — The in-app screens (Mini App)

### Task 10: Mini App shell: build, Telegram init, language and RTL, router

**Files:** Create `web/index.html`, `web/styles.css`, `web/src/main.ts`, `web/src/api.ts`, `test/web/main.test.ts` (vitest, jsdom environment)

**Interfaces:**
- Consumes: the API routes from Task 7, `t`, and the strings in `shared/i18n.ts` (add app keys: `day_of`, `rows_woven`, `gaps`, `to_go`, `weave_today`, `today_woven`, `weave_yesterday`, `reminder_times`, `my_rugs`, `new_rug`, `finished`, `settings`, plus form labels; EN copy as in the mockups, FA as in the Gallery and Palace mockups).
- Produces:
  - `api.get/patch/post/del(path, body?)` adding `X-Telegram-Init-Data: Telegram.WebApp.initData`
  - `state = { user, habits }`, loaded once and refreshed after mutations
  - `applyLang(lang)`: sets `<html lang dir>` and the font class
  - Router: `#/rugs` (default), `#/rug/:id`, `#/new`, `#/settings`; Telegram BackButton on non-root routes.
  - On first load, if `user.tzSet === false`, send `PATCH /api/me { tz: Intl.DateTimeFormat().resolvedOptions().timeZone }`.
  - `index.html` loads `https://telegram.org/js/telegram-web-app.js` and the Google Fonts from the mockups; `build:web` bundles `web/src/main.ts` → `web/dist/app.js` and copies the HTML and CSS.
- [ ] **Step 1: Failing tests:** `applyLang('fa')` sets `dir="rtl"`; the router maps `#/rug/7` to `{ screen: 'loom', id: 7 }`; with `tzSet: false` and a mocked `Intl` zone `Europe/Berlin`, exactly one PATCH is sent with that tz.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Habit step text is always rendered in elements with `dir="auto"` (**Review Focus 5**).
- [ ] **Step 4:** Run. Expected: PASS; `npm run build:web` succeeds.
- [ ] **Step 5:** Commit `feat: Mini App shell with language, RTL and routing`.

### Task 11: The loom screen, scenes and the weave animation

**Files:** Create `web/src/scenes/workshop.ts`, `web/src/scenes/garden.ts`, `web/src/screens/loom.ts`, `web/src/weave.ts`, `test/web/loom.test.ts`

**Interfaces:**
- Consumes: `drawRug`, `rugGeometry`, `createGrid`, `summary`, `HabitView`, `api`.
- Produces:
  - `drawWorkshop(ctx: CanvasRenderingContext2D)`, `drawGarden(ctx)`: ports of mockups A and B (130×281 logical canvas), **without** the rug, so the scene can be cached.
  - `sceneFor(habit: HabitView): 'garden'|'workshop'`: garden when the reminder is before 12:00.
  - `renderLoom(el: HTMLElement, habit: HabitView, lang)`: canvas (scene + rug grid via `putImageData` on an offscreen canvas, drawn at the mockups' loom position: ox 39, bottom 195), the header, and the panel (day X of N, woven, gaps, to go, button, reminder times). The "TODAY" pointer sits next to the first open row.
  - Button states: today open → "Weave today's row"; yesterday open (and today done or open) → also "Weave yesterday's row"; today done → "Today's row is woven" (tapping offers undo via Telegram `showConfirm`).
  - `playWeave(ctx, habit, day, ms = 900): Promise<void>`: animates `revealCols` 0 → 52 for that day's band while the comb sweeps across, with `requestAnimationFrame`. Telegram `HapticFeedback.impactOccurred('light')` at the end.
- [ ] **Step 1: Failing tests:** `sceneFor` with reminder '07:30' → 'garden', with '20:00' → 'workshop'; tapping weave POSTs `/checkins` with today's day, then calls `playWeave` once, then rerenders with the returned habit; a 409 shows the gentle `day_closed` text with no animation; a habit whose step is Persian, viewed in EN, renders the step in an element with `dir="auto"`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement (port the scene code from the mockups; scenes are drawn once per screen; replace the mockups' random dithering with a seeded RNG so scenes are stable).
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat: loom screen with weave animation`.

### Task 12: My rugs (bazaar), New rug form, Settings

**Files:** Create `web/src/scenes/bazaar.ts`, `web/src/screens/rugs.ts`, `web/src/screens/newRug.ts`, `web/src/screens/settings.ts`, `test/web/screens.test.ts`

**Interfaces:**
- Consumes: `api`, `state`, `drawRug`, `t`.
- Produces:
  - `renderRugs(el, state, lang)`: the bazaar scene (port of mockup C) showing up to 3 weaving rugs on the rail (scaled with `rugGeometry`; finished ones have tied fringes), then the list: weaving first (with a "today's row" pill when today is open), then finished (with a "finished" pill); "+ Start a new rug" → `#/new`. Empty state: the empty rail with the copy "Your first rug is waiting on the loom" and the button.
  - `renderNewRug(el, lang)`: fields for the step (maxlength 80, `dir="auto"`, a live counter), length presets 21/30/40/66 plus a custom number field (7–90), a reminder time (`<input type="time">`, default 08:00), colorway swatches drawn as 4 mini rugs, and kind as 9 labelled chips. Submit uses Telegram `MainButton` ("Start weaving" / «شروع بافتن»); on success, go to `#/rug/<id>`.
  - `renderSettings(el, state)`: language (EN/فا), time zone (a select from `Intl.supportedValuesOf('timeZone')`, current selected), last call on/off; each change PATCHes `/api/me`.
- [ ] **Step 1: Failing tests:** custom length 95 disables submit and shows the 7–90 hint; a valid form POSTs exactly `{ step, days, reminder: '08:00', colorway, kind }`; the list orders weaving before finished; toggling language rerenders with `dir="rtl"`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Journal entry 7, "Where the screens live" (static files, the phone does the drawing, the API gives the data, why that split keeps it free).
- [ ] **Step 6:** Commit `feat: My rugs, New rug and Settings screens`.

## Milestone 4 — Going live

### Task 13: Deploy to Cloudflare and connect Telegram

**Files:** Create `scripts/set-webhook.ts`, `docs/deploy.md`; modify `README.md` (create it)

Owner steps (Claude guides, one at a time; the owner never pastes secrets into the chat):
1. Create the bot with @BotFather (name and username are the owner's choice) and keep the token.
2. Create a free Cloudflare account; create an API token with the "Edit Cloudflare Workers" template plus D1 edit. Claude asks for it with the credential tool, never in chat.

Claude steps:
- [ ] **Step 1:** `npx wrangler d1 create rug-habit-bot`; put the `database_id` in `wrangler.toml`; `npx wrangler d1 migrations apply rug-habit-bot --remote`.
- [ ] **Step 2:** `npx wrangler secret put BOT_TOKEN` and `WEBHOOK_SECRET` (random 32 bytes). The owner enters the token via the credential flow or runs this command themselves.
- [ ] **Step 3:** `npm run build:web && npx wrangler deploy`. Expected: a `https://rug-habit-bot.<account>.workers.dev` URL.
- [ ] **Step 4:** `scripts/set-webhook.ts` calls `setWebhook` (url `/telegram/webhook`, `secret_token`, `allowed_updates: ['message','callback_query']`), `setChatMenuButton` (web_app to `/#/rugs`) and `setMyCommands` (`start`). Run it. Expected: `getWebhookInfo` shows the URL, no errors.
- [ ] **Step 5: Live check with the owner:** /start → welcome; open the app → create a 7-day habit with a reminder 2 minutes ahead; the reminder arrives; tap Done → the rug picture arrives in the chat; open the loom → today woven; switch to فا → everything RTL in Persian.
- [ ] **Step 6: CPU budget, live:** `npx wrangler tail --format pretty` during the check-in; read the CPU time of the webhook invocation. Expected: < 10 ms. If over, tell the owner and recommend the $5 plan (the spec forbids cutting the picture).
- [ ] **Step 7:** `docs/deploy.md`: how to redeploy, apply migrations and back up D1 (`wrangler d1 export rug-habit-bot --remote --output backup.sql`, weekly). Journal entry 8, "Going live" (deploying, secrets, webhooks, what free-plan limits mean day to day).
- [ ] **Step 8:** Commit `chore: deployment scripts and docs`.

---

## Out of scope for this plan (spec §9–10)
The palace (v2) and payments with Stars. The data needed later (`kind`, `finished_at`, `stars`) is already stored.
