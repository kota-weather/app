import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { joinPlaces, knownPlaces, searchPlaces, searchUrls, toPlaces } from '../src/search.js';

const feature = (name, value, lon, lat, extra = {}) => ({
  geometry: { coordinates: [lon, lat] },
  properties: { name, osm_value: value, ...extra },
});

describe('search', () => {
  it('asks separately for settlements and peaks abroad, and once at home', () => {
    expect(searchUrls(' Korab ')).toHaveLength(1);
    expect(new URL(searchUrls(' Korab ')[0]).searchParams.get('bbox')).toBe('20.45,40.85,23.05,42.4');
    const urls = searchUrls(' Korab ', false).map((u) => new URL(u));
    expect(urls.map((u) => u.searchParams.get('q'))).toEqual(['Korab', 'Korab', 'Korab']);
    expect(urls.slice(0, 2).map((u) => u.searchParams.getAll('osm_tag'))).toEqual([['place'], ['natural']]);
  });
  it('leaves out lifts and paths, which carry the names of peaks', () => {
    for (const url of [searchUrls('Sin Vrv')[0], searchUrls('Sin Vrv', false)[2]]) {
      const tags = new URL(url).searchParams.getAll('osm_tag');
      expect(tags).toContain('!aerialway');
      expect(tags).toContain('!highway:footway');
      expect(tags.every((tag) => tag.startsWith('!'))).toBe(true);
    }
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

describe('places the app knows itself', () => {
  const names = async (query) => (await knownPlaces(query)).map((p) => p.name);
  it('finds a peak in either alphabet, with or without its marks, and with a mistake in it', async () => {
    for (const typed of ['Ceripashina', 'ceripasina', 'Ceripašina', 'Церипашина', 'церипаш', 'Ceripahsina', 'Cerpashina']) expect((await names(typed))[0]).toBe('Ceripashina');
    for (const typed of ['Skopje', 'Скопје', 'Skoplje']) expect((await names(typed))[0]).toBe('Skopje');
    expect((await names('Tetovë'))[0]).toBe('Tetovo');
  });
  it('says how high a peak is and which town is close, to tell equal names apart', async () => {
    const [peak] = await knownPlaces('Sin Vrv');
    expect(peak).toMatchObject({ kind: 'Peak', height: 2550, area: 'Tetovo' });
  });
  it('suggests from the first letter, the big places first', async () => {
    expect((await names('s'))[0]).toBe('Skopje');
    expect((await names('б'))[0]).toBe('Bitola');
  });
  it('knows the highest peak, and lists a saved place once', async () => {
    const [pelister] = await knownPlaces('Pelister');
    // Tourist attractions too, but no huts.
    expect(pelister).toMatchObject({ kind: 'Peak', height: 2601 });
    expect((await knownPlaces('Popova Shapka'))[0].kind).toBe('Village');
    const [korab] = await knownPlaces('Korab');
    expect(korab).toMatchObject({ name: 'Golem Korab', height: 2764 });
    const skopje = { lat: 41.996, lon: 21.432, name: 'Skopje' };
    expect((await knownPlaces('Skopje', [skopje])).filter((p) => p.name === 'Skopje').map((p) => p.kind)).toEqual(['Saved']);
  });
  it('finds saved places too', async () => {
    const [first] = await knownPlaces('basecamp', [{ name: 'My basecamp', lat: 46, lon: 7, own: true }]);
    expect(first).toMatchObject({ name: 'My basecamp', kind: 'Saved', own: true });
  });
  it('finds nothing where there is nothing', async () => {
    expect(await names('Tokyo')).toEqual([]);
    expect(await names('!')).toEqual([]);
  });
  it('shows each place once, and abroad only the same name before the rest', () => {
    const home = [{ name: 'Veles', lat: 41.715, lon: 21.775, fit: 0 }, { name: 'Velestovo', lat: 41.08, lon: 20.83, fit: 1 }];
    const others = [{ name: 'Велес', lat: 41.716, lon: 21.774 }, { name: 'Veles Street', lat: 42, lon: 21.4 }];
    expect(joinPlaces(home, others).map((p) => p.name)).toEqual(['Veles', 'Velestovo', 'Veles Street']);
  });
});

describe('a search on a bad connection', () => {
  // The clock is moved by hand: with a real one these tests failed now and then on a busy computer.
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const search = async (...args) => {
    let open = true;
    const found = searchPlaces(...args).finally(() => (open = false));
    found.catch(() => {});
    // None of these searches may take a second; without this limit a wait that never ends would go unnoticed.
    for (let ms = 0; open; ms += 5) {
      if (ms > 1000) throw new Error('the search took too long');
      await vi.advanceTimersByTimeAsync(5);
    }
    return found;
  };
  const answer = (body) => ({ ok: true, status: 200, json: async () => body });
  const bitola = answer({ features: [feature('Bitola', 'city', 21.33, 41.03)] });
  const none = answer({ features: [] });
  const second = answer({ results: [{ name: 'Bitola', feature_code: 'PPLA', latitude: 41.03, longitude: 21.33, country: 'North Macedonia' }] });
  const empty = answer({});
  const down = new Error('down');
  const never = new Promise(() => {});
  // One answer for each of the three requests to Photon, settlements, natural features and everything, then the other service's.
  const service = (place, natural, all, backup, asked = []) => async (url) => {
    const { host, searchParams } = new URL(url);
    asked.push(host);
    const reply = host.startsWith('geocoding') ? backup : { place, natural }[searchParams.get('osm_tag')] ?? all;
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const names = async (...answers) => (await search('Bitola', false, { fetchImpl: service(...answers), grace: 20, patience: 40, mood: {} })).map((p) => p.name);

  it('shows what was found when one request fails', async () => {
    expect(await names(bitola, down, none, down)).toEqual(['Bitola']);
  });
  it('does not wait long for the rest once something was found', async () => {
    expect(await names(bitola, never, none, never)).toEqual(['Bitola']);
  });
  it('asks the other service when the first is down, silent or finds nothing', async () => {
    expect(await names(down, down, down, second)).toEqual(['Bitola']);
    expect(await names(never, never, never, second)).toEqual(['Bitola']);
    expect(await names(none, none, none, second)).toEqual(['Bitola']);
  });
  it('leaves the other service alone when the first answers', async () => {
    const asked = [];
    await names(bitola, none, none, second, asked);
    expect(asked.some((host) => host.startsWith('geocoding'))).toBe(false);
  });
  it('asks both at once after the first was silent, until it answers again', async () => {
    const mood = {};
    const ask = async (...answers) => {
      const start = Date.now();
      await search('Bitola', false, { fetchImpl: service(...answers), grace: 20, patience: 300, courtesy: 20, mood });
      return Date.now() - start;
    };
    expect(await ask(never, never, never, second)).toBeGreaterThan(250);
    expect(await ask(never, never, never, second)).toBeLessThan(150);
    await ask(bitola, none, none, never);
    expect(await ask(never, never, never, second)).toBeGreaterThan(250);
  });
  it('does not hold the other service being faster against the first', async () => {
    const later = (reply, ms) => new Promise((done) => setTimeout(done, ms, reply));
    const mood = { doubtUntil: Date.now() + 60000 };
    const before = mood.doubtUntil;
    const quick = { grace: 20, patience: 300, courtesy: 20, mood };
    await search('Bitola', true, { ...quick, fetchImpl: service(none, none, later(bitola, 150), second) });
    expect(mood.doubtUntil).toBe(before);
    // In time for the courtesy, the first is heard and trusted again.
    await search('Bitola', true, { ...quick, courtesy: 200, fetchImpl: service(none, none, later(bitola, 60), second) });
    expect(mood.doubtUntil).toBe(0);
  });
  it('waits for the first when the other service has nothing new', async () => {
    const street = answer({ features: [feature('Bitola Street', 'residential', 21.43, 41.99)] });
    const late = new Promise((done) => setTimeout(done, 120, street));
    const found = await search('Bitola', true, { fetchImpl: service(none, none, late, second), grace: 20, patience: 30, mood: {}, adds: () => false });
    expect(found.map((p) => p.name)).toEqual(['Bitola Street']);
  });
  it('fails when nothing came through', async () => {
    await expect(names(down, down, down, down)).rejects.toThrow('down');
  });
  it('does not say that nothing exists when a request failed', async () => {
    await expect(names(none, down, none, empty)).rejects.toThrow('down');
    expect(await names(none, none, none, empty)).toEqual([]);
  });
});

it('lists one business once, however many times it is on the map', () => {
  const at = (osm_value, lat) => ({ geometry: { coordinates: [21.431, lat] }, properties: { name: 'Пелистер', osm_value, county: 'Град Скопје' } });
  expect(toPlaces([at('restaurant', 41.995), at('outdoor_seating', 41.9951), at('hotel', 41.9952), at('village', 41.2)]).map((p) => p.kind)).toEqual(['Village', 'Restaurant']);
});
