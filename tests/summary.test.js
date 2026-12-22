import { describe, it, expect, afterEach } from 'vitest';
import { rainOutlook, regionOf, summaryText } from '../src/summary.js';
import { COUNTRY_BOX, gridPoints } from '../src/field.js';
import { WIDTH, heightFor } from '../src/ground.js';
import { setPrefs } from '../src/i18n.js';

afterEach(() => setPrefs({ lang: 'en', temp: 'c' }));
const noon = new Date(2026, 11, 22, 12).getTime();
const now = noon;
// A field from a rule: value(hour, latitude, longitude).
const field = (value) => ({
  box: COUNTRY_BOX,
  times: Array.from({ length: 48 }, (_, h) => noon + h * 3600000),
  values: Array.from({ length: 48 }, (_, h) => gridPoints(COUNTRY_BOX).map((p) => value(h, p.lat, p.lon))),
});

describe('regions', () => {
  it('follow the map', () => {
    expect([regionOf(41.03, 21.6), regionOf(42.2, 21.7), regionOf(41.6, 20.6), regionOf(41.6, 22.9), regionOf(41.6, 21.75)]).toEqual(['south', 'north', 'west', 'east', 'centre']);
  });
});

describe('rain in one line', () => {
  it('says where and when it arrives', () => {
    const f = field((h, lat) => (h >= 28 && lat < 41.25 ? 1 : 0));
    expect(rainOutlook(f, now)).toMatchObject({ state: 'starts', regions: ['south'], time: noon + 28 * 3600000 });
  });
  it('says where it falls now and when it ends', () => {
    const f = field((h, lat, lon) => (h < 6 && lon < 21 ? 2 : 0));
    expect(rainOutlook(f, now)).toMatchObject({ state: 'now', regions: ['west'], time: noon + 6 * 3600000 });
  });
  it('is honest about dry, endless and missing data', () => {
    expect(rainOutlook(field(() => 0), now)).toEqual({ state: 'dry', hours: 48 });
    expect(rainOutlook(field(() => 0.04), now).state).toBe('dry');
    expect(rainOutlook(field(() => null), now).state).toBe('unknown');
    expect(rainOutlook(field((h) => (h < 10 ? 0 : null)), now)).toEqual({ state: 'dry', hours: 10 });
    expect(summaryText('rain', field(() => null), null, now)).toBe('');
    expect(rainOutlook(field(() => 1), now)).toMatchObject({ state: 'now', time: null });
  });
  it('does not call the country dry when it rains in a few places', () => {
    const f = field((h, lat, lon) => (h === 5 && lon < 20.9 && lat > 41.4 && lat < 41.6 ? 4 : 0));
    expect(rainOutlook(f, now)).toEqual({ state: 'few', hours: 48 });
    expect(summaryText('rain', f, null, now)).toContain('No widespread precipitation');
  });
  it('writes whole sentences in both languages', () => {
    const tomorrow = Date.now();
    const f = field((h, lat) => (h >= 28 && lat < 41.25 ? 1 : 0));
    f.times = f.times.map((_, h) => tomorrow + h * 3600000);
    for (const lang of ['en', 'mk']) {
      setPrefs({ lang });
      for (const g of [f, { ...f, values: f.values.map((v) => v.map(() => 1)) }, { ...f, values: f.values.map((v) => v.map(() => 0)) }]) {
        for (const measure of ['rain', 'chance']) expect(summaryText(measure, g)).toMatch(/^\p{Lu}[^{}]+\.$/u);
      }
    }
  });
});

describe('temperature in one line', () => {
  it('names the warmest and coldest town, by their own height', () => {
    const ground = new Float32Array(WIDTH * heightFor(COUNTRY_BOX, WIDTH));
    const text = summaryText('temp', field((h, lat, lon) => (lon - 20) * 5), ground, now);
    expect(text).toContain('Berovo');
    expect(text).toContain('Debar');
  });
});
