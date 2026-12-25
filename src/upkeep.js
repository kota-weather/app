// Decides what an open forecast needs to stay true to the clock.
import { nowIndex, placeTime } from './forecast.js';

export const STALE_MS = 30 * 60 * 1000;
// After a failed try the service and the battery get some rest.
export const RETRY_MS = 10 * 60 * 1000;
// When to try again after a failure: after the ordinary rest, or later when the service says so.
export const restUntil = (err, now = Date.now()) => now + Math.max(RETRY_MS, err?.pause?.ms ?? 0);

// Whether a forecast that could not be had is asked for again by itself: when the connection returns, or when
// someone comes back to the app. A request sent just before the connection returned may never be answered, so
// it is sent anew. Never against a limit of the service, and never for a closed forecast.
export function askAnew({ open, shown, loading, failed, limited, online = false }) {
  if (!open || shown) return false;
  return loading ? online : failed && !limited;
}

// 'load' for a new day, or when someone comes back after a while; 'draw' for a new hour. A closed forecast
// asks for nothing, because asking sends its place to the service.
export function nextStep({ parsed, open, back, loadedAt, retryAt, drawnHour, now = Date.now() }) {
  if (!open) return null;
  const day = (ms) => placeTime(parsed, ms).slice(0, 10);
  const aged = day(now) !== day(loadedAt) || (back && now - loadedAt > STALE_MS);
  if (aged && now >= retryAt) return 'load';
  // By its place in the list, because the clock shows one hour twice when summer time ends.
  return nowIndex(parsed, new Date(now)) !== drawnHour ? 'draw' : null;
}
