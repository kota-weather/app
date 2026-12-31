import { describe, it, expect } from 'vitest';
import { watchGlobe } from '../src/globeOpening.js';
import { flowFrom, loadWind, readWind, windUrl } from '../src/winds.js';

const answer = (speed, from) => Array.from({ length: 264 }, () => ({ current: { wind_speed_10m: speed, wind_direction_10m: from } }));
const memory = () => ({ data: {}, getItem(k) { return this.data[k] ?? null; }, setItem(k, v) { this.data[k] = v; } });

describe('the winds on the globe', () => {
  it('asks for the whole net at once', () => {
    expect(new URL(windUrl()).searchParams.get('latitude').split(',')).toHaveLength(264);
  });
  it('blows away from where it comes from', () => {
    // A west wind goes east.
    const [u, v] = flowFrom(readWind(answer(10, 270)))(179, 80);
    expect(u).toBeCloseTo(10);
    expect(v).toBeCloseTo(0);
  });
  const reply = (body, status = 200) => async () => ({ ok: status < 300, status, headers: { get: () => '120' }, json: async () => body });
  it('is asked once and then kept', async () => {
    const storage = memory();
    let asked = 0;
    const fetchImpl = async () => (asked++, await reply(answer(5, 0))());
    await loadWind({ storage, fetchImpl });
    await loadWind({ storage, fetchImpl });
    expect(asked).toBe(1);
  });
  it('asks again for a net that is not whole, and draws none from a short answer', async () => {
    const storage = memory();
    storage.setItem('globeWind', JSON.stringify({ at: Date.now(), net: [] }));
    const flow = await loadWind({ storage, fetchImpl: reply(answer(5, 0)), clock: Date.now });
    expect(flow(0, 0)[1]).toBeCloseTo(-5);
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0).slice(1)), clock: () => 1e13 })).rejects.toThrow('incomplete');
  });
  it('works with storage that refuses, gives up on a silent service and then waits', async () => {
    const closed = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } };
    await expect(loadWind({ storage: closed, fetchImpl: reply(answer(5, 0)), clock: () => 2e13 })).resolves.toBeTypeOf('function');
    await expect(loadWind({ storage: memory(), fetchImpl: () => new Promise(() => {}), limit: 10, clock: () => 3e13 })).rejects.toThrow('slow');
    // The pause is counted from the refusal, here ten seconds after the asking.
    let time = 4e13;
    const late = async () => ((time += 10000), reply({}, 429)());
    await expect(loadWind({ storage: memory(), fetchImpl: late, clock: () => time })).rejects.toThrow('busy');
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0)), clock: () => 4e13 + 121000 })).rejects.toThrow('paused');
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0)), clock: () => 4e13 + 131000 })).resolves.toBeTypeOf('function');
  });
  it('takes no missing reading for calm air', async () => {
    const empty = Array.from({ length: 264 }, () => ({}));
    await expect(loadWind({ storage: memory(), fetchImpl: reply(empty), clock: () => 5e13 })).rejects.toThrow('incomplete');
    expect(readWind([{ current: { wind_speed_10m: 0 } }])[0].every((v) => v === 0)).toBe(true);
    expect(readWind([{ current: { wind_speed_10m: 4 } }])[0].every(Number.isNaN)).toBe(true);
  });
});

describe('the far limit of the globe', () => {
  // The map library applies the limit again when it is asked about its camera, so the limit must not ask.
  it('asks the map nothing while it is applied', () => {
    let limit;
    let applying = false;
    const ask = (value) => () => {
      if (applying) throw new Error('asked from inside the limit');
      return value;
    };
    const map = { getVerticalFieldOfView: ask(36.87), getMaxZoom: ask(16), getZoom: ask(2), setTransformConstrain: (f) => (limit = f), on() {} };
    watchGlobe({ map, container: { clientWidth: 375, clientHeight: 812, addEventListener() {} }, view: { onlyCountry: false } }).areaChanged();
    applying = true;
    class Point { constructor(lng, lat) { Object.assign(this, { lng, lat }); } }
    expect(limit(new Point(10, 40), 15).zoom).toBe(15);
  });
});
