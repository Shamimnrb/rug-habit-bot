# Mini app playbook

How Raj (رج) was built, written down so the next Telegram mini app can start from it. Read this with the Raj code
open beside it: every pattern below has a working example in this repo.

## The idea comes first

- **One small daily act, one picture that grows.** In Raj every day weaves one row of a Persian rug. The picture is
  the reward, the reminder and the thing people share. A new app should find its own picture in Persian culture: a
  story, a craft or an object that grows step by step.
- **Persian spirit, not decoration.** The name, the words on the buttons, the colours and the drawings all come from
  one idea. Raj: «رج» is one row of a rug; the loom, the workshop, cobwebs on an abandoned rug, the storeroom.
- **A short, catchy name**: one or two Persian syllables that also read well in Latin letters (رج / Raj).
- **Persian first, English second.** Every string exists in both. Right-to-left layout is the default, not an
  afterthought. Numbers show in Persian digits in Persian.
- **Kind and quiet.** No guilt and no streak-shaming. Missing a day leaves a gap that can still be woven; giving up
  gets gentle cobwebs, not a red warning.

## How we work

1. **Brainstorm** (superpowers:brainstorming): what it is, for whom, why. Questions one at a time, in the owner's
   words. Approaches with a recommendation. Then a written design in `docs/superpowers/specs/`.
2. **Plan** (superpowers:writing-plans): `docs/superpowers/plans/`, small tasks, each with its tests.
3. **Build** (superpowers:executing-plans): test first (vitest), watch it fail, make it pass. Whole suite and
   typecheck green before every commit.
4. **Show, don't tell**: Playwright screenshots on an iPhone 13 viewport, in Persian and English, sent for her
   reaction before anything ships. For anything visual, a designer review (subagents with fresh eyes) is worth it.
5. **Ship only on her yes.** Deploys and remote database migrations wait for an explicit go-ahead. Pushing code to
   GitHub does not deploy anything.
6. **Write it down**: a plain-language entry in `docs/learning-journal.md` per milestone, and the next ideas in
   `docs/next.md`.

## The stack (all on Cloudflare's free plan)

- **One Worker** (`worker/`): the Telegram bot (grammY, webhook), the JSON API for the mini app, the pages it serves
  (`/` the app, `/privacy`), and a cron every minute for reminders and daily sweeps.
- **D1** (SQLite) for data, changed only through numbered files in `migrations/`, never by editing an old one.
- **The mini app** (`web/`): plain TypeScript, no framework, one screen per file in `web/src/screens/`, built by
  esbuild into a single `web/dist/app.html` that the Worker serves.
- **`shared/`**: rules, drawings and words used by both sides. The same drawing code paints the picture in the app
  and the PNG sent to the chat, so they never disagree.
- **Tests**: vitest projects for worker (`@cloudflare/vitest-plugin`), web (jsdom) and shared.

Commands: `npm test`, `npm run -s typecheck`, `npm run build:web`, `npm run deploy`,
`npx wrangler d1 migrations apply <db> --remote`. First-time setup is in `docs/deploy.md`.

## Patterns worth copying

- **Auth**: every API call carries Telegram `initData`; the Worker checks its signature with the bot token.
- **Time zones**: each person's "today" comes from their own time zone (`shared/` time rules, with tests for
  daylight-saving edges). Reminders are stored as minutes after local midnight.
- **Words**: `shared/i18n.ts`, one key per string with `en` and `fa`; `t()` turns numbers into Persian digits.
- **Fonts and colours**: Lalezar for display, Vazirmatn for body. Raj's palette: paper `#f0e4c9`, madder `#a51f2b`,
  navy `#1c2350`. A new app gets its own palette, but should feel just as warm and hand-made.
- **Chat first**: the bot's own buttons do the daily act (for example a Done button), and the mini app is for looking,
  editing and sharing.
- **Owner dashboard** (`worker/admin.ts`, `web/src/screens/dashboard.ts`): totals, a funnel, signals, and daily
  charts with a plain sentence saying what one bar counts. It never shows names, Telegram IDs or habit text.
- **Feedback to the maker**: a «پیام به سازنده» button that forwards the message to the owner through the bot.
- **Groups**: people can do the same habit together (Raj's "workshops").
- **Privacy page** at `/privacy`, Persian then English: what is kept, what isn't, how to delete it.

## Launch checklist (BotFather and Telegram)

- Bot name, short description, description, and a description picture (640×360).
- Bot avatar: a 512×512 mark in the app's colours.
- Main Mini App enabled, Fullsize mode.
- Splash screen: an SVG, 512×512, a single `<path>` with every shape closed (`Z`) and only `M L C Z`
  commands; background and header colour the same as the app's own (`setHeaderColor`/`setBackgroundColor`).
- Preview media: 1080×1920 screenshots with a short caption on each, plus the intro video, in the default
  language.
- Privacy policy link.

## Rules that never bend

- Secrets (bot token, webhook secret, admin ID) live only in Cloudflare secrets. Never in the repo or the chat, and
  never ask anyone to paste them.
- When reading the live database, print only counts and totals, never people's data.
- Paid AI tools (video, image generation) only when the owner asks for them.
