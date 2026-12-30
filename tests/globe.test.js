import { describe, it, expect } from 'vitest';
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
    const flow = await loadWind({ storage, fetchImpl: reply(answer(5, 0)), now: Date.now() });
    expect(flow(0, 0)[1]).toBeCloseTo(-5);
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0).slice(1)), now: 1e13 })).rejects.toThrow('incomplete');
  });
  it('works with storage that refuses, gives up on a silent service and then waits', async () => {
    const closed = { getItem() { throw new Error('closed'); }, setItem() { throw new Error('closed'); } };
    await expect(loadWind({ storage: closed, fetchImpl: reply(answer(5, 0)), now: 2e13 })).resolves.toBeTypeOf('function');
    await expect(loadWind({ storage: memory(), fetchImpl: () => new Promise(() => {}), limit: 10, now: 3e13 })).rejects.toThrow('slow');
    await expect(loadWind({ storage: memory(), fetchImpl: reply({}, 429), now: 4e13 })).rejects.toThrow('busy');
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0)), now: 4e13 + 60000 })).rejects.toThrow('paused');
    await expect(loadWind({ storage: memory(), fetchImpl: reply(answer(5, 0)), now: 4e13 + 121000 })).resolves.toBeTypeOf('function');
  });
});
