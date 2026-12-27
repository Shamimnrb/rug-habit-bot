/// <reference types="@cloudflare/vitest-plugin/types" />
declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BOT_TOKEN: string;
    WEBHOOK_SECRET: string;
    APP_URL: string;
  }
}

/** A file's text, through Vite (used to run a migration's data fix again in a test). */
declare module '*.sql?raw' { const text: string; export default text; }
