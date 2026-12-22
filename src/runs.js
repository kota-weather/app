// Weather centres run their model many times with slightly different starts. Counting how many of
// those runs bring rain gives an honest chance of rain, instead of trusting one answer.
const CENTRES = [
  'ecmwf_ifs025_ensemble', 'ecmwf_aifs025_ensemble', 'icon_seamless_eps',
  'ncep_gefs_seamless', 'gem_global_ensemble', 'ukmo_global_ensemble_20km',
];
const HOURS = 24;
// Less than this over a whole day is not worth calling rain.
export const WET_MM = 0.2;

export function runsUrl(lat, lon) {
  const p = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), hourly: 'precipitation',
    models: CENTRES.join(','), forecast_hours: String(HOURS), timezone: 'GMT',
  });
  return `https://ensemble-api.open-meteo.com/v1/ensemble?${p}`;
}

// Rain over the next 24 hours in every run, driest first.
export function runTotals(json) {
  return Object.entries(json?.hourly ?? {})
    .filter(([key]) => key.startsWith('precipitation'))
    .map(([, hours]) => hours.filter((v) => typeof v === 'number'))
    .filter((hours) => hours.length >= HOURS * 0.75)
    .map((hours) => hours.reduce((sum, v) => sum + v, 0))
    .sort((a, b) => a - b);
}

export async function fetchRuns(lat, lon, fetchImpl = fetch) {
  const res = await fetchImpl(runsUrl(lat, lon));
  if (!res.ok) throw new Error(`Ensemble service answered ${res.status}`);
  return runTotals(await res.json());
}
