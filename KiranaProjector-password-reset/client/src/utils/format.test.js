import { describe, expect, it } from 'vitest';
import { formatDate, formatDays, formatINR, formatNumber } from './format.js';

describe('formatters', () => {
  it('formats rupees with Indian digit grouping and no paise', () => {
    expect(formatINR(123456)).toBe('₹1,23,456');
    expect(formatINR(null)).toBe('₹0');
  });

  it('formats numbers to at most one decimal', () => {
    expect(formatNumber(1234.56)).toBe('1,234.6');
  });

  it('shows ∞ when there is no demand (daysOfStock is null)', () => {
    expect(formatDays(null)).toBe('∞');
    expect(formatDays(3.25)).toBe('3.3 d');
  });

  it('formats API dates in UTC so the day never shifts', () => {
    expect(formatDate('2026-12-01T00:00:00.000Z')).toBe('1 Dec');
  });
});
