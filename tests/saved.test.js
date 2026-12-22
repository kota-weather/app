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
    expect(s.kept()).toBe(false);
  });
  it('takes only real spots from what is stored', () => {
    const stored = (value) => savedSpots({ getItem: () => JSON.stringify(value), setItem() {} });
    for (const wrong of [{}, 'x', 5, null]) expect(stored(wrong).has({ lat: 1, lon: 1 })).toBe(false);
    expect(stored([null, { lat: '1', lon: 2 }, { lat: 95, lon: 2 }, { name: 'A', lat: 1, lon: 2, extra: 1 }]).list()).toEqual([{ name: 'A', lat: 1, lon: 2 }]);
  });
});
