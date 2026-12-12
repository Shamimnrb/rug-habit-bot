# First impression and polish — design

Replaces `2026-12-09-chat-first-rug-design.md` (the chat conversation is dropped: the owner chose the in-app wizard).

## Why
71 people joined (66 through the owner's invite link, 61 of them on 7 December). 18 started a rug, 14 wove a row,
6 reached three rows, 1 finished. The biggest loss is the first minute: a long instruction message, the same
instructions again in the app, then a six-decision form. The owner's own review of the journey board
(`docs/screenshots/journey.png`) adds: the Persian copy doesn't sound natural, and the Telegram chat feels cluttered.
The owner wants every edit we found, and growth goals set one after another.

## Goals
- The first thing a newcomer sees is one warm line and one button that starts their first rug.
- Making a rug is a short, playful wizard, one question per screen, with the rug visibly taking shape.
- People who joined and never made a rug get one gentle invitation, once.
- Persian copy everywhere sounds like a person talking, in the owner's voice (she edits the final words).
- The chat is calmer: fewer, shorter messages.
- Small defects found on the board are fixed.
- The owner can read progress toward any growth goal at a glance.

## Non-goals
- Goal setting / New Year intentions (later).
- A new visual style for the app (the loom, scenes and gallery stay).
- English copy rewrite beyond keeping it in step with Persian changes.

## Anti-goals
- Nagging: the rug-less invitation is sent once per person, ever.
- Losing what exists: rugs already being woven, their rows and chat history stay as they are.
- Copy the owner hasn't approved going live.

## Approaches (decided)
- **Chosen: the welcome button opens an in-app wizard.** It can show the rug and loom as you answer, which a chat
  exchange of text and buttons cannot, and the chat is exactly what feels cluttered today.
- Rejected: building the first rug by question-and-answer in the chat (the earlier design).

## Phase 0 — quick fixes
- "۷ رج · ۶ بافته": the middle dot beside Persian digits reads as a zero ("۶۰"). Use a separator that can't (e.g. «،» or a line break).
- Send my rug is slow: the card is a 1.3 MB PNG uploaded over mobile data (measured: drawing 0.1 s; same card as JPEG 0.16 MB).
  Send JPEG (server accepts JPEG 1080×1350 as well as PNG) and start preparing the card in the background as soon as the
  finished screen opens, so the tap opens Telegram's chat picker at once.

## Phase 1 — first impression
- **Welcome (chat):** one or two warm lines and a single button «اولین قالی‌ات را شروع کن» that opens the wizard.
  No instruction list. The chat menu button stays.
- **Empty "My rugs":** no repeated instructions; the same single call to action, leading to the wizard.
- **Wizard** (replaces the new-rug form for everyone; editing a rug keeps its form):
  1. «هر روز چه کار کوچکی می‌خواهی بکنی؟» — text, with 3–4 tappable examples.
  2. «چند روز؟» — 7 (default, preselected), 21, 30, other. A first rug of 7 is reachable.
  3. «کِی یادت بیندازم؟» — a few times plus "other".
  4. «رنگش را انتخاب کن» — the rug on the loom recolours as you tap.
  5. The loom appears with the first row ready: «رجِ امروز را بباف».
  Weekdays default to every day and kind to "other"; both stay editable in the rug's edit screen. Back is always possible.
- **Invitation for people without a rug:** 3 days after joining, between 10:00 and 20:00 their time, once
  (`nudged_at` column). Short line + the same button. On deploy this reaches today's 53 rug-less people once.

## Phase 2 — the chat and the words
- **Copy sheet:** every Persian (and English) string in one table — current text, a natural proposed text, a column
  for the owner. Nothing ships until she has edited it. Strings then go into `shared/i18n.ts`.
- **Calmer chat** (my proposals, to be confirmed with the copy sheet):
  - When a row is woven, the day's reminder message becomes that row's picture (edited in place) instead of a new
    message, so each day leaves one message, not two or three.
  - The 23:00 last call is deleted once the row is woven.
  - Every rug picture in the chat has the same size (the owner's request): one fixed canvas for all rugs; the rug keeps
    its true proportions (rows × row height) and the loom and scene sit centred in the fixed frame. Today the height
    follows the rug's length (7-day rugs make short pictures, 30-day ones tall), which makes the chat look untidy.
  - The finished-rug message uses the share card's look (the app uploads its card when the rug finishes), so the rug
    looks the same in the app, the chat and when sent to friends; the plain picture stays as a fallback.

## Phase 3 — goals the owner can read
- The dashboard shows the funnel: joined → started a rug → wove 1 row → wove 3 rows → finished, each as a count,
  never names or habit text. Any goal the owner sets is read off it; goals and dates are logged in `docs/next.md`.

## Calls I made (Claude's — correct any)
- Wizard default 7 days; nudge after 3 days, 10:00–20:00 local, once.
- Order of phases: 0 → 1 → 2 → 3 (fixes are cheap and visible; the first minute is the biggest loss).
- The edit screen keeps the full form (people editing know what they want).

## Left to the builder
Exact layout and motion of the wizard within the app's existing look, migration number, test cases in the existing
vitest style, the copy sheet's format.
