import { describe, it, expect } from 'vitest';
import { rank } from '../scripts/learn.mjs';
import { createLearning, cleanTrust, trustAt, hourFade, dayFade } from '../src/learn.js';
import { MODELS, consensusAt, lean, fetchForecast } from '../src/forecast.js';
import { parseField, COLS, ROWS } from '../src/field.js';

const now = Date.parse('2026-12-26T12:00Z');
const box = { west: 18, east: 26, south: 39, north: 44 };
const four = MODELS.slice(0, 4);
const list = { upto: '2026-12-22', box, models: four, stations: 70 };
const memory = (start = {}) => ({ kept: { ...start }, getItem(k) { return this.kept[k] ?? null; }, setItem(k, v) { this.kept[k] = v; } });
const answer = (body) => async () => ({ ok: true, json: async () => body });

describe('ranking', () => {
  const station = (miss, n = 100) => ({ '2026-12-20': Object.fromEntries([...MODELS, 'kota_median'].map((m, i) => [m, [n, n * miss(i), 0]])) });
  it('picks the four closest models, every station counting the same', () => {
    const r = rank([station((i) => 3 - i / 10, 700), station((i) => 1 + i / 5, 50), station((i) => 1 + i / 5, 50)], { enough: 3 });
    expect(r.models).toEqual(four);
    expect(r).toMatchObject({ stations: 3, upto: '2026-12-20' });
  });
  it('leaves out broken or silent stations, and says so when too few are left', () => {
    const good = station(() => 1);
    expect(rank([good, station(() => 9), station(() => 1, 5), {}], { enough: 1 }).stations).toBe(1);
    expect(() => rank([good])).toThrow('Only 1 stations');
  });
});

describe('what the app keeps of it', () => {
  it('refuses an old or broken list', () => {
    expect(cleanTrust(list, now)).toEqual({ upto: '2026-12-22', box, models: four });
    for (const bad of [null, {}, { ...list, upto: '2026-12-01' }, { ...list, upto: 'x' }, { ...list, models: four.slice(1) }, { ...list, box: { west: 1 } }]) expect(cleanTrust(bad, now)).toBe(null);
  });
  it('counts inside the area, runs out over its edge and is nothing elsewhere', () => {
    const at = (lat, lon) => trustAt(cleanTrust(list, now), lat, lon)?.share ?? 0;
    expect([at(42, 21), at(44.5, 21), at(46, 21), at(-3, 37)]).toEqual([0.5, 0.25, 0, 0]);
  });
  it('is asked for once in a while, kept, and never stands in the way', async () => {
    const storage = memory();
    let asked = 0;
    const start = (fetchImpl) => { const l = createLearning({ storage, now: () => now, fetchImpl: (u) => (asked++, fetchImpl(u)) }); l.start(); return l; };
    expect(await start(async () => { throw new Error('offline'); }).at(42, 21)).toBe(null);
    expect((await start(answer(list)).at(42, 21)).models).toEqual(four);
    expect((await start(answer(null)).at(42, 21)).models).toEqual(four);
    expect(asked).toBe(2);
    const silent = createLearning({ storage: memory(), now: () => now, fetchImpl: () => new Promise(() => {}) });
    silent.start();
    expect(await silent.at(42, 21)).toBe(null);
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
    const learning = { at: async (lat) => (lat > 40 ? trust : null) };
    const fetchImpl = async () => ({ ok: true, json: async () => ({ hourly: {}, daily: {} }) });
    expect((await fetchForecast(42, 21, null, { learning, fetchImpl })).trust).toEqual(trust);
    expect((await fetchForecast(2, 21, null, { learning, fetchImpl })).trust).toBe(null);
    expect((await fetchForecast(42, 21, null, { fetchImpl })).trust).toBe(null);
    const grid = (name) => Array.from({ length: COLS * ROWS }, () => ({ elevation: 0, hourly: { time: ['2026-12-26T12:00', '2026-12-26T13:00'], ...Object.fromEntries(MODELS.map((m, i) => [`${name}_${m}`, [values[i], values[i]]])) } }));
    const trusts = Array(COLS * ROWS).fill(trust);
    trusts[1] = null;
    expect(parseField(grid('temperature_2m'), box, 'temp', trusts).values[0].slice(0, 3)).toEqual([4, 6, 4]);
    expect(parseField(grid('wind_speed_10m'), box, 'wind', trusts).values[0][0]).toBe(6);
  });
});
