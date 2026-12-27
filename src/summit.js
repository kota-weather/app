// Wind on summits. The models know only a smoothed mountain, lower than the real one, so on a real summit their wind is far
// too weak. There it is moved halfway to the wind at the summit's own height in the free air.
// Tested on 29 summits that had no part in making the rule: a day ahead the miss was about a third smaller.
import { ask } from './ask.js';
import { mercY } from './field.js';
import { DEM_URL } from './heights.js';

const AROUND_KM = 3;
const ZOOM = 11;
const SIZE = 256;
// A summit: higher than four fifths of the land around it, with this much between its low and its high ground.
const LOWER = 0.8;
const RELIEF = 300;
// Pressure levels and about how high they lie, in metres.
const LEVELS = [[1000, 110], [925, 760], [850, 1460], [700, 3010], [600, 4200], [500, 5570]];
// The models the rule was tested with.
const MODELS = ['icon_seamless', 'gfs_seamless', 'ecmwf_ifs025'];

const middle = (values) => {
  const v = values.filter(Number.isFinite).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : null;
};

// The height of the ground here when it is a summit, or null.
// `heightAt(x, y)` gives the ground at a pixel of the elevation map, counted from its north-west corner.
export function summitHeight(lat, lon, heightAt) {
  const px = ((lon + 180) / 360) * 2 ** ZOOM * SIZE;
  const py = mercY(lat) * 2 ** ZOOM * SIZE;
  const metres = (40075017 * Math.cos((lat * Math.PI) / 180)) / (2 ** ZOOM * SIZE);
  const r = Math.ceil((AROUND_KM * 1000) / metres);
  const land = [];
  const here = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      const far = Math.hypot(dx, dy) * metres;
      if (far > AROUND_KM * 1000) continue;
      const height = heightAt(Math.floor(px) + dx, Math.floor(py) + dy);
      if (!Number.isFinite(height)) return null;
      land.push(Math.max(height, -50));
      if (far <= Math.max(100, metres * 1.01)) here.push(land.at(-1));
    }
  }
  const top = here.reduce((a, b) => a + b, 0) / here.length;
  const sorted = land.sort((a, b) => a - b);
  const share = (q) => sorted[Math.round(q * (sorted.length - 1))];
  return sorted.filter((h) => h < top).length / sorted.length >= LOWER && share(0.95) - share(0.05) >= RELIEF ? top : null;
}

async function tilePixels(x, y, signal) {
  const n = 2 ** ZOOM;
  const res = await fetch(DEM_URL.replace('{z}', ZOOM).replace('{x}', ((x % n) + n) % n).replace('{y}', y), { signal });
  if (!res.ok) throw new Error(`Heights answered ${res.status}`);
  const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  return ctx.getImageData(0, 0, SIZE, SIZE).data;
}

// Reads the land around a spot from the elevation tiles that also draw the mountains.
export async function landAround(lat, lon, signal, pixels = tilePixels) {
  const px = ((lon + 180) / 360) * 2 ** ZOOM * SIZE;
  const py = mercY(lat) * 2 ** ZOOM * SIZE;
  const r = Math.ceil((AROUND_KM * 1000 * 2 ** ZOOM * SIZE) / (40075017 * Math.cos((lat * Math.PI) / 180)));
  const tiles = new Map();
  const jobs = [];
  for (let y = Math.floor((py - r) / SIZE); y <= Math.floor((py + r) / SIZE); y++) {
    for (let x = Math.floor((px - r) / SIZE); x <= Math.floor((px + r) / SIZE); x++) {
      jobs.push(pixels(x, y, signal).then((data) => tiles.set(`${x}/${y}`, data)));
    }
  }
  await Promise.all(jobs);
  return (x, y) => {
    const data = tiles.get(`${Math.floor(x / SIZE)}/${Math.floor(y / SIZE)}`);
    const i = ((y - Math.floor(y / SIZE) * SIZE) * SIZE + (x - Math.floor(x / SIZE) * SIZE)) * 4;
    return data ? data[i] * 256 + data[i + 1] + data[i + 2] / 256 - 32768 : NaN;
  };
}

const levelsFor = (elevation) => {
  const i = Math.min(LEVELS.length - 2, Math.max(0, LEVELS.findLastIndex(([, h]) => h <= elevation)));
  return [LEVELS[i][0], LEVELS[i + 1][0]];
};

export function heightUrl(lat, lon, elevation, days) {
  const p = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), elevation: String(Math.round(elevation)),
    hourly: levelsFor(elevation).flatMap((l) => [`wind_speed_${l}hPa`, `geopotential_height_${l}hPa`]).join(','),
    models: MODELS.join(','), timezone: 'auto', timeformat: 'unixtime', forecast_days: String(days), wind_speed_unit: 'kmh',
  });
  return `https://api.open-meteo.com/v1/forecast?${p.toString()}`;
}

// Wind at the summit's height by the moment in ms, from the two levels around it: the middle of the models.
export function windAtHeight(json, elevation) {
  const [low, high] = levelsFor(elevation);
  const out = new Map();
  (json?.hourly?.time ?? []).forEach((s, i) => {
    const value = middle(MODELS.map((m) => {
      const at = (name) => json.hourly[`${name}hPa_${m}`]?.[i] ?? NaN;
      const [v0, v1] = [at(`wind_speed_${low}`), at(`wind_speed_${high}`)];
      const [g0, g1] = [at(`geopotential_height_${low}`), at(`geopotential_height_${high}`)];
      return Math.max(0, v0 + ((v1 - v0) * (elevation - g0)) / (g1 - g0));
    }));
    if (value !== null) out.set(s * 1000, value);
  });
  return out;
}

// The wind at height when the spot is a summit, or null. Never fails.
export async function summitWind(lat, lon, elevation, days, { signal, fetchImpl, land = landAround } = {}) {
  // Low ground cannot be a summit. A height that is not known yet, as for "My location", is read from the land.
  if (Number.isFinite(elevation) && elevation < RELIEF) return null;
  try {
    const ground = summitHeight(lat, lon, await land(lat, lon, signal));
    if (ground === null) return null;
    const height = Number.isFinite(elevation) ? elevation : ground;
    const wind = windAtHeight(await ask(heightUrl(lat, lon, height, days), { signal, fetchImpl }), height);
    return wind.size ? wind : null;
  } catch {
    return null;
  }
}
