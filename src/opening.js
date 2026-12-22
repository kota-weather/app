// The first seconds. In Macedonia: the border draws itself, the inside appears, the mountains rise.
// In the world view the lines of latitude and longitude draw themselves instead. Then the interface comes in.
import { border } from './country.js';
import { calm } from './motion.js';

const DRAW_MS = 1000;
const RISE_MS = 1300;
// On a slow connection, show what has arrived after a moment, still under the drawn lines.
const PATIENCE_MS = 2200;
// The interface never waits longer than this for the map.
const READY_MS = 4000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const line = (points, at = 0) => `<path pathLength="1" style="--at:${at}" d="M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}"/>`;

// The finest step that still leaves only a few lines across the screen.
export function gridStep(span) {
  return [30, 20, 10, 5, 2, 1, 0.5].findLast((step) => span / step <= 7) ?? 30;
}

// Real meridians and parallels at round degrees, for a map seen straight from above.
function graticule(map, { clientWidth: w, clientHeight: h }) {
  const [a, b] = [map.unproject([0, 0]), map.unproject([w, h])];
  const step = gridStep(b.lng - a.lng);
  const lines = [];
  for (let lon = Math.ceil(a.lng / step) * step; lon <= b.lng; lon += step) {
    const { x } = map.project([lon, 0]);
    lines.push(line([{ x, y: 0 }, { x, y: h }], lines.length));
  }
  for (let lat = Math.ceil(Math.max(-80, b.lat) / step) * step; lat <= Math.min(80, a.lat); lat += step) {
    const { y } = map.project([a.lng, lat]);
    lines.push(line([{ x: 0, y }, { x: w, y }], lines.length));
  }
  return lines.join('');
}

export async function playOpening({ map, container, country, rise }) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'opening';
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.toggle('world', !country);
  svg.innerHTML = country ? line(border.geometry.coordinates[0].map((p) => map.project(p))) : graticule(map, container);
  document.body.append(svg);
  container.classList.add('waiting');

  const ready = () => document.body.classList.remove('opening');
  // A touch means the person wants to begin, so nothing keeps them waiting.
  const touched = new Promise((done) => document.addEventListener('pointerdown', done, { once: true }));
  touched.then(ready);
  setTimeout(ready, READY_MS);

  // The ground is what the opening shows. The map's own "load" event also waits for every contour and name.
  const ground = new Promise((done) => {
    const check = () => {
      if (!map.getSource('dem-hillshade') || !map.isSourceLoaded('dem-hillshade') || !map.isSourceLoaded('dem-terrain') || (!country && !map.isSourceLoaded('omt'))) return;
      map.off('sourcedata', check);
      done();
    };
    map.on('sourcedata', check);
  });
  await Promise.all([wait(calm() ? 0 : DRAW_MS), Promise.race([ground, touched, wait(PATIENCE_MS)])]);
  container.classList.remove('waiting');
  await wait(calm() ? 0 : 450);
  svg.classList.add('done');
  setTimeout(() => svg.remove(), 400);
  if (!map.getSource('dem-terrain')) await new Promise((done) => map.once('style.load', done));
  const move = calm() ? 0 : RISE_MS;
  rise(move);
  await wait(move * 0.75);
  ready();
}
