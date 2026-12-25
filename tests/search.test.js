import { describe, it, expect } from 'vitest';
import { searchPlaces, searchUrls, toPlaces } from '../src/search.js';

const feature = (name, value, lon, lat, extra = {}) => ({
  geometry: { coordinates: [lon, lat] },
  properties: { name, osm_value: value, ...extra },
});

describe('search', () => {
  it('asks separately for settlements and peaks, then everything', () => {
    const urls = searchUrls(' Korab ').map((u) => new URL(u));
    expect(urls.map((u) => u.searchParams.get('q'))).toEqual(['Korab', 'Korab', 'Korab']);
    expect(urls.map((u) => u.searchParams.get('osm_tag'))).toEqual(['place', 'natural', null]);
    expect(urls[0].searchParams.get('bbox')).toBe('20.45,40.85,23.05,42.4');
  });
  it('searches everywhere when the whole world is on', () => {
    expect(new URL(searchUrls('Tokyo', false)[0]).searchParams.has('bbox')).toBe(false);
    const [p] = toPlaces([feature('Tokyo', 'city', 139.7, 35.7, { country: 'Japan' })], false);
    expect(p).toMatchObject({ name: 'Tokyo', area: 'Japan' });
    const order = toPlaces([feature('Tokyo', 'province', 139.7, 35.7), feature('Tokyo', 'village', 143, -6)], false);
    expect(order.map((x) => x.kind)).toEqual(['Province', 'Village']);
  });
  it('puts home before a street abroad with the same name', () => {
    const list = [feature('Skopje', 'residential', 9, 50), feature('Skopje', 'city', 21.43, 41.99)];
    expect(toPlaces(list, false)[0].kind).toBe('City');
  });
  it('keeps places inside the country, once each, settlements and peaks first', () => {
    const places = toPlaces([
      feature('Hotel Neda', 'hotel', 20.65, 41.6),
      feature('Korabi', 'residential', 20.74, 42.21),
      feature('Galichnik', 'village', 20.65, 41.59, { county: 'Mavrovo' }),
      feature('Galichnik', 'village', 20.65, 41.59),
    ]);
    expect(places.map((p) => p.name)).toEqual(['Galichnik', 'Hotel Neda']);
    expect(places[0]).toEqual({ name: 'Galichnik', kind: 'Village', area: 'Mavrovo', lat: 41.59, lon: 20.65 });
  });
});

describe('a search on a bad connection', () => {
  const bitola = { ok: true, status: 200, json: async () => ({ features: [feature('Bitola', 'city', 21.33, 41.03)] }) };
  const none = { ok: true, status: 200, json: async () => ({ features: [] }) };
  // One answer for each of the three requests: settlements, natural features, everything.
  const service = (...answers) => async (url) => {
    const tag = new URL(url).searchParams.get('osm_tag');
    const answer = answers[['place', 'natural', null].indexOf(tag)];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  const down = new Error('down');
  const never = new Promise(() => {});
  const names = async (...answers) => (await searchPlaces('Bitola', true, { fetchImpl: service(...answers), grace: 20 })).map((p) => p.name);

  it('shows what was found when one request fails', async () => {
    expect(await names(bitola, down, none)).toEqual(['Bitola']);
  });
  it('does not wait long for the rest once something was found', async () => {
    expect(await names(bitola, never, none)).toEqual(['Bitola']);
  });
  it('fails when nothing came through', async () => {
    await expect(names(down, down, down)).rejects.toThrow('down');
  });
  it('does not say that nothing exists when a request failed', async () => {
    await expect(names(none, down, none)).rejects.toThrow('down');
    expect(await names(none, none, none)).toEqual([]);
  });
});
