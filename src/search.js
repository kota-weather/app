// Place search through Photon, a free search over OpenStreetMap data.
import { BOUNDS } from './bounds.js';
import { inCountry } from './country.js';
import { prefs } from './i18n.js';
import { inScript } from './latin.js';

const FIRST = ['city', 'town', 'village', 'hamlet', 'suburb', 'peak', 'saddle', 'valley', 'lake', 'reservoir', 'national_park'];

export function searchUrls(query, onlyCountry = true) {
  const bbox = [BOUNDS.west, BOUNDS.south, BOUNDS.east, BOUNDS.north].join(',');
  // Settlements and natural features get their own requests, so hotels and streets cannot crowd them out.
  return ['place', 'natural', null].map((tag) => {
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

export async function searchPlaces(query, onlyCountry = true, fetchImpl = fetch) {
  const answers = await Promise.all(
    searchUrls(query, onlyCountry).map(async (url) => {
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`Search answered ${res.status}`);
      return (await res.json()).features ?? [];
    }),
  );
  return toPlaces((onlyCountry ? answers : answers.reverse()).flat(), onlyCountry);
}
