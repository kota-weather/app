import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { renderView, sunPlace } from '../src/render.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const times = Array.from({ length: 72 }, (_, i) => `2026-06-${20 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
const days = ['2026-06-20', '2026-06-21', '2026-06-22'];
function forecast(sunrise, sunset) {
  const hourly = { time: times };
  for (const m of MODELS) hourly[`temperature_2m_${m}`] = times.map(() => 10);
  const daily = { time: days };
  for (const m of MODELS) Object.assign(daily, { [`sunrise_${m}`]: sunrise, [`sunset_${m}`]: sunset });
  return parseForecast({ utc_offset_seconds: 0, hourly, daily });
}

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-06-21T12:00:00Z') }));
afterEach(() => vi.useRealTimers());

describe('a sunset after midnight', () => {
  const p = forecast(['2026-06-20T02:57', '2026-06-21T02:57', '2026-06-22T02:58'], ['2026-06-21T00:01', '2026-06-22T00:02', '2026-06-23T00:02']);
  it('has the sun up at midday', () => {
    const sun = sunPlace(p, new Date('2026-06-21T12:00:00Z'));
    expect(sun.at).toBeCloseTo(0.43, 1);
    expect(sun.left).toBe(12 * 60 + 2);
  });
  it('still has yesterday’s sun up in the first minute of the day', () => {
    const sun = sunPlace(p, new Date('2026-06-21T00:00:00Z'));
    expect(sun.set).toBe('2026-06-21T00:01');
    expect(sun.left).toBe(1);
  });
});

describe('where the sun does not rise or does not set', () => {
  const night = forecast(days.map((d) => `${d}T00:00`), days.map((d) => `${d}T00:00`));
  const day = forecast(days.map((d) => `${d}T00:00`), ['2026-06-21T00:00', '2026-06-22T00:00', '2026-06-23T00:00']);
  it('writes no times of the sun', () => {
    for (const p of [night, day]) {
      const now = new Date('2026-06-21T12:00:00Z');
      expect(sunPlace(p, now).at).toBeNull();
      expect(renderView('week', p, {})).not.toContain('00:00 to 00:00');
    }
  });
});
