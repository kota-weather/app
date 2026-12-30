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
  it('is asked once and then kept, and is not made up when it cannot be had', async () => {
    const storage = memory();
    let asked = 0;
    const get = async () => (asked++, { ok: true, json: async () => answer(5, 0) });
    await loadWind(storage, get);
    await loadWind(storage, get);
    expect(asked).toBe(1);
    await expect(loadWind(memory(), async () => ({ ok: false, status: 429 }))).rejects.toThrow('429');
  });
});
