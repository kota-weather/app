// The rain and temperature map: a grid of real forecasts, blended between grid points.
import { HOUR_BEFORE, MODELS, lean } from './forecast.js';

// What the maps can show, and the service's name for it.
export const MEASURES = { rain: 'precipitation', chance: 'precipitation_probability', temp: 'temperature_2m', wind: 'wind_speed_10m' };
export const COLS = 12;
export const ROWS = 8;
const HOURS = 48;
// Cooling per metre of height, the same step the forecast service uses when it adjusts for elevation.
export const LAPSE = 0.0065;

// Mercator y, 0 at the north edge of the web map and 1 at the south.
export const mercY = (lat) => (1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2;
export const mercLat = (y) => (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;

export const COUNTRY_BOX = { west: 20.4, east: 23.1, south: 40.8, north: 42.45 };

// A box around the middle of the screen, a bit wider than what is visible.
export function boxAround(lat, lon, zoom, width, height) {
  const half = (Math.max(width, height) / 512 / 2 ** zoom) * 0.75;
  const y = mercY(lat);
  const top = Math.max(0.02, y - half);
  const bottom = Math.min(0.98, y + half);
  return { west: Math.max(-180, lon - half * 360), east: Math.min(180, lon + half * 360), north: mercLat(top), south: mercLat(bottom) };
}

// Evenly spaced on the map, row by row from the north-west corner.
export function gridPoints(box) {
  const top = mercY(box.north);
  const bottom = mercY(box.south);
  const points = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      points.push({ lat: mercLat(top + ((bottom - top) * r) / (ROWS - 1)), lon: box.west + ((box.east - box.west) * c) / (COLS - 1) });
    }
  }
  return points;
}

// Rain is given for the hour before each time, so it is read one step on to stand at the hour it falls in.
const step = (measure) => (HOUR_BEFORE.includes(MEASURES[measure]) ? 1 : 0);

export function fieldUrl(box, measure) {
  const points = gridPoints(box);
  const p = new URLSearchParams({
    latitude: points.map((x) => x.lat.toFixed(3)).join(','),
    longitude: points.map((x) => x.lon.toFixed(3)).join(','),
    hourly: MEASURES[measure],
    models: MODELS.join(','), forecast_hours: String(HOURS + step(measure)), timezone: 'GMT',
  });
  return `https://api.open-meteo.com/v1/forecast?${p}`;
}

// One array per hour, holding the middle of the models at every grid point. `trusts` has what was learned
// for each point (see learn.js) and counts for temperature only.
export function parseField(answers, box, measure, trusts = []) {
  if (!Array.isArray(answers) || answers.length !== COLS * ROWS) throw new Error('Unexpected grid answer');
  const on = step(measure);
  const all = answers[0].hourly.time.map((t) => Date.parse(`${t}Z`));
  const times = all.slice(0, all.length - on);
  const at = (a, m, h) => a.hourly[`${MEASURES[measure]}_${m}`]?.[h + on];
  // Stored as if at sea level, so every pixel can be cooled to its own height.
  const adjust = measure === 'temp' ? (v, a) => v + LAPSE * (a.elevation ?? 0) : (v) => v;
  return {
    box,
    times,
    ground: answers.map((a) => a.elevation ?? 0),
    values: times.map((_, h) => answers.map((a, p) => {
      const v = lean(MODELS.map((m) => [m, at(a, m, h)]), measure === 'temp' ? trusts[p] : null);
      return v === null ? null : adjust(v, a);
    })),
    // How many models really have data for each hour, because not all of them give everything.
    models: times.map((_, h) => MODELS.filter((m) => answers.some((a) => typeof at(a, m, h) === 'number')).length),
  };
}

// Blend between the four grid points around u, v (0 to 1 across and down the box).
export function sample(frame, u, v) {
  const x = Math.min(COLS - 1, Math.max(0, u * (COLS - 1)));
  const y = Math.min(ROWS - 1, Math.max(0, v * (ROWS - 1)));
  const c = Math.min(COLS - 2, Math.floor(x));
  const r = Math.min(ROWS - 2, Math.floor(y));
  let sum = 0;
  let weight = 0;
  for (const [dc, dr] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const value = frame[(r + dr) * COLS + c + dc];
    if (value === null) continue;
    const w = Math.abs(1 - dc - (x - c)) * Math.abs(1 - dr - (y - r));
    sum += value * w;
    weight += w;
  }
  return weight > 0 ? sum / weight : null;
}

export function sampleAt(field, frame, lat, lon) {
  const { box } = field;
  const u = (lon - box.west) / (box.east - box.west);
  const v = (mercY(lat) - mercY(box.north)) / (mercY(box.south) - mercY(box.north));
  return u < 0 || u > 1 || v < 0 || v > 1 ? null : sample(frame, u, v);
}

// Colour stops: value, then red, green, blue, opacity (0 to 255).
const BLUES = [[158, 197, 244], [107, 166, 235], [42, 120, 214], [28, 92, 171], [13, 54, 107]];
const ramp = (values) => [[values[0], 200, 222, 248, 0], ...BLUES.map((c, i) => [values[i + 1], ...c, 235])];
export const SCALES = {
  rain: ramp([0.05, 0.3, 1, 2.5, 5, 10]),
  chance: ramp([5, 20, 40, 60, 80, 100]),
  // Two directions from freezing: blue is frost, orange to red is warmth.
  temp: [
    [-20, 13, 54, 107, 235], [-10, 42, 120, 214, 235], [-3, 158, 197, 244, 235], [0, 240, 239, 236, 235],
    [5, 250, 222, 190, 235], [15, 240, 160, 95, 235], [25, 214, 90, 36, 235], [35, 150, 30, 25, 235], [42, 90, 10, 20, 235],
  ],
};

export function colour(mode, value) {
  const stops = SCALES[mode];
  if (value === null || value <= stops[0][0]) return value === null ? [0, 0, 0, 0] : stops[0].slice(1);
  for (let i = 1; i < stops.length; i++) {
    if (value > stops[i][0]) continue;
    const k = (value - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
    return stops[i].slice(1).map((c, j) => stops[i - 1][j + 1] + (c - stops[i - 1][j + 1]) * k);
  }
  return stops[stops.length - 1].slice(1);
}

// Every colour worked out once, 1024 steps over the scale.
const STEPS = 1024;
const tables = {};
function table(mode) {
  if (tables[mode]) return tables[mode];
  const stops = SCALES[mode];
  const min = stops[0][0];
  const span = stops[stops.length - 1][0] - min;
  const rgba = new Uint8ClampedArray((STEPS + 1) * 4);
  for (let i = 0; i <= STEPS; i++) rgba.set(colour(mode, min + (span * i) / STEPS), i * 4);
  return (tables[mode] = { rgba, min, span });
}

// Fills width x height pixels. `heights` (metres per pixel) is needed for temperature only.
// Written for speed, because it runs for every step while the map plays.
export function paint(pixels, width, height, mode, frame, heights) {
  const { rgba, min, span } = table(mode);
  const gaps = frame.includes(null);
  const cool = mode === 'temp';
  for (let y = 0; y < height; y++) {
    const gy = (y / (height - 1)) * (ROWS - 1);
    const r = Math.min(ROWS - 2, Math.floor(gy));
    const fy = gy - r;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let value;
      if (gaps) {
        value = sample(frame, x / (width - 1), y / (height - 1));
        if (value === null) {
          pixels[i * 4 + 3] = 0;
          continue;
        }
      } else {
        const gx = (x / (width - 1)) * (COLS - 1);
        const c = Math.min(COLS - 2, Math.floor(gx));
        const fx = gx - c;
        const at = r * COLS + c;
        const top = frame[at] + (frame[at + 1] - frame[at]) * fx;
        const low = frame[at + COLS] + (frame[at + COLS + 1] - frame[at + COLS]) * fx;
        value = top + (low - top) * fy;
      }
      if (cool) value -= LAPSE * heights[i];
      const k = Math.min(STEPS, Math.max(0, Math.round(((value - min) / span) * STEPS))) * 4;
      pixels[i * 4] = rgba[k];
      pixels[i * 4 + 1] = rgba[k + 1];
      pixels[i * 4 + 2] = rgba[k + 2];
      pixels[i * 4 + 3] = rgba[k + 3];
    }
  }
}
