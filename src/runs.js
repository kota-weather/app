import { ask } from './ask.js';

// Weather centres run their model many times with slightly different starts. Counting how many of
// those runs bring rain gives an honest chance of rain, instead of trusting one answer.
const CENTRES = [
  'ecmwf_ifs025_ensemble', 'ecmwf_aifs025_ensemble', 'icon_seamless_eps',
  'ncep_gefs_seamless', 'gem_global_ensemble', 'ukmo_global_ensemble_20km',
];
// An amount belongs to the hour before its time. The first one is therefore past, and 24 more are ahead.
const HOURS = 24;
// Less than this over a whole day is not worth calling rain.
export const WET_MM = 0.2;

export function runsUrl(lat, lon) {
  const p = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), hourly: 'precipitation',
    models: CENTRES.join(','), forecast_hours: String(HOURS + 1), timezone: 'GMT',
  });
  return `https://ensemble-api.open-meteo.com/v1/ensemble?${p}`;
}

// Rain over the next 24 hours in every run, driest first. A run with a gap cannot be called dry, so it is left out.
export function runTotals(json) {
  return Object.entries(json?.hourly ?? {})
    .filter(([key]) => key.startsWith('precipitation'))
    .map(([, hours]) => hours.slice(1, HOURS + 1))
    .filter((hours) => hours.length === HOURS && hours.every((v) => typeof v === 'number'))
    .map((hours) => hours.reduce((sum, v) => sum + v, 0))
    .sort((a, b) => a - b);
}

// The hour the next 24 are counted from.
export const runsHour = (now = Date.now()) => Math.floor(now / 3600000);

export const fetchRuns = async (lat, lon, options) => runTotals(await ask(runsUrl(lat, lon), options));
