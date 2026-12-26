import { describe, it, expect } from 'vitest';
import { runTotals, runsHour, runsUrl } from '../src/runs.js';

// 25 values: the hour that has just passed, then the 24 ahead.
const day = (v, past = 0) => [past, ...Array(24).fill(v)];

describe('runTotals', () => {
  it('counts from the hour it is asked in', () => {
    const hour = Date.UTC(2026, 11, 23, 14);
    expect(runsHour(hour + 3599999)).toBe(runsHour(hour));
    expect(runsHour(hour + 3600000)).toBe(runsHour(hour) + 1);
  });
  const only = (hours, snow = day(0)) => runTotals({ hourly: { precipitation_a: hours, snowfall_a: snow } });
  it('adds up rain and snow of every run, each on its own', () => {
    const totals = runTotals({ hourly: { time: day('x'), precipitation_a: day(0.5), snowfall_a: day(0), precipitation_member01_a: day(1), snowfall_member01_a: day(0.7) } });
    expect(totals[0]).toEqual({ rain: 12, snow: 0 });
    expect(totals[1].rain).toBeCloseTo(0);
    expect(totals[1].snow).toBeCloseTo(24);
  });
  it('drops runs with too little data instead of calling them dry', () => {
    expect(only(day(null))).toEqual([]);
    expect(only(day(1), day(null))).toEqual([]);
    expect(runTotals({ hourly: { precipitation_a: day(1) } })).toEqual([]);
    expect(runTotals(null)).toEqual([]);
  });
  it('leaves out a run with a gap, even a mostly dry one', () => {
    expect(only([0, ...Array(18).fill(0), ...Array(6).fill(null)])).toEqual([]);
  });
  it('counts the 24 hours ahead and not the hour that has passed', () => {
    const asked = new URL(runsUrl(42, 21)).searchParams;
    expect(asked.get('forecast_hours')).toBe('25');
    expect(asked.get('hourly')).toBe('precipitation,snowfall');
    expect(only(day(0, 9))).toEqual([{ rain: 0, snow: 0 }]);
    expect(only([...day(0).slice(0, 24), 3])).toEqual([{ rain: 3, snow: 0 }]);
  });
});
