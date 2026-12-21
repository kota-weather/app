import { describe, it, expect, afterEach } from 'vitest';
import { STRINGS, t, setPrefs } from '../src/i18n.js';
import { temp, wind, agreementText, dayName, num } from '../src/format.js';

afterEach(() => setPrefs({ lang: 'en', temp: 'c', wind: 'kmh' }));

describe('Macedonian', () => {
  it('has every English text', () => {
    expect(Object.keys(STRINGS.mk).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });
  it('uses no letters that Macedonian does not have', () => {
    expect(JSON.stringify(STRINGS.mk)).not.toMatch(/[ћђщъыэюяй]/i);
  });
  it('switches day names, agreement and decimals', () => {
    setPrefs({ lang: 'mk' });
    expect(dayName('2026-12-21', 0)).toBe('Денес');
    expect(dayName('2026-12-23', 2)).toBe('Среда');
    expect(agreementText({ agree: 4, total: 5, level: 'lime' })).toBe('4 од 5 модели се согласуваат');
    expect(num(2.5, 1)).toBe('2,5');
    expect(t('close')).toBe('Затвори');
  });
});

describe('units', () => {
  it('converts temperature and wind for display only', () => {
    expect(temp(10)).toBe('10°');
    expect(wind(36)).toBe('36');
    setPrefs({ temp: 'f', wind: 'ms' });
    expect(temp(10)).toBe('50°');
    expect(wind(36)).toBe('10');
    expect(temp(null)).toBe('–');
  });
  it('ignores stored values it does not know', () => {
    setPrefs({ lang: 'xx', temp: 'k', wind: 5 });
    expect(temp(10)).toBe('10°');
    expect(t('close')).toBe('Close');
  });
});
