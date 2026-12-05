/// <reference types="@cloudflare/vitest-plugin/types" />
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BOT_TOKEN: string;
    WEBHOOK_SECRET: string;
    APP_URL: string;
    ASSETS: Fetcher;
  }
}
