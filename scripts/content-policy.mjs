// Tells the browser what the built page may load and contact. Anything else is refused, so text from
// outside that slipped into the page could neither run nor send anything away.
const ELEVATION = 'https://s3.amazonaws.com/elevation-tiles-prod/';
const MAPS = ['https://tiles.openfreemap.org', 'https://tiles.maps.eox.at', 'https://ibasemaps-api.arcgis.com', ELEVATION];
// The one file with what was learned from the stations (src/learn.js).
const LEARNED = 'https://raw.githubusercontent.com/kota-weather/app/scores/trust.json';
const SERVICES = [LEARNED, 'https://api.open-meteo.com', 'https://ensemble-api.open-meteo.com', 'https://geocoding-api.open-meteo.com', 'https://photon.komoot.io', 'https://kota-weather.goatcounter.com'];

export const POLICY = Object.entries({
  'default-src': ["'none'"],
  'script-src': ["'self'"],
  'worker-src': ["'self'", 'blob:'],
  // The app and the map place things with inline styles.
  'style-src': ["'self'", "'unsafe-inline'"],
  'font-src': ["'self'"],
  'img-src': ["'self'", 'data:', 'blob:', ...MAPS],
  'connect-src': ["'self'", 'data:', 'blob:', ...MAPS, ...SERVICES],
  'manifest-src': ["'self'"],
  'base-uri': ["'none'"],
  'form-action': ["'none'"],
}).map(([name, from]) => `${name} ${from.join(' ')}`).join('; ');

// Only in the build: the development server needs scripts of its own.
export const contentPolicy = () => ({
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: (html) => html.replace('<meta charset="utf-8" />', `$&\n    <meta http-equiv="Content-Security-Policy" content="${POLICY}" />`),
});
