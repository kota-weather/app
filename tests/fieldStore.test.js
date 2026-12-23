import { describe, it, expect, vi } from 'vitest';
import { FRESH_MS, covers, createFieldStore } from '../src/fieldStore.js';
import { COLS, ROWS, COUNTRY_BOX, boxAround } from '../src/field.js';
import { MODELS } from '../src/forecast.js';

const answer = { elevation: 500, hourly: { time: ['2026-12-22T12:00', '2026-12-22T13:00'], ...Object.fromEntries(MODELS.map((m) => [`precipitation_${m}`, [0, 1]])) } };
const memory = (kept = {}) => ({ kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) });
const service = (status = 200) => {
  const calls = [];
  return Object.assign(async (url) => (calls.push(url), { ok: status === 200, status, json: async () => Array(COLS * ROWS).fill(answer) }), { calls });
};
const home = { onlyCountry: true, box: COUNTRY_BOX, zoom: 7, lat: 41.6, lon: 21.7 };

describe('grid store', () => {
  it('asks once, then answers from memory, also after a restart', async () => {
    const storage = memory();
    const fetch = service();
    const store = createFieldStore(storage, fetch);
    await Promise.all([store.load('rain', home), store.load('rain', home)]);
    await store.load('rain', home);
    expect(fetch.calls).toHaveLength(1);
    expect(createFieldStore(storage, fetch).get('rain', home).values[0][0]).toBe(1);
  });
  it('keeps the country when an answer for the world comes in', async () => {
    const store = createFieldStore(memory(), service());
    await store.load('rain', home);
    await store.load('rain', { ...home, onlyCountry: false });
    expect(store.get('rain', home)).not.toBeNull();
  });
  it('asks again once the grid is an hour old, or for another area', () => {
    const field = { loadedAt: 0, onlyCountry: true };
    expect(covers(field, home, FRESH_MS)).toBe(true);
    expect(covers(field, home, FRESH_MS + 1)).toBe(false);
    expect(covers(field, { ...home, onlyCountry: false }, 1)).toBe(false);
    const world = { loadedAt: 0, onlyCountry: false, zoom: 6, box: boxAround(35, 139, 6, 400, 800) };
    expect(covers(world, { onlyCountry: false, lat: 35, lon: 139, zoom: 6.5 }, 1)).toBe(true);
    expect(covers(world, { onlyCountry: false, lat: 35, lon: 100, zoom: 6.5 }, 1)).toBe(false);
  });
  it('leaves the service alone after a refusal, and longer after each one', async () => {
    vi.useFakeTimers();
    const fetch = service(429);
    const store = createFieldStore(memory(), fetch);
    const refused = () => expect(store.load('rain', home)).rejects.toThrow('busy');
    await refused();
    await refused();
    expect(fetch.calls).toHaveLength(1);
    vi.advanceTimersByTime(61000);
    await refused();
    expect(fetch.calls).toHaveLength(2);
    vi.advanceTimersByTime(61000);
    await refused();
    expect(fetch.calls).toHaveLength(2);
    vi.advanceTimersByTime(61000);
    await refused();
    expect(fetch.calls).toHaveLength(3);
    vi.useRealTimers();
  });
  it('keeps the longer pause when two requests are refused', async () => {
    const waiting = [];
    const store = createFieldStore(memory(), () => new Promise((done) => waiting.push(done)));
    const refusals = ['rain', 'temp'].map((m) => store.load(m, home).catch((err) => err.pause.limit));
    waiting.forEach((done, i) => done({ ok: false, status: 429, json: async () => ({ reason: ['Daily limit', 'Minutely limit'][i] }) }));
    expect(await Promise.all(refusals)).toEqual(['day', 'day']);
    await expect(store.load('wind', home)).rejects.toMatchObject({ pause: { limit: 'day' } });
  });
  it('ignores broken stored data', () => {
    expect(createFieldStore(memory({ 'grid-3-rain': '{"values":[1]}' })).get('rain', home)).toBeNull();
  });
});
