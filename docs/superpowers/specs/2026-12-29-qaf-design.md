# Qaf (قاف): a goal app about who you are becoming. Design

*Date: 2026-12-29 · Status: approved by the owner, with the smaller first release "Qaf 0" (§2a)*
*Research behind it: `docs/superpowers/specs/2026-12-29-goal-research-notes.md`*

## 1. Intent

Qaf is a Telegram mini app and bot for long goals, a sister to Raj (رج). Its story is Attar's
*Conference of the Birds* (منطق‌الطیر): the hoopoe (هدهد) gathers the birds, hears their excuses, and leads them
on a long road to Mount Qaf to find the Simorgh. At the end, thirty birds (سی مرغ) look into the Simorgh and see
themselves. The point of the journey was never to arrive somewhere. It was to become someone.

That is the view of goals this app is built on. The goal is not "run 10 km". It is "become someone who takes
care of their body". It is not "pass the exam" or "play well". It is "become someone who does what they have
*chosen* to do with care and responsibility". Research backs this up (see the
research notes): identity framing ("be a voter" vs "vote"), self-chosen goals (self-determination theory), feared
and hoped-for possible selves, if-then plans and progress monitoring all improve how often people reach goals.

**But the becoming must rest on real, measurable steps (owner).** The "someone who…" spirit lives in a **pledge**
(پیمان), a promise to yourself. The **mountains** under it are tangible, measurable goals ("run 10 km by next
summer"), with concrete **stations**, so nobody fills the road with wishes. The pledge says *who*; the mountains
say *what, and how you'll know*.

**The three movements (the app's spine).** A simple idea the owner holds dear says that a healthy person
(1) **knows** their values and goals, (2) **moves** in their direction, and (3) **returns** to the road after
drifting off it. (This matches values-based therapy such as ACT, and research on self-compassion: people who
treat a lapse kindly are more likely to try again.) Qaf is built around these three:
- **Know:** the hoopoe's questions and the pledge.
- **Move:** mountains, stations and tasks.
- **Return:** a gentle way back after drifting (§5, "Coming back"), never a punishment for leaving.

**Why it exists (the owner's goals):**
1. A goal tool the owner wants to use herself.
2. A second app built with the Raj playbook (`docs/mini-app-playbook.md`), and more learning along the way.
3. A give-and-take with Raj: daily habits are woven in Raj, and the long goal they serve lives in Qaf.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- A guided first journey with the hoopoe: deep questions before the first pledge and mountain.
- Pledges: a person's own definition of who they are becoming ("someone who…"), written as a promise to themselves.
- Several mountains per pledge. Each mountain is a **measurable goal** with a clear "how will I know I've
  arrived?" and a target date.
- Stations on each mountain: concrete, checkable milestones.
- Tasks under a station: one-off, weekly or every-two-weeks steps.
- Letters to your future self: the wizard's answers are kept, can be re-read, and can be updated. Old versions
  stay, so you can see where you stand now.
- Story tips (✦) that teach curious people, Persian and not, who the hoopoe, the Simorgh and Attar are.
- Persian first, English second. Owner dashboard, feedback button and privacy page as in Raj.

**Phase 2 (designed now, built after v1 works): the bridge to Raj.** Attach Raj rugs (daily habits) to a
mountain. The mountain shows them at its foot.

**Non-goals (v1)**
- AI of any kind. The app never interprets what people write. It only shows their own words back, next to
  the question and the date (see §6).
- Sharing a mountain publicly, groups and friends. Possible later. Research warns that announcing identity goals
  can backfire, so sharing will always be optional.
- Payments.
- Rostam's Haft Khan (هفت‌خوان). It is kept as a future app of its own (`docs/next.md`).

**Anti-goals (failure even if it "works")**
- A productivity dashboard full of percentages and red overdue badges.
- Guilt: no "you failed", no shaming for a late station. Giving up or changing a station is a normal, gentle
  action. In the story many birds stop on the way, and the story doesn't blame them.
- A wizard that locks people out: deep questions are invited, never forced.
- Mixing stories: no Shahnameh in Qaf. One story, one picture.

## 2a. What ships first: Qaf 0

Three reviewers (a designer, a project manager and a disciplined long-goal user) read the full design. They agreed
it is too big for a first release, that the picture would sit still for weeks, and that a **weekly review** is what
actually carries people to long goals. The owner chose a smaller first release. **The rest of this document is the
full design. Qaf 0 builds only the part below. Where Qaf 0 differs from a later section, this section wins.**

**In Qaf 0**
- **The hoopoe's questions for one life area** on the first run. The very first screen offers both "five quiet
  minutes with yourself" and "make a mountain now, go deeper later". Every keystroke is saved, so a swipe that
  closes the app loses nothing. Progress shows in the story (the birds gathering one by one).
- **One pledge and one mountain.** A second area, a second pledge and a second mountain are offered after the first
  mountain exists. *(Builder's call:* a small limit, such as 3 pledges and 3 mountains.)*
- **Stations** the person marks reached, with undo.
- **The weekly hoopoe check-in** in the bot, on a weekday and time the person picks: "Still on the road to «…»?
  Next station: «…»", with three buttons: **"On the road"**, **"Reached the station"**, **"I drifted"**.
  - It replaces tasks for now and carries the "return" movement: "I drifted" brings the birds to the shelter, shows
    the pledge and the if-then plan, and offers "Back on the road". No guilt in any wording.
  - Every answered week leaves a **footprint or feather** on the path, so the picture has quiet life between
    stations.
  - No answer for two weeks in a row brings the gentle return message once, then nothing more until the person
    answers.
- **An optional number** on a mountain (for example km per week). It is logged from the check-in or by sending a
  number to the bot, and shown on the mountain as a quiet trend line. No percentages.
- **The mountain picture**, still (no flight animation), the same drawing in the app and in the bot's PNG: path,
  stations, mist, peak, birds, footprints, shelter.
- **Letters** with versions, re-readable and editable, encrypted (§10). They come back only when a station is reached
  and at the peak. **"Who don't you want to be?" answers never come back unasked**; only the person opens them.
- **A home screen**: one mountain range per pledge, swiping between peaks. The path climbs in one direction in
  both languages (not mirrored). *(Builder's call:* layout, decided with screenshots.)*
- **Story tips**: at most one per screen, at least at the hoopoe's first appearance and at the peak.
- As in Raj: Persian first, privacy page, owner dashboard, the two-way «پیام به سازنده» button, time zones.

**Later (after Qaf 0 proves the idea)**
- Tasks (one-off, weekly, two-weekly, with ends) and the "Did you reach this station?" logic (§7).
- Several mountains under one pledge, and merging pledges.
- The birds' flight animation, the small-area wording rule (§5).
- Letters at six months, Nowruz and Yalda (§6).
- An optional "witness": one person who gets a short monthly line the person approves.
- The bridge to Raj (§9).

**What success looks like in the first month**, with 10 to 20 invited people:
- 60% finish the hoopoe's questions (or knowingly choose "later");
- 50% save a mountain with a real "how will I know" line;
- 30% answer a weekly check-in or mark a station in weeks 3 and 4;
- the owner herself uses it every week;
- and five people, asked by hand, say whether the questions helped.

The dashboard gets the matching funnel, "came back in week 2 / week 4", and answers and skips per question (counts
only, never text).

## 3. The words (the model)

| Qaf word | What it is | Example |
|---|---|---|
| **Pledge** (پیمان) | Who you are becoming, written as "someone who…": a promise to yourself. Not measured. | «کسی که به بدنش اهمیت می‌ده» |
| **Mountain** (کوه) | A measurable goal under a pledge: what, how you'll know you've arrived (a number, an event or a date), and a target date. | «تا تابستون بعد ۱۰ کیلومتر بدوم»، «یه نمایشگاه کوچیک از نقاشی‌هام» |
| **Station** (ایستگاه) | A concrete milestone on the mountain. Reached or not, by the person's own word. | «۵ کیلومتر بی‌توقف»، «۱۰ تا تابلوی تموم‌شده» |
| **Task** (کار) | A step under a station: one-off, weekly or every two weeks. | «ثبت‌نام باشگاه دو»، «هر هفته یه طرح تازه» |
| **Excuse** (بهانه) and **plan** | What has held you back, and an if-then plan for it. | «اگه شب خسته بودم، فقط ۱۰ دقیقه راه می‌رم» |
| **Letter** (نامه) | An answer to one of the hoopoe's questions, kept with its date. Has versions. | «کی نمی‌خوای باشی؟ (بدن)» |
| **Rug** (from Raj, phase 2) | A daily habit woven in Raj, attached to a mountain. | «هر روز ۲۰ دقیقه طراحی» |

One pledge can hold mountains from several life areas. For example, a pledge "someone who does what they
chose with care" can hold a work mountain and a music mountain. If life changes course (a move, a new job), the
pledge stays. Only the mountain under it changes.

**Keeping mountains real** *(designer's call)*: a mountain can't be saved without its "how will I know I've
arrived?" line and a target date. The hoopoe helps with a gentle check ("Could someone else see that you've
arrived?") and examples, but never judges the answer.

## 4. The first journey: talking with the hoopoe

A wizard in the mini app, written as a conversation with the hoopoe. One question per screen, with room to write.

1. **Welcome.** The hoopoe: "If you can, find five quiet minutes alone, and answer these." (A ✦ tip: who the
   hoopoe is.) A "later" button is always there.
2. **Life areas.** Pick one or two: body and health · work and study · art and making · the people in my life ·
   something else (free text).
3. **For each area:**
   - "Who don't you want to be?" (the feared self)
   - "Who do you want to be?" (the hoped-for self)
   - "What does an ordinary day of that person look like?"
4. **The birds' excuses.** The hoopoe tells how the nightingale couldn't leave its rose, and asks: "What has held
   you back until now?" Then: "When that happens, what will you do?" (an if-then plan).
5. **The pledge.** Write the "someone who…" line, a promise to yourself (the hoped-for answer is offered as a
   starting point to edit).
6. **The first mountain.** A measurable goal under the pledge: what, how you'll know you've arrived, a target date,
   and the first **2 or 3 stations**. The rest of the road stays in mist until you get there.

Rules:
- Every step can be skipped, and the whole wizard can be left and resumed. A person can make a mountain straight
  away and do the deep questions later. The wizard can also be run again any time (for example at Nowruz).
- Each answer is saved as a letter (§6) as soon as it is written.
- **Two areas, how many pledges?** *(Designer's call.)* The wizard offers one pledge per chosen area, and the
  person can merge them into one.
- **The questions will change (owner).** Nobody knows yet which questions work best, so the questions are kept as
  data (a list in `shared/`, each with an ID, both languages and an order), not hard-wired into screens. They can be
  improved later from research and from counts: the dashboard shows how many people answer or skip each question
  (counts only, never text).
- **Running the wizard again** (for example at Nowruz) adds a new **version** of each letter it touches (same
  question, same area). It never starts a separate set.
- *Builder's call:* exact wording, how many screens, and the order of small steps, all in both languages.

## 5. The mountain and its picture

**One drawing, two places.** As in Raj, one drawing in `shared/` paints the mountain in the app and the PNG the
bot sends, so they never disagree.

- A Persian-miniature mountain (flat, stacked, tiled colours), drawn in the same chunky pixel style as Raj,
  with Qaf's own palette: dawn colours such as lapis, turquoise, saffron gold, rose and ivory.
  *(Builder's call, decided with mockups the owner reacts to.)*
- **Stations** sit on a winding path up the slope, spaced evenly whatever their number.
- **The birds** stand at the last station reached. Before the first station, they wait at the foot.
- **Reached stations:** the path behind them is coloured in.
- **Planned stations** ahead show as small marks on the path.
- **Unplanned road:** the slope above the last planned station is in mist. The **peak** always shows through the
  mist, faintly.
- **Small-area rule** (Koo & Fishbach): in the first half of the planned stations, the picture and words
  stress the road behind ("3 stations reached"). In the second half, they stress the road ahead ("2 stations
  to go").
- **Reaching a station:** the birds fly up to it in a short animation in the app. The bot sends the new picture
  with a kind line, then the hoopoe asks: "What is the next station?" (or "Is this the peak?").
- **The peak:** the mountain's goal is reached, by its own "how will I know" line and the person's word. At the
  peak, the birds look into a lake or mirror and see themselves. The app shows the pledge's first "Who do you want
  to be?" letter beside today's, and asks: "Are you more that person now?" The mountain is then kept, finished, in
  a collection under its pledge.
- **Coming back** (the third movement): when no station has been reached and no task done for a while, the birds
  rest in a caravanserai-like shelter on the slope instead of standing on the path. Nothing is lost. The hoopoe
  sends one kind message with the pledge and the mountain's if-then plan, and a single "Back on the road" button
  that offers one small next task. Coming back is celebrated as much as reaching a station.
- **Changing course:** a mountain can be swapped under the same pledge (when life changes course). A station can be edited, moved, removed, or set aside ("this is no longer my road").
  A mountain can be set aside too. Nothing is ever marked "failed".
- **Undo:** reaching a station can be undone (in case of a mis-tap).

## 6. Letters to your future self

- Every wizard answer is a letter: the question, the life area, the date and the text.
- **Letters and pledges** *(designer's call)*: letters belong to the person and are tagged by area. A pledge
  remembers which letters it was born from (one or more areas when merged), and its mountains share them. The six-month
  letter, the station letter and the peak mirror use them. At the peak, the mirror shows the **first version** of
  its "Who do you want to be?" letter(s) beside the latest.
- **Excuses and if-then plans** *(designer's call)*: a plan belongs to the mountain it was written for. It shows on
  the mountain screen, and comes back in the "no station for a while" letter and, now and then, with that
  mountain's task reminders ("Remember your plan: if…, then…"). Research says plans work best when the "if"
  moment brings them to mind.
- **Versions:** updating a letter makes a new version. Old versions stay, and can be read side by side
  ("Nowruz 1406 / Mehr 1406").
- **The app never interprets text.** It only shows a whole letter, quoted, next to its question and date, in the
  hoopoe's voice: "At Nowruz 1406, answering 'Who don't you want to be? (body)', you wrote: «…» What would you say
  now?" With the question and date always beside it, it always makes sense without AI.
- **When letters come back:**
  - when a station is reached;
  - six months after a mountain was made;
  - at Nowruz and Yalda;
  - when no station has been reached for a while (gently, no blame; *builder's call:* how long);
  - at the peak, in the mirror.
- A person can read all their letters any time, edit them, delete one, or delete all.

## 7. The bot (chat first)

As in Raj, the bot does the small acts and the app is for looking, writing and editing.
- **Task reminders:** weekly and two-weekly tasks get a reminder on their day, with a "Done ✓" button. One-off
  tasks can have a date. *(Builder's call:* reminder time chosen per task or one time per person.)*
- **"Did you reach this station?"** *(designer's call)*: a person can mark a station reached any time. The bot
  asks "Did you reach this station?" ("Yes, I'm here" / "Not yet") when its one-off tasks are all done. Repeating
  tasks can have an optional end (a date or a number of times), and then they count too. A station with only
  open-ended repeating tasks gets the question gently once a month.
- **Pictures** of the mountain after a station is reached.
- **Letters** coming back (§6), with a button that opens the letter in the app.
- **Fresh starts:** at Nowruz, a gentle invitation to re-read your letters or start a new mountain.
- Everything in the person's own time zone and language, as in Raj.

## 8. Story tips (✦)

- Small ✦ marks beside story words (the hoopoe, the Simorgh, Qaf, the seven valleys, Attar, the thirty birds).
- Tapping one opens a small card: two or three plain lines, in Persian or English, and one verse of
  *Manteq al-Tayr* with a translation.
- Only curious people find them. They never block anything.
- *Builder's call:* the exact list and texts. Verses must be quoted correctly from a reliable edition, and English
  translations must be public domain or our own.

## 9. The bridge to Raj (phase 2)

- Both bots see the same Telegram user ID, so no account linking is needed.
- The Qaf Worker talks to the Raj Worker through a Cloudflare **service binding**: a private line between two
  Workers on the same account, not reachable from the internet. Raj gets one or two small internal endpoints:
  "list this person's rugs" and "summary of this rug" (rows woven, days, finished or not).
- In Qaf, a mountain's screen gets "Attach a rug from Raj". Attached rugs show at the mountain's foot as small
  rugs with their woven rows.
- **Always optional (owner).** Qaf works fully without Raj, and nobody is ever required or pushed to use Raj.
  Someone who wants to can set a goal and attach some habits to it. Only people who use both bots see the attach
  option, plus at most one quiet line for others ("Want daily habits for this mountain? Raj weaves them as rugs.").
- Privacy: Qaf shows only the person's own rugs back to themselves, and stores only the link (mountain ↔ Raj
  habit ID), not habit text.

## 10. Data and privacy

*v1 is purely Qaf (designer's call): no changes to Raj until phase 2, which gets its own short plan. A later
migration adds the mountain ↔ Raj rug links.*


- Kept: mountains, stations, tasks, letters (with versions), excuses and plans, language, time zone.
- **Letters are encrypted at rest (owner's decision).** Letter text, excuses and plans are stored encrypted
  (AES-GCM through the Worker's Web Crypto) with a key that lives only in Cloudflare secrets, never in the repo or
  the chat. A copy of the database alone reveals nothing. The Worker decrypts only to show a person their own
  letters or to send one back to them. Mountain lines, stations and tasks are not encrypted (*designer's call*:
  they are short labels the bot needs for reminders). The privacy page says plainly what is encrypted and what
  isn't, and is honest that the key guards against a leaked database copy, not against the people who run the
app; the maker still promises never to read letters. Built in from day one: a key version on every encrypted row
so the key can be changed later, an offline backup of the key kept by the owner (losing the key means losing every
letter), and decrypted text never written to logs or error reports.
- Letters are personal. Only their owner ever sees them. They are never shown on the owner dashboard, in logs or
  in data files. Deleting is one tap: one letter, all letters, or everything.
- The `/privacy` page (Persian, then English) says this plainly, as in Raj.

## 11. Owner dashboard and feedback

As in Raj (`worker/admin.ts`, `web/src/screens/dashboard.ts`):
- Totals and a funnel: opened app → started the wizard → finished the wizard → first mountain → first station
  reached → a letter re-read.
- Daily charts, each with a plain sentence saying what one bar counts.
- Never names, IDs, mountain lines or letter text.
- A «پیام به سازنده» button that sends a message to the owner through the bot, two-way, as in Raj's feedback
  design (`docs/superpowers/specs/2026-12-24-feedback-design.md`).

## 12. Language and calendar

- Every string in `fa` and `en`. Right-to-left layout first. Persian digits in Persian.
- Dates in the Persian solar calendar in Persian, Gregorian in English. Nowruz and Yalda are dates the app knows.
- Fonts as in Raj: Lalezar for display, Vazirmatn for body (an English display font to match, builder's call).

## 13. Approaches considered

| | Approach | Trade-off | Decision |
|---|---|---|---|
| A | **Qaf as its own bot and repo, with a bridge to Raj** | More work, two bots to keep. Each app keeps its own story, and Qaf works without Raj. | **Chosen by the owner** |
| B | Qaf as a new section inside Raj | Fastest, with habits linked for free. But the rug workshop and the birds' journey get mixed, and Qaf loses its own name and bot. | Not chosen |
| C | Qaf fully separate, with its own simple habits | Simplest structure. But it loses the Raj give-and-take and rebuilds part of Raj. | Not chosen |

Other choices made in the conversation:
- Progress moves by **stations**, not by daily acts, because tasks can be weekly or every two weeks (owner).
- **One mountain = one future self**, which can hold stations from several goals (owner).
- **A deep wizard first**, but skippable (owner asked for depth; skipping is my call so nobody is locked out).
- **Letters stay and come back, with versions** (owner).
- **Only the Simorgh story.** Haft Khan becomes a future app (owner).
- **Story tips** for curious readers (owner).
- **Pledge above, measurable mountains below** (owner): the becoming lives in the pledge; mountains and stations
  are tangible.
- **Know, move, return** as the app's spine (owner).
- **"Five quiet minutes"** invitation at the start, and wizard questions kept as data so they can improve (owner).

## 14. Stack

Exactly Raj's (see the playbook): one Cloudflare Worker (grammY bot on a webhook, JSON API, the app page,
`/privacy`, a cron every minute), D1 with numbered migrations, a vanilla-TypeScript mini app built by esbuild into
one HTML file, `shared/` for rules, drawings and words, vitest tests first. Its own GitHub repository and its own
bot from BotFather, which the owner creates herself. Secrets only in Cloudflare secrets.

## 15. Left to the builder

- Exact copy in both languages (owner reviews it).
- The palette and drawing details, settled with Playwright screenshots in Persian and English that the owner
  reacts to before anything ships.
- Limits (how many mountains, stations, tasks, letter length), chosen to be generous and to keep the free plan.
- How long "no station for a while" is before a gentle letter comes back.
