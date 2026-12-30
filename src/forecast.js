import { ask } from './ask.js';
import { wallTime } from './clock.js';
import { dayFade, hourFade } from './learn.js';
import { MODELS, median } from './models.js';
import { codeFrom } from './weather.js';
import { betterWind } from './windfix.js';

export { MODELS, median };

const HOURLY = [
  'temperature_2m', 'apparent_temperature', 'relative_humidity_2m', 'pressure_msl', 'cloud_cover', 'visibility', 'uv_index',
  'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m',
  'is_day', 'precipitation', 'precipitation_probability', 'snowfall', 'snow_depth', 'freezing_level_height', 'weather_code',
];
// Only the times of the sun are taken as daily values. The other figures of a day are made from its hours.
const DAILY = ['sunrise', 'sunset'];
const DAYS = 14;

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
    // One day more than is shown: the last hour of the seventh day is stamped on the eighth.
    forecast_days: String(DAYS + 1),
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

const HOUR_MS = 3600000;
const DAY_FIGURES = {
  temperature_2m_max: ['temperature_2m', 'max'], temperature_2m_min: ['temperature_2m', 'min'],
  precipitation_sum: ['precipitation', 'sum'], snowfall_sum: ['snowfall', 'sum'],
  precipitation_probability_max: ['precipitation_probability', 'max'], wind_speed_10m_max: ['wind_speed_10m', 'max'],
  wind_gusts_10m_max: ['wind_gusts_10m', 'max'], uv_index_max: ['uv_index', 'max'], weather_code: ['weather_code', 'max'],
};

// The places in the list of the hours of a day, or none when the forecast does not hold all of it.
// It holds all of it when no hour is missing in between and the hours just before and after belong to other days. So a day on
// which the clocks change is whole too, at whatever hour they do.
function hoursOf(parsed, date) {
  const { times, moments } = parsed;
  const hours = times.flatMap((t, i) => (t.slice(0, 10) === date ? [i] : []));
  if (!hours.length) return hours;
  const at = (i) => moments[i] ?? Date.parse(`${times[i]}Z`);
  const inDay = (ms) => (moments.length ? placeTime(parsed, ms) : new Date(ms).toISOString()).slice(0, 10) === date;
  const [first, last] = [hours[0], hours.at(-1)];
  // The service begins the list at the midnight of the present clock: on the day the clocks go back that is an hour late.
  const begins = !inDay(at(first) - HOUR_MS) || (first === 0 && !inDay(at(first) - 2 * HOUR_MS));
  const whole = begins && !inDay(at(last) + HOUR_MS) && hours.every((i) => i === first || at(i) - at(i - 1) === HOUR_MS);
  return whole ? hours : [];
}

// Each day is made from the same hours the other screens show. The service's own daily figures run some
// hours early for models that give a value only every 3 or 6 hours.
function dayFigures(parsed) {
  const days = parsed.dailyTimes.map((date) => hoursOf(parsed, date));
  for (const [name, [variable, how]] of Object.entries(DAY_FIGURES)) {
    if (!Object.keys(parsed.hourly[variable]).length) continue;
    const late = HOUR_BEFORE.includes(variable) ? 1 : 0;
    parsed.daily[name] = Object.fromEntries(Object.entries(parsed.hourly[variable]).map(([model, series]) => [model, days.map((hours) => {
      // A code for rain or snow tells of the hour before its time, like the amounts (see codeFrom).
      const values = hours.map((i) => (name === 'weather_code' ? codeFrom(series, i) : series[i + late]));
      if (!values.length || !values.every((v) => typeof v === 'number')) return null;
      return how === 'sum' ? values.reduce((a, b) => a + b, 0) : Math[how](...values);
    })]));
  }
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
  }
  parsed.dailyTimes = parsed.dailyTimes.slice(0, DAYS);
  dayFigures(parsed);
  return parsed;
}

// The middle of all models, moved towards the middle of those that came closest lately (see learn.js).
// With fewer than three of them there is nothing to lean on. `byModel` holds [model, value] pairs.
export function lean(byModel, trust, fade = 1) {
  const all = median(byModel.map(([, v]) => v));
  if (all === null || !trust || fade <= 0) return all;
  const best = byModel.filter(([m, v]) => trust.models.includes(m) && Number.isFinite(v)).map(([, v]) => v);
  return best.length < 3 ? all : all + (median(best) - all) * trust.share * fade;
}

// On a summit the wind goes halfway to the wind at its height, and gusts are never weaker than that (see summit.js).
export function addSummitWind(parsed, wind) {
  parsed.summit = { hourly: parsed.moments.map((ms) => wind.get(ms) ?? null) };
  return parsed;
}

// The strongest wind and gust of a day are the strongest of the hours shown.
function strongest(parsed, name, day) {
  const values = hoursOf(parsed, parsed.dailyTimes[day]).map((i) => hourFrom(parsed, name, i).value);
  return values.length && !values.includes(null) ? Math.max(...values) : null;
}

function onSummit({ hourly }, variable, index, value) {
  // A gust stands at the end of its hour, the wind at height at the moment itself: both are taken from the hour's start.
  const high = hourly[HOUR_BEFORE.includes(variable) ? index - 1 : index];
  if (value === null || !Number.isFinite(high)) return value;
  if (variable === 'wind_speed_10m') return (value + high) / 2;
  return variable === 'wind_gusts_10m' ? Math.max(value, high) : value;
}

// Away from summits, where the rule above holds. It fades like the learning about temperature, and a rise ends at the gusts.
function learnedWind(parsed, index, value, values) {
  const fade = hourFade(index);
  if (value === null || fade <= 0) return value;
  const warmth = median(Object.values(parsed.hourly.temperature_2m ?? {}).map((arr) => arr?.[index]));
  const better = betterWind(value, values.map((x) => [x.model, x.value]), warmth, parsed.moments?.[index], parsed.lon);
  const gust = better > value ? consensusAt(parsed, 'wind_gusts_10m', index + 1).value : null;
  return value + ((gust === null ? better : Math.max(value, Math.min(better, gust))) - value) * fade;
}

const LEARNED = ['temperature_2m', 'temperature_2m_max', 'temperature_2m_min'];

// Directions cannot be sorted across north, so each model's is an arrow and they are added up.
// Arrows that cancel each other out point nowhere.
function heading(degrees) {
  const sum = (f) => degrees.reduce((a, d) => a + f((d * Math.PI) / 180), 0);
  const [x, y] = [sum(Math.cos), sum(Math.sin)];
  return Math.hypot(x, y) < 1e-6 ? null : ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function consensusAt(parsed, variable, index, scope = 'hourly') {
  const byModel = parsed[scope]?.[variable] ?? {};
  const values = [];
  for (const [model, arr] of Object.entries(byModel)) {
    const v = arr?.[index];
    if (typeof v === 'number' && Number.isFinite(v)) values.push({ model, value: v });
  }
  const nums = values.map((x) => x.value);
  let value = variable === 'wind_direction_10m' ? heading(nums) : median(nums);
  if (parsed.trust) {
    const fade = scope === 'daily' ? dayFade(index) : hourFade(index);
    if (LEARNED.includes(variable)) value = lean(values.map((x) => [x.model, x.value]), parsed.trust, fade);
    // What it feels like moves along with the temperature.
    else if (variable === 'apparent_temperature' && value !== null) {
      const temps = Object.entries(parsed[scope].temperature_2m ?? {}).map(([m, arr]) => [m, arr?.[index]]);
      value += lean(temps, parsed.trust, fade) - lean(temps, null);
    }
  }
  if (variable === 'wind_speed_10m' && scope === 'hourly' && !parsed.summit) value = learnedWind(parsed, index, value, values);
  if (scope === 'daily' && ['wind_speed_10m_max', 'wind_gusts_10m_max'].includes(variable)) value = strongest(parsed, variable.slice(0, -4), index);
  if (parsed.summit && scope === 'hourly') value = onSummit(parsed.summit, variable, index, value);
  return {
    value,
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

// A forecast waits this long for the wind at the height of a summit.
const PATIENCE = 2500;
const LATE = Symbol('late');

export async function fetchForecast(lat, lon, elevation, { learning, summit, late, patience = PATIENCE, ...options } = {}) {
  const high = summit?.(lat, lon, elevation, DAYS + 1, options);
  const [json, trust, wind] = await Promise.all([
    ask(buildUrl(lat, lon, elevation), options), learning?.list(), high && Promise.race([high, new Promise((r) => setTimeout(r, patience, LATE))]),
  ]);
  const parsed = { ...parseForecast(json), trust: trust ?? null, lon };
  // The same forecast gets the wind of the summit as soon as that is there, and `late` hears of it.
  if (wind === LATE) high.then((found) => found && late?.(addSummitWind(parsed, found)));
  return wind && wind !== LATE ? addSummitWind(parsed, wind) : parsed;
}

// Terrain queries return 0 (or null) until elevation tiles load, so anything under 30 m is treated
// as "unknown" and the weather service supplies the height instead.
export function usableElevation(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 30 ? value : null;
}
