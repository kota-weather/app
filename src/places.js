// Names a spot that was only tapped: "Near Veles". At home from the app's own list of names, elsewhere through Photon,
// the same free service as the search.
import { ask } from './ask.js';
import { inCountry } from './country.js';
import { prefs } from './i18n.js';
import { inScript } from './latin.js';
import { loadNames, nameOf } from './names.js';

const TOWNS = ['place:city', 'place:town'];
const SMALL = ['place:village', 'place:hamlet', 'natural:peak'];
// How far away a name still says something about the spot, in km.
const REACH = { town: 10, small: 15 };
// Within this distance the spot simply is that place.
const AT = { city: 2.5, town: 1.2, village: 0.6, hamlet: 0.4, peak: 0.3 };

export function nearUrls(lat, lon) {
  return [[TOWNS, REACH.town], [SMALL, REACH.small]].map(([tags, radius]) => {
    const p = new URLSearchParams({ lat: lat.toFixed(4), lon: lon.toFixed(4), radius: String(radius), limit: '6', lang: prefs.lang === 'mk' ? 'default' : 'en' });
    for (const tag of tags) p.append('osm_tag', tag);
    return `https://photon.komoot.io/reverse?${p}`;
  });
}

export function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6371;
}

// The place that names the spot best: the one it stands on, else a town close by, else the closest.
export function namePlace(found, spot, onlyCountry) {
  const places = found
    .map((p) => ({ ...p, km: distanceKm(spot, p) }))
    .filter((p) => p.name && p.km <= REACH.small && (!onlyCountry || inCountry(p.lat, p.lon)))
    .sort((a, b) => a.km - b.km);
  const here = places.find((p) => p.km <= (AT[p.kind] ?? 0));
  const best = here ?? places.find((p) => ['city', 'town'].includes(p.kind) && p.km <= REACH.town) ?? places[0];
  return best ? { name: best.name, at: Boolean(here), ...(best.both && { both: best.both }) } : null;
}

export const fromFeature = ({ geometry: { coordinates: [lon, lat] }, properties: p }) => ({ name: p.name && inScript(p.name, prefs.lang), kind: p.osm_value, lat, lon });

const TITLES = ['city', 'town', 'village', 'hamlet', 'peak'];
// The town a village or a peak belongs to, as the crow flies: tells places with the same name apart.
export function closestTown(names, spot) {
  let best = null;
  for (const p of names) if ((p.kind === 'city' || p.kind === 'town') && (!best || distanceKm(spot, p) < distanceKm(spot, best))) best = p;
  return best;
}

export async function findNear(spot, onlyCountry, options) {
  if (inCountry(spot.lat, spot.lon)) {
    const names = await loadNames();
    return namePlace(names.filter((p) => TITLES.includes(p.kind)).map((p) => ({ name: nameOf(p), both: { en: p.en, mk: p.mk }, kind: p.kind, lat: p.lat, lon: p.lon })), spot, true);
  }
  // The device's own location goes to the weather service only. A spot kept by an earlier version does not tell whether it
  // was that, so only one surely tapped on the map is looked up.
  if (!spot.picked || spot.mine || spot.measured) return null;
  const answers = await Promise.all(nearUrls(spot.lat, spot.lon).map(async (url) => (await ask(url, options)).features ?? []));
  return namePlace(answers.flat().map(fromFeature), spot, onlyCountry);
}
