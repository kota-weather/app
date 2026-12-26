// Fetches the forecast grids and keeps them, one per measure, so the free service is asked rarely.
//
// How the service counts: variables x models / 10, at least 1, for every grid point. One measure from
// all ten models is therefore exactly 1 call per point, and asking per measure never wastes any.
import { ask } from './ask.js';
import { COUNTRY_BOX, MEASURES, fieldUrl, gridPoints, mercY, parseField } from './field.js';

// The models themselves renew every 1 to 12 hours, so an hour-old grid is still current.
export const FRESH_MS = 60 * 60 * 1000;
const KEY = 'grid-4-';

// `area` says what is asked for: { onlyCountry, box, zoom, lat, lon }.
export function covers(field, area, now = Date.now()) {
  if (!field || now - field.loadedAt > FRESH_MS || field.onlyCountry !== area.onlyCountry) return false;
  if (area.onlyCountry) return true;
  const b = field.box;
  const u = (area.lon - b.west) / (b.east - b.west);
  const v = (mercY(area.lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north));
  return u > 0.25 && u < 0.75 && v > 0.25 && v < 0.75 && Math.abs(area.zoom - field.zoom) < 1.2;
}

export function createFieldStore(storage, fetchImpl, learning) {
  const fields = {};
  // Grids of an earlier version of the app are of no use any more.
  for (const measure of Object.keys(MEASURES)) storage.removeItem?.(`grid-3-${measure}`);
  // The country and the world are kept apart, so a late answer for one never pushes out the other.
  const slot = (measure, onlyCountry) => `${measure}|${onlyCountry}`;
  const pending = {};
  // After a refusal nothing is asked until the pause is over, and the pause doubles while it keeps refusing.
  let resting = { until: 0, limit: 'minute' };
  let refusals = 0;
  const refused = () => Object.assign(new Error('busy'), { pause: { ms: resting.until - Date.now(), limit: resting.limit } });

  // Country grids also survive a restart; world grids belong to one place and are not worth keeping.
  function remembered(measure) {
    if (fields[slot(measure, true)]) return;
    try {
      const kept = JSON.parse(storage.getItem(KEY + measure));
      if (kept?.values?.length && kept.values.length === kept.times?.length) fields[slot(measure, true)] = kept;
    } catch {
      // Nothing usable stored.
    }
  }

  function get(measure, area) {
    remembered(measure);
    const field = fields[slot(measure, area.onlyCountry)];
    return covers(field, area) ? field : null;
  }

  async function load(measure, area) {
    const have = get(measure, area);
    if (have) return have;
    if (Date.now() < resting.until) throw refused();
    const key = `${measure}|${JSON.stringify(area.onlyCountry ? true : area.box)}`;
    pending[key] ??= (async () => {
      const box = area.onlyCountry ? COUNTRY_BOX : area.box;
      const answers = await ask(fieldUrl(box, measure), { fetchImpl }).catch((err) => {
        if (err.message !== 'busy') throw err;
        const { ms, limit } = err.pause;
        const until = Date.now() + (limit === 'minute' ? Math.min(ms * 2 ** refusals++, 60 * 60 * 1000) : ms);
        // Two requests can be refused for different reasons. The longer pause counts.
        if (until > resting.until) resting = { until, limit };
        throw refused();
      });
      refusals = 0;
      const trusts = measure === 'temp' && learning ? await Promise.all(gridPoints(box).map((p) => learning.at(p.lat, p.lon))) : [];
      const field = Object.assign(parseField(answers, box, measure, trusts), {
        loadedAt: Date.now(), onlyCountry: area.onlyCountry, zoom: area.zoom,
      });
      fields[slot(measure, area.onlyCountry)] = field;
      if (area.onlyCountry) {
        try {
          storage.setItem(KEY + measure, JSON.stringify(field, (_, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
        } catch {
          // Kept for this visit only.
        }
      }
      return field;
    })().finally(() => delete pending[key]);
    return pending[key];
  }

  return { get, load };
}
