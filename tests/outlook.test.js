import { describe, it, expect } from 'vitest';
import { hoursKnown, outlook, wetSpells } from '../src/warnings.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const times = Array.from({ length: 30 }, (_, i) => `t${i}`);
function parsed(over = {}) {
  const base = { precipitation: 0, snowfall: 0, wind_gusts_10m: 20, temperature_2m: 10 };
  const hourly = { time: times };
  for (const [v, d] of Object.entries(base))
    MODELS.forEach((m) => (hourly[`${v}_${m}`] = times.map((_, i) => over[v]?.(i) ?? d)));
  return parseForecast({ hourly });
}

describe('wet spells', () => {
  const amounts = [0, 0.5, 0, 0, 1, 0, 0, 0, 0.2, 0.02];
  it('joins wet hours over a short pause and adds up their rain', () => {
    const spells = wetSpells(parsed({ precipitation: (i) => amounts[i] ?? 0 }), 0);
    expect(spells.map(({ from, to }) => [from, to])).toEqual([[0, 4], [7, 8]]);
    expect(spells[0].total).toBeCloseTo(1.5);
    expect(spells[0].peak).toBe(1);
  });
  it('is one hour when the code and the amount describe the same hour', () => {
    const p = parsed({ precipitation: (i) => (i === 15 ? 4 : 0) });
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i === 15 ? 61 : 0))]));
    for (const start of [5, 14]) expect(wetSpells(p, start)).toEqual([{ from: 14, to: 15, total: 4, peak: 4, light: false }]);
    expect(wetSpells(p, 15)).toEqual([]);
  });
  it('counts rain in the present hour also under a sky without rain', () => {
    const p = parsed({ precipitation: (i) => (i === 6 ? 0.05 : 0) });
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map(() => 3)]));
    for (const start of [4, 5]) expect(wetSpells(p, start)).toMatchObject([{ from: 5, to: 6 }]);
    expect(outlook(p, 5).wet).toMatchObject({ now: true, time: 't6' });
  });
  it('has no total when an hour in between is unknown', () => {
    const spells = (middle) => wetSpells(parsed({ precipitation: (i) => [0, 2, middle, 3][i] ?? 0 }), 0);
    expect(spells(NaN)).toMatchObject([{ from: 0, to: 3, total: null }]);
    expect(spells(0)).toMatchObject([{ from: 0, to: 3, total: 5 }]);
  });
  it('lists drizzle that is too light to measure, up to the hour the outlook names', () => {
    const p = parsed();
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i < 5 ? 51 : 3))]));
    expect(wetSpells(p, 0)).toEqual([{ from: 0, to: 4, total: 0, peak: 0, light: true }]);
    expect(outlook(p, 0).wet.time).toBe('t4');
  });
});

describe('missing rain data', () => {
  const upTo = (n, mm = 0) => parsed({ precipitation: (i) => (i > n ? NaN : mm) });
  it('is never called dry', () => {
    expect(outlook(upTo(24), 0).known).toBe(true);
    expect(outlook(upTo(23), 0).known).toBe(false);
    expect(hoursKnown(upTo(-1), 0, 24)).toBe(0);
  });
  it('does not turn into the end of the rain', () => {
    expect(outlook(upTo(5, 1), 0).known).toBe(false);
    expect(outlook(parsed({ precipitation: (i) => (i < 5 ? 1 : 0) }), 0).known).toBe(true);
  });
  it('does not hide when the rain starts', () => {
    expect(outlook(parsed({ precipitation: (i) => (i < 5 ? NaN : i === 5 ? 3 : 0) }), 0).known).toBe(false);
    expect(outlook(parsed({ precipitation: (i) => (i === 5 ? 3 : i > 5 ? NaN : 0) }), 0)).toMatchObject({ known: true, wet: { time: 't4' } });
  });
  it('gives a spell an unknown total', () => {
    const p = upTo(-1);
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i < 4 ? 61 : 3))]));
    expect(wetSpells(p, 0)[0].total).toBeNull();
  });
});

describe('outlook', () => {
  it('says when rain starts', () => {
    expect(outlook(parsed({ precipitation: (i) => (i >= 7 ? 1 : 0) }), 0).wet).toEqual({ now: false, time: 't6', snow: false, light: false });
  });
  it('says when current snow stops', () => {
    const p = parsed({ precipitation: (i) => (i < 3 ? 1 : 0), snowfall: (i) => (i < 3 ? 1 : 0) });
    expect(outlook(p, 0).wet).toEqual({ now: true, time: 't2', snow: true, light: false });
  });
  it('has no time when it stays dry', () => {
    expect(outlook(parsed(), 0).wet).toEqual({ now: false, time: null, snow: false, light: false });
  });
  it('agrees with the sky at the top: drizzle now is never dry', () => {
    const p = parsed();
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i < 5 ? 51 : 3))]));
    expect(outlook(p, 0).wet).toMatchObject({ now: true, time: 't4', light: true });
  });
  it('calls it snow when the sky does, even before the amount can be measured', () => {
    const p = parsed();
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i >= 6 ? 71 : 3))]));
    expect(outlook(p, 0).wet).toMatchObject({ now: false, time: 't5', snow: true });
  });
  it('finds the strongest gust and the lowest temperature of the next 24 hours', () => {
    const p = parsed({ wind_gusts_10m: (i) => (i === 5 ? 45 : 20), temperature_2m: (i) => (i === 9 ? -3 : i === 28 ? -20 : 10) });
    const o = outlook(p, 0);
    // Given at t5 for the hour before it.
    expect(o.gust).toEqual({ value: 45, time: 't4' });
    expect(o.low).toEqual({ value: -3, time: 't9' });
  });
});
