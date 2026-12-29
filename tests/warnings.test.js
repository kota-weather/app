import { describe, it, expect } from 'vitest';
import { findWarnings } from '../src/warnings.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const times = Array.from({ length: 48 }, (_, i) => `2026-12-${21 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);

// Calm weather, with per-variable overrides: value(modelIndex, hour).
function parsed(over = {}) {
  const base = { weather_code: 1, temperature_2m: 10, wind_gusts_10m: 20, precipitation: 0, snowfall: 0 };
  const hourly = { time: times };
  for (const [v, d] of Object.entries(base))
    MODELS.forEach((m, k) => (hourly[`${v}_${m}`] = times.map((_, i) => over[v]?.(k, i) ?? d)));
  return parseForecast({ hourly });
}
const ids = (p) => findWarnings(p, 0).map((w) => `${w.id}:${w.level}`);

describe('findWarnings', () => {
  it('is empty in calm weather', () => {
    expect(ids(parsed())).toEqual([]);
  });
  it('calls thunder possible when 2 in 5 models have it and likely from 3 in 5', () => {
    expect(ids(parsed({ weather_code: (k, i) => (k < 4 && i === 5 ? 95 : null) }))).toEqual(['thunder:2']);
    expect(ids(parsed({ weather_code: (k, i) => (k < 6 && i === 5 ? 95 : null) }))).toEqual(['thunder:3']);
    expect(ids(parsed({ weather_code: (k, i) => (k < 3 && i === 5 ? 95 : null) }))).toEqual([]);
  });
  it('gives thunder the hour before its code', () => {
    const [w] = findWarnings(parsed({ weather_code: (_, i) => (i === 5 ? 95 : null) }), 0);
    expect(w.periods).toEqual([{ from: times[4], to: times[5] }]);
  });
  it('reports strong gusts with the hours they span', () => {
    const [w] = findWarnings(parsed({ wind_gusts_10m: (_, i) => (i >= 6 && i <= 9 ? 95 : null) }), 0);
    // A gust given for 06:00 blew between 05:00 and 06:00.
    expect(w).toEqual({ id: 'gusts', level: 3, periods: [{ from: times[5], to: times[9] }], peak: 95 });
  });
  it('leaves calm hours out of a gust warning', () => {
    const [w] = findWarnings(parsed({ wind_gusts_10m: (_, i) => (i === 3 || i === 4 || i === 6 || i === 40 ? 70 : null) }), 0);
    expect(w.periods).toEqual([{ from: times[2], to: times[4] }, { from: times[5], to: times[6] }, { from: times[39], to: times[40] }]);
  });
  it('does not call snow heavy rain', () => {
    expect(ids(parsed({ precipitation: () => 2, snowfall: () => 1.4 }))).toEqual(['snow:3']);
    expect(ids(parsed({ precipitation: () => 4, snowfall: () => 1.4 }))).toEqual(['rain:2', 'snow:3'].reverse());
  });
  it('tells rain from snow by the sky when no snow amount is given', () => {
    const none = (code) => parsed({ precipitation: () => 2, snowfall: () => NaN, weather_code: () => code });
    expect(ids(none(73))).toEqual(['snow:3']);
    expect(ids(none(61))).toEqual(['rain:2']);
  });
  it('warns of rain or snow when nothing tells which, once the amount is too much either way', () => {
    const unclear = (mm, known = 0) => parsed({ precipitation: () => mm, snowfall: (k) => (k < known ? 0 : NaN), weather_code: () => 3, temperature_2m: () => 1 });
    expect(findWarnings(unclear(5), 0)).toMatchObject([{ id: 'fall', level: 3, peak: 120 }]);
    expect(ids(unclear(1.5))).toEqual(['fall:2']);
    expect(ids(unclear(0.8))).toEqual([]);
    // Models that do tell need no second warning for the same amount.
    expect(ids(unclear(5, 10))).toEqual(['rain:3']);
  });
  it('tells rain from snow by the temperature when the sky does not', () => {
    const at = (degrees) => ids(parsed({ precipitation: () => 5, snowfall: () => NaN, weather_code: () => 3, temperature_2m: () => degrees }));
    expect([at(3), at(-1)]).toEqual([['rain:3'], ['snow:3']]);
    expect([at(2.9), at(-0.9)]).toEqual([['fall:3'], ['fall:3']]);
  });
  it('leaves the rain of the hour that has passed out of the total', () => {
    expect(ids(parsed({ precipitation: (_, i) => (i === 10 ? 40 : 0) })).length).toBe(1);
    expect(findWarnings(parsed({ precipitation: (_, i) => (i === 10 ? 40 : 0) }), 10)).toEqual([]);
  });
  it('adds up heavy rain over 24 hours', () => {
    expect(ids(parsed({ precipitation: () => 2 }))).toEqual(['rain:2']);
  });
  it('looks only ahead of now', () => {
    const p = parsed({ wind_gusts_10m: (_, i) => (i < 5 ? 95 : null) });
    expect(findWarnings(p, 10)).toEqual([]);
  });
  it('puts the most serious first', () => {
    const p = parsed({ wind_gusts_10m: () => 65, temperature_2m: () => 41 });
    expect(ids(p)).toEqual(['heat:3', 'gusts:2']);
  });
});
