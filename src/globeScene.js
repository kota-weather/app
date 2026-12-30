// The globe of the opening: it comes forward turning, winds run over it, then they die away and it takes the middle.
// It turns until the person zooms in, and then swings to where the map stands. Drawn here so that the same code runs
// in a worker, away from the busy page, or on the page where a browser cannot do that.
import { geoGraticule, geoOrthographic, geoPath } from 'd3-geo';
import { feature, merge, mesh } from 'topojson-client';
import atlas from 'world-atlas/countries-110m.json';
import { ENTER_MS, WORDS_LEAVE } from './globeTiming.js';

const RAD = Math.PI / 180;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => clamp(v) * clamp(v) * (3 - 2 * clamp(v));
const out = (v) => 1 - (1 - clamp(v)) ** 4;
/** The shorter way round from one longitude to another, in degrees. */
export const shortTurn = (from, to) => ((((to - from) % 360) + 540) % 360) - 180;

const { countries } = atlas.objects;
const land = merge(atlas, countries.geometries);
const borders = mesh(atlas, countries, (a, b) => a !== b);
const home = feature(atlas, countries).features.find((f) => f.properties.name === 'Macedonia');
const grid = geoGraticule().step([15, 15])();

// The winds: many fine trails carried by one flow, which is west and east by latitude plus a few turning storms.
const STORMS = [[-40, 48, 26, 16], [10, 58, -20, 13], [-120, 35, 22, 15], [75, -45, -26, 18], [150, 40, 22, 15], [-25, -40, -20, 14], [55, 15, 16, 11], [-75, 22, 20, 10]];
export function flow(lo, la) {
  let u = -13 * Math.cos((la * Math.PI) / 45);
  let v = 3.5 * Math.sin((lo * Math.PI) / 55 + (la * Math.PI) / 35);
  for (const [a, b, s, r] of STORMS) {
    const dx = shortTurn(a, lo) * Math.cos(la * RAD);
    const dy = la - b;
    const w = ((s * Math.exp(-(dx * dx + dy * dy) / (r * r))) / r) * 1.6;
    u -= dy * w;
    v += dx * w;
  }
  return [u, v];
}
const STEP = 0.05;
const LONG = 18;
const fresh = (p) => Object.assign(p, { lo: Math.random() * 360 - 180, la: Math.asin(Math.random() * 1.9 - 0.95) / RAD, age: 0, life: 2 + Math.random() * 3, trail: [] });
function carry(p) {
  const [u, v] = flow(p.lo, p.la);
  p.lo += (u * STEP) / Math.max(0.35, Math.cos(p.la * RAD));
  p.la += v * STEP;
  p.age += STEP;
  // Each point is kept with what drawing it needs, so no frame has to work it out again.
  p.trail.push([p.lo * RAD, Math.sin(p.la * RAD), Math.cos(p.la * RAD)]);
  if (p.trail.length > LONG) p.trail.shift();
  if (p.age > p.life || Math.abs(p.la) > 78) fresh(p);
}
function windField(count) {
  const parts = Array.from({ length: count }, () => {
    const p = fresh({});
    for (let n = Math.random() * 25; n > 0; n--) carry(p);
    return p;
  });
  let owed = 0;
  return (x, { cx, cy, R, lon, lat }, dt, alpha, u) => {
    owed += dt;
    for (; owed >= STEP; owed -= STEP) parts.forEach(carry);
    const [lon0, sin0, cos0] = [-lon * RAD, Math.sin(-lat * RAD), Math.cos(-lat * RAD)];
    // Older parts of a trail are fainter and thinner: four strengths, each drawn in one go.
    const bands = [[], [], [], []];
    for (const p of parts) {
      const n = p.trail.length;
      if (n < 2 || Math.min(p.age / 0.5, (p.life - p.age) / 0.6) < 0.3) continue;
      let before = null;
      for (let i = 0; i < n; i++) {
        const [l, s, c] = p.trail[i];
        const d = l - lon0;
        const front = sin0 * s + cos0 * c * Math.cos(d) > 0.08;
        const at = front ? [cx + R * c * Math.sin(d), cy - R * (cos0 * s - sin0 * c * Math.cos(d))] : null;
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
      x.strokeStyle = `rgba(38,98,146,${a * alpha})`;
      x.lineWidth = w * u;
      x.stroke();
    });
  };
}

export function createGlobe(canvas, { width, height, ratio, still, at, lit }) {
  const sharp = Math.min(ratio || 1, 2);
  canvas.width = Math.round(width * sharp);
  canvas.height = Math.round(height * sharp);
  const [W, H] = [canvas.width, canvas.height];
  const x = canvas.getContext('2d');
  const winds = windField(still ? 0 : 700);
  const projection = geoOrthographic().clipAngle(90).clipExtent([[-20, -20], [W + 20, H + 20]]);
  const path = geoPath(projection, x);
  const next = globalThis.requestAnimationFrame?.bind(globalThis) ?? ((f) => setTimeout(() => f(performance.now()), 16));
  const lat0 = -30;
  let lon = -at[0];
  let lat = lat0;
  let started = null;
  let last = null;
  let entered = null;
  let stopped = false;

  const draw = (shape, fill, line, weight) => {
    x.beginPath();
    path(shape);
    if (fill) {
      x.fillStyle = fill;
      x.fill();
    }
    if (line) {
      x.strokeStyle = line;
      x.lineWidth = weight;
      x.lineJoin = 'round';
      x.stroke();
    }
  };
  const disc = (cx, cy, r, style) => {
    x.beginPath();
    x.arc(cx, cy, r, 0, 2 * Math.PI);
    x.fillStyle = style;
    x.fill();
  };

  function frame(now) {
    if (stopped) return;
    started ??= now;
    const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
    last = now;
    const t = still ? 9 : (now - started) / 1000;
    let into = 0;
    if (entered === null) {
      // A quick turn at first that settles into a slow one.
      if (!still) lon += dt * (9 + 95 * (1 - clamp(t / 1.6)) ** 2);
    } else {
      into = still ? 1 : clamp((now - entered.at) / ENTER_MS);
      lon = entered.lon + shortTurn(entered.lon, -at[0]) * out(into);
      lat = entered.lat + (-at[1] - entered.lat) * out(into);
    }
    const k = ease(into * 2.4);
    const arrive = out(t / 1.3);
    const mid = still ? 0 : ease((t - WORDS_LEAVE - 0.2) / 1.25);
    const R = Math.min(W, H * 0.6) * (0.385 * (0.72 + 0.28 * arrive) + 0.05 * mid) * (1 + 9 * into * into * into);
    const cx = W / 2;
    const cy = H * (0.405 + 0.04 * (1 - arrive) + 0.095 * Math.max(mid, ease(into * 2)));
    const u = sharp / 2;

    const sky = x.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#f7f9f9');
    sky.addColorStop(1, '#e7edee');
    x.globalAlpha = 1;
    x.fillStyle = sky;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = still ? 1 : ease(t / 0.35);
    const halo = x.createRadialGradient(cx, cy, R * 0.96, cx, cy, R * (1.08 + 0.3 * out((t - 0.15) / 1.2)));
    halo.addColorStop(0, `rgba(96,152,196,${0.34 * (1 - k)})`);
    halo.addColorStop(0.35, `rgba(96,152,196,${0.12 * (1 - k)})`);
    halo.addColorStop(1, 'rgba(96,152,196,0)');
    disc(cx, cy, R * 1.45, halo);
    x.save();
    x.translate(cx, cy + R * 1.2);
    x.scale(1, 0.1);
    const shadow = x.createRadialGradient(0, 0, 0, 0, 0, R * 0.8);
    shadow.addColorStop(0, `rgba(31,42,51,${0.2 * (1 - k)})`);
    shadow.addColorStop(1, 'rgba(31,42,51,0)');
    disc(0, 0, R * 0.8, shadow);
    x.restore();

    projection.translate([cx, cy]).scale(R).rotate([lon, lat]);
    const sea = x.createRadialGradient(cx - R * 0.45, cy - R * 0.5, R * 0.1, cx, cy, R * 1.15);
    sea.addColorStop(0, '#f6fbfd');
    sea.addColorStop(0.6, '#d7e6ee');
    sea.addColorStop(1, '#b4cbda');
    draw({ type: 'Sphere' }, sea);
    draw(grid, null, `rgba(31,42,51,${0.08 * (1 - k)})`, 2 * u);
    draw(land, '#e6e8d8', 'rgba(31,42,51,.62)', 2.4 * u);
    draw(borders, null, 'rgba(31,42,51,.14)', 2 * u);
    // The home country is lit while the whole globe is seen; going in takes the light away.
    if (lit && home && k < 1) {
      const alpha = x.globalAlpha;
      x.globalAlpha = alpha * (1 - k);
      draw(home, '#e2622b', '#fff', 3 * u);
      x.globalAlpha = alpha;
    }
    const shade = x.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.2, cx, cy, R * 1.02);
    shade.addColorStop(0, 'rgba(255,255,255,.22)');
    shade.addColorStop(0.55, 'rgba(255,255,255,0)');
    shade.addColorStop(1, `rgba(28,58,84,${0.3 * (1 - k)})`);
    disc(cx, cy, R, shade);
    const wind = ease((t - 0.25) / 0.9) * (1 - ease((t - WORDS_LEAVE - 0.05) / 1)) * (1 - k);
    if (wind > 0) {
      x.save();
      draw({ type: 'Sphere' });
      x.clip();
      winds(x, { cx, cy, R, lon, lat }, dt, wind, 2 * u);
      x.restore();
    }
    draw({ type: 'Sphere' }, null, 'rgba(31,42,51,.35)', 2 * u);
    // With less motion the picture only changes when the person goes in.
    if (!still && into < 1) next(frame);
  }
  next(frame);

  return {
    enter() {
      if (entered) return;
      entered = { at: performance.now(), lon, lat };
      last = null;
      next(frame);
    },
    stop() {
      stopped = true;
    },
  };
}
