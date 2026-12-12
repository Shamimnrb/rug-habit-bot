import { describe, expect, it } from 'vitest';
import { MESSAGES, faDigits, formatDate, t } from '../../shared/i18n';

describe('i18n', () => {
  it('fills variables and uses Persian digits in Persian', () => {
    expect(t('fa', 'row_woven', { day: 12, days: 30 })).toBe('رج ۱۲ از ۳۰ بافته شد.');
    expect(t('en', 'row_woven', { day: 12, days: 30 })).toBe('Row 12 of 30 woven.');
  });
  it('has every key in both languages', () => {
    expect(Object.keys(MESSAGES.fa).sort()).toEqual(Object.keys(MESSAGES.en).sort());
  });
  it('converts digits', () => {
    expect(faDigits('Day 30')).toBe('Day ۳۰');
  });
  it('formats dates in the Persian calendar for Persian', () => {
    expect(formatDate('en', '2026-03-21')).toBe('21 Mar 2026');
    expect(formatDate('fa', '2026-03-21')).toContain('۱۴۰۵');
  });

  it('never puts a middle dot in Persian text, where it reads as a zero beside Persian digits', () => {
    expect(Object.entries(MESSAGES.fa).filter(([, s]) => s.includes('·')).map(([k]) => k)).toEqual([]);
  });
});
