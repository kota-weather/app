import { describe, it, expect } from 'vitest';
import { downPath } from '../src/charts.js';

describe('the line down the hours', () => {
  it('never swings further than the real values', () => {
    const xs = [...downPath([[10, 0], [50, 10], [50, 20], [5, 30]]).matchAll(/[MC ](-?[\d.]+),/g)].map((m) => Number(m[1]));
    expect(Math.max(...xs)).toBeLessThanOrEqual(50);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(5);
  });
  it('is nothing without points', () => {
    expect(downPath([])).toBe('');
  });
});
