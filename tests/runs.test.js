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
  it('adds up the rain of every run, driest first', () => {
    const totals = runTotals({ hourly: { time: day('x'), precipitation_a: day(0.5), precipitation_member01_a: day(0) } });
    expect(totals).toEqual([0, 12]);
  });
  it('drops runs with too little data instead of calling them dry', () => {
    expect(runTotals({ hourly: { precipitation_a: day(null) } })).toEqual([]);
    expect(runTotals(null)).toEqual([]);
  });
  it('leaves out a run with a gap, even a mostly dry one', () => {
    expect(runTotals({ hourly: { precipitation_a: [0, ...Array(18).fill(0), ...Array(6).fill(null)] } })).toEqual([]);
  });
  it('counts the 24 hours ahead and not the hour that has passed', () => {
    expect(new URL(runsUrl(42, 21)).searchParams.get('forecast_hours')).toBe('25');
    expect(runTotals({ hourly: { precipitation_a: day(0, 9) } })).toEqual([0]);
    expect(runTotals({ hourly: { precipitation_a: [...day(0).slice(0, 24), 3] } })).toEqual([3]);
  });
});
