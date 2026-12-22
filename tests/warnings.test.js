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
  it('reports strong gusts with the hours they span', () => {
    const [w] = findWarnings(parsed({ wind_gusts_10m: (_, i) => (i >= 6 && i <= 9 ? 95 : null) }), 0);
    expect(w).toMatchObject({ id: 'gusts', level: 3, from: times[6], to: times[9], peak: 95 });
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
