import { describe, it, expect } from 'vitest';
import { inCountry, outsideMask, border } from '../src/country.js';

describe('inCountry', () => {
  it('accepts Skopje, Ohrid and Mount Korab area inside the border', () => {
    expect(inCountry(41.998, 21.425)).toBe(true);
    expect(inCountry(41.117, 20.802)).toBe(true);
    expect(inCountry(41.79, 20.58)).toBe(true);
  });
  it('rejects neighbours that sit inside the bounding box', () => {
    expect(inCountry(42.21, 20.74)).toBe(false); // Prizren
    expect(inCountry(42.02, 23.09)).toBe(false); // Blagoevgrad
    expect(inCountry(40.94, 22.36)).toBe(false); // Greece, north of Edessa
  });
});

describe('outsideMask', () => {
  it('is the whole world with the country cut out', () => {
    const [world, hole] = outsideMask().geometry.coordinates;
    expect(world[0]).toEqual([-180, -85]);
    expect(hole).toBe(border.geometry.coordinates[0]);
  });
});
