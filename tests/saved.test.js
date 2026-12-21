import { describe, it, expect } from 'vitest';
import { savedSpots } from '../src/saved.js';

const memory = () => {
  const data = {};
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => (data[k] = v) };
};

describe('savedSpots', () => {
  it('saves, remembers and removes a spot', () => {
    const storage = memory();
    savedSpots(storage).toggle({ name: 'Home', lat: 41.5, lon: 21.5 });
    const again = savedSpots(storage);
    expect(again.has({ lat: 41.5, lon: 21.5 })).toBe(true);
    again.toggle({ lat: 41.5, lon: 21.5 });
    expect(again.list()).toEqual([]);
  });
  it('works when storage is blocked or damaged', () => {
    const blocked = { getItem: () => '{nonsense', setItem: () => { throw new Error('no'); } };
    const s = savedSpots(blocked);
    s.toggle({ name: 'A', lat: 1, lon: 2 });
    expect(s.list()).toHaveLength(1);
  });
});
