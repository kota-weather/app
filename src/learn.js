// What Kota has learned: which models came closest to the weather stations in the past month.
// scripts/learn.mjs works it out once a day, for the stations around North Macedonia. Elsewhere nothing changes.
export const SOURCE = 'https://raw.githubusercontent.com/kota-weather/app/scores/trust.json';
const KEY = 'trust';
const DAY = 24 * 3600 * 1000;
// Measurements arrive some days late. A list much older than that says nothing about this month's weather.
const OLD = 14 * DAY;
const RENEW = 12 * 3600 * 1000;
// A first forecast waits this long for the list, and then goes without it.
const PATIENCE = 1500;
// How far the temperature moves from the middle of all models to the middle of the best four. Halfway helped
// at more stations than the whole way did.
const SHARE = 0.5;
// Outside the area of the stations the share runs out over this many degrees, so the map shows no edge.
const EDGE = 1;

export function cleanTrust(raw, now = Date.now()) {
  const { upto, box, models } = raw ?? {};
  const age = now - Date.parse(upto);
  if (!(age < OLD) || !Array.isArray(models) || models.length !== 4 || !models.every((m) => typeof m === 'string')) return null;
  if (!['west', 'east', 'south', 'north'].every((side) => Number.isFinite(box?.[side]))) return null;
  return { upto, box, models };
}

// The models to lean towards at this point and how far, or null where nothing was learned.
export function trustAt(trust, lat, lon) {
  if (!trust) return null;
  const { west, east, south, north } = trust.box;
  const out = Math.max(west - lon, lon - east, south - lat, lat - north, 0);
  const share = SHARE * Math.max(0, 1 - out / EDGE);
  return share > 0 ? { models: trust.models, share } : null;
}

// Learned from forecasts one day ahead. It still helped on the third day and no longer on the fifth,
// so it counts for three days and is gone a day later. Hours are counted from the start of today.
export const hourFade = (hour) => Math.min(1, Math.max(0, (96 - hour) / 24));
export const dayFade = (day) => (day < 3 ? 1 : day === 3 ? 0.5 : 0);

export function createLearning({ storage, fetchImpl = (...a) => fetch(...a), now = Date.now } = {}) {
  let trust = null;
  let ready = Promise.resolve();
  // The same moment of patience for all forecasts together, not one for each.
  let waited = ready;
  return {
    start() {
      let kept = null;
      try {
        kept = JSON.parse(storage.getItem(KEY));
      } catch {
        // Nothing usable stored.
      }
      trust = cleanTrust(kept?.trust, now());
      if (trust && now() - kept.at < RENEW) return ready;
      ready = (async () => {
        try {
          const res = await fetchImpl(SOURCE);
          const fresh = res.ok ? cleanTrust(await res.json(), now()) : null;
          if (!fresh) return;
          trust = fresh;
          storage.setItem(KEY, JSON.stringify({ at: now(), trust }));
        } catch {
          // Without the list, or without room to keep it, the middle of all models stands.
        }
      })();
      waited = Promise.race([ready, new Promise((r) => setTimeout(r, PATIENCE))]);
      return ready;
    },
    // For a forecast on its way: waits a moment for the first list, never when one is already here.
    async at(lat, lon) {
      if (!trust) await waited;
      return trustAt(trust, lat, lon);
    },
  };
}
