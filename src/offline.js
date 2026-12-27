// The last forecast of each place opened or saved, kept on this device so it can be read without a connection.
import { isCurrent } from './forecast.js';

// Not under the app's own cache prefix, so a new version of the app does not throw it away.
const NAME = 'kota-forecasts';
const HOME = 'https://forecast.invalid/';
// When each was last put in. Browsers do not agree on whether a replaced entry moves to the end of the list.
const USED = 'x-used';
export const MAX_PLACES = 30;
// "My location" is never measured twice at exactly the same point.
const NEAR_KM = 1;

export const placeKey = ({ lat, lon }) => `${lat.toFixed(4)},${lon.toFixed(4)}`;
const km = (a, b) => 111.32 * Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180));
const placeOf = (request) => {
  const [lat, lon] = request.url.slice(HOME.length).split(',').map(Number);
  return { lat, lon };
};

// One after the other, also with the app open twice: two that make room at the same time would drop more than is needed.
let queue = Promise.resolve();
const inTurn = (job) => {
  const locks = globalThis.navigator?.locks;
  queue = queue.then(() => (locks ? locks.request(NAME, job) : job())).catch(() => {});
  return queue;
};

export function createOffline(storage = globalThis.caches) {
  // A device that refuses to keep anything just needs a connection.
  const open = async () => storage?.open(NAME);
  return {
    // `saved` are the places that must not make room for others.
    keep: (spot, parsed, { at = Date.now(), saved = [] } = {}) => inTurn(async () => {
      try {
        const cache = await open();
        const url = HOME + placeKey(spot);
        // Replaced in one step: when there is no room for the new one, the earlier one stays.
        await cache?.put(url, new Response(JSON.stringify({ at, elevation: spot.elevation ?? null, parsed }), { headers: { [USED]: String(Date.now()) } }));
        const all = (await cache?.keys()) ?? [];
        if (all.length <= MAX_PLACES) return;
        const protectedKeys = new Set([...saved.map((s) => HOME + placeKey(s)), url]);
        const others = await Promise.all(all.filter((r) => !protectedKeys.has(r.url)).map(async (r) => [Number((await cache.match(r))?.headers.get(USED)) || 0, r]));
        await Promise.all(others.sort((a, b) => a[0] - b[0]).slice(0, all.length - MAX_PLACES).map(([, r]) => cache.delete(r)));
      } catch {
        // No room: nothing is kept.
      }
    }),
    // The kept forecast, or null. One that no longer reaches today is of no use.
    async find(spot, now = new Date()) {
      try {
        const cache = await open();
        let found = await cache?.match(HOME + placeKey(spot));
        if (!found && spot.mine) {
          const [near] = ((await cache?.keys()) ?? []).map((r) => [km(spot, placeOf(r)), r]).filter(([d]) => d <= NEAR_KM).sort((a, b) => a[0] - b[0]);
          if (near) found = await cache.match(near[1]);
        }
        const entry = await found?.json();
        return entry && isCurrent(entry.parsed, now) ? entry : null;
      } catch {
        return null;
      }
    },
  };
}
