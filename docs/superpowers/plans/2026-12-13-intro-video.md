# Intro Video Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two ~35 s vertical MP4s (English, Persian) in which one wide rug is woven row by row on the app's loom, telling the habit story, ending with "Wow!" woven in and pixel people clapping.

**Architecture:** A pure TypeScript score (`video/woven/score.ts`) maps time → rows woven, captions, overlays. The rug pattern (`video/woven/rug.ts`) reuses `shared/emblems.ts` and the dye colours. A browser page bundled with esbuild draws any frame on a canvas (fonts from the app), Playwright steps through frames and saves PNGs, a Node synth writes the soundtrack WAV from the same score, ffmpeg muxes MP4.

**Tech Stack:** TypeScript, esbuild, Playwright Chromium (pre-installed), ffmpeg, vitest (shared project).

**Spec:** `docs/superpowers/specs/2026-12-13-intro-video-design.md`

## Global Constraints
- Pixel and knot style only: knots as in `web/src/poster.ts` `drawKnotRug` (knot + darker shade outline), colours from `shared/designs.ts` `C` / `shared/emblems.ts` `K`. No smooth vector art, no AI images.
- 1080×1920, 30 fps, H.264 + AAC, each file < 15 MB.
- Captions ≥ 48 px, each on screen ≥ 2.5 s; Persian in Vazirmatn/Lalezar (as the app), English in Lalezar.
- Video files are outputs, not committed (written under `video/woven/out/`, git-ignored).
- All video code lives in `video/woven/` so the older experiments in `video/` stay untouched; `video/*/out/` is already git-ignored.

## Review Focus
- A caption's text overflowing 1080 px (long Persian line) → must wrap inside the frame margins.
- The last frame: rug 100% woven, nothing half-drawn.
- The gap day stays bare warp to the end (it is honest, as in the app).
- Audio and video the same length; ticks land on rows.
- Persian caption rendered right-to-left with joined letters (canvas `direction = 'rtl'`).

---

### Task 1: The score and the rug
**Files:** Create `video/woven/score.ts`, `video/woven/rug.ts`; Test `test/shared/video.test.ts`.
**Produces:**
- `DAYS = 35`, `GAP_DAY = 12`, `FPS = 30`, `DURATION = 35` (seconds).
- `rugAt(t: number): { day: number; col: number }`: days fully woven and knots across the current row at time t; weaving runs from t=1.5 s to t=29 s, row by row, steady.
- `captionAt(t: number, lang: 'en'|'fa'): string | null` from `PARTS: { from: number; to: number; en: string; fa: string }[]` (6 parts, texts below).
- `reminderAt(t)`: 0..1 visibility of the reminder bubble (part 3); `cheerAt(t)`: 0..1 for the ending.
- `rugPattern(lang): { w: number; h: number; color(x, y): string }`: 100 knots wide, `DAYS × 4` knot-rows tall; bottom → top: border, a sprout (part 2), florets, the big tree of life (2× `treeOfLife()`), "WOW!" (en) / «آفرین» (fa) woven in pixel letters near the top, border.
- Captions: 1 "Good habits are woven, not wished for." / «عادت‌های خوب بافته می‌شن، نه آرزو.» · 2 "Pick one small thing." / «یه کار کوچیک انتخاب کن.» · 3 "Do it, weave a row. Every day." / «انجامش بده، یه رج ببافی. هر روز.» · 4 "Missed a day? The rug keeps going." / «یه روز جا موند؟ قالی ادامه داره.» · 5 "Day by day, it becomes something." / «روز به روز، یه چیزی می‌شه.» · 6 "Your habit, woven." / «عادتت، بافته شد.» then "@RajHabitBot".
- [ ] Tests: `rugAt(0)` is `{day:0,col:0}`; `rugAt(DURATION).day === DAYS`; rugAt is non-decreasing over 1050 frames; every part's caption visible ≥ 2.5 s in both languages; `rugPattern('en').w === 100`, `h === 140`, every knot a `#rrggbb`; the en and fa patterns differ only in the word band.
- [ ] Run `npx vitest run --project shared test/shared/video.test.ts` → FAIL, implement, → PASS. Commit.

### Task 2: Drawing a frame
**Files:** Create `video/woven/frame.ts` (browser), `video/woven/page.html`; Create `video/woven/render.mjs`.
**Consumes:** Task 1. **Produces:** `drawFrame(g: CanvasRenderingContext2D, t: number, lang)`; `node video/woven/render.mjs <lang>` writes `video/woven/out/<lang>/f%04d.png`.
- Scene: paper ground with the app's faint pattern, the arch, two cypresses, the loom frame; rug knots 8 px; the gold weaving line on the current row; bare warp above; the gap row as warp. Caption above the loom on a soft band. Reminder bubble (pixel, Telegram blue) beside the loom in part 3. Ending: "WOW!" band finishes, four pixel people under the loom clap (2-frame sprite, 6 claps/s), a few pixel confetti knots fall.
- [ ] Render frames 0, 300, 600, 1049 for en and fa, look at them; check the Review Focus items by eye (wrap, rtl, last frame full). Commit.

### Task 3: Sound
**Files:** Create `video/woven/sound.mjs` → `video/woven/out/sound.wav`.
- Santur-like plucks (decaying sines with a second partial) in a Shur-flavoured scale over a soft drone, 35 s; a soft tick when each day's row completes (from `rugAt`), a rising flourish at the finish.
- [ ] Check duration = 35.0 s ± 0.05 with ffprobe. Commit.

### Task 4: The films
**Files:** Create `video/woven/make.sh`.
- ffmpeg: frames + wav → `video/woven/out/raj-intro-en.mp4`, `raj-intro-fa.mp4` (libx264, crf ~23, yuv420p, aac 128k).
- [ ] ffprobe: 1080×1920, 30 fps, ~35 s, both streams; size < 15 MB. Watch stills at 5 points. Send both to the owner.
