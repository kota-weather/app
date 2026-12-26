import { describe, it, expect } from 'vitest';
import { keptView, startView, viewVisibility } from '../src/views.js';

describe('startView', () => {
  it('opens Macedonia for someone in Macedonia and the world for everyone else', () => {
    expect(startView(null, 'Europe/Skopje')).toEqual({ satellite: false, onlyCountry: true, pins: false });
    expect(startView(null, 'America/New_York').onlyCountry).toBe(false);
    expect(startView(null, undefined).onlyCountry).toBe(false);
  });
  it('keeps what was chosen before, wherever the person is', () => {
    expect(startView({ onlyCountry: true, satellite: true }, 'Asia/Tokyo')).toEqual({ satellite: true, onlyCountry: true, pins: false });
    expect(startView({ onlyCountry: false }, 'Europe/Skopje').onlyCountry).toBe(false);
  });
  it('ignores a damaged setting', () => {
    expect(startView({ onlyCountry: 'yes', other: true }, 'Europe/Skopje')).toEqual({ satellite: false, onlyCountry: true, pins: false });
  });
});

describe('keptView', () => {
  const memory = (start = {}) => ({ data: { ...start }, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });
  it('keeps the first area when the person travels, in both directions', () => {
    const visitor = memory();
    expect(keptView(visitor, 'Europe/Berlin').onlyCountry).toBe(false);
    expect(keptView(visitor, 'Europe/Skopje').onlyCountry).toBe(false);
    const local = memory();
    expect(keptView(local, 'Europe/Skopje').onlyCountry).toBe(true);
    expect(keptView(local, 'Europe/Athens').onlyCountry).toBe(true);
  });
  it('opens even when the storage is damaged or closed', () => {
    expect(keptView(memory({ view: '{broken' }), 'Europe/Skopje').onlyCountry).toBe(true);
    const closed = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } };
    expect(keptView(closed, 'Asia/Tokyo').onlyCountry).toBe(false);
  });
});

describe('viewVisibility', () => {
  it('swaps the drawn map for imagery when satellite is on', () => {
    const v = viewVisibility({ satellite: true, onlyCountry: true });
    expect(v.satellite).toBe('visible');
    expect(v.hillshade).toBe('none');
    expect(v['contour-major']).toBe('none');
    expect(v.water).toBe('none');
  });
  it('hides the drawn town over the satellite picture, which shows the real one', () => {
    for (const id of ['built', 'buildings', 'streets', 'road-names']) {
      expect(viewVisibility({ satellite: true, onlyCountry: true })[id]).toBe('none');
      expect(viewVisibility({ satellite: false, onlyCountry: true })[id]).toBe('visible');
    }
  });
  it('hides the mask only when the country-only view is off', () => {
    expect(viewVisibility({ satellite: false, onlyCountry: true })['outside-mask']).toBe('visible');
    expect(viewVisibility({ satellite: false, onlyCountry: false })['outside-mask']).toBe('none');
  });
});
