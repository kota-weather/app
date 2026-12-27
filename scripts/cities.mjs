// Writes src/cities.json: the large cities, all capitals however small, and the famous smaller cities of the world outside North Macedonia, with their names in every
// language, from two files of GeoNames (https://download.geonames.org/export/dump/, CC BY 4.0) unpacked in one folder:
// cities5000.txt, alternateNamesV2.txt. Run by hand when the names should be renewed: node scripts/cities.mjs <folder> [people]
import { createReadStream, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { soundOf } from '../src/names.js';
import { scanText } from './check-no-secrets.mjs';

const [folder, least = 100000] = process.argv.slice(2);
const CAPITAL = 'PPLC';
// A smaller city with a name in this many languages, such as Venice or Dubrovnik, is one that people look for.
const FAMOUS = 50;
// Known for more than their size, above all in the mountains.
const WANTED = ['HR Dubrovnik', 'IT Siena', 'ME Kotor', 'CH Davos', 'CH Zermatt', 'CH Interlaken', 'FR Chamonix-Mont-Blanc'];
const cities = new Map(readFileSync(`${folder}/cities5000.txt`, 'utf8').split('\n').map((line) => line.split('\t'))
  .filter((c) => c[8] !== 'MK' && c[6] === 'P' && c[7] !== 'PPLX' && (Number(c[14]) >= 5000 || c[7] === CAPITAL))
  .map((c) => [c[0], { name: c[1], lat: Number(c[4]), lon: Number(c[5]), country: c[8], people: Number(c[14]), capital: c[7] === CAPITAL, names: [] }]));

// These hold links, post codes, airport codes and the like, not names.
const NO_NAME = /^(link|post|iata|icao|faac|wkdt|unlc|tcid|abbr|phon)$/;
for await (const line of createInterface({ input: createReadStream(`${folder}/alternateNamesV2.txt`) })) {
  const [, id, lang, name, preferred, , , historic] = line.split('\t');
  if (cities.has(id) && !NO_NAME.test(lang) && (!historic || lang === 'en')) cities.get(id).names.push({ lang, name, historic, preferred: preferred === '1' });
}

// A name can happen to hold a word that must stay out of this repository. It is left out, and so is a city called that.
const secret = existsSync('.guardrails.local') ? readFileSync('.guardrails.local', 'utf8').split(/\r?\n/).map((w) => w.trim()).filter((w) => w && !w.startsWith('#')) : [];
const fits = (sound) => !scanText('', sound, secret).length;

// The largest first, and a small capital among the large cities: San Marino is the country, not the town in California.
const rank = (c) => (c.capital ? Math.max(c.people, 100000) : c.people);
const rows = [...cities.values()].filter((c) => c.people >= Number(least) || c.capital || WANTED.includes(`${c.country} ${c.name}`) || new Set(c.names.map((n) => n.lang)).size >= FAMOUS).sort((a, b) => rank(b) - rank(a)).map(({ name, lat, lon, country, names }) => {
  const called = (lang) => {
    const own = names.filter((n) => n.lang === lang && !n.historic);
    return (own.find((n) => n.preferred) ?? own[0])?.name;
  };
  const en = called('en') ?? name;
  const mk = called('mk') ?? '';
  const known = new Set([soundOf(en), soundOf(mk), '']);
  // Only how the other names sound is kept, because they are searched and never shown.
  const more = [name, ...names.map((n) => n.name)].map(soundOf).filter((s) => !known.has(s) && known.add(s) && fits(s));
  return [country, Number(lat.toFixed(3)), Number(lon.toFixed(3)), en, mk || 0, more.join('|')];
});
const kept = rows.filter((row) => fits(row[3]));
writeFileSync(new URL('../src/cities.json', import.meta.url), `[\n${kept.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${kept.length} cities written, ${rows.length - kept.length} left out`);
