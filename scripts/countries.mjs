// Writes src/countries.json: each country's outline under its two-letter code, for lighting one country on the
// opening globe. From Natural Earth as packaged by world-atlas. Run:
//   npm install --no-save world-atlas topojson-client && node scripts/countries.mjs
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { feature } = require('topojson-client');
const atlas = require('world-atlas/countries-110m.json');

// Names the atlas writes its own way.
const OTHER = {
  'W. Sahara': 'EH', 'United States of America': 'US', 'Dem. Rep. Congo': 'CD', 'Dominican Rep.': 'DO', 'Falkland Is.': 'FK',
  'Fr. S. Antarctic Lands': 'TF', "Côte d'Ivoire": 'CI', 'Central African Rep.': 'CF', Congo: 'CG', 'Eq. Guinea': 'GQ',
  eSwatini: 'SZ', Palestine: 'PS', Myanmar: 'MM', Turkey: 'TR', 'Solomon Is.': 'SB', 'Bosnia and Herz.': 'BA',
  Macedonia: 'MK', 'Trinidad and Tobago': 'TT', 'S. Sudan': 'SS',
};
const names = new Intl.DisplayNames(['en'], { type: 'region' });
const codes = {};
for (let a = 65; a < 91; a++) {
  for (let b = 65; b < 91; b++) {
    const code = String.fromCharCode(a, b);
    if (names.of(code) !== code && new Intl.Locale(`und-${code}`).getTimeZones()) codes[names.of(code)] ??= new Intl.Locale(`und-${code}`).region;
  }
}
const short = (c) => (Array.isArray(c) ? c.map(short) : Math.round(c * 100) / 100);
// An outline that crosses the 180th meridian goes on past it, or it would be drawn the long way round the globe.
const whole = (ring) => {
  let turn = 0;
  return ring.map(([lon, lat], i) => {
    if (i && lon - ring[i - 1][0] > 180) turn -= 360;
    if (i && lon - ring[i - 1][0] < -180) turn += 360;
    return [Math.round((lon + turn) * 100) / 100, lat];
  });
};
const rings = (g) => (g.type === 'Polygon' ? { type: g.type, coordinates: g.coordinates.map(whole) } : { type: g.type, coordinates: g.coordinates.map((p) => p.map(whole)) });
const countries = {};
for (const { properties, geometry } of feature(atlas, atlas.objects.countries).features) {
  const code = OTHER[properties.name] ?? codes[properties.name];
  // Antarctica goes all the way round the pole, and nobody's clock is set by it.
  if (code === 'AQ') continue;
  if (code) countries[code] = rings({ type: geometry.type, coordinates: short(geometry.coordinates) });
  else console.log('No code for', properties.name);
}
writeFileSync(new URL('../src/countries.json', import.meta.url), JSON.stringify(countries));
console.log(Object.keys(countries).length, 'countries');
