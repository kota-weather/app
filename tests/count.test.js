import { describe, expect, it } from 'vitest';
import { countUrl } from '../src/count.js';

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
