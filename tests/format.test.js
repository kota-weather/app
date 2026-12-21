import { describe, it, expect } from 'vitest';
import { hourLabel, dayName } from '../src/format.js';

describe('hourLabel', () => {
  it('returns HH:MM for a normal API time', () => {
    expect(hourLabel('2026-12-21T20:00')).toBe('20:00');
  });
  it('escapes markup so odd data can never become HTML', () => {
    expect(hourLabel('2026-12-21T<b>20')).not.toContain('<');
  });
});

describe('dayName', () => {
  it('uses Today and Tomorrow for the first two days', () => {
    expect(dayName('2026-12-21', 0)).toBe('Today');
    expect(dayName('2026-12-22', 1)).toBe('Tomorrow');
  });
  it('never returns raw markup', () => {
    expect(dayName('<img src=x>', 3)).not.toContain('<');
  });
});
