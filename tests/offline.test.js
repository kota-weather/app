import { describe, it, expect } from 'vitest';
import { createOffline, MAX_PLACES } from '../src/offline.js';
import { renderKept } from '../src/render.js';

// The browser's cache, as far as it is used here.
function storage() {
  const kept = new Map();
  const url = (r) => (typeof r === 'string' ? r : r.url);
  const cache = {
    put: async (r, res) => void kept.set(url(r), await res.text()),
    delete: async (r) => kept.delete(url(r)),
    match: async (r) => (kept.has(url(r)) ? new Response(kept.get(url(r))) : undefined),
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
