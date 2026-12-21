export const MODELS = [
  'ecmwf_ifs025',
  'gfs_seamless',
  'icon_seamless',
  'meteofrance_seamless',
  'gem_seamless',
];

const HOURLY = ['temperature_2m', 'wind_speed_10m', 'wind_gusts_10m', 'precipitation', 'cloud_cover'];
const DAILY = ['temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'wind_speed_10m_max'];

// [highConfidenceUpTo, mediumConfidenceUpTo]: spread = max - min across models.
const THRESHOLDS = {
  temperature_2m: [2, 4],
  temperature_2m_max: [2, 4],
  temperature_2m_min: [2, 4],
  wind_speed_10m: [6, 12],
  wind_speed_10m_max: [6, 12],
  wind_gusts_10m: [8, 16],
  precipitation: [0.3, 1],
  precipitation_sum: [2, 6],
  cloud_cover: [25, 50],
};

export function buildUrl(lat, lon, elevation) {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: HOURLY.join(','),
    daily: DAILY.join(','),
    models: MODELS.join(','),
    timezone: 'auto',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
  });
  if (elevation !== undefined && elevation !== null && Number.isFinite(elevation)) {
    p.set('elevation', String(Math.round(elevation)));
  }
  return `https://api.open-meteo.com/v1/forecast?${p.toString()}`;
}

function collect(block, names) {
  const out = {};
  for (const v of names) {
    out[v] = {};
    for (const m of MODELS) {
      const arr = block?.[`${v}_${m}`];
      if (Array.isArray(arr)) out[v][m] = arr;
    }
    // Single-model responses come back without a model suffix.
    if (Object.keys(out[v]).length === 0 && Array.isArray(block?.[v])) out[v].best_match = block[v];
  }
  return out;
}

export function parseForecast(json) {
  return {
    elevation: json?.elevation ?? null,
    utcOffsetSeconds: json?.utc_offset_seconds ?? 0,
    times: json?.hourly?.time ?? [],
    dailyTimes: json?.daily?.time ?? [],
    hourly: collect(json?.hourly, HOURLY),
    daily: collect(json?.daily, DAILY),
  };
}

export function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (nums.length === 0) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

export function consensusAt(parsed, variable, index, scope = 'hourly') {
  const byModel = parsed[scope]?.[variable] ?? {};
  const values = [];
  for (const [model, arr] of Object.entries(byModel)) {
    const v = arr?.[index];
    if (typeof v === 'number' && Number.isFinite(v)) values.push({ model, value: v });
  }
  const nums = values.map((x) => x.value);
  return {
    value: median(nums),
    values,
    count: values.length,
    spread: nums.length ? Math.max(...nums) - Math.min(...nums) : null,
  };
}

export function confidenceLabel(variable, spread, count) {
  if (count < 2 || spread === null || spread === undefined) return 'unknown';
  const [high, medium] = THRESHOLDS[variable] ?? [2, 4];
  if (spread <= high) return 'high';
  if (spread <= medium) return 'medium';
  return 'low';
}

// Index of the current hour, using the place's own clock (the API returns local times).
export function nowIndex(parsed, now = new Date()) {
  const local = new Date(now.getTime() + parsed.utcOffsetSeconds * 1000).toISOString().slice(0, 13);
  const i = parsed.times.findIndex((t) => t.slice(0, 13) === local);
  return i < 0 ? 0 : i;
}

export async function fetchForecast(lat, lon, elevation, fetchImpl = fetch) {
  const res = await fetchImpl(buildUrl(lat, lon, elevation));
  if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
  return parseForecast(await res.json());
}

// Terrain queries return 0 (or null) until elevation tiles load. North Macedonia's lowest point is
// about 50 m, so anything under 30 m is treated as "unknown" and the weather service supplies it instead.
export function usableElevation(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 30 ? value : null;
}
