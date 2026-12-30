// The winds over the globe.
import { ask } from './ask.js';
const RAD = Math.PI / 180;

// Many fine trails carried by the wind as it is now: Open-Meteo's 10 m wind on a coarse net over the whole world.
const EVERY = 15;
const LATS = Array.from({ length: 11 }, (_, i) => -75 + i * EVERY);
const LONS = Array.from({ length: 24 }, (_, i) => -180 + i * EVERY);
const KEPT = 'globeWind';
const FRESH_MS = 3 * 3600 * 1000;
// Degrees of the globe a trail covers in a second for each metre a second of wind.
const PACE = 2.4;

export function windUrl() {
  const points = LATS.flatMap((lat) => LONS.map((lon) => [lat, lon]));
  return `https://api.open-meteo.com/v1/forecast?latitude=${points.map((p) => p[0])}&longitude=${points.map((p) => p[1])}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms`;
}

/** East and north speed at each point of the net, from the answer. The direction given is where it blows from. */
export const readWind = (answer) => [answer].flat().map(({ current = {} } = {}) => {
  const speed = Number.isFinite(current.wind_speed_10m) ? current.wind_speed_10m : NaN;
  // Only still air may come without a direction. Anything else missing spoils the net, and is not passed off as calm.
  const from = speed === 0 ? 0 : Number.isFinite(current.wind_direction_10m) ? (current.wind_direction_10m * Math.PI) / 180 : NaN;
  return [-speed * Math.sin(from), -speed * Math.cos(from)].map((v) => Math.round(v * 10) / 10);
});

/** The wind anywhere, from the four points of the net around it. */
export function flowFrom(net) {
  return (lon, lat) => {
    const x = ((((lon + 180) % 360) + 360) % 360) / EVERY;
    const y = Math.max(0, Math.min(LATS.length - 1, (lat - LATS[0]) / EVERY));
    const [x0, y0] = [Math.floor(x), Math.min(LATS.length - 2, Math.floor(y))];
    const [fx, fy] = [x - x0, y - y0];
    const at = (i, j) => net[j * LONS.length + (i % LONS.length)];
    const [a, b, c, d] = [at(x0, y0), at(x0 + 1, y0), at(x0, y0 + 1), at(x0 + 1, y0 + 1)];
    return [0, 1].map((k) => (a[k] * (1 - fx) + b[k] * fx) * (1 - fy) + (c[k] * (1 - fx) + d[k] * fx) * fy);
  };
}

/** A whole net of finite speeds, or it is not used: drawing reads every point of it. */
const isNet = (net) => Array.isArray(net) && net.length === LATS.length * LONS.length && net.every((v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite));

let loading = null;
// Not asked again before this, after the service has refused or failed.
let resting = 0;
/** The wind now, kept for a few hours. Without it there are no winds: none are made up. */
export function loadWind({ storage, fetchImpl, limit, clock = Date.now } = {}) {
  const now = clock();
  let kept = null;
  let store = storage;
  try {
    // A browser that blocks site storage refuses even the mention of it.
    store ??= globalThis.localStorage;
    kept = JSON.parse(store.getItem(KEPT));
  } catch {
    // Asked anew.
  }
  if (kept && now - kept.at < FRESH_MS && isNet(kept.net)) return Promise.resolve(flowFrom(kept.net));
  if (loading) return loading;
  if (now < resting) return Promise.reject(new Error('wind paused'));
  loading = ask(windUrl(), { fetchImpl, limit })
    .then((answer) => {
      const net = readWind(answer);
      if (!isNet(net)) throw new Error('wind incomplete');
      try {
        store.setItem(KEPT, JSON.stringify({ at: now, net }));
      } catch {
        // Not kept, still shown.
      }
      return flowFrom(net);
    })
    .catch((err) => {
      // Counted from the refusal, which may come long after the asking.
      resting = clock() + (err.pause?.ms ?? 60 * 1000);
      throw err;
    })
    .finally(() => (loading = null));
  return loading;
}

const STEP = 0.05;
const LONG = 18;
const fresh = (p) => Object.assign(p, { lo: Math.random() * 360 - 180, la: Math.asin(Math.random() * 1.9 - 0.95) / RAD, age: 0, life: 2 + Math.random() * 3, trail: [] });
function carry(p, flow) {
  const [u, v] = flow(p.lo, p.la).map((speed) => speed * PACE);
  p.lo += (u * STEP) / Math.max(0.35, Math.cos(p.la * RAD));
  p.la += v * STEP;
  p.age += STEP;
  // Each point is kept with what drawing it needs, so no frame has to work it out again.
  p.trail.push([p.lo * RAD, Math.sin(p.la * RAD), Math.cos(p.la * RAD)]);
  if (p.trail.length > LONG) p.trail.shift();
  if (p.age > p.life || Math.abs(p.la) > 78) fresh(p);
}
export function windField(count) {
  const parts = Array.from({ length: count }, () => fresh({}));
  let flow = null;
  let shown = 0;
  let owed = 0;
  if (count) {
    loadWind()
      .then((found) => {
        flow = found;
        // Trails of different lengths from the first moment they are seen.
        for (const p of parts) for (let n = Math.random() * 25; n > 0; n--) carry(p, flow);
      })
      .catch(() => {});
  }
  // The camera looks straight at `lon, lat` from `far` screen points above a globe of radius R.
  return (x, { cx, cy, R, far, lon, lat }, dt, alpha, u, colour = '38,98,146') => {
    if (!flow) return;
    // They arrive gently, whenever the data does.
    shown = Math.min(1, shown + dt / 0.8);
    alpha *= shown;
    owed += dt;
    for (; owed >= STEP; owed -= STEP) parts.forEach((p) => carry(p, flow));
    const [lon0, sin0, cos0] = [lon * RAD, Math.sin(lat * RAD), Math.cos(lat * RAD)];
    const horizon = R / (R + far) + 0.04;
    // Older parts of a trail are fainter and thinner: four strengths, each drawn in one go.
    const bands = [[], [], [], []];
    for (const p of parts) {
      const n = p.trail.length;
      if (n < 2 || Math.min(p.age / 0.5, (p.life - p.age) / 0.6) < 0.3) continue;
      let before = null;
      for (let i = 0; i < n; i++) {
        const [l, s, c] = p.trail[i];
        const d = l - lon0;
        const z = sin0 * s + cos0 * c * Math.cos(d);
        const at = z > horizon ? [cx + (R * c * Math.sin(d) * far) / (far + R * (1 - z)), cy - (R * (cos0 * s - sin0 * c * Math.cos(d)) * far) / (far + R * (1 - z))] : null;
        if (at && before) bands[Math.min(3, Math.floor(((i + LONG - n) / LONG) * 4))].push(before, at);
        before = at;
      }
    }
    x.lineCap = 'round';
    [[0.07, 0.8], [0.16, 1.1], [0.32, 1.4], [0.6, 1.7]].forEach(([a, w], k) => {
      const b = bands[k];
      x.beginPath();
      for (let i = 0; i < b.length; i += 2) {
        x.moveTo(...b[i]);
        x.lineTo(...b[i + 1]);
      }
      x.strokeStyle = `rgba(${colour},${a * alpha})`;
      x.lineWidth = w * u;
      x.stroke();
    });
  };
}
