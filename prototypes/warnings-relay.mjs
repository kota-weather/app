// Trial only, on this computer: answers "which official warnings hold here" for the page warnings.html.
// MeteoAlarm's feeds may not be read by a page directly, and some are far too large for a phone (the Dutch one 41 MB).
// Usage: node prototypes/warnings-relay.mjs <folder with zones.json and alias.csv from MeteoAlarm>
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { warningsAt, zonesAt } from '../src/official.js';

const PORT = 4191;
const KEEP_MS = 2 * 60000;
const FEEDS = {
  AT: 'austria', BE: 'belgium', BA: 'bosnia-herzegovina', BG: 'bulgaria', HR: 'croatia', CY: 'cyprus', CZ: 'czechia', DK: 'denmark', EE: 'estonia', FI: 'finland', FR: 'france',
  DE: 'germany', GR: 'greece', HU: 'hungary', IS: 'iceland', IE: 'ireland', IL: 'israel', IT: 'italy', LV: 'latvia', LT: 'lithuania', LU: 'luxembourg', MT: 'malta', MD: 'moldova',
  ME: 'montenegro', NL: 'netherlands', NO: 'norway', PL: 'poland', PT: 'portugal', MK: 'republic-of-north-macedonia', RO: 'romania', RS: 'serbia', SK: 'slovakia', SI: 'slovenia',
  ES: 'spain', SE: 'sweden', CH: 'switzerland', UA: 'ukraine', GB: 'united-kingdom',
};

const folder = process.argv[2];
const zones = JSON.parse(readFileSync(`${folder}/zones.json`, 'utf8')).features.map(({ properties: p, geometry: g }) => ({
  code: p.code, country: p.country, name: p.name, rings: g.type === 'Polygon' ? g.coordinates : g.coordinates.flat(),
}));
const aliases = Map.groupBy(readFileSync(`${folder}/alias.csv`, 'utf8').split(/\r?\n/).slice(1).map((l) => l.split(',')), ([code]) => code);
const cities = JSON.parse(readFileSync(new URL('../src/cities.json', import.meta.url), 'utf8'));

// Nine countries have no zones in the list and send shapes. For those the page says the country; without it the closest
// large city decides, which is wrong in places like Tromso (the closest one is Murmansk).
function countryAt(lat, lon) {
  const far = ([, y, x]) => (y - lat) ** 2 + ((x - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
  return cities.reduce((a, b) => (far(b) < far(a) ? b : a))[0];
}

const kept = new Map();
function feedOf(country) {
  const known = kept.get(country);
  if (known && Date.now() - known.at < KEEP_MS) return known.answer;
  const at = Date.now();
  const answer = fetch(`https://feeds.meteoalarm.org/api/v1/warnings/feeds-${FEEDS[country]}`, { signal: AbortSignal.timeout(60000) })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`feed ${r.status}`))))
    .then((feed) => ({ feed, readAt: at }));
  answer.catch(() => kept.delete(country));
  kept.set(country, { at, answer });
  return answer;
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const send = (status, body) => res.writeHead(status, { 'content-type': 'application/json', 'access-control-allow-origin': 'http://localhost:4190', 'cache-control': 'no-store' }).end(JSON.stringify(body));
  const [lat, lon] = ['lat', 'lon'].map((n) => Number.parseFloat(url.searchParams.get(n)));
  if (url.pathname !== '/at' || !(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) return send(400, { error: 'asked wrongly' });
  try {
    const here = zonesAt(zones, lat, lon);
    const country = here[0]?.country ?? url.searchParams.get('country')?.toUpperCase() ?? countryAt(lat, lon);
    if (!Object.hasOwn(FEEDS, country)) return send(200, { country, covered: false });
    const codes = here.flatMap((z) => [z.code, ...(aliases.get(z.code) ?? []).map(([, alias]) => alias)]);
    const { feed, readAt } = await feedOf(country);
    return send(200, { country, covered: true, zones: here.map((z) => z.name), readAt, warnings: warningsAt(feed, { lat, lon, codes }, { lang: url.searchParams.get('lang') ?? 'en' }) });
  } catch (err) {
    return send(502, { error: err.message });
  }
}).listen(PORT, 'localhost', () => console.log(`ready on ${PORT}, ${zones.length} zones`));
