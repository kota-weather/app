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
    latitude: String(lat), longitude: String(lon), hourly: 'precipitation,snowfall',
    models: CENTRES.join(','), forecast_hours: String(HOURS + 1), timezone: 'GMT',
  });
  return `https://ensemble-api.open-meteo.com/v1/ensemble?${p}`;
}

// 0.7 cm of fresh snow is 1 mm of water, the service's own rule.
export const SNOW_CM = 0.7;

// The next 24 hours of one series added up, or null when an hour is missing.
function total(series) {
  const hours = series?.slice(1, HOURS + 1) ?? [];
  return hours.length === HOURS && hours.every((v) => typeof v === 'number') ? hours.reduce((sum, v) => sum + v, 0) : null;
}

// Rain and snow over the next 24 hours in every run, both in mm of water. A run with a gap cannot be called dry,
// so it is left out.
export function runTotals(json) {
  const hourly = json?.hourly ?? {};
  return Object.keys(hourly)
    .filter((key) => key.startsWith('precipitation'))
    .map((key) => [total(hourly[key]), total(hourly[key.replace('precipitation', 'snowfall')])])
    .filter(([all, cm]) => all !== null && cm !== null)
    .map(([all, cm]) => {
      const snow = Math.min(all, cm / SNOW_CM);
      return { rain: all - snow, snow };
    });
}

// The hour the next 24 are counted from.
export const runsHour = (now = Date.now()) => Math.floor(now / 3600000);

export const fetchRuns = async (lat, lon, options) => runTotals(await ask(runsUrl(lat, lon), options));
