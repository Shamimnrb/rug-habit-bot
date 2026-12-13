# Intro video: a habit woven into one rug

## Intent
A short intro video for @RajHabitBot, for Telegram and Instagram (stories, reels), that shows what the app is for:
building a habit. The whole video happens on one rug on its loom. The rug is woven row by row as the story goes,
and when the video ends the rug is finished. The message is the app's own: a small thing done every day becomes
something lasting, the way knots become a rug.

## Goals
- Everything in the app's pixel and knot style: the loom, the knots, the colours (shared/palette.ts and the dyes in
  shared/designs.ts), the gold weaving line, the arch and cypresses. No painted or AI-made pictures.
- Clearly about habits: pick one small thing, do it daily, a row per day, a missed day is not the end, it adds up.
- English first; a Persian version from the same score (same frames, Persian captions in Vazirmatn/Lalezar).
- Readable without sound (captions carry the story); sound makes it nicer.

## Non-goals
- No voiceover. No AI video or image generation (no credits spent). No screen recording of the real app.
- Not a tutorial of every screen.

## Anti-goals
- Looks unlike the app (smooth vector art, photos, a different palette).
- Captions too small or too fast to read on a phone.
- The rug finished in a way that doesn't feel earned (it should visibly grow the whole time).

## Decided (with the owner)
- A rug wider than the app's 52 knots, made for the video, so pictures and words can be woven into it.
- Ending: "Wow!" woven into the rug, and small pixel people under it clapping. No "بابا باریکلا".
- Two versions, English and Persian.
- Built in code, frame by frame, music synthesized in code. Approach chosen over Kling/AI video (credits,
  no knot-accurate weaving, off-style) and over screen recording (can't tell the one-rug story).

## The film (my call, approved as proposed)
Vertical 9:16, 1080×1920, about 35 seconds, 30 fps. The loom in the middle of the frame, inside the app's arch with
cypresses; captions above the loom. The rug weaves bottom-up with the gold line moving knot by knot across each row.

| Part | On the rug | Caption (EN) |
|---|---|---|
| 1 | Empty loom, the first rows (border) | Good habits are woven, not wished for. |
| 2 | A small book is woven | Pick one small thing. |
| 3 | Rows one after another; a small Telegram reminder bubble pops beside the loom | Do it, weave a row. Every day. |
| 4 | One row is left as bare warp, then weaving goes on | Missed a day? The rug keeps going. |
| 5 | The main picture appears in the middle of the rug | Day by day, it becomes something. |
| 6 | Rug finished, "Wow!" woven in, pixel people clapping below | Your habit, woven. → @RajHabitBot |

Persian captions follow the app's spoken tone (to be written with the owner's copy style; drafts in the plan).

## Sound (my call)
A calm piece with a Persian feel (santur-like plucked notes over a drone), synthesized in code; a soft tick for each
row woven; a small flourish at the finish.

## Constraints
- Deliver MP4 (H.264, AAC) 1080×1920, under ~15 MB so Telegram plays it inline.
- Text never smaller than ~48 px at 1080 wide; each caption on screen ≥ 2.5 s.

## Left to the builder
The exact rug width and layout, which picture is in the middle (a book in bloom fits "reading" and the story),
timing per part, the clapping animation, the music's notes.
