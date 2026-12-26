import { afterEach, describe, it, expect } from 'vitest';
import { clockText, hourLabel, dayName } from '../src/format.js';
import { setPrefs } from '../src/i18n.js';

describe('hourLabel', () => {
  it('returns HH:MM for a normal API time', () => {
    expect(hourLabel('2026-12-21T20:00')).toBe('20:00');
  });
  it('escapes markup so odd data can never become HTML', () => {
    expect(hourLabel('2026-12-21T<b>20')).not.toContain('<');
  });
});

describe('the 12-hour clock', () => {
  afterEach(() => setPrefs({ clock: 'h24', lang: 'en' }));
  it('writes midnight, morning, noon and evening', () => {
    setPrefs({ clock: 'h12' });
    expect(['00:00', '09:05', '12:00', '16:30', '18'].map(clockText)).toEqual(['12:00 AM', '9:05 AM', '12:00 PM', '4:30 PM', '6 PM'].map((s) => s.replace(' ', '\u00a0')));
    setPrefs({ lang: 'mk' });
    expect(clockText('16:30')).toBe('4:30\u00a0попл.');
  });
  it('leaves everything as it was with the 24-hour clock', () => {
    expect(['00:00', '16'].map(clockText)).toEqual(['00:00', '16']);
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
