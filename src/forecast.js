import { ask } from './ask.js';
import { wallTime } from './clock.js';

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
    // Real moments, because the written times ignore a change of the clocks during the week.
    timeformat: 'unixtime',
    forecast_days: '7',
    wind_speed_unit: 'kmh',
  });
  if (elevation !== undefined && elevation !== null && Number.isFinite(elevation)) {
    p.set('elevation', String(Math.round(elevation)));
  }
  return `https://api.open-meteo.com/v1/forecast?${p.toString()}`;
}

const ONE_MODEL = 'best_match';
// The models an answer is read by: the ten that are asked for, or the single one without a name.
export const modelsOf = (parsed) => (Object.values(parsed.hourly).some((v) => v[ONE_MODEL]) ? [ONE_MODEL] : MODELS);

function collect(block, names) {
  const out = {};
  for (const v of names) {
    out[v] = {};
    for (const m of MODELS) {
      const arr = block?.[`${v}_${m}`];
      if (Array.isArray(arr)) out[v][m] = arr;
    }
    // An answer from one model comes without the model's name.
    if (!Object.keys(out[v]).length && Array.isArray(block?.[v])) out[v][ONE_MODEL] = block[v];
  }
  return out;
}

// The clock of the forecast's place, at any moment.
export function placeTime(parsed, ms) {
  try {
    if (parsed.timeZone) return wallTime(ms, parsed.timeZone);
  } catch {
    // A zone this device does not know: its present distance from GMT is close enough.
  }
  return new Date(ms + parsed.utcOffsetSeconds * 1000).toISOString().slice(0, 16);
}

// How the service makes each daily figure from the hours stamped 00:00 to 23:00.
const DAY_FIGURES = {
  temperature_2m_max: ['temperature_2m', 'max'], temperature_2m_min: ['temperature_2m', 'min'],
  precipitation_sum: ['precipitation', 'sum'], snowfall_sum: ['snowfall', 'sum'],
  precipitation_probability_max: ['precipitation_probability', 'max'], wind_speed_10m_max: ['wind_speed_10m', 'max'],
  wind_gusts_10m_max: ['wind_gusts_10m', 'max'], uv_index_max: ['uv_index', 'max'], weather_code: ['weather_code', 'max'],
};

// The service counts its days with one distance from GMT for the whole week. When the clocks change during
// that week, the days on the other side start an hour off, so their figures are made again from the hours.
function trueDays(parsed) {
  const fixed = parsed.moments.map((ms) => new Date(ms + parsed.utcOffsetSeconds * 1000).toISOString().slice(0, 10));
  parsed.dailyTimes.forEach((date, d) => {
    if (parsed.times.every((t, i) => (t.slice(0, 10) === date) === (fixed[i] === date))) return;
    const hours = parsed.times.flatMap((t, i) => (t.slice(0, 10) === date ? [i] : []));
    // A total needs the whole day; the last day of the week can miss an hour. The hours on both sides of a whole day have another date.
    const isOther = (i, step) => placeTime(parsed, parsed.moments[i] + step * 3600000).slice(0, 10) !== date;
    const whole = hours.length > 0 && isOther(hours[0], -1) && isOther(hours.at(-1), 1);
    for (const [name, [variable, how]] of Object.entries(DAY_FIGURES)) {
      for (const [model, days] of Object.entries(parsed.daily[name])) {
        const values = hours.map((i) => parsed.hourly[variable][model]?.[i]);
        const known = values.length > 0 && values.every((v) => typeof v === 'number') && (whole || how !== 'sum');
        days[d] = !known ? null : how === 'sum' ? values.reduce((a, b) => a + b, 0) : Math[how](...values);
      }
    }
  });
}

export function parseForecast(json) {
  const parsed = {
    elevation: json?.elevation ?? null,
    timeZone: json?.timezone ?? null,
    utcOffsetSeconds: json?.utc_offset_seconds ?? 0,
    moments: [],
    times: json?.hourly?.time ?? [],
    dailyTimes: json?.daily?.time ?? [],
    hourly: collect(json?.hourly, HOURLY),
    daily: collect(json?.daily, DAILY),
  };
  if (typeof parsed.times[0] === 'number') {
    parsed.moments = parsed.times.map((s) => s * 1000);
    parsed.times = parsed.moments.map((ms) => placeTime(parsed, ms));
    // The service counts its days with one distance from GMT for the whole week.
    parsed.dailyTimes = parsed.dailyTimes.map((s) => new Date((s + parsed.utcOffsetSeconds) * 1000).toISOString().slice(0, 10));
    for (const name of ['sunrise', 'sunset']) {
      for (const [model, days] of Object.entries(parsed.daily[name])) parsed.daily[name][model] = days.map((s) => (s ? placeTime(parsed, s * 1000) : null));
    }
    trueDays(parsed);
  }
  return parsed;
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

// The service gives these for the hour before each time. What falls from 14:00 to 15:00 stands at 15:00.
export const HOUR_BEFORE = ['precipitation', 'precipitation_probability', 'snowfall', 'wind_gusts_10m'];

// The hour that starts at this index, for every variable alike.
export const hourFrom = (parsed, variable, index) => consensusAt(parsed, variable, HOUR_BEFORE.includes(variable) ? index + 1 : index);

// Five steps by the share of models that agree: all, 4 in 5, 3 in 5, 2 in 5, fewer.
export function agreement(variable, values) {
  const total = values.length;
  const med = median(values);
  const agree = values.filter((v) => Math.abs(v - med) <= TOLERANCE[variable]).length;
  const share = agree / total;
  const level = total < 2 ? 'unknown' : share === 1 ? 'green' : share >= 0.8 ? 'lime' : share >= 0.6 ? 'yellow' : share >= 0.4 ? 'orange' : 'red';
  return { agree, total, level };
}

// Index of the current hour, or -1 when the forecast does not reach it.
export function nowIndex(parsed, now = new Date()) {
  const ms = now.getTime();
  if (parsed.moments.length) return parsed.moments.findIndex((from) => from <= ms && ms < from + 3600000);
  const local = placeTime(parsed, ms).slice(0, 13);
  return parsed.times.findIndex((t) => t.slice(0, 13) === local);
}

// Index of today at the place itself, or -1.
export const todayIndex = (parsed, now = new Date()) => parsed.dailyTimes.indexOf(placeTime(parsed, now.getTime()).slice(0, 10));

// Whether the forecast still covers this hour and this day. Without both there is nothing true to show.
export const isCurrent = (parsed, now = new Date()) => nowIndex(parsed, now) >= 0 && todayIndex(parsed, now) >= 0;

export const fetchForecast = async (lat, lon, elevation, options) => parseForecast(await ask(buildUrl(lat, lon, elevation), options));

// Terrain queries return 0 (or null) until elevation tiles load, so anything under 30 m is treated
// as "unknown" and the weather service supplies the height instead.
export function usableElevation(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 30 ? value : null;
}
