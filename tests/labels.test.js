import { describe, it, expect, afterEach } from 'vitest';
import { measureShown, sideFor, valueText } from '../src/labels.js';
import { TOWNS } from '../src/towns.js';
import { inCountry } from '../src/country.js';
import { hourAt, timeParts, timeText } from '../src/overlay.js';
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
    // Five long words need two columns, never five.
    expect(renderSettings()).toMatch(/class="words" role="group"[^>]*--n:2/);
  });
});

describe('timeline', () => {
  it('finds the hour a moment falls in', () => {
    const field = { times: [0, 1, 2].map((h) => h * 3600000) };
    expect(hourAt(field, 1.9 * 3600000)).toBe(1);
    expect(hourAt(field, -5)).toBe(0);
    expect(hourAt(field, 99 * 3600000)).toBe(2);
  });
  it('names the day', () => {
    const now = Date.parse('2026-12-22T17:00Z');
    expect(timeText(Date.parse('2026-12-23T15:00Z'), true, now, 'Europe/Skopje')).toBe('Tomorrow 16:00');
    expect(timeText(Date.parse('2026-12-24T04:00Z'), true, now, 'Europe/Skopje')).toBe('Thursday 05:00');
  });
  it('shows Macedonia in its own time and says so on a device set to another', () => {
    const now = Date.parse('2026-12-22T17:00Z');
    expect(timeText(Date.parse('2026-12-22T23:00Z'), true, now, 'Europe/London')).toBe('Tomorrow 00:00 GMT+1');
  });
  it('keeps the minutes and the zone in the world view', () => {
    const now = Date.parse('2026-12-22T17:00Z');
    expect(timeParts(Date.parse('2026-12-23T00:00Z'), false, now, 'Asia/Kolkata')).toEqual({ day: 'Tomorrow', time: '05:30', zone: 'GMT+5:30' });
    expect(timeText(Date.parse('2026-12-22T20:00Z'), false, now, 'Europe/Skopje')).toBe('Today 21:00 GMT+1');
  });
});

describe('names near the border', () => {
  const text = (name, value) => ({ lines: [name, value].filter(Boolean), size: 13, kind: 'large' });
  const home = { zoom: 6.6, pitch: 35, bearing: 0 };
  it('stand above their dot in the middle of the country', () => {
    expect(sideFor({ lat: 41.6, lon: 21.7, ...text('Veles') }, { ...home, zoom: 8 })).toBe('bottom');
  });
  it('turn inward beside the border, whichever way the map is turned', () => {
    // Inside is everything east of 21 degrees.
    const east = (lat, lon) => lon > 21;
    const spot = { lat: 41.5, lon: 21.02, ...text('Debar', '6°') };
    expect(sideFor(spot, home, east)).toBe('left');
    expect(sideFor(spot, { ...home, bearing: 180 }, east)).toBe('right');
  });
  it('keeps every town of the overview inside the real border', () => {
    for (const [name, , lat, lon] of TOWNS) {
      const place = { lat, lon, ...text(name) };
      const probes = [];
      sideFor(place, home, (a, b) => (probes.push(inCountry(a, b)), probes.at(-1)));
      expect([name, probes.slice(-15).every(Boolean)]).toEqual([name, true]);
    }
  });
});
