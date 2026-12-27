import { describe, it, expect, vi } from 'vitest';
import { createOffline, MAX_PLACES } from '../src/offline.js';
import { renderKept } from '../src/render.js';

// The browser's cache, as far as it is used here.
function storage({ full = () => false } = {}) {
  const kept = new Map();
  const url = (r) => (typeof r === 'string' ? r : r.url);
  const cache = {
    put: async (r, res) => {
      if (full()) throw new Error('QuotaExceededError');
      kept.set(url(r), [await res.text(), { headers: res.headers }]);
    },
    delete: async (r) => kept.delete(url(r)),
    match: async (r) => (kept.has(url(r)) ? new Response(...kept.get(url(r))) : undefined),
    keys: async () => [...kept.keys()].map((u) => ({ url: u })),
  };
  return { open: async () => cache };
}

const now = new Date('2026-12-25T12:30:00Z');
const parsed = { moments: [Date.parse('2026-12-25T12:00:00Z')], times: ['2026-12-25T13:00'], dailyTimes: ['2026-12-25'], timeZone: 'Europe/Skopje' };
const spot = { lat: 41.996, lon: 21.431, elevation: 240 };

describe('forecasts kept for use without a connection', () => {
  it('gives back what was kept, with its time and height', async () => {
    const offline = createOffline(storage());
    await offline.keep(spot, parsed, { at: 5 });
    expect(await offline.find(spot, now)).toEqual({ at: 5, elevation: 240, parsed });
    expect(await offline.find({ lat: 41, lon: 21 }, now)).toBeNull();
  });
  it('does not give a forecast that no longer reaches today', async () => {
    const offline = createOffline(storage());
    await offline.keep(spot, parsed);
    expect(await offline.find(spot, new Date('2027-01-05T12:00:00Z'))).toBeNull();
  });
  it('takes a near one only for the own location', async () => {
    const offline = createOffline(storage());
    await offline.keep(spot, parsed);
    const near = { lat: 41.999, lon: 21.431 };
    expect(await offline.find(near, now)).toBeNull();
    expect(await offline.find({ ...near, mine: true }, now)).not.toBeNull();
  });
  it('lets the oldest go first, but never a saved place', async () => {
    const offline = createOffline(storage());
    await offline.keep(spot, parsed, { saved: [spot] });
    for (let i = 0; i < MAX_PLACES + 1; i++) await offline.keep({ lat: i / 10, lon: 20 }, parsed, { saved: [spot] });
    expect(await offline.find(spot, now)).not.toBeNull();
    expect(await offline.find({ lat: 0, lon: 20 }, now)).toBeNull();
    expect(await offline.find({ lat: MAX_PLACES / 10, lon: 20 }, now)).not.toBeNull();
  });
  it('keeps the earlier forecast when there is no room for the new one', async () => {
    let full = false;
    const offline = createOffline(storage({ full: () => full }));
    await offline.keep(spot, parsed, { at: 5 });
    full = true;
    await offline.keep(spot, parsed, { at: 6 });
    expect((await offline.find(spot, now)).at).toBe(5);
  });
  it('knows which was used last, also when a replaced one keeps its place in the list', async () => {
    vi.useFakeTimers({ now: 1000 });
    try {
      const offline = createOffline(storage());
      for (let i = 0; i < MAX_PLACES; i++) {
        vi.advanceTimersByTime(1);
        await offline.keep({ lat: i, lon: 20 }, parsed);
      }
      vi.advanceTimersByTime(1);
      await offline.keep({ lat: 0, lon: 20 }, parsed);
      await offline.keep({ lat: 50, lon: 20 }, parsed);
      expect(await offline.find({ lat: 0, lon: 20 }, now)).not.toBeNull();
      expect(await offline.find({ lat: 1, lon: 20 }, now)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  it('drops no more than needed when several are kept at the same time', async () => {
    const store = storage();
    const offline = createOffline(store);
    for (let i = 0; i < MAX_PLACES; i++) await offline.keep({ lat: i, lon: 20 }, parsed);
    // While the oldest one is about to be dropped for a new place, it is kept anew.
    const cache = await store.open();
    const drop = cache.delete;
    let again;
    cache.delete = async (r) => {
      again ??= offline.keep({ lat: 0, lon: 20 }, parsed);
      await new Promise((done) => setTimeout(done, 20));
      return drop(r);
    };
    await offline.keep({ lat: 50, lon: 20 }, parsed);
    await again;
    expect(await cache.keys()).toHaveLength(MAX_PLACES);
    for (const lat of [0, 50]) expect(await offline.find({ lat, lon: 20 }, now)).not.toBeNull();
  });
  it('stays quiet on a device that keeps nothing', async () => {
    const offline = createOffline(undefined);
    await offline.keep(spot, parsed);
    expect(await offline.find(spot, now)).toBeNull();
  });
});

describe('the line above a kept forecast', () => {
  const at = Date.parse('2026-12-25T10:00Z');
  it('offers to try again, but not while a new forecast is on its way', () => {
    for (const why of ['offline', 'old']) expect(renderKept(at, why, at)).toContain('class="retry"');
    expect(renderKept(at, 'busy', at)).toContain('Updating · forecast from');
    expect(renderKept(at, 'busy', at)).not.toContain('retry');
  });
});
