import { describe, it, expect } from 'vitest';
import { restingHeights } from '../src/sheet.js';

describe('panel heights', () => {
  it('rise in order and fit on every screen, from a phone on its side to a tablet', () => {
    for (const side of [false, true]) {
      for (const screen of [320, 360, 375, 480, 568, 667, 740, 812, 915, 1024, 1366]) {
        const { peek, half, full } = restingHeights(screen, side);
        expect(peek).toBeGreaterThan(100);
        expect(half).toBeGreaterThanOrEqual(peek);
        expect(full).toBeGreaterThanOrEqual(half);
        expect(full).toBeLessThanOrEqual(screen - 58);
      }
    }
  });
});
