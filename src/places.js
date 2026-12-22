// Names a spot that was only tapped: "Near Veles". Uses Photon, the same free service as the search.
import { inCountry } from './country.js';
import { prefs } from './i18n.js';
import { inScript } from './latin.js';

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
export function namePlace(features, spot, onlyCountry) {
  const places = features
    .map(({ geometry: { coordinates: [lon, lat] }, properties: p }) => ({ name: p.name && inScript(p.name, prefs.lang), kind: p.osm_value, km: distanceKm(spot, { lat, lon }), lat, lon }))
    .filter((p) => p.name && p.km <= REACH.small && (!onlyCountry || inCountry(p.lat, p.lon)))
    .sort((a, b) => a.km - b.km);
  const here = places.find((p) => p.km <= (AT[p.kind] ?? 0));
  const best = here ?? places.find((p) => ['city', 'town'].includes(p.kind) && p.km <= REACH.town) ?? places[0];
  return best ? { name: best.name, at: Boolean(here) } : null;
}

export async function findNear(spot, onlyCountry, fetchImpl = fetch) {
  const answers = await Promise.all(nearUrls(spot.lat, spot.lon).map(async (url) => {
    const res = await fetchImpl(url);
    if (!res.ok) throw new Error(`Place names answered ${res.status}`);
    return (await res.json()).features ?? [];
  }));
  return namePlace(answers.flat(), spot, onlyCountry);
}
