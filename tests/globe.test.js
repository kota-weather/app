import { describe, it, expect } from 'vitest';
import { flow } from '../src/winds.js';

describe('the globe of the opening', () => {
  it('has winds everywhere that never run away', () => {
    for (let lon = -180; lon <= 180; lon += 15) {
      for (let lat = -75; lat <= 75; lat += 15) expect(Math.hypot(...flow(lon, lat))).toBeLessThan(80);
    }
  });
});
