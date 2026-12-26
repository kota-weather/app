import { describe, expect, it, vi } from 'vitest';
import { countInstall, countUrl } from '../src/count.js';

const live = { hostname: 'kota-weather.github.io' };
const sent = (what, more) => Object.fromEntries(new URL(countUrl(what, { ...live, ...more })).searchParams);

describe('counting visits', () => {
  it('counts only on the public address, and never against someone\'s wish', () => {
    expect(countUrl('/app', { hostname: 'localhost' })).toBeNull();
    expect(countUrl('/app', { hostname: '192.168.1.5' })).toBeNull();
    expect(countUrl('/app', { ...live, optedOut: true })).toBeNull();
    expect(countUrl('/app', live)).toContain('https://kota-weather.goatcounter.com/count?');
  });
  it('sends the page and the site someone came from, and nothing else', () => {
    const { rnd, ...visit } = sent('/app', { referrer: 'https://example.com/private/page?q=secret' });
    expect(rnd).toMatch(/^\w+$/);
    expect(visit).toEqual({ p: '/app', r: 'https://example.com' });
    expect(Object.keys(sent('install', { event: true }))).toEqual(['p', 'e', 'rnd']);
  });
  it('leaves out its own address and anything that is not a site', () => {
    for (const referrer of ['', 'https://kota-weather.github.io/', 'android-app://com.example/', 'nonsense']) expect(sent('/app', { referrer })).not.toHaveProperty('r');
  });
});

describe('counting an installed app', () => {
  const memory = (kept = {}) => ({ getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } });
  const url = 'https://example.com/count';
  it('is sent once per device, however often the app opens', async () => {
    const storage = memory();
    const fetch = vi.fn(async () => ({ ok: true }));
    for (let i = 0; i < 3; i += 1) await countInstall({ url, storage, fetch });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('is tried again at the next opening when it did not arrive', async () => {
    const storage = memory();
    const fetch = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true });
    for (let i = 0; i < 5; i += 1) await countInstall({ url, storage, fetch });
    expect(fetch).toHaveBeenCalledTimes(3);
  });
  it('sends nothing when it may not count, or cannot remember that it did', async () => {
    const fetch = vi.fn(async () => ({ ok: true }));
    await countInstall({ url: null, storage: memory(), fetch });
    await countInstall({ url, storage: { getItem: () => null, setItem: () => { throw new Error('No storage'); } }, fetch });
    await countInstall({ url, storage: { getItem: () => { throw new Error('No storage'); } }, fetch });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('asks for phones behind one address to be counted apart, only for this', () => {
    expect(sent('app-on-device', { event: true, apart: true })).toMatchObject({ p: 'app-on-device', e: 'true', ns: 'true' });
    expect(sent('/app')).not.toHaveProperty('ns');
  });
});
