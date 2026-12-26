// Place search: first in the app's own list of names at home, then through Photon, a free search over OpenStreetMap
// data. Photon is often overloaded, so when it fails, Open-Meteo's search is asked.
import { ask } from './ask.js';
import { BOUNDS } from './bounds.js';
import { inCountry } from './country.js';
import { prefs } from './i18n.js';
import { inScript } from './latin.js';
import { findNames, loadNames, nameOf, soundOf } from './names.js';
import { closestTown, distanceKm } from './places.js';

const MOST = 8;
const FIRST = ['city', 'town', 'village', 'hamlet', 'suburb', 'peak', 'saddle', 'valley', 'lake', 'reservoir', 'national_park'];

export function searchUrls(query, onlyCountry = true) {
  const bbox = [BOUNDS.west, BOUNDS.south, BOUNDS.east, BOUNDS.north].join(',');
  // At home the app knows the settlements and natural features itself. Worldwide they get their own requests, so hotels
  // and streets cannot crowd them out.
  return (onlyCountry ? [null] : ['place', 'natural', null]).map((tag) => {
    const p = new URLSearchParams({ q: query.trim(), limit: '8', lang: prefs.lang === 'mk' ? 'default' : 'en' });
    if (onlyCountry) p.set('bbox', bbox);
    if (tag) p.set('osm_tag', tag);
    return `https://photon.komoot.io/api/?${p}`;
  });
}

export function toPlaces(features, onlyCountry = true) {
  const seen = new Set();
  const places = [];
  for (const f of features) {
    const [lon, lat] = f.geometry.coordinates;
    const { name, osm_value: value = '', county, city, state, country } = f.properties;
    if (!name || (onlyCountry && !inCountry(lat, lon))) continue;
    const key = `${name}|${value}|${lat.toFixed(2)}|${lon.toFixed(2)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const kind = (value.charAt(0).toUpperCase() + value.slice(1)).replace(/_/g, ' ');
    const area = onlyCountry ? county ?? city ?? state ?? '' : [state ?? county, country].filter(Boolean).join(', ');
    places.push({ name: inScript(name, prefs.lang), kind, area: inScript(area, prefs.lang), lat, lon });
  }
  const rank = (p) => {
    const i = FIRST.indexOf(p.kind.toLowerCase().replace(/ /g, '_'));
    return i < 0 ? FIRST.length : i;
  };
  if (onlyCountry) return places.sort((a, b) => rank(a) - rank(b)).slice(0, 8);
  // Worldwide, streets and hamlets share famous names: home and big places first, then the service's order.
  const big = (p) => (inCountry(p.lat, p.lon) || ['City', 'Province', 'State', 'Country'].includes(p.kind) ? 0 : 1);
  return places.sort((a, b) => big(a) - big(b)).slice(0, 8);
}

const written = (kind) => (kind.charAt(0).toUpperCase() + kind.slice(1)).replace(/_/g, ' ');

// What the device knows by itself: the saved places and the names at home. Works without a connection.
export async function knownPlaces(query, saved = []) {
  const typed = soundOf(query);
  if (!typed) return [];
  const own = saved.filter((s) => s.name && ` ${soundOf(s.name)}`.includes(` ${typed}`)).map((s) => ({ ...s, kind: 'Saved', area: '', fit: 0 }));
  const names = await loadNames().catch(() => []);
  const found = findNames(names, query).map((p) => {
    const town = ['city', 'town'].includes(p.kind) ? null : closestTown(names, p);
    return { name: nameOf(p), kind: written(p.kind), area: town ? nameOf(town) : '', height: p.height || null, lat: p.lat, lon: p.lon, fit: p.fit };
  });
  return [...own, ...found].slice(0, MOST);
}

// The device's own answers and the service's in one list, each place once. Worldwide, a name that is only similar
// at home does not stand before the place that was meant.
export function joinPlaces(known, others, onlyCountry = true) {
  const more = others.filter((o) => !known.some((k) => distanceKm(k, o) < 1.5 && soundOf(k.name) === soundOf(o.name)));
  if (onlyCountry) return [...known.slice(0, Math.max(5, MOST - more.length)), ...more].slice(0, MOST);
  return [...known.filter((k) => k.fit === 0), ...more, ...known.filter((k) => k.fit !== 0)].slice(0, MOST);
}

// Open-Meteo's own search: towns and large mountains of the whole world, without streets.
const FEATURES = { PPLC: 'city', PPLA: 'city', PPLA2: 'town', MT: 'peak', MTS: 'peak', PK: 'peak', VLC: 'peak', LK: 'lake', RSV: 'reservoir', PASS: 'saddle', VAL: 'valley' };
const BACKUP = 'https://geocoding-api.open-meteo.com';
// Opening the line to it can take seconds, so that is done when the search field is touched, before anything is typed.
export function greetBackup() {
  if (document.querySelector(`link[href="${BACKUP}"]`)) return;
  const link = Object.assign(document.createElement('link'), { rel: 'preconnect', href: BACKUP, crossOrigin: 'anonymous' });
  document.head.append(link);
}
export async function askBackup(query, onlyCountry, options) {
  const p = new URLSearchParams({ name: query.trim(), count: '8', language: prefs.lang });
  const { results = [] } = await ask(`${BACKUP}/v1/search?${p}`, options);
  return results
    .filter((r) => !onlyCountry || inCountry(r.latitude, r.longitude))
    .map((r) => ({
      name: inScript(r.name, prefs.lang),
      kind: written(FEATURES[r.feature_code] ?? (r.population > 100000 ? 'city' : /^PPL/.test(r.feature_code) ? 'village' : 'place')),
      area: inScript([r.admin1, r.country].filter(Boolean).join(', '), prefs.lang), lat: r.latitude, lon: r.longitude,
    }));
}

// Once something is found, how long the other requests may still take.
const GRACE_MS = 3000;
// How long Photon may be silent before the other service is asked as well.
const PATIENCE_MS = 800;
const DOUBT_MS = 5 * 60 * 1000;
const LIMIT_MS = 8000;

// One request that fails or hangs does not take the others down with it.
async function askPhoton(query, onlyCountry, { grace = GRACE_MS, limit = LIMIT_MS, ...rest }) {
  const options = { ...rest, limit };
  const urls = searchUrls(query, onlyCountry);
  const answers = urls.map(() => null);
  let problem = null;
  const places = () => {
    const known = answers.map((features) => features ?? []);
    return toPlaces((onlyCountry ? known : known.reverse()).flat(), onlyCountry);
  };
  await new Promise((done) => {
    const all = urls.map(async (url, i) => {
      try {
        answers[i] = (await ask(url, options)).features ?? [];
        if (places().length) setTimeout(done, grace);
      } catch (err) {
        problem = err;
      }
    });
    Promise.all(all).then(done);
  });
  const found = places();
  // "Nothing found" is only true when every request was answered.
  if (!found.length && problem) throw problem;
  return found;
}

// The first of the two services that finds something wins. "Nothing found" needs both to have nothing.
// `mood` remembers that Photon was silent, so that for a while both are asked at once.
const shared = { doubtUntil: 0 };
export async function searchPlaces(query, onlyCountry = true, { patience = PATIENCE_MS, signal, mood = shared, ...options } = {}) {
  const stop = new AbortController();
  const callOff = () => stop.abort();
  signal?.addEventListener('abort', callOff);
  const asking = { ...options, signal: stop.signal };
  let begin;
  const turn = new Promise((resolve) => (begin = resolve));
  const timer = setTimeout(begin, Date.now() < mood.doubtUntil ? 0 : patience);
  let answered = false;
  const some = (places) => {
    if (places.length) return places;
    begin();
    throw new Error('none');
  };
  const first = askPhoton(query, onlyCountry, asking).then((places) => {
    answered = true;
    return some(places);
  });
  first.catch(begin);
  const second = turn.then(() => {
    if (stop.signal.aborted) throw new Error('none');
    return askBackup(query, onlyCountry, asking);
  }).then(some);
  try {
    return await Promise.any([first, second]);
  } catch ({ errors }) {
    const problem = errors.find((err) => err.message !== 'none');
    if (problem) throw problem;
    return [];
  } finally {
    // A search that was called off says nothing about the service.
    if (!signal?.aborted) mood.doubtUntil = answered ? 0 : Date.now() + DOUBT_MS;
    signal?.removeEventListener('abort', callOff);
    clearTimeout(timer);
    stop.abort();
    begin();
  }
}
