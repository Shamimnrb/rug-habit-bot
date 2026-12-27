# Cobwebbed rugs and the storeroom (design)

## Why
A rug "finishes" when its days run out, woven or not. Two people who stopped after 2 rows got the finished
picture and "Here's your rug", their rugs went to the gallery, and the owner got 🎉 for each. A rug someone left
should not count as finished, or as on the loom. The owner wants a left rug to *look* left: old, faded, cobwebs on
the loom (تار عنکبوت بسته). Raj's promise still holds: "Missed a day? The rug goes on." One miss is life; a run of
them is leaving.

## Rules (decided with the owner)
1. **A rug cobwebs** (status `abandoned`) when either:
   - a run of consecutive missed rows reaches **N = max(3, round(own rows / 7))** (7- and 21-row rugs: 3; 30: 4; 66: 9).
     Rows, not calendar days: a rest day of a weekday schedule is not a miss; kilim rows are not misses.
     A row counts as missed only once it is a `gap` (yesterday's row stays open until noon, as today).
   - its days run out with **fewer than 80% of its own rows woven** (own = all rows minus kilim).
     Days running out with 80%+ is the only way to finish (and weaving the last row with 80%+, as today).
   - *Builder's calls (from the builder check):* only the **current** run counts, the misses since the last woven
     row (or since dusting). A run someone already came back from never cobwebs, at launch or later. And a rug that
     has **already secured 80%** (woven ≥ ceil(0.8 × own)) never cobwebs: it finishes when its days end.
2. **Dust it off ("بتکون")**: only once per rug, only while the rug still has days left, and only while it can
   still reach 80% (woven + rows still to come ≥ ceil(0.8 × own)). Dusting puts it back on the loom; the missed rows
   stay missed; the run of misses counts again from the day it was dusted. A second cobwebbing is final.
3. **Where it lives**: while it can still be dusted, at the bottom of My rugs (cobwebbed, with the Dust button).
   Once it can't (days over, can't reach 80%, or already dusted once): in the **Storeroom (انباری)** — a small
   link under the gallery link, "Storeroom · 2", shown only when it holds a rug.
4. **Storeroom rugs** have a **"Weave it again"** button: a new rug with the same name, length, weekdays,
   reminder, design and category, starting today (a solo rug, even if the old one was in a group). The old rug stays.
5. **What changes for a cobwebbed rug**:
   - Looks faded and old, with cobwebs over the loom, in the loom view and in thumbnails.
   - No reminders. One gentle message the moment it cobwebs: while dustable "Your loom has gathered cobwebs 🕸️
     Dust it off whenever you're ready", with a button to the rug; when final (no dusting possible) a kinder line
     pointing to starting again. No finished picture, no celebration, no share card, no gallery.
   - Owner: no 🎉. Dashboard: a "Cobwebbed" number; it leaves "on the loom" and "finished" counts and the funnel's
     "finished a rug". The data files show status `abandoned`.
   - Groups: a cobwebbed member leaves the strip, the "2 of 4 wove" count, reminders' group lines and the live
     member count (so a group of all-cobwebbed rugs is closed to new joiners); dusting brings them back.
6. **Already wrong**: the 2 finished rugs under 80% become cobwebbed, silently, straight to the storeroom.
   **At launch**, rugs already past the rule cobweb **silently** (no message): the owner decided earlier not to
   message quiet people in bulk, and blocks follow mass messages. Only rugs that cobweb after launch get the message.

## Approaches
- Only fix the owner's numbers (🎉 and dashboard): cheap, but the weaver still gets "Here's your rug" for 2 rows. Rejected.
- Silence reminders after 3 misses, keep counting the rug: rejected by the owner ("we don't want to count it anymore").
- **Chosen: a real status** (`abandoned`) with the rules above, the cobweb look, dusting once, the storeroom and Weave again.

## Non-goals / anti-goals
- Not a punishment: no streak-loss language, no red. Copy stays gentle.
- No dusting more than once; no dusting a rug that can't become a real rug (the owner: a dusted rug with 3 of 10 rows would be ugly).

## Left to the builder
How the cobweb is drawn (canvas lines in the loom's corners, faded palette); copy in both languages; when the check
runs (the existing cron sweep plus on app load is fine).
