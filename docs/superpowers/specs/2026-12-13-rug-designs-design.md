# Thirty rug designs, by category

## Intent
Today every rug is the same pattern in four colourways. The owner wants about thirty more designs, each grouped under a habit category,
still clearly Persian. People pick the rug they like; the category of the rug they picked tells us what kind of habit it is, so the
app never has to ask. The owner sees every design before any of it ships.

## Goals
- 30 new designs, 3 in each of 10 categories, each drawn from a real Persian rug tradition and with its own colours.
- Every design works at any length from 7 to 90 rows (e.g. 40), woven bottom-up one row a day, in every place a rug is drawn today
  (loom, thumbnails, chat picture, finished gallery, share card).
- Wizard's last step: the 4 current rugs first, then, further down, the 30 new ones under category headings. Picking one sets both the look
  and the habit's category.
- The dashboard data shows which category each rug came from.

## Non-goals / anti-goals
- No extra wizard question for the category.
- Existing rugs keep their look exactly; nothing already woven changes.
- No raster images or AI pictures as rug patterns: a picture can't be re-drawn for every length and woven row by row.
- Nothing about the new designs goes live before the owner has approved the sheet.

## Categories and designs (names are a starting point; any design that doesn't come out well is swapped)
| Category (key) | Designs |
|---|---|
| ورزش و تحرک (movement) | شکارگاه، قشقایی، ترکمن |
| سلامتی (health) | درخت زندگی، گلدانی، نائین |
| رژیم و تغذیه (diet) | انار، خشتی بختیاری، گل و برگ |
| موسیقی (music) | هریس، اسلیمی، مینا‌خانی |
| درس و آموزش (study) | ترنج کاشان، ماهی‌درهم تبریز، لچک‌ترنج |
| کدنویسی (coding) | گره‌چینی، خاتم، جاجیم |
| زبان (language) | کوفی بنایی، سنه، بته‌جقه |
| کتاب‌خوانی (reading) | بته‌جقهٔ کرمان، افشان، گل‌فرنگ |
| نوشتن و هنر (writing) | گل و مرغ، ظل‌السلطان، قلمکار |
| معنوی و آرامش (prayer) | محرابی، محرابی ستون‌دار، شمسه |

## Approaches considered
1. **Procedural patterns (chosen).** Each design is a small function giving the colour of knot (x, y) on a 52-wide rug of any height,
   like today's pattern. Lengths come for free; designs with a repeating unit (panels, guls, stripes) show more repeats on longer rugs.
2. Pixel-art images resampled to the rug's size: rejected — heights vary per rug, so images stretch or crop, and rows can't be revealed cleanly.
3. One pattern × many palettes: rejected — 30 recolours of one rug is not what was asked.

Colours: each new design has its own fixed palette (owner left the call to us; chosen because real rugs carry their colours with their
type, and it keeps the picker to one choice). The 4 current rugs stay as they are, shown first as "the defaults".

## How it fits (builder's calls unless noted)
- The rug's look is stored where the colourway is today: the 4 current values stay valid, the 30 new ones are new values. No migration
  for existing rugs.
- The category is stored as the habit's kind. Kinds gain health, diet, coding, language; old kinds stay valid for old rugs. Defaults → other.
- Thumbnails in the picker must stay light enough for a phone to draw 34 of them.

## Review gate (owner's decision)
First deliverable: a sheet with all 30 designs, each at 7, 40 and 90 rows plus one half-woven, sent to the owner. Wizard and storage work
starts only after she approves the designs (she may ask for swaps).
