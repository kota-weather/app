import { describe, it, expect } from 'vitest';
import { inBounds } from '../src/bounds.js';

describe('inBounds', () => {
  it('accepts Skopje and rejects Sofia', () => {
    expect(inBounds(41.9981, 21.4254)).toBe(true);
    expect(inBounds(42.6977, 23.3219)).toBe(false);
  });
});
