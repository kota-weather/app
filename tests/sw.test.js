import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const HOME = 'https://owner.github.io/weather/';
const source = readFileSync('src/sw.js', 'utf8').replace('self.__FILES__', '["./", "./assets/app-1.js"]').replace('self.__VERSION__', '"v2"');

// The worker with a small stand-in for the browser: caches by name, and a network that can go down.
function start({ network, others = {} }) {
  const stores = new Map(Object.entries(others).map(([name, files]) => [name, new Map(Object.entries(files))]));
  const full = (r) => new URL(typeof r === 'string' ? r : r.url, HOME).href;
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return {
      match: async (r, { ignoreSearch, ignoreVary } = {}) => {
        const kept = store.get(ignoreSearch ? full(r).split('?')[0] : full(r));
        return kept?.varies && !ignoreVary ? undefined : kept;
      },
      put: async (r, res) => void store.set(full(r), res),
      addAll: async (all) => { for (const r of all) store.set(full(r), await network(full(r))); },
    };
  };
  const heard = {};
  const self = { registration: { scope: HOME }, location: new URL(`${HOME}sw.js`), clients: { claim() {} }, skipWaiting() {}, addEventListener: (name, run) => (heard[name] = run) };
  class Request { constructor(url) { this.url = full(url); } }
  const Response = { error: () => 'error' };
  runInNewContext(source, { self, caches: { open, keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k) }, fetch: (r) => network(full(r)), Request, Response, URL });
  async function send(name, event = {}) {
    const waits = [];
    let answer;
    heard[name]({ waitUntil: (p) => waits.push(p), respondWith: (p) => (answer = p), ...event });
    const result = await answer;
    await Promise.all(waits);
    return result;
  }
  return { stores, send, get: (path, mode = 'cors') => send('fetch', { request: { url: full(path), method: 'GET', mode } }) };
}
const file = (name, ok = true) => ({ name, ok, type: 'basic', clone: () => file(name, ok) });
const down = async () => { throw new Error('offline'); };

describe('service worker', () => {
  it('opens without a connection right after installing', async () => {
    let network = async (url) => file(url);
    const sw = start({ network: (url) => network(url) });
    await sw.send('install');
    network = down;
    expect((await sw.get('./?from=home', 'navigate')).name).toBe(HOME);
    expect((await sw.get('./assets/app-1.js')).name).toContain('app-1.js');
  });
  it('opens from files that the server marked as varying', async () => {
    let network = async (url) => ({ ...file(url), varies: true });
    const sw = start({ network: (url) => network(url) });
    await sw.send('install');
    network = down;
    expect((await sw.get('./', 'navigate')).name).toBe(HOME);
    expect((await sw.get('./assets/app-1.js')).name).toContain('app-1.js');
  });
  it('never answers for a missing script with the page', async () => {
    let network = async (url) => file(url);
    const sw = start({ network: (url) => network(url) });
    await sw.send('install');
    network = down;
    expect(await sw.get('./assets/gone.js')).toBe('error');
  });
  it('removes only its own old caches', async () => {
    const sw = start({ network: down, others: { 'mk-weather:/weather/:v1': {}, 'mk-weather:/other/:v1': {}, 'sibling-app': {} } });
    await sw.send('activate');
    expect([...sw.stores.keys()]).toEqual(['mk-weather:/other/:v1', 'sibling-app']);
  });
  it('keeps out of other folders and does not keep errors', async () => {
    const sw = start({ network: async (url) => file(url, false) });
    expect(await sw.get('/other/page.html')).toBeUndefined();
    await sw.get('./icon.svg');
    expect([...sw.stores.values()].every((store) => store.size === 0)).toBe(true);
  });
});
