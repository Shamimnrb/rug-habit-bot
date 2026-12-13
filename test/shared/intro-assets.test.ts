import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the intro films the bot serves', () => {
  for (const lang of ['en', 'fa']) {
    it(`ships the ${lang} film, small enough for Telegram to play inline`, () => {
      const path = `public/intro/raj-intro-${lang}.mp4`;
      expect(existsSync(path)).toBe(true);
      expect(statSync(path).size).toBeLessThan(15 * 1024 * 1024);
    });
  }
});
