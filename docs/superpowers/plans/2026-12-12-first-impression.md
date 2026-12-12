# First Impression and Polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Raj's first minute one warm button and a short wizard, invite rug-less people once, calm the chat, fix the small defects, and show the growth funnel.

**Architecture:** Cloudflare Worker (grammY bot + JSON API + cron) with D1; a vanilla-TS mini app in `web/src` bundled into `web/dist/app.html`. Strings live in `shared/i18n.ts`; chat pictures are drawn in `shared/pixels.ts` and encoded by `shared/png.ts`.

**Tech Stack:** TypeScript, grammY, D1/SQLite, vitest (`@cloudflare/vitest-pool-workers` for `test/worker`, DOM env for `test/web`).

**Spec:** `docs/superpowers/specs/2026-12-12-first-impression-design.md`

## Global Constraints
- Never show names, Telegram IDs or habit text on the dashboard or in data files.
- The rug-less invitation is sent at most once per person, ever.
- Copy the owner hasn't approved must not go live: new/changed strings ship as provisional only for keys this plan adds; the full rewrite waits for the copy sheet.
- Free plan: one cron wake-up must stay light (cap messages per run, as `FINISHES_PER_RUN` does).
- Persian digits in Persian text; no `·` next to Persian digits.
- Commits end with the session's attribution lines; no model names in commits.
- Gate: `npm test` green (the png "CPU budget" test is known flaky; re-run once) before each deploy.

## Review Focus
- A person who opens the wizard, leaves midway and comes back: they start clean, nothing half-created.
- Someone who deleted their only rug: they still count as "made a rug" and get no invitation.
- A person who blocked the bot: no invitation, and nudged_at still set so it never retries.
- Multi-rug reminder messages: deleting today's reminder only when *no* row is left open today.
- Share card prepared before tap, then a row/rename changes nothing (finished rugs are frozen) — the prepared id stays valid; if preparing failed, the tap still works by preparing again.

---

### Task 1: No dot beside Persian digits
**Files:** Modify `shared/i18n.ts`; Test `test/shared/i18n.test.ts` (create if absent).
- [ ] Test `it('never puts a middle dot in Persian text')`: `Object.values(MESSAGES.fa).every((s) => !s.includes('·'))` is true.
- [ ] Run `npx vitest run test/shared/i18n.test.ts` → FAIL.
- [ ] Replace each ` · ` in `MESSAGES.fa` with `، ` (e.g. `finished_meta: '{days} رج، {woven} بافته'`).
- [ ] Run → PASS; run `npm test`; fix any test asserting the old strings. Commit.

### Task 2: One picture size in the chat
**Files:** Modify `shared/pixels.ts` (`pictureLayout`); Test `test/shared/pixels.test.ts`.
- [ ] Replace the assertion `pictureLayout(7).h < pictureLayout(30).h` with: for days in [7, 8, 21, 30, 66, 90], `h` and `floor` equal `pictureLayout(90)`'s, and `rugTop + rugH + 22 === floor`.
- [ ] Run → FAIL.
- [ ] `pictureLayout(days)`: `MAX_RUG_H = 90 * 3`; `floor = 84 + MAX_RUG_H + 22`; `rugTop = floor - 22 - rugH` (short rugs get more sky; the loom stands on the same floor). `h = floor + 8`.
- [ ] Run `npx vitest run test/shared` → PASS (png budget test may need its re-run). Render a 7- and a 30-day picture to the scratchpad and look at both. Commit.

### Task 3: Fast "Send my rug"
**Files:** Modify `worker/share.ts` (`isShareCard`), `worker/api.ts` (content types), `web/src/shareCard.ts`, `web/src/api.ts` (`upload` content type), `web/src/screens/loom.ts`; Tests `test/worker/share.test.ts`, `test/web/loom.test.ts`.
- **Produces:** `isShareCard(b: Uint8Array): boolean` accepts PNG or baseline/progressive JPEG of exactly 1080×1350, ≤ 3 MB.
- [ ] Worker tests: a 1080×1350 JPEG (build bytes: SOI, SOF0 with height 1350/width 1080, EOI) is accepted by `POST /api/habits/:id/share` for a finished rug; a 1080×1080 JPEG is refused `image_invalid`; PNG still accepted.
- [ ] Web tests: `makeShareCard` asks the canvas for `'image/jpeg'` at quality `0.9`; opening a finished rug's loom calls `POST /api/habits/:id/share` once without a tap, and tapping "Send my rug" calls `shareMessage` with that id and makes no second POST; if the early POST failed, the tap POSTs again.
- [ ] Run → FAIL.
- [ ] Implement: JPEG SOF0/SOF2 dimension read; the API treats `image/jpeg` like `image/png`; `upload` sends the blob's own type; the loom starts `prepareShare()` when a finished rug renders and the tap awaits that promise (falls back to a fresh prepare on rejection).
- [ ] Run → PASS; `npm test`. Commit.

### Task 4: Welcome is one line and one button
**Files:** Modify `worker/bot.ts` (/start), `shared/i18n.ts` (`welcome`, new `start_first_rug`); Test `test/worker/cron.test.ts` (has /start tests).
- [ ] Test: /start from a person with no rug replies with `welcome` and one button whose `web_app.url` ends `#/new` and text `start_first_rug`; from a person with a rug, the button opens `#/rugs` with `open_rugs`.
- [ ] Run → FAIL.
- [ ] Implement. Provisional copy (owner edits in Task 10): fa `welcome: 'سلام! اینجا هر عادت یک قالی می‌شود و هر روزی که انجامش بدهی، یک رج می‌بافی. 🧶'`, `start_first_rug: 'اولین قالی‌ات را شروع کن'`; en `'Hi! Here every habit becomes a rug, and each day you do it, you weave one row. 🧶'`, `'Start your first rug'`.
- [ ] PASS, `npm test`, commit.

### Task 5: Empty "My rugs" is a call to action
**Files:** Modify `web/src/screens/rugs.ts`; Test `test/web/screens.test.ts`.
- [ ] Update `it('walks a newcomer…')` to: with no rugs there is no `.onboard` list and the only primary button is `start_first_rug` linking `#/new`; with rugs the button is `new_rug`.
- [ ] FAIL → implement → PASS. Remove now-unused `onboard_*` keys only if no other screen uses them. Commit.

### Task 6: The new-rug wizard
**Files:** Rewrite `web/src/screens/newRug.ts` (keep export `renderNewRug(root)`), styles in `web/styles.css`, keys in `shared/i18n.ts`; Test `test/web/screens.test.ts` (replace the form tests for new rugs; edit-rug tests unchanged).
- **Produces:** wizard steps in order `step → days → reminder → colorway → done`; posts `{ step, days, reminder, colorway, kind: 'other', weekdays: 127 }`.
- [ ] Tests:
  - shows one question at a time; Next is disabled until the step text has 1–80 letters; tapping an example chip fills the text.
  - days preselects 7; choices 7, 21, 30 and "other" (7–90, hint when outside).
  - reminder offers 08:00, 12:00, 18:00, 21:00 and "other" (time input); default 21:00.
  - colorway: choosing a colour redraws the preview rug in that colour (the preview element's `data-colorway` changes).
  - the last step posts exactly the payload above and opens `#/rug/<id>`; Back returns to the previous step keeping answers.
  - leaving (route change) and coming back starts at step 1 with empty text.
- [ ] FAIL → implement (each step a panel; one big preview `rugThumb` at the top that fills in as answers arrive; Telegram `MainButton` not used — in-page buttons as today) → PASS.
- [ ] Look at each step in the walkthrough harness (scratchpad `walk/shoot.js`), fa and en. Commit.

### Task 7: One invitation for people without a rug
**Files:** Create `migrations/0007_nudge.sql`; modify `worker/db.ts`, `worker/cron.ts`, `shared/i18n.ts` (`nudge`); Test `test/worker/cron.test.ts`.
- **Produces:** `users.nudged_at INTEGER`; `db.dueNudges(d, now, limit): User[]`; `NUDGES_PER_RUN = 20`; `CronResult.nudged: number`.
- [ ] Tests:
  - joined 3 days ago, no habit row ever (deleted ones count as made), not blocked, local 10:00–19:59 → one message with `nudge` text and the `start_first_rug` button to `#/new`; a second run sends nothing.
  - joined 2 days ago → nothing; local 08:00 → nothing (then at 10:00 → sent).
  - blocked → nothing, but `nudged_at` is set.
  - 25 due people → 20 this run, 5 next.
- [ ] FAIL → implement (`nudged_at` set before sending; send failures via `forUser`) → PASS. Apply migration locally in tests (existing setup applies `migrations/`). Commit.

### Task 8: A calmer chat
**Files:** Create `migrations/0008_chat_msgs.sql`; modify `worker/cron.ts`, `worker/index.ts`, `worker/bot.ts`, `worker/share.ts`, `worker/db.ts`; Tests `test/worker/cron.test.ts`, `test/worker/share.test.ts`.
- **Produces:** `users.reminder_msg_id`, `users.lastcall_msg_id`, `habits.finished_msg_id` (INTEGER NULL).
- [ ] Tests:
  - the reminder and last-call message ids are stored; when the last open row of today is woven (app or chat), both messages are deleted and the ids cleared; while another rug still has an open row today, nothing is deleted.
  - finishing a rug stores the finished message id; the first share-card upload for that rug edits that message's photo to the card (`editMessageMedia`), later uploads don't.
- [ ] FAIL → implement → PASS → `npm test`. Commit.

### Task 9: The funnel on the dashboard
**Files:** Modify `worker/admin.ts` (`signals.wove1`, `signals.finishedRug`), `web/src/screens/dashboard.ts`; Tests `test/worker/admin.test.ts`, `test/web/dashboard.test.ts`.
- [ ] Tests: signals count people (owner excluded) who wove ≥1 row and who finished ≥1 rug; the dashboard shows the funnel in order joined → started → 1 row → 3 rows → finished as numbers only.
- [ ] FAIL → implement → PASS. Commit.

### Task 10: The copy sheet
**Files:** Create `scripts/copy-sheet.mjs` (prints every key with fa and en); the sheet itself goes to the owner as an editable document.
- [ ] Generate the list; write a natural proposed Persian line beside each; send to the owner. When her edits return, apply them to `shared/i18n.ts`, run `npm test`, commit, deploy.

### Deploy
After Tasks 1–9: `npx wrangler d1 migrations apply rug-habit-bot --remote`, `npm test`, `npm run deploy`, check `/` and a webhook ping; walk the journey board again and send it to the owner.
