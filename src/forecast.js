// Separate models with worldwide data. The Dutch, Danish and Norwegian feeds are left out on purpose:
// outside their own region they return ECMWF's numbers, which would count one model several times.
export const MODELS = [
  'ecmwf_ifs025',
  'ecmwf_aifs025_single',
  'gfs_seamless',
  'ncep_aigfs025',
  'icon_seamless',
  'meteofrance_seamless',
  'ukmo_seamless',
  'gem_seamless',
  'jma_seamless',
  'cma_grapes_global',
];

const HOURLY = [
  'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'pressure_msl', 'cloud_cover', 'visibility', 'uv_index',
  'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
  'is_day', 'precipitation', 'precipitation_probability', 'snowfall', 'snow_depth', 'freezing_level_height', 'weather_code',
];
const DAILY = [
  'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'precipitation_probability_max', 'snowfall_sum',
  'wind_speed_10m_max', 'wind_gusts_10m_max', 'uv_index_max', 'weather_code', 'sunrise', 'sunset',
];

// A model "agrees" when it is this close to the median.
const TOLERANCE = { temperature_2m: 1.5, temperature_2m_max: 1.5 };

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

// Five steps by the share of models that agree: all, 4 in 5, 3 in 5, 2 in 5, fewer.
export function agreement(variable, values) {
  const total = values.length;
  const med = median(values);
  const agree = values.filter((v) => Math.abs(v - med) <= TOLERANCE[variable]).length;
  const share = agree / total;
  const level = total < 2 ? 'unknown' : share === 1 ? 'green' : share >= 0.8 ? 'lime' : share >= 0.6 ? 'yellow' : share >= 0.4 ? 'orange' : 'red';
  return { agree, total, level };
}

// Index of the current hour, using the place's own clock (the API returns local times).
export function nowIndex(parsed, now = new Date()) {
  const local = new Date(now.getTime() + parsed.utcOffsetSeconds * 1000).toISOString().slice(0, 13);
  const i = parsed.times.findIndex((t) => t.slice(0, 13) === local);
  return i < 0 ? 0 : i;
}

export async function fetchForecast(lat, lon, elevation, fetchImpl = fetch) {
  const res = await fetchImpl(buildUrl(lat, lon, elevation));
  if (res.status === 429) throw new Error('busy');
  if (!res.ok) throw new Error(`Forecast service answered ${res.status}`);
  return parseForecast(await res.json());
}

// Terrain queries return 0 (or null) until elevation tiles load, so anything under 30 m is treated
// as "unknown" and the weather service supplies the height instead.
export function usableElevation(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 30 ? value : null;
}
