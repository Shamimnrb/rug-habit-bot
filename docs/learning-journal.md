# Learning journal

Plain-language notes, one per milestone: what we added, where it lives, what it talks to, and why we chose it.

## 1. The project and its three parts

**What we set up.** A project folder, `rug-habit-bot`, with three parts that match the map in the design:

- `shared/`: the rules and drawings that both other parts need. For example, which rows of a rug are woven, and how each person's "today" is worked out from their time zone.
- `worker/`: the program Cloudflare runs: the bot's brain, the reminder clock and the API.
- `web/`: the screens that open inside Telegram.

**TypeScript and npm.** We write in TypeScript: JavaScript, the language of web pages, plus *types*, labels that say "this is a number" or "this is a date". The computer checks the labels before running anything, which catches many mistakes early. **npm** is the app store for code libraries. `package.json` is our shopping list (grammY for Telegram, Wrangler for Cloudflare, Vitest for tests), and `npm install` fetches everything on it.

**Why tests.** Every rule gets a small automatic test, written *before* the rule itself: "08:00 in Tehran is 04:30 world time". The test fails first, which proves it can catch a mistake, and then passes once the rule is written. Later, when we change something, the tests re-check every rule in about a second.

**The first rule we built: time.** A day closes at midnight *in your time zone*, and reminders come at 08:00 *your* time. Computers keep one world clock (UTC), so we convert. Daylight saving makes this tricky: in Berlin, on the last Sunday of March, 02:30 never happens because the clock jumps from 02:00 to 03:00. We decided a 02:30 reminder that day arrives at 03:00, once. There's a test for exactly that.

## 2. How a rug becomes a picture

**The rules.** `shared/rules.ts` answers one question for every row of a rug: *woven, gap, waiting, or not yet?* It only needs three facts: the day the habit started, which days you checked in, and the time where you are. Nothing about the picture is ever saved. It's worked out fresh from those facts every time, so it can never get out of step with your check-ins.

**The pixel grid.** A picture on a screen is a grid of tiny coloured squares. Our rugs are deliberately chunky, so the grid is small: about 70 squares wide. `shared/pixels.ts` paints the rug into this grid square by square. It uses a **palette**, a short list of colours, and each square just stores "colour number 7". That's how old video games stored their art, and it's why the files are tiny.

**One drawing, two places.** The same painting code is used:
- **on your phone**, where the in-app screen copies the grid onto the screen;
- **in the Worker**, which packs the grid into a **PNG**, a standard image file, and sends it to the chat.

So the picture in the chat and the rug in the app can never look different.

**The speed check.** Cloudflare's free plan gives each event about 10 milliseconds of computer time. Making a rug picture takes about 2–3 ms (we measured it), so it fits, with room to spare for the rest of the work.

## 3. Where your data lives

**The database.** Cloudflare **D1** keeps our data. Think of it as a few spreadsheets (called **tables**) that never get lost:

- **users**: one row per person: language, time zone, whether they want the 23:00 last call.
- **habits**: one row per rug: the daily step, how many days, start date, reminder time, colourway, kind.
- **checkins**: one row per woven row: *this habit, this day number, at this moment*.

We ask it questions in **SQL**, the standard language for databases, for example "give me every habit whose reminder time has arrived". The file `migrations/0001_init.sql` describes the tables. A **migration** is a recipe for building or changing the tables, kept in the project so every copy of the database is built the same way.

**A gap is stored as nothing.** We never write "missed" anywhere. If a past day has no check-in row, it's a gap. Fewer things stored means fewer things that can disagree.

**Rules inside the database.** The table refuses a habit longer than 90 days, and refuses to record the same day twice for one rug. Even if some other part of the code made a mistake, the data stays sensible.

**Indexes: why the clock stays cheap.** Every minute the clock asks "whose reminder is due *now*?" An **index** is like a book's index: the database jumps straight to the right rows instead of reading every habit. For each habit we store *the next time* its reminder should go out, so the question is a single quick lookup. That matters on the free plan, which limits how many rows we read per day.

## 4. How the in-app screen knows it's you

**The API.** The in-app screens don't open the database themselves. They ask our Worker at a few fixed web addresses (together called the **API**):

- `GET /api/me`: "give me my settings and my rugs"
- `POST /api/habits`: "start a new rug"
- `POST /api/habits/7/checkins`: "weave today's row on rug 7"
- `DELETE …/checkins/12`: "undo day 12"
- `PATCH /api/me`: "change my language or time zone"

The Worker checks every request against the rug's rules ("is that day's loom still open?") before touching the data, so the rules live in one place.

**The signed note from Telegram.** Anyone on the internet could call those addresses. So how does the Worker know the request is really *you*? When Telegram opens the app, it hands the page a note (called `initData`): "this is user 42". The note is **signed**: Telegram mixes it with a secret only Telegram and our bot know (the bot token) and attaches the result. If even one letter of the note is changed, the signature no longer matches. Our Worker redoes the mixing and compares. Notes older than a day are refused too.

**Why never trust the phone blindly.** The phone shows what it's allowed to do, but the Worker decides. If someone edits the app on their phone to weave last week's row, the Worker answers "that day's loom has closed", and nothing changes.

## 5. How Telegram talks to our code

**Updates.** Every time someone writes to the bot or taps one of its buttons, Telegram packs it into a small message called an **update**: "user 42 tapped the button labelled `c:7:12`".

**Webhooks.** Telegram needs to know where to deliver updates. We give it our Worker's address, `…/telegram/webhook`. Delivering to an address like this is called a **webhook**: Telegram calls *us* the moment something happens, instead of us asking "anything new?" over and over. That fits serverless perfectly: the Worker wakes, handles the one update, and sleeps again.

**The secret header.** The webhook address is public, so anyone could pretend to be Telegram and send fake taps. When we register the webhook, we also give Telegram a secret password. Telegram adds it to every delivery, and the Worker refuses anything without it.

**Buttons that carry data.** The "Done ✓" button under a reminder secretly carries a short label, like `c:7:12`: "check in rug 7, day 12". When you tap it, Telegram sends that label back to us. The Worker checks the rug's rules: is day 12 still open? Was it already woven?
- **New row:** it saves the check-in and sends the rug picture with "Row 12 woven."
- **Double tap:** nothing happens twice.
- **Old button from last week:** a gentle "That day's loom has closed — today's row is waiting."

**grammY.** The library that handles the Telegram plumbing: reading updates, making buttons, sending photos. We use it because it's widely used, well documented and runs on Cloudflare.

## 6. The clock that never sleeps

**Why a clock at all.** Webhooks only wake our Worker when *you* do something. But reminders have to arrive when you *don't*. So Cloudflare offers a **Cron Trigger**: an alarm clock that wakes the Worker every minute, even if nobody tapped anything. ("Cron" is an old Unix name for scheduled jobs; `* * * * *` means "every minute of every hour of every day".)

**Asking "what is due now?"** Checking every habit every minute would be slow and would eat into the free plan. Instead, whenever a rug is created or a reminder is sent, we write down the *next* moment it matters: "rug 7's next reminder: tomorrow at 08:00 Tehran time". Each minute, the clock asks the database one quick question: "which reminders are due at or before now?" A database **index** (like a book's index) makes that question fast even with thousands of rugs.

**Each wake-up does three jobs:**
1. **Finish rugs.** At noon the day after a rug's last day (when even yesterday's grace has closed), the rug is finished and the full picture is sent, exactly once. If you weave the very last row yourself, it finishes right then.
2. **Reminders.** All your rugs due at the same minute share *one* message with a button for each, plus a "yesterday" button until noon. Rugs you've already woven today are skipped.
3. **Last call at 23:00.** Only if a row is still waiting today; otherwise you hear nothing.

**Moving the alarm before ringing it.** Before sending, the clock first moves each reminder to tomorrow. If sending is slow or fails, you never get the same message twice.

**When someone blocks the bot.** Telegram answers "403 Forbidden". The clock notes that person as away, stops their reminders, and carries on with everyone else. One person's problem never stops the clock. If they send /start again, their reminders come back.

## 7. The screens inside Telegram (the Mini App)

**A web page in a phone window.** The "Open my rugs" button opens a **Mini App**: an ordinary web page that Telegram shows inside the chat. Web pages are made of three languages, each with one job:
- **HTML**: the skeleton ("there's a title, a button, a picture").
- **CSS**: the look ("the button is madder red with a chunky pixel shadow").
- **JavaScript**: the behaviour ("when you tap, ask the Worker to weave a row, then play the animation").

We write the behaviour in **TypeScript** (JavaScript plus labels that catch mistakes early), and a tool called **esbuild** turns it into one plain JavaScript file the phone can run. That step is the **build**: `npm run build:web` puts the finished files in `web/dist`, and Cloudflare serves them from the same Worker as the API.

**Where things live.** The page itself (the UI) is just files on Cloudflare's network. Your rugs and check-ins live in the D1 database. When the page opens it asks the Worker "who am I and what are my rugs?" (`GET /api/me`) and draws them. Nothing important is kept on the phone, so you can open it on any device.

**Left to right, right to left.** In Persian the whole page flips: the browser does this for us when we set `dir="rtl"` on the page, and we switch to the Vazirmatn font. Your own step text gets `dir="auto"`, so a Persian step inside an English page (or the other way round) still reads correctly.

**Your clock, not ours.** The first time you open the app, the page tells the Worker your phone's time zone. From then on "today", "yesterday until noon" and "23:00" are always *your* today and *your* 23:00.

**Screens and addresses.** The part of the address after `#` picks the screen: `#/rugs` (my rugs), `#/rug/7` (the loom for rug 7), `#/new`, `#/settings`. Telegram's own back arrow takes you back to "My rugs".

## 8. Where the screens live, and why that keeps it free

**Three places, three jobs.**
- **The screens (static files):** `index.html`, `styles.css` and `app.js` never change between people. Cloudflare copies them to its servers around the world and hands them out like printed leaflets. Serving them costs nothing and doesn't wake our code.
- **The drawing (your phone):** the scenes, the rug and the weaving animation are painted by *your phone*, on a `<canvas>` (a blank grid of pixels a web page can paint on). The phone runs the same rug-drawing code the Worker uses for the chat picture, so the rug in the app and the rug in the chat always match.
- **The data (the API + D1):** the only thing the phone asks the Worker for is the data: "my rugs" and "weave row 12". That's a tiny bit of work each time.

**Why that split keeps it free.** Cloudflare's free plan counts how many times our Worker wakes and how much thinking it does each time. Because the heavy painting happens on the phone and the screens are plain files, the Worker only does small jobs: check the note, read or write a few rows, answer. The one heavier job, painting the PNG for the chat, takes about 3 milliseconds, well under the free plan's limit.

**My rugs, New rug, Settings.** My rugs is the bazaar: up to three rugs hang from the rail (finished ones get their fringes tied). New rug asks for one small daily step, how many days (7 to 90), a reminder time, the colours and the kind of habit; inside Telegram the big button at the bottom says "Start weaving". Settings switches the language (the whole page flips), the time zone and the 23:00 last call.
