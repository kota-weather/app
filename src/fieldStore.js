// Fetches the forecast grids and keeps them, one per measure, so the free service is asked rarely.
//
// How the service counts: variables x models / 10, at least 1, for every grid point. One measure from
// all ten models is therefore exactly 1 call per point, and asking per measure never wastes any.
import { COUNTRY_BOX, fieldUrl, mercY, parseField } from './field.js';

// The models themselves renew every 1 to 12 hours, so an hour-old grid is still current.
export const FRESH_MS = 60 * 60 * 1000;
const KEY = 'grid-3-';

// `area` says what is asked for: { onlyCountry, box, zoom, lat, lon }.
export function covers(field, area, now = Date.now()) {
  if (!field || now - field.loadedAt > FRESH_MS || field.onlyCountry !== area.onlyCountry) return false;
  if (area.onlyCountry) return true;
  const b = field.box;
  const u = (area.lon - b.west) / (b.east - b.west);
  const v = (mercY(area.lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north));
  return u > 0.25 && u < 0.75 && v > 0.25 && v < 0.75 && Math.abs(area.zoom - field.zoom) < 1.2;
}

export function createFieldStore(storage, fetchImpl = (...a) => fetch(...a)) {
  const fields = {};
  const pending = {};

  // Country grids also survive a restart; world grids belong to one place and are not worth keeping.
  function remembered(measure) {
    if (fields[measure]) return;
    try {
      const kept = JSON.parse(storage.getItem(KEY + measure));
      if (kept?.values?.length && kept.values.length === kept.times?.length) fields[measure] = kept;
    } catch {
      // Nothing usable stored.
    }
  }

  function get(measure, area) {
    remembered(measure);
    return covers(fields[measure], area) ? fields[measure] : null;
  }

  async function load(measure, area) {
    const have = get(measure, area);
    if (have) return have;
    const key = `${measure}|${JSON.stringify(area.onlyCountry ? true : area.box)}`;
    pending[key] ??= (async () => {
      const box = area.onlyCountry ? COUNTRY_BOX : area.box;
      const res = await fetchImpl(fieldUrl(box, measure));
      if (res.status === 429) throw new Error('busy');
      if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
      const field = Object.assign(parseField(await res.json(), box, measure), {
        loadedAt: Date.now(), onlyCountry: area.onlyCountry, zoom: area.zoom,
      });
      fields[measure] = field;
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
