// Keeps the app itself on the device, so it opens at once and without a connection. Weather and maps are never kept here.
// The build fills in the list of files and a version made from them (see scripts/service-worker.mjs).
const FILES = self.__FILES__;
const VERSION = self.__VERSION__;

// Other apps can live on the same address, so only this app's own folder and caches are ever touched.
const HOME = new URL(self.registration.scope).pathname;
const MINE = `mk-weather:${HOME}:`;
const CACHE = MINE + VERSION;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // Past the browser's own cache, so an old page is never stored with new files.
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((file) => new Request(file, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith(MINE) && key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function answer(event) {
  const { request } = event;
  const cache = await caches.open(CACHE);
  const page = request.mode === 'navigate';
  // The files are the same for everyone, whatever the server says about answers that vary.
  const kept = await cache.match(request, { ignoreSearch: page, ignoreVary: true });
  // Files in assets/ carry a fingerprint in their name, so a kept one is never out of date.
  if (kept && new URL(request.url).pathname.startsWith(`${HOME}assets/`)) return kept;
  try {
    const fresh = await fetch(request);
    if (fresh.ok && fresh.type === 'basic') event.waitUntil(cache.put(request, fresh.clone()));
    return fresh;
  } catch {
    // Only a page may be replaced by the app's page. A missing script must fail as a missing script.
    return kept ?? (page ? await cache.match('./', { ignoreVary: true }) : undefined) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { origin, pathname } = new URL(event.request.url);
  if (event.request.method !== 'GET' || origin !== self.location.origin || !pathname.startsWith(HOME)) return;
  event.respondWith(answer(event));
});
