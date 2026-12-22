import { describe, it, expect } from 'vitest';
import { outlook } from '../src/warnings.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const times = Array.from({ length: 30 }, (_, i) => `t${i}`);
function parsed(over = {}) {
  const base = { precipitation: 0, snowfall: 0, wind_gusts_10m: 20, temperature_2m: 10 };
  const hourly = { time: times };
  for (const [v, d] of Object.entries(base))
    MODELS.forEach((m) => (hourly[`${v}_${m}`] = times.map((_, i) => over[v]?.(i) ?? d)));
  return parseForecast({ hourly });
}

describe('outlook', () => {
  it('says when rain starts', () => {
    expect(outlook(parsed({ precipitation: (i) => (i >= 7 ? 1 : 0) }), 0).wet).toEqual({ now: false, time: 't7', snow: false });
  });
  it('says when current snow stops', () => {
    const p = parsed({ precipitation: (i) => (i < 3 ? 1 : 0), snowfall: (i) => (i < 3 ? 1 : 0) });
    expect(outlook(p, 0).wet).toEqual({ now: true, time: 't3', snow: true });
  });
  it('has no time when it stays dry', () => {
    expect(outlook(parsed(), 0).wet).toEqual({ now: false, time: null, snow: false });
  });
  it('agrees with the sky at the top: drizzle now is never dry', () => {
    const p = parsed();
    p.hourly.weather_code = Object.fromEntries(MODELS.map((m) => [m, times.map((_, i) => (i < 4 ? 51 : 3))]));
    expect(outlook(p, 0).wet).toMatchObject({ now: true, time: 't4' });
  });
  it('finds the strongest gust and the lowest temperature of the next 24 hours', () => {
    const p = parsed({ wind_gusts_10m: (i) => (i === 5 ? 45 : 20), temperature_2m: (i) => (i === 9 ? -3 : i === 28 ? -20 : 10) });
    const o = outlook(p, 0);
    expect(o.gust).toEqual({ value: 45, time: 't5' });
    expect(o.low).toEqual({ value: -3, time: 't9' });
  });
});
