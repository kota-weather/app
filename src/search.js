// Place search: first in the app's own list of names at home, then through Photon, a free search over OpenStreetMap
// data. Photon is often overloaded, so when it fails, Open-Meteo's search is asked.
import { ask } from './ask.js';
import { BOUNDS } from './bounds.js';
import { countryName, findCities, loadCities } from './cities.js';
import { inCountry } from './country.js';
import { prefs } from './i18n.js';
import { inScript } from './latin.js';
import { findNames, loadNames, nameOf, soundOf } from './names.js';
import { closestTown, distanceKm } from './places.js';
import { placeName, savedTitle } from './saved.js';

const MOST = 8;
// Two lists can put the middle of a large city this far apart.
const CITY_KM = 30;
// Ski lifts and paths are named after the peaks and places they lead to, and would be taken for them.
const NOT_PLACES = ['aerialway', ...['footway', 'path', 'track', 'steps', 'cycleway', 'bridleway'].map((way) => `highway:${way}`)];
const FIRST = ['city', 'town', 'village', 'hamlet', 'suburb', 'peak', 'saddle', 'valley', 'lake', 'reservoir', 'national_park'];

export function searchUrls(query, onlyCountry = true) {
  const bbox = [BOUNDS.west, BOUNDS.south, BOUNDS.east, BOUNDS.north].join(',');
  // At home the app knows the settlements and natural features itself. Worldwide they get their own requests, so hotels
  // and streets cannot crowd them out.
  return (onlyCountry ? [null] : ['place', 'natural', null]).map((tag) => {
    const p = new URLSearchParams({ q: query.trim(), limit: '8', lang: prefs.lang === 'mk' ? 'default' : 'en' });
    if (onlyCountry) p.set('bbox', bbox);
    for (const only of tag ? [tag] : NOT_PLACES.map((kind) => `!${kind}`)) p.append('osm_tag', only);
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
  // One business is often on the map several times over, as a restaurant, a hotel and its terrace: one row is enough.
  const once = (list) => list.filter((p, i) => !list.slice(0, i).some((q) => q.name === p.name && distanceKm(p, q) < 0.3)).slice(0, 8);
  if (onlyCountry) return once(places.sort((a, b) => rank(a) - rank(b)));
  // Worldwide, streets and hamlets share famous names: home and big places first, then the service's order.
  const big = (p) => (inCountry(p.lat, p.lon) || ['City', 'Province', 'State', 'Country'].includes(p.kind) ? 0 : 1);
  return once(places.sort((a, b) => big(a) - big(b)));
}

const written = (kind) => (kind.charAt(0).toUpperCase() + kind.slice(1)).replace(/_/g, ' ');

// What the device knows by itself: the saved places, the names at home and, with `world`, the large cities of the world.
// Works without a connection.
export async function knownPlaces(query, saved = [], world = false) {
  const typed = soundOf(query);
  if (!typed) return [];
  // A name from the map follows the chosen language, as in the saved list.
  const own = saved.filter((s) => s.name && ` ${soundOf(s.name)}`.includes(` ${typed}`)).map((s) => (
    { ...s, name: s.own ? s.name : placeName(s), title: savedTitle(s), kind: 'Saved', area: '', fit: 0 }
  ));
  const names = await loadNames().catch(() => []);
  // A place that is saved is not listed a second time.
  const isOwn = (p) => own.some((s) => distanceKm(s, p) < 1.5 && p.sounds.includes(soundOf(s.name)));
  const found = findNames(names, query).filter((p) => !isOwn(p)).map((p) => {
    const town = ['city', 'town'].includes(p.kind) ? null : closestTown(names, p);
    return { name: nameOf(p), kind: written(p.kind), area: town ? nameOf(town) : '', height: p.height || null, lat: p.lat, lon: p.lon, fit: p.fit };
  });
  if (!world) return [...own, ...found].slice(0, MOST);
  const abroad = findCities(await loadCities().catch(() => []), query).map((c) => (
    { name: c[prefs.lang], kind: 'City', area: countryName(c.country), lat: c.lat, lon: c.lon, fit: c.fit, alias: c.alias, large: true, sounds: c.sounds }
  )).filter((c) => !own.some((s) => distanceKm(s, c) < CITY_KM && soundOf(s.name) === soundOf(c.name)));
  // A city, at home or abroad, goes before a village that fits as well.
  const small = (p) => (['City', 'Town'].includes(p.kind) ? 0 : 1);
  return [...own, ...[...found, ...abroad].sort((a, b) => a.fit - b.fit || Boolean(a.alias) - Boolean(b.alias) || small(a) - small(b))].slice(0, MOST);
}

// The device's own answers and the service's in one list, each place once. What already stands in the list keeps its
// place, so nothing moves under a finger.
export function joinPlaces(known, others) {
  // A large city is known by all its names: "Wien" from the service is the Виена already listed.
  const same = (k, o) => soundOf(k.name) === soundOf(o.name) || Boolean(k.sounds?.includes(`|${soundOf(o.name)}|`));
  const more = others.filter((o) => !known.some((k) => distanceKm(k, o) < (k.large || o.large ? CITY_KM : 1.5) && same(k, o)));
  return [...known, ...more].slice(0, MOST + 4);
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
  if (onlyCountry) p.set('countryCode', 'MK');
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
// While both are asked at once, how long the other service's answer waits for Photon's, which knows more places.
const COURTESY_MS = 250;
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
// `mood` remembers that Photon was silent, so that for a while both are asked at once. `adds` says whether the other
// service's answer brings anything new; if not, Photon still gets its time.
const shared = { doubtUntil: 0 };
export async function searchPlaces(query, onlyCountry = true, { patience = PATIENCE_MS, signal, mood = shared, adds = () => true, courtesy = COURTESY_MS, ...options } = {}) {
  const stop = new AbortController();
  const callOff = () => stop.abort();
  signal?.addEventListener('abort', callOff);
  const asking = { ...options, signal: stop.signal };
  let begin;
  const turn = new Promise((resolve) => (begin = resolve));
  const started = Date.now();
  const doubted = started < mood.doubtUntil;
  const timer = setTimeout(begin, doubted ? 0 : patience);
  let photon = 'silent';
  const none = () => new Error('none');
  const first = askPhoton(query, onlyCountry, asking).then((places) => {
    photon = 'well';
    if (!places.length) throw none();
    return places;
  });
  first.catch(() => {
    if (photon === 'silent') photon = 'failed';
    begin();
  });
  const second = turn.then(async () => {
    if (stop.signal.aborted) throw none();
    const places = await askBackup(query, onlyCountry, asking);
    if (!places.length || !adds(places)) throw none();
    if (doubted && photon === 'silent') await Promise.race([first.catch(() => {}), new Promise((done) => setTimeout(done, courtesy))]);
    return places;
  });
  try {
    return await Promise.any([first, second]);
  } catch ({ errors }) {
    const problem = errors.find((err) => err.message !== 'none');
    if (problem) throw problem;
    return [];
  } finally {
    // A search that was called off, or won by the other service before Photon had its time, says nothing about Photon.
    if (photon === 'well') mood.doubtUntil = 0;
    else if (!signal?.aborted && (photon === 'failed' || Date.now() - started >= patience)) mood.doubtUntil = Date.now() + DOUBT_MS;
    signal?.removeEventListener('abort', callOff);
    clearTimeout(timer);
    stop.abort();
    begin();
  }
}
