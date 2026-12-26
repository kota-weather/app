import { describe, it, expect } from 'vitest';
import { restingHeights } from '../src/sheet.js';

describe('panel heights', () => {
  it('go down to the name and the tabs', () => {
    expect(restingHeights(812, false, 136)).toMatchObject({ low: 136, peek: 264 });
  });
  it('rise in order and fit on every screen, from a phone on its side to a tablet', () => {
    for (const [side, text] of [[false, 1], [true, 1], [false, 1.5], [true, 0.875]]) {
      for (const screen of [320, 360, 375, 480, 568, 667, 740, 812, 915, 1024, 1366]) {
        const { low, peek, half, full } = restingHeights(screen, side, Math.round(136 * text), text);
        expect(low).toBeGreaterThan(100);
        expect(low).toBeLessThanOrEqual(peek);
        expect(peek).toBeGreaterThan(100);
        expect(half).toBeGreaterThanOrEqual(peek);
        expect(full).toBeGreaterThanOrEqual(half);
        expect(full).toBeLessThanOrEqual(screen - 58);
      }
    }
  });
});
