import { describe, it, expect } from 'vitest';
import { dotStripSvg } from '../src/dots.js';

describe('dotStripSvg', () => {
  it('has one dot per model and a median marker', () => {
    const svg = dotStripSvg([3, 4, 5, 4.5], 4.25);
    expect((svg.match(/class="dot"/g) || []).length).toBe(4);
    expect((svg.match(/class="median"/g) || []).length).toBe(1);
  });
  it('does not break when all models agree', () => {
    const svg = dotStripSvg([4, 4, 4], 4);
    expect(svg).not.toContain('NaN');
  });
  it('returns an empty strip for no values', () => {
    expect(dotStripSvg([], null)).toBe('');
  });
});
