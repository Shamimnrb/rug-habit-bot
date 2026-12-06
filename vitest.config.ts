import { execSync } from 'node:child_process';
import { defineConfig } from 'vitest/config';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';

execSync('node scripts/build-web.mjs', { stdio: 'ignore' }); // the Worker carries the built app page

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'shared', include: ['test/shared/**/*.test.ts'], environment: 'node' } },
      { test: { name: 'web', include: ['test/web/**/*.test.ts'], environment: 'jsdom' } },
      {
        plugins: [
          cloudflareTest(async () => ({
            wrangler: { configPath: './wrangler.toml' },
            miniflare: {
              bindings: {
                TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                BOT_TOKEN: '123456:TEST-TOKEN',
                WEBHOOK_SECRET: 'test-secret',
                ADMIN_ID: '1',
              },
            },
          })),
        ],
        test: { name: 'worker', include: ['test/worker/**/*.test.ts'], setupFiles: ['test/worker/setup.ts'] },
      },
    ],
  },
});
