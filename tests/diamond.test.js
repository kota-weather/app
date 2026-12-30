import { describe, expect, it } from 'vitest';
import { faces } from '../src/diamond.js';

const rad = (degrees) => (degrees * Math.PI) / 180;

describe('the diamond pin', () => {
  it('shows only its upper half from straight above', () => {
    const seen = faces(0, 0.4);
    expect(seen).toHaveLength(4);
    expect(seen.every((f) => f.end === 0)).toBe(true);
  });
  it('shows both halves on a tilted map, at every turn', () => {
    for (let yaw = 0; yaw < 6.3; yaw += 0.1) {
      const seen = faces(rad(55), yaw);
      expect(seen.some((f) => f.end === 0)).toBe(true);
      expect(seen.some((f) => f.end === 1)).toBe(true);
    }
  });
});
