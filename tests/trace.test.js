import { describe, it, expect } from 'vitest';
import { ease, lengthOf } from '../src/trace.js';

describe('the lines of the opening', () => {
  it('follow the curve they had in CSS', () => {
    expect([ease(-1), ease(0), ease(1), ease(2)]).toEqual([0, 0, 1, 1]);
    // cubic-bezier(.6, 0, .3, 1): slow, then fast, then slow.
    expect(ease(0.25)).toBeCloseTo(0.088, 2);
    expect(ease(0.5)).toBeCloseTo(0.604, 2);
    for (let x = 0; x < 1; x += 0.05) expect(ease(x + 0.05)).toBeGreaterThan(ease(x));
  });
  it('are as long as the way along their points', () => {
    expect(lengthOf([[0, 0], [3, 4], [3, 10]])).toBe(11);
  });
});
