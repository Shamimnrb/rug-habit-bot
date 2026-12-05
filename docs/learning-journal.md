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
