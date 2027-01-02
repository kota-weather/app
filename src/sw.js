// Keeps the app itself on the device, so it opens at once and without a connection. Of the map it keeps
// the parts seen last, so those show without a connection too. Weather is never kept here.
// The build fills in the list of files and a version made from them (see scripts/service-worker.mjs).
const FILES = self.__FILES__;
const VERSION = self.__VERSION__;

// Other apps can live on the same address, so only this app's own folder and caches are ever touched.
const HOME = new URL(self.registration.scope).pathname;
const MINE = `mk-weather:${HOME}:`;
const CACHE = MINE + VERSION;

// Map tiles, heights and letters stay across versions of the app, the oldest ones making room for new ones.
const MAPS = `${MINE}maps`;
const MAX_TILES = 600;
const MAP_HOME = 'https://tiles.openfreemap.org/';
// Its list of tile addresses changes when the map data is renewed, so a fresh one goes first.
const MAP_LIST = `${MAP_HOME}planet`;
// The wide satellite picture too: its licence allows it, and its year is in its address. The close one's terms do not.
const isMap = (url) => [MAP_HOME, 'https://s3.amazonaws.com/elevation-tiles-prod/', 'https://tiles.maps.eox.at/'].some((home) => url.startsWith(home));

// Files in assets/ carry a fingerprint in their name, so what the page has just loaded, or an earlier version of the
// app still has, is the same file and is not downloaded again. The others go past the browser's own cache, so an old
// page is never stored with new files.
async function store() {
  const cache = await caches.open(CACHE);
  const before = await others();
  await Promise.all(FILES.map(async (file) => {
    const lasting = file.startsWith('./assets/');
    for (const key of lasting ? before : []) {
      const kept = await (await caches.open(key)).match(file, { ignoreVary: true });
      if (kept) return cache.put(file, kept);
    }
    return cache.addAll([new Request(file, { cache: lasting ? 'default' : 'reload' })]);
  }));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(store());
});

// The files of all other versions, in order of making. A version that comes back after a newer one stands before it.
const others = async () => (await caches.keys()).filter((key) => key.startsWith(MINE) && key !== MAPS && key !== CACHE);

// Those of them that surely are not of a version about to take over. The worker in charge knows that there is none when no
// other is on its way. Where the browser does not tell who is in charge, what was made after this version may be newer.
async function old() {
  const [keys, all] = [await others(), await caches.keys()];
  const { installing, waiting } = self.registration;
  if (installing || waiting) return [];
  if (['activating', 'activated'].includes(self.serviceWorker?.state)) return keys;
  return self.serviceWorker ? [] : keys.filter((key) => all.indexOf(key) < all.indexOf(CACHE) || !all.includes(CACHE));
}

// A page left open since an earlier version may still ask for a file of its own that it had not needed yet, such as the list of
// cities. So those files stay until the app is started with no page of it open.
async function tidy() {
  const gone = await old();
  if (!gone.length) return;
  const pages = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (pages.some(({ url }) => url.startsWith(self.registration.scope))) return;
  await Promise.all(gone.map((key) => caches.delete(key)));
}

self.addEventListener('activate', (event) => event.waitUntil(tidy().then(() => self.clients.claim())));

// How long a kept copy waits for a fresh one before it is used.
const PATIENCE = 3000;
const KEEPING_MS = 30000;
// The fresh answer, or the kept one when the fresh one fails, is the server's own failure, or takes too long.
const orKept = (asked, kept) => Promise.race([
  asked.then((fresh) => (fresh.status >= 500 ? kept : fresh), () => kept),
  new Promise((done) => setTimeout(() => done(kept), PATIENCE)),
]);

async function answer(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  const page = request.mode === 'navigate';
  if (page) event.waitUntil(tidy());
  // The files are the same for everyone, whatever the server says about answers that vary.
  const kept = await cache.match(request, { ignoreSearch: page, ignoreVary: true });
  // Files in assets/ carry a fingerprint in their name, so a kept one is never out of date, also one of another version.
  if (new URL(request.url).pathname.startsWith(`${HOME}assets/`)) {
    if (kept) return kept;
    for (const key of await others()) {
      const found = await (await caches.open(key)).match(request, { ignoreVary: true });
      if (found) return found;
    }
  }
  // A page that is kept is not held up by a weak connection or a failing server.
  if (page) {
    const spare = kept ?? await cache.match('./', { ignoreVary: true });
    if (spare) return orKept(fetch(request), spare);
  }
  try {
    const fresh = await fetch(request);
    // A page is never kept: it can already be the next version's, and without a connection its files would be missing.
    if (fresh.ok && fresh.type === 'basic' && !page) event.waitUntil(cache.put(request, fresh.clone()));
    return fresh;
  } catch {
    // Only a page may be replaced by the app's page. A missing script must fail as a missing script.
    return kept ?? Response.error();
  }
}

let puts = 0;
async function keepTile(cache, request, answer) {
  try {
    await cache.put(request, answer);
    // Counting everything kept takes time, so only now and then. The browser restarts this worker often, and then the count
    // begins anew, so the first one counts too.
    if (puts++ % 50) return;
    const all = await cache.keys();
    await Promise.all(all.slice(0, Math.max(0, all.length - MAX_TILES)).map((old) => cache.delete(old)));
  } catch {
    // No room on the device: the map then simply needs a connection.
  }
}

async function answerMap(event) {
  const { request } = event;
  const cache = await caches.open(MAPS);
  const kept = await cache.match(request, { ignoreVary: true });
  // What is behind a tile's address never changes.
  if (kept && request.url !== MAP_LIST) return kept;
  const asked = fetch(request).then((fresh) => {
    // The copy is taken here, before anyone reads the answer.
    const saved = fresh.ok ? keepTile(cache, request, fresh.clone()) : null;
    return { fresh, saved };
  });
  // The worker is kept awake for the copy, though not without end for a request that hangs.
  event.waitUntil(Promise.race([asked.then(({ saved }) => saved).catch(() => {}), new Promise((done) => setTimeout(done, KEEPING_MS))]));
  const fresh = asked.then((a) => a.fresh);
  return kept ? orKept(fresh, kept) : fresh;
}

self.addEventListener('fetch', (event) => {
  if (event.request.method === 'GET' && isMap(event.request.url)) return event.respondWith(answerMap(event));
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET' || origin !== self.location.origin || !pathname.startsWith(HOME)) return;
  event.respondWith(answer(event));
});
