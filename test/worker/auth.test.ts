import { describe, expect, it } from 'vitest';
import { validateInitData } from '../../worker/auth';
import { signInitData, TOKEN } from './helpers';

const NOW = Date.UTC(2026, 11, 5, 12, 0);
const sec = NOW / 1000;

describe('validateInitData', () => {
  it('accepts data signed by Telegram for this bot', async () => {
    const data = await signInitData({ id: 42, language_code: 'fa' }, TOKEN, sec - 60);
    expect(await validateInitData(data, TOKEN, NOW)).toEqual({ userId: 42, languageCode: 'fa' });
  });
  it('rejects data whose user was changed after signing', async () => {
    const data = await signInitData({ id: 42 }, TOKEN, sec - 60);
    const tampered = data.replace(encodeURIComponent('"id":42'), encodeURIComponent('"id":43'));
    expect(tampered).not.toBe(data);
    expect(await validateInitData(tampered, TOKEN, NOW)).toBeNull();
  });
  it('rejects data signed for another bot', async () => {
    const data = await signInitData({ id: 42 }, '999:OTHER', sec - 60);
    expect(await validateInitData(data, TOKEN, NOW)).toBeNull();
  });
  it('rejects data older than 24 hours', async () => {
    const data = await signInitData({ id: 42 }, TOKEN, sec - 25 * 3600);
    expect(await validateInitData(data, TOKEN, NOW)).toBeNull();
  });
  it('rejects garbage', async () => {
    expect(await validateInitData('hello', TOKEN, NOW)).toBeNull();
  });
});
