import { describe, it, expect } from 'vitest';
import { distanceKm, findNear, fromFeature, namePlace, nearUrls } from '../src/places.js';
import { renderHead } from '../src/render.js';

const at = (name, kind, lon, lat) => fromFeature({ geometry: { coordinates: [lon, lat] }, properties: { name, osm_value: kind } });
const veles = at('Veles', 'town', 21.775, 41.715);
const rashtani = at('Rashtani', 'village', 21.712, 41.724);
const korab = at('Golem Korab', 'peak', 20.5469, 41.7903);

describe('naming a tapped spot', () => {
  it('prefers a town close by to a closer village', () => {
    expect(namePlace([rashtani, veles], { lat: 41.73, lon: 21.735 }, true)).toEqual({ name: 'Veles', at: false });
  });
  it('is the place itself when the spot stands on it', () => {
    expect(namePlace([rashtani, veles], { lat: 41.724, lon: 21.713 }, true)).toEqual({ name: 'Rashtani', at: true });
    expect(namePlace([korab], { lat: 41.7903, lon: 20.547 }, false)).toEqual({ name: 'Golem Korab', at: true });
  });
  it('gives no name when nothing is near, or only places abroad', () => {
    expect(namePlace([veles], { lat: 41.3, lon: 21.2 }, true)).toBeNull();
    expect(namePlace([at('Prizren', 'city', 20.74, 42.21)], { lat: 42.15, lon: 20.8 }, true)).toBeNull();
  });
  it('measures distance', () => {
    expect(distanceKm({ lat: 41, lon: 21 }, { lat: 42, lon: 21 })).toBeCloseTo(111.2, 0);
  });
  it('names a spot at home without asking anyone', async () => {
    const fetchImpl = async () => {
      throw new Error('asked');
    };
    expect(await findNear({ lat: 42.0159, lon: 20.8535 }, true, { fetchImpl })).toEqual({ name: 'Ceripashina', at: true, both: { en: 'Ceripashina', mk: 'Церипашина' } });
    // Nor is the own location abroad sent anywhere, before or after it is saved.
    // One kept by an earlier version, which did not say where it came from, stays here too.
    for (const own of [{ mine: true, picked: true }, { measured: true, picked: true }, {}, { name: '' }]) expect(await findNear({ lat: 45.9, lon: 7.7, ...own }, false, { fetchImpl })).toBeNull();
    expect(await findNear({ lat: 41.725, lon: 21.78 }, false, { fetchImpl })).toMatchObject({ name: 'Veles' });
  });
  it('asks for towns and for small places separately', async () => {
    const urls = [];
    await findNear({ lat: 45.9, lon: 7.7, picked: true }, false, { fetchImpl: async (url) => (urls.push(url), { ok: true, json: async () => ({ features: [] }) }) });
    expect(urls).toEqual(nearUrls(45.9, 7.7));
    expect(new URL(urls[0]).searchParams.getAll('osm_tag')).toEqual(['place:city', 'place:town']);
  });
  it('shows the name with height and coordinates below, and never a bare height as title', () => {
    const html = renderHead({ lat: 41.73, lon: 21.735, elevation: 396, near: { name: '<b>Veles', at: false } }, false, 'now');
    expect(html).toContain('Near &lt;b&gt;Veles');
    expect(html).toContain('396 m, 41.730°N');
    expect(renderHead({ lat: 41.73, lon: 21.735, elevation: 396 }, null, 'now')).toContain('Selected location');
  });
});
