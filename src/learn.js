import { MODELS } from './models.js';

// What Kota has learned: which four models together came closest to weather stations all over the world.
// scripts/learn.mjs works it out once a day. The same list counts everywhere: lists for each region were no better.
export const SOURCE = 'https://raw.githubusercontent.com/kota-weather/app/scores/trust.json';
const KEY = 'trust';
const DAY = 24 * 3600 * 1000;
// Measurements arrive some days late. A list much older than that says nothing about this month's weather.
const OLD = 14 * DAY;
const RENEW = 12 * 3600 * 1000;
// After a failed try the next forecast asks again, but not sooner than this.
const AGAIN = 10 * 60 * 1000;
// A first forecast waits this long for the list, and then goes without it.
const PATIENCE = 1500;
// How far the temperature moves from the middle of all models to the middle of those four. Halfway helped
// at more stations than the whole way did.
export const SHARE = 0.5;

export function cleanTrust(raw, now = Date.now()) {
  const { upto, models } = raw ?? {};
  const age = now - Date.parse(upto);
  if (!(age >= 0 && age < OLD) || !Array.isArray(models) || models.length !== 4 || new Set(models).size !== 4 || !models.every((m) => MODELS.includes(m))) return null;
  return { upto, models };
}

// Learned from forecasts one day ahead. It still helped on the third day and, in the Balkans, no longer on the
// fifth, so it counts for three days and is gone a day later. Hours are counted from the start of today.
export const hourFade = (hour) => Math.min(1, Math.max(0, (96 - hour) / 24));
export const dayFade = (day) => (day < 3 ? 1 : day === 3 ? 0.5 : 0);

export function createLearning({ storage, fetchImpl = (...a) => fetch(...a), now = Date.now } = {}) {
  let trust = null;
  let ready = Promise.resolve();
  // The same moment of patience for all forecasts together, not one for each.
  let waited = ready;
  // When the list is asked for next.
  let due = Infinity;
  function renew() {
    due = now() + AGAIN;
    ready = (async () => {
      try {
        const res = await fetchImpl(SOURCE);
        const fresh = res.ok ? cleanTrust(await res.json(), now()) : null;
        if (!fresh) return;
        trust = fresh;
        due = now() + RENEW;
        storage.setItem(KEY, JSON.stringify({ at: now(), trust }));
      } catch {
        // Without the list, or without room to keep it, the middle of all models stands.
      }
    })();
    waited = Promise.race([ready, new Promise((r) => setTimeout(r, PATIENCE))]);
    return ready;
  }
  return {
    start() {
      let kept = null;
      try {
        kept = JSON.parse(storage.getItem(KEY));
      } catch {
        // Nothing usable stored.
      }
      trust = cleanTrust(kept?.trust, now());
      if (!trust || !(now() - kept.at < RENEW)) return renew();
      due = kept.at + RENEW;
      return ready;
    },
    // For a forecast on its way: waits a moment for the first list, never when one is already here.
    async list() {
      // The app can stay open longer than a list is good for.
      trust = cleanTrust(trust, now());
      if (now() >= due) renew();
      if (!trust) await waited;
      return trust && { models: trust.models, share: SHARE };
    },
  };
}
