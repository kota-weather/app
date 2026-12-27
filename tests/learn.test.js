import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { FOURS, addDays, best, listFor, liveDays, stationDays, worldText } from '../scripts/learn.mjs';
import { SHARE, createLearning, cleanTrust, hourFade, dayFade } from '../src/learn.js';
import { MODELS, consensusAt, lean, fetchForecast } from '../src/forecast.js';
import { parseField, COLS, ROWS } from '../src/field.js';

const now = Date.parse('2026-12-26T12:00Z');
const box = { west: 18, east: 26, south: 39, north: 44 };
const four = MODELS.slice(0, 4);
const list = { upto: '2026-12-22', models: four, days: 70 };
const memory = (start = {}) => ({ kept: { ...start }, getItem(k) { return this.kept[k] ?? null; }, setItem(k, v) { this.kept[k] = v; } });
const answer = (body) => async () => ({ ok: true, json: async () => body });

describe('the daily learning', () => {
  const at = (date, hour = 6) => Date.parse(`${date}T${String(hour).padStart(2, '0')}:00Z`) / 1000;
  // Forty hours over two days, measured 3°, with the first four models right and the others at 6°.
  const rows = (values, real = 3) => Array.from({ length: 40 }, (_, i) => [at(i < 24 ? '2026-12-20' : '2026-12-21', i % 24), real, ...values]);
  const right = MODELS.map((_, i) => (i < 4 ? 3 : 6));
  const first = FOURS.findIndex((four) => four.join() === '0,1,2,3');
  const day = (n, plain, change) => [n, plain, ...FOURS.map((_, i) => (i === first ? change : 0))];

  it('knows every way to pick four of the ten', () => {
    expect([FOURS.length, new Set(FOURS.map(String)).size]).toEqual([210, 210]);
  });
  it('measures for each day what leaning towards four models changes, as the app does it', () => {
    const days = stationDays(rows(right));
    expect(Object.keys(days)).toEqual(['2026-12-20', '2026-12-21']);
    expect([days['2026-12-20'].plain, days['2026-12-20'].change[first]]).toEqual([3, -1.5]);
    const mixed = MODELS.map((_, i) => (i * 7) % 10);
    const change = stationDays(rows(mixed))['2026-12-20'].change;
    FOURS.forEach((four, i) => {
      const shown = lean(MODELS.map((m, j) => [m, mixed[j]]), { models: four.map((j) => MODELS[j]), share: SHARE });
      expect(change[i]).toBeCloseTo(Math.abs(shown - 3) - 1.5, 9);
    });
  });
  it('leaves out a station with too few hours, a wrong height or a missing model', () => {
    expect(stationDays(rows(right).slice(1))).toEqual({});
    expect(stationDays(rows(MODELS.map(() => 9)))).toEqual({});
    expect(stationDays(rows(right.with(9, NaN)))).toEqual({});
  });
  it('averages the stations, needs enough of them, and keeps the fuller day', () => {
    const two = [stationDays(rows(right)), stationDays(rows(MODELS.map(() => 4)))];
    const days = addDays({}, two, { enough: 2 });
    expect(days['2026-12-20'].slice(0, 2)).toEqual([2, 2000]);
    expect(days['2026-12-20'][2 + first]).toBe(-750);
    expect(addDays({}, two, { enough: 3 })).toEqual({});
    const kept = { '2026-12-20': day(3, 1, 1), '2026-12-19': day(9, 1, 1) };
    const joined = addDays(kept, two, { enough: 2 });
    expect(Object.entries(joined).map(([d, [n]]) => [d, n])).toEqual([['2026-12-19', 9], ['2026-12-20', 3], ['2026-12-21', 2]]);
  });
  it('picks the four that helped most over the past year, and says so when too little is known', () => {
    const days = { '2025-12-01': day(9, 1000, 9000), '2026-06-01': day(9, 1000, -40), '2026-12-20': day(9, 1000, -20) };
    expect(best(days, '2026-12-26', { enough: 2 })).toEqual({ upto: '2026-12-20', days: 2, models: MODELS.slice(0, 4), change: -0.03 });
    expect(() => best(days, '2026-12-26')).toThrow('Only 2 days');
  });
  it('judges a day in the app by the list published before it', () => {
    const lists = { '2026-12-26': ['a'], '2026-12-28': ['b'] };
    expect(['2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29', '2027-01-02'].map((d) => listFor(lists, d)?.[0])).toEqual([undefined, 'a', 'a', 'b', 'b']);
    const days = { '2026-12-26': day(300, 1500, -70), '2026-12-27': day(300, 1500, -70) };
    // The order of the names in a list does not matter.
    expect(liveDays(days, { '2026-12-26': MODELS.slice(0, 4).reverse() })).toEqual({ '2026-12-27': [1.5, 1.43, 300] });
  });
  it('writes one line for each day and reads it back', () => {
    const days = { '2026-12-20': day(3, 1, 1), '2026-12-21': day(3, 1, 1) };
    expect(JSON.parse(worldText(days))).toEqual({ models: MODELS, days });
    expect(worldText(days).split('\n').length).toBe(5);
  });
  it('has stations from all over the world, each once', () => {
    const ids = JSON.parse(readFileSync('scripts/stations.json', 'utf8'));
    expect(ids.length).toBeGreaterThan(600);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^[A-Z]{2}[A-Z0-9-]{9}$/.test(id))).toBe(true);
  });
});

describe('what the app keeps of it', () => {
  it('refuses an old or broken list', () => {
    expect(cleanTrust(list, now)).toEqual({ upto: '2026-12-22', models: four });
    for (const bad of [null, {}, { ...list, upto: '2026-12-01' }, { ...list, upto: 'x' }, { ...list, models: four.slice(1) }, { ...list, upto: '2099-01-01' }, { ...list, models: Array(4).fill(four[0]) }, { ...list, models: [...four.slice(1), 'unknown'] }]) expect(cleanTrust(bad, now)).toBe(null);
  });
  it('is no longer used once it is too old, also when the app stays open', async () => {
    let time = now;
    let asked = 0;
    let given = list;
    const l = createLearning({ storage: memory(), now: () => time, fetchImpl: async () => (asked++, { ok: true, json: async () => given }) });
    await l.start();
    expect((await l.list()).models).toEqual(four);
    expect(asked).toBe(1);
    time += 11 * 24 * 3600 * 1000;
    // Asked for anew once for all forecasts together, and again a while later when that brought nothing.
    expect(await Promise.all([l.list(), l.list()])).toEqual([null, null]);
    expect(asked).toBe(2);
    given = { ...list, upto: '2027-01-02' };
    expect(await l.list()).toBe(null);
    time += 10 * 60 * 1000;
    expect((await l.list()).models).toEqual(four);
    expect(asked).toBe(3);
  });
  it('is asked for once in a while, kept, and never stands in the way', async () => {
    const storage = memory();
    let asked = 0;
    const start = (fetchImpl) => { const l = createLearning({ storage, now: () => now, fetchImpl: (u) => (asked++, fetchImpl(u)) }); l.start(); return l; };
    expect(await start(async () => { throw new Error('offline'); }).list()).toBe(null);
    expect((await start(answer(list)).list()).models).toEqual(four);
    expect((await start(answer(null)).list()).models).toEqual(four);
    expect(asked).toBe(2);
    const silent = createLearning({ storage: memory(), now: () => now, fetchImpl: () => new Promise(() => {}) });
    silent.start();
    expect(await silent.list()).toBe(null);
  });
});

describe('the temperature', () => {
  const trust = { models: four, share: 0.5 };
  const values = [2, 2, 2, 2, 6, 6, 6, 6, 6, 6];
  const series = (n, f = (v) => v) => Object.fromEntries(MODELS.map((m, i) => [m, Array(n).fill(f(values[i]))]));
  const parsed = (extra) => ({ hourly: { temperature_2m: series(120), apparent_temperature: series(120, (v) => v - 3), wind_speed_10m: series(120) }, daily: { temperature_2m_max: series(7) }, ...extra });
  it('moves halfway to the best four for three days, and is the plain median after the fourth', () => {
    const at = (v, i, s) => consensusAt(parsed({ trust }), v, i, s).value;
    expect([at('temperature_2m', 10), at('temperature_2m', 72), at('temperature_2m', 84), at('temperature_2m', 96)]).toEqual([4, 4, 5, 6]);
    expect([0, 2, 3, 4].map((d) => at('temperature_2m_max', d, 'daily'))).toEqual([4, 4, 5, 6]);
    expect([hourFade(0), dayFade(6)]).toEqual([1, 0]);
  });
  it('takes the felt temperature along and leaves the rest alone', () => {
    expect(consensusAt(parsed({ trust }), 'apparent_temperature', 10).value).toBe(1);
    expect(consensusAt(parsed({ trust }), 'wind_speed_10m', 10).value).toBe(6);
    expect(consensusAt(parsed({ trust: null }), 'temperature_2m', 10).value).toBe(6);
    expect(consensusAt(parsed(), 'temperature_2m', 10).value).toBe(6);
  });
  it('needs three of the four', () => {
    const pairs = MODELS.map((m, i) => [m, i < 2 ? null : values[i]]);
    expect(lean(pairs, trust)).toBe(6);
    expect(lean([], trust)).toBe(null);
  });
  it('comes with a forecast, and with the temperature map only', async () => {
    const learning = { list: async () => trust };
    const fetchImpl = async () => ({ ok: true, json: async () => ({ hourly: {}, daily: {} }) });
    expect((await fetchForecast(42, 21, null, { learning, fetchImpl })).trust).toEqual(trust);
    expect((await fetchForecast(42, 21, null, { fetchImpl })).trust).toBe(null);
    const grid = (name) => Array.from({ length: COLS * ROWS }, () => ({ elevation: 0, hourly: { time: ['2026-12-26T12:00', '2026-12-26T13:00'], ...Object.fromEntries(MODELS.map((m, i) => [`${name}_${m}`, [values[i], values[i]]])) } }));
    expect(parseField(grid('temperature_2m'), box, 'temp', trust).values[0][0]).toBe(4);
    expect(parseField(grid('wind_speed_10m'), box, 'wind', trust).values[0][0]).toBe(6);
  });
});
