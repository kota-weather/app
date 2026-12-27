import { afterEach, describe, it, expect, vi } from 'vitest';
import relay from '../relay/worker.js';

const APP = 'https://kota-weather.github.io';
const ask = (path, { origin = APP, method = 'GET' } = {}) => relay.fetch(new Request(`https://relay.test${path}`, { method, headers: { origin } }), {}, { waitUntil() {} });
afterEach(() => vi.unstubAllGlobals());

describe('the relay for official warnings', () => {
  it('passes on the feed of a known country, with the time it was read', async () => {
    const get = vi.fn(async () => new Response('{"warnings":[]}'));
    vi.stubGlobal('fetch', get);
    const answer = await ask('/mk');
    expect(get.mock.calls[0][0]).toBe('https://feeds.meteoalarm.org/api/v1/warnings/feeds-republic-of-north-macedonia');
    expect(await answer.json()).toEqual({ warnings: [] });
    expect(answer.headers.get('access-control-allow-origin')).toBe(APP);
    expect(Date.now() - Number(answer.headers.get('x-read-at'))).toBeLessThan(5000);
  });
  it('contacts nobody for another page, an unknown country or another method', async () => {
    const get = vi.fn();
    vi.stubGlobal('fetch', get);
    expect((await ask('/mk', { origin: 'https://example.com' })).status).toBe(403);
    expect((await ask('/constructor')).status).toBe(404);
    expect((await ask('/../x')).status).toBe(404);
    expect((await ask('/mk', { method: 'POST' })).status).toBe(405);
    expect(get).not.toHaveBeenCalled();
  });
  it('says so when the feed fails or is far too large', async () => {
    vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
    expect((await ask('/gr')).status).toBe(502);
    vi.stubGlobal('fetch', async () => { throw new Error('down'); });
    expect((await ask('/gr')).status).toBe(502);
    vi.stubGlobal('fetch', async () => new Response('{}', { headers: { 'content-length': '41000000' } }));
    expect((await ask('/nl')).status).toBe(413);
  });
  it('counts what it reads when the feed does not say its size, and keeps nothing of one too large or cut off', async () => {
    const put = vi.fn();
    vi.stubGlobal('caches', { default: { match: async () => undefined, put } });
    const feed = (chunks, broken) => async () => new Response(new ReadableStream({
      pull(c) {
        if (chunks--) return c.enqueue(new Uint8Array(1e6));
        broken ? c.error(new Error('cut')) : c.close();
      },
    }));
    vi.stubGlobal('fetch', feed(6));
    expect((await ask('/nl')).status).toBe(413);
    vi.stubGlobal('fetch', feed(2, true));
    expect((await ask('/nl')).status).toBe(502);
    expect(put).not.toHaveBeenCalled();
    vi.stubGlobal('fetch', feed(5));
    const answer = await ask('/nl');
    expect((await answer.arrayBuffer()).byteLength).toBe(5e6);
    expect(put).toHaveBeenCalledTimes(1);
  });
});
