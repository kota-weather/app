// Writes src/names.json: the towns, villages, peaks, lakes and huts of North Macedonia, from an answer of OpenStreetMap's
// Overpass service saved in a file. Run by hand when the names should be renewed: node scripts/names.mjs answer.json
// What to ask for is listed in DATA-CREDITS.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { hasCyrillic, toLatin } from '../src/latin.js';
import { KINDS, soundOf } from '../src/names.js';

const kindOf = (t) => (t.boundary === 'national_park' ? 'national_park' : t.tourism ? 'hut' : t.water ?? t.natural ?? t.place);

const seen = new Set();
const places = [];
for (const { lat, lon, center, tags } of JSON.parse(readFileSync(process.argv[2], 'utf8')).elements) {
  const kind = KINDS.indexOf(kindOf(tags));
  const at = [lat ?? center.lat, lon ?? center.lon].map((v) => Number(v.toFixed(5)));
  const mk = tags['name:mk'] ?? tags.name;
  const en = tags['name:en'] ?? (hasCyrillic(tags.name) ? toLatin(tags.name) : tags.name);
  const key = [soundOf(mk), kind, ...at.map((v) => v.toFixed(2))].join();
  if (kind < 0 || seen.has(key)) continue;
  seen.add(key);
  const known = new Set([soundOf(mk), soundOf(en)]);
  const more = Object.entries(tags)
    .filter(([tag]) => /^(name|alt_name|int_name|old_name|loc_name)(:(mk|en|sq|sr|sr-Latn|tr|bg))?$/.test(tag))
    .flatMap(([, value]) => value.split(/[;/]/).map((v) => v.trim()))
    .filter((v) => soundOf(v) && !known.has(soundOf(v)) && known.add(soundOf(v)));
  const height = Math.round(Number.parseFloat(tags.ele)) || 0;
  places.push([kind, ...at, kind === KINDS.indexOf('peak') ? height : 0, mk, en === toLatin(mk) ? 0 : en, ...(more.length ? [more.join('|')] : [])]);
}
places.sort((a, b) => a[0] - b[0] || a[4].localeCompare(b[4], 'mk'));
writeFileSync(new URL('../src/names.json', import.meta.url), `[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
console.log(`${places.length} names written`);
