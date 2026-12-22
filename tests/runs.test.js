import { describe, it, expect } from 'vitest';
import { runTotals } from '../src/runs.js';

const day = (v) => Array(24).fill(v);

describe('runTotals', () => {
  it('adds up the rain of every run, driest first', () => {
    const totals = runTotals({ hourly: { time: day('x'), precipitation_a: day(0.5), precipitation_member01_a: day(0) } });
    expect(totals).toEqual([0, 12]);
  });
  it('drops runs with too little data instead of calling them dry', () => {
    expect(runTotals({ hourly: { precipitation_a: day(null) } })).toEqual([]);
    expect(runTotals(null)).toEqual([]);
  });
});
