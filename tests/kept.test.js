import { describe, it, expect } from 'vitest';
import { savedSpots } from '../src/saved.js';

function storage() {
  const held = new Map();
  return { getItem: (k) => held.get(k) ?? null, setItem: (k, v) => held.set(k, v) };
}
const at = (lat, name) => ({ name, lat, lon: 21 });

describe('saved places', () => {
  it('does not keep the word "My location" as a name, also before a restart', () => {
    const spots = savedSpots(storage());
    spots.toggle(at(41, 'My location'));
    expect(spots.list()[0].name).toBe('');
  });
  it('lets no name from the map replace one typed in another window meanwhile', () => {
    const shared = storage();
    const [one, two] = [savedSpots(shared), savedSpots(shared)];
    one.toggle(at(41, ''));
    two.name(at(41), 'Typed', true);
    const stale = savedSpots(shared);
    one.name(at(41), 'Near X');
    expect(stale.list()[0]).toMatchObject({ name: 'Typed', own: true });
    expect(one.list()[0]).toMatchObject({ name: 'Typed', own: true });
  });
  it('keeps the name another window gave a place when both save it', () => {
    const shared = storage();
    const [one, two] = [savedSpots(shared), savedSpots(shared)];
    one.toggle(at(41, ''));
    one.name(at(41), 'Typed', true);
    two.toggle(at(41, ''));
    expect(savedSpots(shared).list()).toMatchObject([{ name: 'Typed', own: true }]);
  });
  it('does not bring back a place another window has removed when it is removed here', () => {
    const shared = storage();
    const [one, two] = [savedSpots(shared), savedSpots(shared)];
    one.toggle(at(41, 'A'));
    two.toggle(at(42, 'B'));
    two.remove(at(41));
    one.name(at(42), 'C', true);
    one.remove(at(41));
    expect(savedSpots(shared).list().map((s) => s.name)).toEqual(['C']);
  });
  it('does what the button showed, also when the list has moved on', () => {
    const shared = storage();
    const [one, two] = [savedSpots(shared), savedSpots(shared)];
    two.toggle(at(41, 'A'));
    one.name(at(42), 'B');
    one.toggle(at(41, ''), false);
    expect(savedSpots(shared).list().map((s) => s.name)).toEqual(['A']);
  });
  it('keeps what another open window saved in the meantime', () => {
    const shared = storage();
    const [one, two] = [savedSpots(shared), savedSpots(shared)];
    one.toggle(at(41, 'A'));
    two.toggle(at(42, 'B'));
    one.name(at(41), 'C', true);
    expect(savedSpots(shared).list().map((s) => s.name)).toEqual(['C', 'B']);
  });
});
