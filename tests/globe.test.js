import { describe, it, expect } from 'vitest';
import { flow, shortTurn } from '../src/globeScene.js';

describe('the globe of the opening', () => {
  it('swings to the map the shorter way round', () => {
    expect(shortTurn(170, -170)).toBe(20);
    expect(shortTurn(-170, 170)).toBe(-20);
    expect(shortTurn(700, -21.7)).toBeCloseTo(-1.7);
  });
  it('has winds everywhere that never run away', () => {
    for (let lon = -180; lon <= 180; lon += 15) {
      for (let lat = -75; lat <= 75; lat += 15) expect(Math.hypot(...flow(lon, lat))).toBeLessThan(80);
    }
  });
});
