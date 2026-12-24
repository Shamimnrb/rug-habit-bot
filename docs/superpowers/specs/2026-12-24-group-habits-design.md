# Group habits (workshops) — design, project 1 of 3

Status: draft for the owner's review, 2026-12-24.
Background and research: `2026-12-24-sharing-workshops-notes.md` (same folder).

## Intent

Let a few people (typically 3–4) weave the same habit together, each on their own rug, side by side.
Why: research says feeling that you work *together* (even alone) raises persistence and interest
(Carr & Walton 2014), and starting with friends raises completion and maintenance (Wing & Jeffery 1999).
For Raj as a product, each invitation brings in a person who comes for a real person and a real habit:
growth without the unrelated crowd a general link brought.

This is project 1 of 3. Project 2 puts the daily board into a Telegram group; project 3 adds a supporter.
Neither is in scope here, but nothing here may block them.

## Goals

- A weaver can start a **group habit** from "My rugs", or turn an existing rug into one from its settings.
- They get one **invite link**; anyone who opens it can join with a couple of taps, even someone new to Raj.
- Everyone weaves **their own rug** of the same habit: same text, same length, same weaving days, same start.
- Someone who joins late begins at the group's current row. Rows before they joined are woven as **kilim**
  (گلیم): a plain flat-woven band, as real Persian rugs have at their ends. Kilim is not a gap.
- So everyone **finishes on the same day**.
- A member sees the others' rugs on the loom screen, with **"today N of M wove"**.

## Non-goals (this project)

- Telegram groups, the in-group board and per-weave lines in a group (project 2).
- Supporters / watchers (project 3).
- Open workshops for strangers, matching by category.
- One shared big rug woven in bands.
- Chat, comments or reactions inside Raj.

## Anti-goals (a failure even if it works)

- Making a solo rug any harder to start or weave. Nothing new appears in the solo path except one quiet
  second button on "My rugs" and one Share entry in a rug's settings.
- Showing who is behind. The board leads with how many wove, never ranks or lists who didn't.
- One member's gap or departure harming anyone else's rug.
- Sending more messages to people (block risk, seen in the data).

## The owner's decisions (as decided)

1. Each person weaves their own rug of a shared habit (not one big rug).
2. A late joiner starts at the group's row; earlier rows are kilim; all finish together.
3. Entry points: a second button beside "+ New rug" on "My rugs" ("Start a group habit"), and in a rug's
   settings a **Share** button whose "Invite to this habit" turns a solo rug into a group one.
   No question is added to the normal new-rug flow.
4. The invite link is Raj's own link (t.me/RajHabitBot?start=…), not a Telegram group link.

## How a person meets it

**Starter, from "My rugs"**
1. Taps "🧶 Start a group habit" (secondary style, under the red "+ New rug").
2. The same wizard as a new rug (step, days and weaving days, reminder, design). The last button reads
   "Start and get the invite link".
3. Their rug starts as usual; the loom opens with an **invite card** in the panel: the link, a Send button
   (Telegram's share sheet, like Invite a friend today).

**Starter, from an existing rug**
Settings (edit screen) → Share → "Invite to this habit". The rug becomes the group's first rug, keeping
all its rows. The same invite card appears on the loom.

**Invited person**
1. Opens the link. Telegram opens Raj.
2. Raj sends one message: *"{name} invited you to weave together: «{step}», {days} rows. You'd start at
   row {r}."* with a button **"Join"** (opens the app's join screen). A newcomer gets the intro film with
   this text as its caption instead of the usual welcome (one message, not two).
3. Join screen: the habit (read-only: text, length, weaving days), the rug's preview with its kilim band,
   then reminder time and design. Button "Join and weave". Their rug appears on their loom, today's row open.
4. The other members each get one line in their chat: *"{name} joined «{step}» 🧶"*.

**Every member, on the loom of a group rug**
Under the stats, a **workshop strip**: each member's small rug (their own design, kilim and rows as woven),
their first name under it, a small ✓ if today's row is woven. Above it: "Today 3 of 4 wove".
The weaver's own rug is first. Tapping another member's rug does nothing in this project.

## Rules

- **Shared fields** (habit text, number of rows, weaving days and their schedule history, start date,
  category) are fixed for every member once a second person has joined. Each member chooses their own
  reminder time, design and scene. Before anyone joins, the starter can still edit everything.
- **Kilim:** a joiner's rows whose date is before the day they joined. Kilim rows are not woven, not gaps,
  not "to go", and never checkable. Stats show woven / gaps / to go over the remaining rows only.
- **Counts with kilim:** a rug's summary counts only its own rows. The finished line reads
  "{woven} of {own} rows woven" where own = rows minus kilim, and the gallery adds "joined at row {r}".
  The halfway moment is the middle of the person's own rows.
- **Joining window:** a link works while at least 3 rows are left to weave (counting today). Otherwise the
  message says the group is nearly finished, and offers "+ New rug" instead.
- **Group size:** no limit (owner's decision: "no cap, let's see what happens"). The dashboard shows group
  sizes so we can revisit.
- **Joining twice:** someone already in the group who opens the link again is taken to their rug.
- **Leaving:** deleting one's own group rug leaves the group; the others are not told and lose nothing.
  A member can also "Leave the group" from settings: their rug stays, becomes solo, keeps its rows and kilim.
- **Starter leaving** changes nothing for the others; there is no owner role after the first join.
- **Time zones:** rows are local dates, as today. Each member's "today" is their own; the strip shows each
  member's status for their own today. Members far apart may see a row's ✓ arrive "early" or "late"; fine.
- **Finishing:** each rug finishes on its own schedule as today; since dates are shared, all finish on the
  same local date. The finished message adds one line: "{n} of {m} rugs in your group are finished."
- **Privacy:** members see each other's first name (from Telegram), the shared habit text, and their group
  rug's rows. Never their other rugs, never anything else.
- **Reminders** stay one per day per person (last call stays off by default). The reminder for a group rug
  adds one line when others already wove: "2 of your group already wove today." No new message types.

## Approaches considered

- **Own rug of a shared habit** (chosen) vs **one big rug in bands** (lovely keepsake, but one person's gaps
  mark everyone's rug, and joining or leaving mid-way is awkward; may return later as a special
  short-challenge mode).
- **Late joiner: kilim from the group's row** (chosen) vs **own row 1** (simpler, but the board mixes row
  numbers and there is no shared finishing day).
- **Invite through Raj's link** (chosen) vs **a Telegram group as the entry** (bots cannot create groups;
  a group-first flow makes every member set one up and lets non-members in). The group returns in project 2
  as a layer on top.

## What changes (for the builder)

- **Data:** a `workshops` table (id, invite code, created_by, created_at); on `habits`, `workshop_id` and
  `joined_on` (local date; null for the starter). Kilim = rows dated before `joined_on`.
- **Rules:** a new row status `kilim` in `shared/rules.ts` (`RowStatus`), and summary counts that skip it.
  Every renderer draws it: the knotted rug in `shared/pixels.ts` and `web/src/poster.ts` (loom, thumbs,
  gallery, share card, the Worker's picture). Kilim look: plain ivory/natural flat weave with two thin
  stripes in the rug's border colour, no knots; matches the warp/fringe area.
- **Bot:** `/start ws_<code>` payload (beside `inv_`), the invitation message, joined lines, the reminder
  line, the finished line. A joiner's `invited_by` is set like `inv_` so the dashboard counts them.
- **API:** create a workshop (from new or existing rug), read a workshop by code (for the join screen),
  join, leave, and the strip data with the habit view.
- **App:** second button on "My rugs", wizard final button text, invite card on the loom, Share in settings,
  join screen (route `#/join/<code>`), workshop strip, leave. All text in English and Persian.
- **Dashboard / files:** a tile "Group habits: N groups, M people, largest group K"; a `group` column in the rugs file.

## Left to the builder

Layout details of the strip and invite card (follow the app's existing cards and pills), the invite code
format (like `inv_`: 8 lowercase letters/digits), table and route names, and how the strip fits on small
phones (it scrolls sideways past 4).

## Calls I made (for the owner to check)

- Joining closes with fewer than 3 rows left.
- The joiner chooses reminder and design (2 short steps), not reminder only.
- Members are told when someone joins; nobody is told when someone leaves.
- No per-weave messages in this project; instead one line in the existing daily reminder.
- Shared fields lock once a second person joins.
- A newcomer's first message is the intro film with the invitation as its caption.
