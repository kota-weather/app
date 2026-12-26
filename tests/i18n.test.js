import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { CHOICES, STRINGS, t, choosePref, loadPrefs, manifestFile, mapFailed, prefs, setPrefs } from '../src/i18n.js';
import {
  temp, wind, windWithUnit, agreementText, dayName, num, elevationLabel, rainAmount, rainNumber, rainWithUnit, snowWithUnit, pressureWithUnit, distanceWithUnit,
} from '../src/format.js';

const defaults = Object.fromEntries(Object.entries(CHOICES).map(([k, [first]]) => [k, first]));
afterEach(() => setPrefs(defaults));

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

describe('loadPrefs', () => {
  const memory = (start = {}) => ({ data: { ...start }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });
  it('takes the language of the page that led here, and keeps it', () => {
    const storage = memory();
    loadPrefs(storage, '?lang=mk');
    expect(prefs.lang).toBe('mk');
    setPrefs(defaults);
    loadPrefs(storage, '');
    expect(prefs.lang).toBe('mk');
  });
  it('never overrules a choice made in the app', () => {
    loadPrefs(memory({ prefs: '{"lang":"en","temp":"f"}' }), '?lang=mk');
    expect([prefs.lang, prefs.temp]).toEqual(['en', 'f']);
  });
  it('follows the device while no language was picked, and falls back to English', () => {
    const lang = (languages, storage = memory(), search = '') => (setPrefs(defaults), loadPrefs(storage, search, languages), prefs.lang);
    expect([['mk-MK', 'en'], ['MK'], ['sq', 'mk', 'en'], ['en-GB', 'mk'], ['de-DE'], [], undefined].map((l) => lang(l))).toEqual(['mk', 'mk', 'mk', 'en', 'en', 'en', 'en']);
    // The website page counts for more than the device, a picked language for more than both.
    expect(lang(['en'], memory(), '?lang=mk')).toBe('mk');
    expect(lang(['mk'], memory({ prefs: '{"lang":"en"}' }), '?lang=mk')).toBe('en');
  });
  it('does not take a changed unit for a picked language', () => {
    const storage = memory();
    loadPrefs(storage, '', ['mk']);
    choosePref(storage, 'temp', 'f');
    loadPrefs(storage, '', ['en']);
    expect([prefs.lang, prefs.temp]).toEqual(['en', 'f']);
    loadPrefs(storage, '?lang=mk', ['en']);
    expect([prefs.lang, prefs.temp]).toEqual(['mk', 'f']);
    choosePref(storage, 'lang', 'en');
    loadPrefs(storage, '?lang=mk', ['mk']);
    expect(prefs.lang).toBe('en');
  });
  it('installs the app in a picked Macedonian, and as the same app', () => {
    const file = (name) => JSON.parse(readFileSync(`public/${name}`, 'utf8'));
    const { id, lang, start_url: start, description, ...rest } = file('manifest.mk.webmanifest');
    const { start_url: plain, description: _, ...same } = file('manifest.webmanifest');
    expect(rest).toEqual(same);
    expect([id, lang, start, plain]).toEqual(['/app/', 'mk', './?lang=mk', './']);
    const storage = memory();
    loadPrefs(storage, '', ['mk']);
    expect(manifestFile()).toBe('./manifest.webmanifest');
    choosePref(storage, 'lang', 'mk');
    expect(manifestFile()).toBe('./manifest.mk.webmanifest');
    choosePref(storage, 'lang', 'en');
    expect(manifestFile()).toBe('./manifest.webmanifest');
  });
  it('ignores an unknown language and closed storage', () => {
    loadPrefs(memory(), '?lang=<b>');
    expect(prefs.lang).toBe('en');
    loadPrefs({ getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } }, '?lang=mk');
    expect(prefs.lang).toBe('mk');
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
  it('converts height, rain, snow, pressure and distance', () => {
    const all = () => [elevationLabel(1000), rainWithUnit(25.4), snowWithUnit(2.54), pressureWithUnit(1013.25), distanceWithUnit(16093.44)];
    expect(all()).toEqual(['1000 m', '25.4 mm', '2.5 cm', '1013 hPa', '16.1 km']);
    setPrefs({ height: 'ft', rain: 'in', snow: 'in', pressure: 'inhg', distance: 'mi' });
    expect(all()).toEqual(['3281 ft', '1.00 in', '1.0 in', '29.92 inHg', '10.0 mi']);
    expect(elevationLabel(4000)).toBe('13\u202f123 ft');
    setPrefs({ pressure: 'mmhg' });
    expect(pressureWithUnit(1013.25)).toBe('760 mmHg');
    expect(rainWithUnit(null)).toBe('– in');
  });
  it('never writes a trace of rain as zero', () => {
    setPrefs({ rain: 'in' });
    expect([rainNumber(0.1), rainNumber(0), rainNumber(1), rainNumber(null)]).toEqual(['&lt;0.01', '0.00', '0.04', '–']);
    expect([rainAmount(0.1), rainAmount(0)]).toEqual(['under 0.01 in', '0.00 in']);
    setPrefs({ rain: 'mm' });
    expect([rainNumber(0.04), rainNumber(0.1)]).toEqual(['&lt;0.1', '0.1']);
  });
  it('knows every wind unit, Beaufort by its official limits', () => {
    const as = (unit, kmh) => (setPrefs({ wind: unit }), windWithUnit(kmh));
    expect([as('mph', 100), as('kn', 100), as('ms', 90)]).toEqual(['62 mph', '54 kn', '25 m/s']);
    expect([0, 1, 38.9, 39, 117, 118].map((v) => as('bft', v))).toEqual(['0 Bft', '1 Bft', '5 Bft', '6 Bft', '11 Bft', '12 Bft']);
  });
  it('has a name for every unit in both languages', () => {
    for (const [key, values] of Object.entries(CHOICES)) if (!['lang', 'temp', 'label'].includes(key)) for (const v of values) for (const lang of ['en', 'mk']) expect(STRINGS[lang][v]).toBeTruthy();
  });
  it('ignores stored values it does not know', () => {
    setPrefs({ lang: 'xx', temp: 'k', wind: 5 });
    expect(temp(10)).toBe('10°');
    expect(t('close')).toBe('Close');
  });
});

describe('a layer that did not load', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('says so when there is no connection, instead of asking to try again in a minute', () => {
    vi.stubGlobal('navigator', { onLine: false });
    expect(mapFailed()).toBe(t('offline'));
    vi.stubGlobal('navigator', { onLine: true });
    expect(mapFailed()).toBe(t('mapFailed'));
  });
});
