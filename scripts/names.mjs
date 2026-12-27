// Writes src/names.json: the towns, villages, peaks, lakes and huts of North Macedonia, from an answer of OpenStreetMap's
// Overpass service saved in a file. Run by hand when the names should be renewed: node scripts/names.mjs answer.json
// What to ask for is listed in DATA-CREDITS.md.
import { readFileSync, writeFileSync } from 'node:fs';
import { toLatin } from '../src/latin.js';
import { KINDS, soundOf } from '../src/names.js';

// Peaks, lakes and villages can be tourist attractions too, so only a real hut counts as one.
const kindOf = (t) => (t.boundary === 'national_park' ? 'national_park' : /_hut$/.test(t.tourism) ? 'hut' : t.water ?? t.natural ?? t.place);

// The country's highest peak stands on the border and is missing from the answer.
const EXTRA = [{ lat: 41.7906, lon: 20.5469, tags: { natural: 'peak', name: 'Голем Кораб', 'name:sq': 'Maja e Korabit', alt_name: 'Кораб', ele: '2764' } }];
// Heights 200 m and more away from the terrain at that point. Without one the app uses the terrain's.
const DOUBTFUL = ['Само Дрво', 'Стог', 'Терзијев Врв'];

const seen = new Set();
const places = [];
for (const { lat, lon, center, tags } of [...JSON.parse(readFileSync(process.argv[2], 'utf8')).elements, ...EXTRA]) {
  const kind = KINDS.indexOf(kindOf(tags));
  const at = [lat ?? center.lat, lon ?? center.lon].map((v) => Number(v.toFixed(5)));
  const mk = tags['name:mk'] ?? tags.name;
  // Some English names have Cyrillic letters in them that only look Latin.
  const en = toLatin(tags['name:en'] ?? tags.name);
  const key = [soundOf(mk), kind, ...at.map((v) => v.toFixed(2))].join();
  // Some peaks are named after their height alone.
  if (kind < 0 || seen.has(key) || !/\p{L}{2}/u.test(mk)) continue;
  seen.add(key);
  const known = new Set([soundOf(mk), soundOf(en)]);
  const more = Object.entries(tags)
    .filter(([tag]) => /^(name|alt_name|int_name|old_name|loc_name)(:(mk|en|sq|sr|sr-Latn|tr|bg))?$/.test(tag))
    .flatMap(([, value]) => value.split(/[;/]/).map((v) => v.trim()))
    .filter((v) => soundOf(v) && !known.has(soundOf(v)) && known.add(soundOf(v)));
  const height = DOUBTFUL.includes(mk) ? 0 : Math.round(Number.parseFloat(tags.ele)) || 0;
  places.push([kind, ...at, kind === KINDS.indexOf('peak') ? height : 0, mk, en === toLatin(mk) ? 0 : en, ...(more.length ? [more.join('|')] : [])]);
}
places.sort((a, b) => a[0] - b[0] || a[4].localeCompare(b[4], 'mk'));
writeFileSync(new URL('../src/names.json', import.meta.url), `[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
console.log(`${places.length} names written`);
