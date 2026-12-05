# Rug Habit Bot — Design

*Date: 2026-12-05 · Status: approved by owner*
*Mockups: https://claude.ai/artifact/2azUqxRMVs5rGFC9L7agyz (screens A, B, C, E)*

## 1. Intent

A simple Telegram bot for sticking to daily habits. You create a habit, describe the
daily step, and choose how many days it runs. A rug starts on a loom, and every day you
do the step, one row is woven. Missed days stay as a soft gap of bare threads: you can
see them, but they never stop you. When the days are over, the rug is finished.

The feeling matters as much as the function. The bot should feel like stepping into a
Persian world: a weaver's workshop at night, a garden courtyard at dawn, a bazaar, and
later a palace that grows from your finished rugs. It should be **gentle and
encouraging**, never strict.

**Why this exists (the owner's goals):**
1. A habit tool the owner wants to use.
2. **Learning:** the owner doesn't code and wants to understand how a real product is
   put together: what a server, a database and a bot are, where the screens live, where
   the data lives, and *why* each tool was chosen. The code itself is secondary.
3. Possibly earning money from it later (Telegram Stars). Not in v1, but the design
   leaves room for it.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Create several habits, each with a daily step, a length in days and a reminder time.
- One-tap check-in from the chat, plus the loom screen inside Telegram.
- Each habit has its own rug that grows row by row; gaps are visible but soft.
- English and Persian, with a full right-to-left layout in Persian.
- A "My rugs" screen listing habits in progress and finished rugs.

**Non-goals (v1)**
- The growing palace (v2, designed below so v1 doesn't block it).
- Payments (later; see §10).
- Social features: friends, sharing, leaderboards.
- Statistics dashboards, streak counters, badges.

**Anti-goals (failure even if it "works")**
- Feeling like a nagging productivity app: no red warnings, no "you failed", no
  broken-streak shaming.
- Cluttered screens where the rug gets lost in detail. The rug is always the hero.
- Generic look: if it could be any habit app with a rug icon, it failed.

## 3. The experience

### 3.1 Creating a habit
In the in-app screen ("+ Start a new rug"):
- **Daily step:** free text, e.g. "Read 10 pages".
- **Length:** 7–90 days (presets 21 / 30 / 40 / 66; custom allowed).
- **Reminder time:** a time of day, e.g. 08:00.
- **Colorway:** pick one of four rug colorways (madder red, ivory and blue, indigo, and
  a fourth to design), shown as small swatches. *(Builder's call: colorways are
  palettes for the one shared rug pattern.)*
- **Kind of habit** *(chosen now, used by the palace in v2):* reading, writing and
  calligraphy, walking and exercise, music, prayer and meditation, cooking, study, art,
  or "something else". It costs one tap now and saves asking later.

Day 1 is the day the habit is created.

### 3.2 The rug and its rules
- A habit of N days gets a rug with N rows. It is woven **bottom-up**, as on a real loom.
- Each day is one band of pixel rows. A faint seam between days gives the puzzle look.
- **Done:** that day's row is woven in the rug's pattern. The pattern (border, corner
  pieces, central medallion) only reveals itself as the rows fill in.
- **Today, not yet done:** the row shows as golden warp threads, with the weaving comb
  resting above it.
- **Missed (gap):** the row stays as bare ivory warp threads, framed by the rug's edges
  so it still reads as part of the rug. No labels, no red.
- **Future:** bare warp threads up to the top beam.
- Gaps never block anything. The next day weaves as usual.
- **Day boundary:** midnight in the user's time zone. **Grace until noon:** until
  12:00 the next day, yesterday can still be marked done ("I did it yesterday"). After
  that, an unchecked day becomes a gap for good. Older days can't be changed.
- **Finishing:** after day N the rug is finished, gaps and all. The top fringe is tied
  off and the bot sends a closing message ("24 of 30 rows woven. Here's your rug.") with
  a picture of the finished rug.
- **Undo:** a check-in can be undone the same day (in case of a mis-tap).

### 3.3 Reminders
- At the habit's reminder time, the bot sends a message with a **"Done ✓"** button
  (one tap checks in) and an "Open my rug" button.
- **Last call** at **23:00** local time, only if the step isn't done yet: a gentle
  message such as "Your rug is waiting for today's row 🧶" (Persian: «رجِ امروزِ
  قالی‌ات منتظر است»).
- **Several habits:** habits with the same reminder time share one message, with a
  button per habit. The 23:00 last call is always a single message listing every
  habit still waiting.
- **Time zone:** read automatically from the device when the in-app screen first opens.
  The user can change it in settings.

### 3.4 After a check-in: the reward loop (core, never cut)
**Watching the rug appear row by row is the reward loop of the whole product.** Every
check-in must end with the user *seeing* their rug one row bigger.
- **In the chat:** after every check-in (the "Done ✓" button or the grace-period
  "I did it yesterday"), the bot replies with a picture of the rug so far: "Row 12
  woven." The pattern reveals a little more each time.
- **In the app:** tapping "Weave today's row" plays a short weaving animation. The comb
  sweeps across and the new row fills in, pixel by pixel, from one side to the other.
- The chat picture and the in-app rug come from the same drawing code, so they always
  match.
- If hosting limits ever threaten the picture (see §6), we move to the paid plan (about
  $5 a month). We never drop or thin out the picture.

### 3.5 Screens (in-app, inside Telegram)
1. **Loom screen** (one per habit): the habit's scene, with the loom and rug in front.
   Underneath: day X of N, rows woven, gaps, days to go, the
   "Weave today's row" button, and the reminder times. Mockups A and B.
   - **Scene rule:** reminders before 12:00 use the *garden courtyard at dawn*, later
     ones the *weaver's workshop at night*. Both scenes are equally good and neither
     ranks above the other.
2. **My rugs:** the bazaar scene with the rugs hanging on a rail, plus the list (in
   progress first, then finished) and "+ Start a new rug". Mockup C.
3. **New rug:** the form in §3.1, styled like the other screens.
4. **Settings:** language, time zone, the last-call reminder on or off.

### 3.6 Language
- Every screen and bot message is in English and Persian.
- The default comes from the user's Telegram language (`fa` gives Persian), and a
  فا / EN switch changes it.
- Persian uses right-to-left layout, Persian digits (۱۲) and the word **رج** for a row.
- Dates: Gregorian in English, the Persian solar calendar in Persian.
- Fonts: Pixelify Sans and Silkscreen for English; Vazirmatn for Persian.

### 3.7 Look and feel (fixed by the mockups)
- **One style everywhere:** chunky pixel art (each logical pixel is 3 screen pixels on a
  390-pt-wide phone), drawn on a canvas with `image-rendering: pixelated`.
- **Palette:** night indigo walls (#1e2747), turquoise and saffron tile bands
  (#2f8f86, #e3a83b), ivory warp (#efe2c6), madder red (#a3302a), lantern glow drawn with
  dithered pixels. Parchment panels (#efe2c6) with dark ink text (#3b1f1a).
- **From Persian miniature painting** we borrow only the big ideas: flat, stacked spaces;
  tiled pointed arches; blossom trees breaking past the frame; a few simple, clear
  figures. Never fine detail that competes with the rug.
- Rugs are always upright (portrait).

## 4. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| **A** | Chat bot (reminders, one-tap check-in, rug pictures) **plus** an in-app screen inside Telegram (a Telegram "Mini App") | Full atmosphere, a palace you can scroll, the language switch; two parts to build and host | **Chosen** |
| B | Chat-only bot sending pictures | Simplest; but nothing to tap or scroll, the palace becomes a static poster, and creating habits by typing back and forth is clunky | Rejected |
| C | Mini App only | Can't send reminders, since only a bot can message people | Dropped |

## 5. How it works: a map for learners

This section is for the owner. Each piece gets *what it is*, *where it lives* and
*why we use it*.

```
   You (phone)                                 Cloudflare (our code runs on their machines)
 ┌───────────────┐                            ┌──────────────────────────────────────────┐
 │ Telegram app  │                            │  ONE "Worker" (our program), woken up by: │
 │  ├ chat ──────┼─► Telegram's servers ─────►│   • a Telegram update → 1. bot brain      │
 │  │            │  (relay bot messages)      │   • the clock, every minute → 2. reminders│
 │  │            │◄───────────────────────────┤   • a request from the app → 3. API       │
 │  └ in-app ────┼── loads web pages ────────►│  Static files (the Mini App pages) 4.     │
 │    screen     │◄── asks for rug data ──────┤  D1 database (SQLite-based) 5. ◄── all    │
 └───────────────┘                            └──────────────────────────────────────────┘
```

1. **Telegram's servers (the relay).** Our bot never talks to your phone directly. When
   you tap "Done ✓", Telegram's servers forward that tap to our Worker as a small
   message called an *update*. To reply, our Worker asks Telegram's servers to send a
   message on its behalf. *Why:* that's how Telegram bots work. Telegram handles
   delivery, accounts and notifications for free.
   **Serverless, in one idea:** we don't rent a computer that waits all day. We hand
   our program (a **Worker**) to Cloudflare, and they run it on their machines for a
   moment each time something happens: a Telegram update arrives, the clock ticks, or
   the app asks for data. Then it goes back to sleep. That's why it can be free: we only
   use a few milliseconds at a time.
2. **The bot brain.** The part of the Worker that receives updates and decides what to
   do ("they tapped Done on habit 3, so save it and send the rug picture"). *Tool:*
   **grammY**, a widely used library that handles the plumbing of talking to Telegram,
   and it runs on Cloudflare Workers.
3. **The clock (scheduler).** Cloudflare wakes the Worker every minute (a *Cron
   Trigger*). It asks the database which reminders are due in each user's local time,
   and sends them. *Why not on the phone:* phones sleep; reminders must come from
   something that's always awake. Cloudflare's clock runs on UTC (world time), so we
   convert to each person's time zone ourselves.
4. **The database.** Where the data lives: users, habits, and which days were done.
   *Tool:* **Cloudflare D1**, a database built on SQLite and kept by Cloudflare. *Why:*
   it's included free, there's nothing to install, and it's plenty for thousands of
   users. We talk to it in SQL, the standard language for asking databases questions.
5. **The in-app screens (Mini App).** The loom, "My rugs" and later the palace are web
   pages that Telegram opens inside its app. Cloudflare serves them as *static files*
   (files that are the same for everyone). Your phone downloads them and draws the rug on
   your phone. To learn *your* data, the page asks our Worker's **API** (a set of
   addresses like "give me habit 3"). Telegram attaches a signed note proving who you
   are, so nobody else can read your rugs.
   *Why web pages:* that's what Telegram Mini Apps are, and the mockups are already
   web pages, so the look carries straight over.
6. **Hosting.** All of the above lives on Cloudflare's **free plan**, at a free web
   address with HTTPS (`<name>.workers.dev`), which Telegram requires for Mini Apps.
   If we outgrow it, the paid plan is about $5 a month and nothing has to be rebuilt.

**Where things are stored:**
- **Interface:** static files on Cloudflare, downloaded to your phone when you open
  the app.
- **Your data:** the D1 database on Cloudflare.
- **Secrets** (the bot's token): Cloudflare's encrypted secret store, never in the code.
- **Messages:** Telegram's servers.
- **Rug pictures:** never stored. They're drawn fresh from the data each time.

**Why one language (TypeScript) for everything:** the rug-drawing code is needed in
two places, on your phone (the in-app screen) and in the Worker (the picture sent to
the chat). Writing everything in TypeScript lets both places share *exactly the same*
drawing code, so the rug always looks identical. TypeScript is JavaScript, the language
of web pages, plus "types", which catch mistakes before the program runs.

## 6. Technical decisions

| Decision | Choice | Why |
|---|---|---|
| Language | TypeScript | One language across the bot, the API and the in-app pages; shared rug drawing |
| Hosting | **Cloudflare Workers, free plan**: one Worker plus static files, a `workers.dev` address | Free; HTTPS included; the clock and the database are built in; $5/month upgrade path |
| Bot library | grammY, receiving updates by *webhook* (Telegram calls our Worker's address) | Mature, built for TypeScript, runs on Workers |
| Database | Cloudflare D1 (SQLite-based) | Free tier, nothing to run; SQL |
| Clock | One Cron Trigger, every minute (the free plan allows 5) | Reminders per user's local time, worked out from UTC |
| In-app pages | Plain TypeScript, a canvas for the scenes, HTML for text and buttons; a framework only if needed | The scenes are pixel drawings, not a complex interface; fewer tools to learn |
| Rug drawing | Shared code that paints into a **plain grid of pixels** (not a browser canvas). The phone copies the grid onto its canvas; the Worker turns it into a small PNG (an image file) for the chat | The same code works in both places, so the picture and the app always match |
| Chat picture size | The rug plus a little loom frame, scaled up 4–6× with crisp pixels, encoded as a palette PNG | Small and fast to make, sharp in Telegram |
| CPU budget | The free plan allows about 10 ms of computing per event. Measure the picture early (an early milestone); if it doesn't fit, upgrade to the paid plan (about $5/month) | The reward picture is never cut |
| Structure | One repository: `shared/` (rug drawing, rules), `worker/` (bot, API, clock), `web/` (Mini App) | Mirrors the map in §5, so it's easy to explain |

## 7. Data (in plain words)

- **User:** Telegram id, language, time zone, last call on or off, and a Stars balance
  field reserved for later.
- **Habit:** owner, daily step text, length in days, start date, reminder time,
  colorway, kind, status (weaving or finished), created and finished times.
- **Check-in:** habit, which day number, and when it was made. A gap is simply *the
  absence of a check-in* for a past day, so we store nothing for missed days.

Everything about a rug's look (rows, gaps, today) is worked out from these three
things. Nothing about the picture is stored.

## 8. Learning approach

- The owner doesn't write code. Claude builds; the owner follows the architecture.
- At each milestone, Claude explains in plain words what piece was added, where it
  lives, how it talks to the other pieces, and why that tool was chosen. These
  explanations are collected in `docs/learning-journal.md`, one entry per milestone.
- Milestones are small enough that each one can be seen working (for example: "the bot
  answers /start", "a reminder arrives", "the loom opens inside Telegram").
- The owner does the steps that need their own accounts: creating the bot with
  @BotFather and creating a free Cloudflare account. Claude guides each one.

## 9. v2: The palace (designed now, built later)

- Finished rugs leave the loom and are laid **upright** in the user's palace, one
  scrolling page built upward in the workshop style. Mockup E.
- Each finished rug opens the next space in a fixed order: garden terrace, then
  courtyard with pool, then iwan, then upper balcony, then more to design.
- Two figures stand beside each rug, matching the habit's *kind* (readers with books,
  a calligrapher with a page). Habits marked "something else" get a general scene:
  tea and music.
- A rug with gaps still finishes and still earns its space.
- v1 already stores `kind` and the finish time, so v2 needs no data changes.

## 10. Later: getting paid

Telegram Stars are Telegram's built-in currency for digital goods in bots and Mini Apps.
Possible items: extra colorways, extra scenes, new palace chapters. The basic product
stays free. v1 keeps a place for this (the user record and a separate list of
colorways and scenes) but builds no payment flow.

## 11. Constraints

- Telegram Mini Apps need an HTTPS address (`workers.dev` provides one).
- Stay within Cloudflare's free plan: 100,000 requests a day, about 10 ms of computing
  per event, and D1's daily read and write limits. Reminder checks must be one cheap
  query a minute, not a query per user.
- The bot's secret token must stay in Cloudflare's secret store, never in the repository.
- Reminders must use each user's own time zone, including daylight-saving changes.
- The scene, figure and rug art in the mockups is original. Keep it that way: no copied
  game art.

## 12. Left to the builder

- Deployment details and backups (export D1 regularly, e.g. weekly via a script).
- The fourth colorway and the exact rug pattern for each length (the pattern code in the
  mockups scales by width and height).
- Copy for bot messages in both languages (in the gentle tone of §1). The owner reviews
  the Persian.
- Test strategy.

## 13. Calls Claude made (owner: please check)

1. Day 1 is the day the habit is created; a check-in can be undone the same day.
   *(Owner decided: yesterday can be marked done until noon the next day.)*
2. Length is limited to 7–90 days.
3. The habit's *kind* is asked at creation (for the v2 palace).
4. The scene follows the reminder time: morning means the garden at dawn, otherwise the
   workshop at night.
5. Last call is a single 23:00 message for all habits still waiting, and can be turned
   off.
6. *(Owner decided: core.)* A rug picture is sent to the chat after **every** check-in
   and when a rug is finished; the app plays a weaving animation.
7. The bazaar "My rugs" screen (C) is v1. The miniature-style gallery (D) is dropped
   in favour of one style everywhere.
