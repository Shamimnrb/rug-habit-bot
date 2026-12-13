# Rug Designs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** 30 new procedural Persian rug designs in 10 categories, approved by the owner on a sheet, then offered in the wizard's last step.

**Architecture:** Every rug picture goes through `drawRug(... colorway)` in `shared/pixels.ts`, which asks `patternColor(x, y, W, H, palette)`.
A design registry replaces that call: `designColor(id, x, y, W, H)`. The 4 current colourways become the 4 "classic" designs (same pixels).
The stored `colorway` value becomes the design id; the design's category becomes the habit's kind.

**Spec:** `docs/superpowers/specs/2026-12-13-rug-designs-design.md`

## Global Constraints
- The 4 current rugs draw pixel-for-pixel as before.
- Every design: 52 knots wide, any height 7×rowH … 90×rowH (rowH from `rugGeometry`), a `#rrggbb` for every knot, no exceptions.
- Persian feel: real rug traditions, border + field, limited palettes (5–9 colours).
- Nothing of the new designs reaches users before the owner approves the sheet (Task 1 ends at that gate).

## Review Focus
- A 7-day rug of a repeating design (panels, guls) still looks complete, not cut mid-motif.
- A 90-day rug of a medallion design doesn't turn into stretched stripes.
- The picker with 34 thumbnails stays quick on a phone.
- Old rugs with old kinds (cooking, art) still load and show.
- A design id the server doesn't know is refused.

---

### Task 1: The design registry, 30 designs, and the sheet (ends at the owner's approval)
**Files:** Create `shared/designs.ts`; modify `shared/pixels.ts` (drawRug uses the registry); create `scripts/design-sheet.mjs`; Test `test/shared/designs.test.ts`.
- **Produces:** `DESIGNS: Design[]` with `{ id: string; category: DesignCategory | 'classic'; name: { en: string; fa: string }; color(x, y, w, h): string }`,
  `designColor(id: string, x, y, w, h): string`, `CATEGORIES` (10 keys in spec order).
- [ ] Tests: classic designs equal `patternColor` with their palette for every knot at 7/30/90 days; every design gives a valid hex for every knot at 7, 40, 90 days;
  30 non-classic designs, 3 per category, unique ids; each design uses at least 4 colours on a 40-day rug.
- [ ] FAIL → implement → PASS → `npm test`. Commit. Render the sheet (each design at 7, 40, 90 + half-woven 40) and send it to the owner. **Stop for approval.**

### Task 2 (after approval): Storage and API
Design ids become valid `colorway` values; `kind` follows the chosen design's category (classic → other); kinds gain health, diet, coding, language.
Tests in `test/worker/api.test.ts`: a new design id is accepted and stored, its kind set from its category; an unknown id → 400 `colorway_invalid`.

### Task 3: The wizard's rug step
Classic 4 first, then the 30 under category headings (fa/en names), thumbnails drawn once. Tests in `test/web/screens.test.ts`: the order, picking sets the preview and the POST body.

### Task 4: Dashboard
Category counts of rugs made, for the owner. Test in `test/worker/admin.test.ts`.

### Deploy
`npm test`, `npm run deploy`, check, journey board.
