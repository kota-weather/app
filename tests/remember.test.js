import { describe, it, expect } from 'vitest';
import { cleanState, createMemory } from '../src/remember.js';
import { gridStep } from '../src/opening.js';

const store = (value) => {
  const kept = { left: value };
  return { kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) };
};
const camera = { center: [21.4, 41.9], zoom: 9, pitch: 45, bearing: -20 };

describe('remembering how the app was left', () => {
  it('brings back the camera, layer and spot after a restart', () => {
    const storage = store();
    createMemory(storage).keep({ camera, layer: 'rain', tilt: 45, spot: { lat: 41.7, lon: 21.7, elevation: 200, name: 'Veles', height: 201 }, open: true });
    expect(createMemory(storage).state).toEqual({ camera, layer: 'rain', tilt: 45, spot: { lat: 41.7, lon: 21.7, elevation: 200, name: 'Veles', height: 201 }, open: true });
  });
  it('starts fresh from missing, broken or impossible values', () => {
    const fresh = { camera: null, tilt: null, layer: null, spot: null, open: false };
    expect(createMemory(store()).state).toEqual(fresh);
    expect(createMemory(store('{oops')).state).toEqual(fresh);
    expect(cleanState({ camera: { ...camera, center: [999, 0] }, layer: 'x', tilt: 'y', spot: { lat: 'a' }, open: true })).toEqual(fresh);
  });
  it('still works when storage is blocked', () => {
    const blocked = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
    const memory = createMemory(blocked);
    expect(() => memory.keep({ layer: 'temp' })).not.toThrow();
  });
});

describe('world grid', () => {
  it('uses round degrees and only a few lines at any zoom', () => {
    expect(gridStep(150)).toBe(30);
    expect(gridStep(20)).toBe(5);
    expect(gridStep(3)).toBe(0.5);
  });
});
