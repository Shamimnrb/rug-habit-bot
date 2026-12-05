export interface Env {
  DB: D1Database;
  BOT_TOKEN: string;
  WEBHOOK_SECRET: string;
  /** Public address of this Worker, e.g. https://rug-habit-bot.example.workers.dev */
  APP_URL: string;
  ASSETS: Fetcher;
}
