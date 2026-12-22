import { describe, it, expect, afterEach } from 'vitest';
import { measureShown, valueText } from '../src/labels.js';
import { hourAt, timeText } from '../src/overlay.js';
import { renderSettings } from '../src/render.js';
import { setPrefs } from '../src/i18n.js';

afterEach(() => setPrefs({ lang: 'en', wind: 'kmh' }));

describe('value under a name', () => {
  it('never writes that nothing falls', () => {
    expect(valueText('rain', 0)).toBe('');
    expect(valueText('rain', 0.04)).toBe('');
    expect(valueText('rain', 0.4)).toBe('0.4 mm');
    expect(valueText('chance', 2)).toBe('');
    expect(valueText('chance', 40)).toBe('40%');
    expect(valueText('temp', null)).toBe('');
  });
  it('writes no rain that would round to zero inches', () => {
    setPrefs({ rain: 'in' });
    expect(valueText('rain', 0.1)).toBe('');
    expect(valueText('rain', 0.3)).toBe('0.01 in');
    setPrefs({ rain: 'mm' });
  });
  it('does write zero degrees and calm wind, which mean something', () => {
    expect(valueText('temp', 0)).toBe('0°');
    expect(valueText('wind', 0)).toBe('0 km/h');
  });
  it('is the chosen one, else that of the layer, else none', () => {
    expect(measureShown('none', null)).toBeNull();
    expect(measureShown('none', 'rain')).toBe('rain');
    expect(measureShown('wind', 'rain')).toBe('wind');
  });
  it('can be chosen in the settings, with nothing as the default', () => {
    expect(renderSettings()).toContain('data-pref="label" data-value="none" aria-pressed="true"');
    expect(renderSettings()).not.toContain('undefined');
  });
});

describe('timeline', () => {
  it('finds the hour closest to a moment', () => {
    const field = { times: [0, 1, 2].map((h) => h * 3600000) };
    expect(hourAt(field, 1.4 * 3600000)).toBe(1);
    expect(hourAt(field, 99 * 3600000)).toBe(2);
  });
  it('names the day', () => {
    const now = new Date(2026, 11, 22, 18);
    expect(timeText(new Date(2026, 11, 23, 16).getTime(), now)).toBe('Tomorrow 16:00');
    expect(timeText(new Date(2026, 11, 24, 5).getTime(), now)).toBe('Thursday 05:00');
  });
});
