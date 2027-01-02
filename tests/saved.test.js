import { describe, it, expect, afterEach } from 'vitest';
import { setPrefs } from '../src/i18n.js';
import { savedSpots, savedTitle } from '../src/saved.js';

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
  it('puts a removed spot back where it was, once, and keeps it', () => {
    const storage = memory();
    const spots = savedSpots(storage);
    for (const lat of [41, 42, 43]) spots.toggle({ name: `N${lat}`, lat, lon: 21, own: true });
    const removed = spots.list()[1];
    spots.toggle(removed);
    spots.restore(removed, 1);
    spots.restore(removed, 1);
    expect(spots.list().map((s) => s.name)).toEqual(['N41', 'N42', 'N43']);
    expect(savedSpots(storage).list()).toEqual(spots.list());
  });
  it('keeps the height a peak has on the map, also when it is renamed', () => {
    const storage = memory();
    const spots = savedSpots(storage);
    spots.toggle({ name: 'Ceripashina', lat: 42.01582, lon: 20.85345, height: 2437 });
    spots.name(spots.list()[0], 'Ski', true);
    expect(savedSpots(storage).list()[0].height).toBe(2437);
  });
  it('remembers that a spot was the own location, also when it is renamed or its name is taken away', () => {
    const storage = memory();
    const spots = savedSpots(storage);
    spots.toggle({ name: 'My location', lat: 45, lon: 7, measured: true });
    spots.name(spots.list()[0], 'Hut', true);
    spots.name(spots.list()[0], '', true);
    expect(savedSpots(storage).list()).toEqual([{ name: '', lat: 45, lon: 7, measured: true }]);
  });
  it('remembers that a spot was tapped on the map, and does not claim it of one kept by an earlier version', () => {
    const storage = memory();
    const spots = savedSpots(storage);
    spots.toggle({ name: '', lat: 45, lon: 7, picked: true });
    spots.toggle({ name: '', lat: 46, lon: 7 });
    spots.name(spots.list()[0], 'Hut', true);
    expect(savedSpots(storage).list().map((s) => s.picked)).toEqual([true, undefined]);
  });
  it('works when storage is blocked or damaged', () => {
    const blocked = { getItem: () => '{nonsense', setItem: () => { throw new Error('no'); } };
    const s = savedSpots(blocked);
    s.toggle({ name: 'A', lat: 1, lon: 2 });
    expect(s.list()).toHaveLength(1);
    expect(s.kept()).toBe(false);
  });
  it('takes a name given to a saved spot, and keeps it', () => {
    const storage = memory();
    const spots = savedSpots(storage);
    spots.toggle({ name: '', lat: 41.5, lon: 21.5 });
    spots.name({ lat: 41.5, lon: 21.5 }, '  Grandma  ', true);
    expect(savedSpots(storage).list()).toEqual([{ name: 'Grandma', lat: 41.5, lon: 21.5, own: true }]);
    // Emptied, it is nameless again and can be named after the place.
    spots.name({ lat: 41.5, lon: 21.5 }, ' ', true);
    expect(spots.list()).toEqual([{ name: '', lat: 41.5, lon: 21.5 }]);
  });
  it('treats the old stand-in names as no name', () => {
    const old = ['Selected location', 'Избрана локација', 'My location', 'Моја локација'].map((name, i) => ({ name, lat: 41, lon: 21 + i }));
    expect(savedSpots({ getItem: () => JSON.stringify(old), setItem() {} }).list().map((s) => s.name)).toEqual(['', '', '', '']);
  });
  it('takes only real spots from what is stored', () => {
    const stored = (value) => savedSpots({ getItem: () => JSON.stringify(value), setItem() {} });
    for (const wrong of [{}, 'x', 5, null]) expect(stored(wrong).has({ lat: 1, lon: 1 })).toBe(false);
    expect(stored([null, { lat: '1', lon: 2 }, { lat: 95, lon: 2 }, { name: 'A', lat: 1, lon: 2, extra: 1 }]).list()).toEqual([{ name: 'A', lat: 1, lon: 2 }]);
  });
});

describe('the name of a place nearby', () => {
  afterEach(() => setPrefs({ lang: 'en' }));
  it('follows the language, also for one saved by an earlier version', () => {
    const storage = memory();
    storage.setItem('spots', JSON.stringify([{ name: 'Кај Велес', lat: 41.7, lon: 21.7 }]));
    const spots = savedSpots(storage);
    expect(savedTitle(spots.list()[0])).toBe('Near Veles');
    spots.toggle({ name: 'Bitola', near: true, both: { en: 'Bitola', mk: 'Битола' }, lat: 41, lon: 21 });
    setPrefs({ lang: 'mk' });
    expect(spots.list().map(savedTitle)).toEqual(['Кај Велес', 'Кај Битола']);
    expect(savedSpots(storage).list()).toEqual(spots.list());
  });
});
