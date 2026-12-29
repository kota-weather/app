import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const HOME = 'https://owner.github.io/weather/';
const source = readFileSync('src/sw.js', 'utf8').replace('self.__FILES__', '["./", "./assets/app-1.js"]').replace('self.__VERSION__', '"v2"');

// The worker with a small stand-in for the browser: caches by name, and a network that can go down.
function start({ network, others = {}, pages = [], worker, registration = {} }) {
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
      keys: async () => [...store.keys()],
      delete: async (r) => store.delete(full(r)),
      addAll: async (all) => { for (const r of all) store.set(full(r), await network(full(r))); },
    };
  };
  const heard = {};
  const self = { serviceWorker: worker, registration: Object.assign(registration, { scope: HOME }), location: new URL(`${HOME}sw.js`), clients: { claim() {}, matchAll: async () => pages.map((url) => ({ url })) }, skipWaiting() {}, addEventListener: (name, run) => (heard[name] = run) };
  class Request { constructor(url) { this.url = full(url); } }
  const Response = { error: () => 'error' };
  runInNewContext(source, { self, caches: { open, keys: async () => [...stores.keys()], delete: async (k) => stores.delete(k) }, fetch: (r) => network(full(r)), Request, Response, URL, setTimeout: (run) => setTimeout(run, 5) });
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
  it('takes files that did not change from the version before, and everything else anew', async () => {
    const asked = [];
    const kept = { [`${HOME}assets/app-1.js`]: file('kept'), [HOME]: file('old page') };
    const sw = start({ network: async (url) => (asked.push(url), file(url)), others: { 'mk-weather:/weather/:v1': kept } });
    await sw.send('install');
    await sw.send('activate');
    expect(asked).toEqual([HOME]);
    expect((await sw.get('./assets/app-1.js')).name).toBe('kept');
    expect([...sw.stores.keys()]).toEqual(['mk-weather:/weather/:v2']);
  });
  it('leaves the files of an earlier version to a page that is still open, and removes them once none is', async () => {
    const pages = [HOME];
    const old = { [`${HOME}assets/cities-0.js`]: file('old cities') };
    const newer = 'mk-weather:/weather/:v3';
    const sw = start({ network: async (url) => file(url, !url.includes('cities')), others: { 'mk-weather:/weather/:v1': old }, pages });
    await sw.send('install');
    await sw.send('activate');
    expect((await sw.get('./assets/cities-0.js')).name).toBe('old cities');
    // The website on the same address is not the app, and the files of a version being installed are not old.
    pages[0] = 'https://owner.github.io/';
    sw.stores.set(newer, new Map());
    await sw.get('./', 'navigate');
    expect([...sw.stores.keys()]).toEqual(['mk-weather:/weather/:v2', newer]);
  });
  it('finds and later removes the files of a newer version after going back to the one before', async () => {
    const pages = [HOME];
    const worker = { state: 'activated' };
    const registration = {};
    const newer = 'mk-weather:/weather/:v3';
    const sw = start({ network: down, pages, worker, registration, others: { 'mk-weather:/weather/:v2': {}, [newer]: { [`${HOME}assets/cities-3.js`]: file('newer cities') } } });
    expect((await sw.get('./assets/cities-3.js')).name).toBe('newer cities');
    const left = async () => (await sw.get('./', 'navigate'), sw.stores.has(newer));
    expect(await left()).toBe(true);
    pages.length = 0;
    // Not while that version is on its way, nor once it has taken over.
    registration.waiting = {};
    expect(await left()).toBe(true);
    registration.waiting = null;
    worker.state = 'redundant';
    expect(await left()).toBe(true);
    worker.state = 'activated';
    expect(await left()).toBe(false);
  });
  it('opens with its own page and files when an update was cut off', async () => {
    let network = async (url) => file(url);
    const sw = start({ network: (url) => network(url) });
    await sw.send('install');
    network = async () => file('page of the next version');
    expect((await sw.get('./', 'navigate')).name).toBe('page of the next version');
    network = down;
    expect((await sw.get('./', 'navigate')).name).toBe(HOME);
  });
  it('opens its kept page when the server does not answer or answers with its own failure', async () => {
    let network = async (url) => file(url);
    const sw = start({ network: (url) => network(url) });
    await sw.send('install');
    network = () => new Promise(() => {});
    expect((await sw.get('./', 'navigate')).name).toBe(HOME);
    network = async () => ({ ...file('503 page', false), status: 503 });
    expect((await sw.get('./', 'navigate')).name).toBe(HOME);
  });
  it('does not wait without end for the list of the map tiles when it has one', async () => {
    const list = 'https://tiles.openfreemap.org/planet';
    let network = async (url) => file(url);
    const sw = start({ network: (url) => network(url) });
    await sw.get(list);
    network = () => new Promise(() => {});
    expect((await sw.get(list)).name).toBe(list);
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
  it('shows the parts of the map seen before without a connection, and keeps them across versions', async () => {
    const tile = 'https://tiles.openfreemap.org/planet/1/9/2/3.pbf';
    const height = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/2/3.png';
    const list = 'https://tiles.openfreemap.org/planet';
    let asked = [];
    let network = async (url) => (asked.push(url), file(`${url}#${asked.length}`));
    const sw = start({ network: (url) => network(url) });
    for (const url of [tile, height, list]) await sw.get(url);
    await sw.send('activate');
    asked = [];
    await sw.get(tile);
    expect((await sw.get(list)).name).toBe(`${list}#1`);
    expect(asked).toEqual([list]);
    network = down;
    for (const url of [tile, height, list]) expect((await sw.get(url)).name).toContain(url);
    await expect(sw.get(`${tile}?never-seen`)).rejects.toThrow('offline');
  });
  it('makes room by dropping the oldest parts of the map, and keeps no failed ones', async () => {
    const sw = start({ network: async (url) => file(url, !url.includes('bad')) });
    const at = (n) => `https://tiles.openfreemap.org/planet/1/14/${n}/1.pbf`;
    await sw.get(at('bad'));
    for (let n = 1; n <= 651; n++) await sw.get(at(n));
    const kept = [...sw.stores.get('mk-weather:/weather/:maps').keys()];
    expect(kept.length).toBe(600);
    expect(kept[0]).toBe(at(52));
    // A worker started again looks at once, not after another fifty.
    const again = start({ network: async (url) => file(url), others: { 'mk-weather:/weather/:maps': Object.fromEntries(Array.from({ length: 640 }, (_, n) => [at(n + 1), file('x')])) } });
    await again.get(at(9000));
    expect(again.stores.get('mk-weather:/weather/:maps').size).toBe(600);
  });
  it('never keeps a forecast', async () => {
    const sw = start({ network: async (url) => file(url) });
    expect(await sw.get('https://api.open-meteo.com/v1/forecast?latitude=42')).toBeUndefined();
    expect(sw.stores.size).toBe(0);
  });
  it('keeps out of other folders and does not keep errors', async () => {
    const sw = start({ network: async (url) => file(url, false) });
    expect(await sw.get('/other/page.html')).toBeUndefined();
    await sw.get('./icon.svg');
    expect([...sw.stores.values()].every((store) => store.size === 0)).toBe(true);
  });
});
