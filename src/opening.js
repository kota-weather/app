// The first seconds. In Macedonia: the border draws itself, the real contour lines of the land draw
// themselves from the valleys up to the peaks, the map appears under them and the mountains rise.
// In the world view the lines of latitude and longitude draw themselves instead. Then the interface comes in.
import { border } from './country.js';
import contours from './contours.json';
import { calm } from './motion.js';
import { PALETTE } from './mapStyle.js';
import { trace } from './trace.js';

const DRAW_MS = { country: 2000, world: 1000 };
const RISE_MS = 1300;
// On a slow connection, show what has arrived after a moment, still under the drawn lines.
const PATIENCE_MS = 2400;
// The interface never waits longer than this for the map.
const READY_MS = 4500;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const xy = ({ x, y }) => [x, y];
// Valley lines first, peaks last, in the colours of the height they mark.
const LEVELS = ['#8fb38a', '#b3b07c', '#bb9a6c', '#a07e68', '#77706e'];

// Each line is [elevation, lon, lat, lon, lat, ...] flattened, taken from the same elevation tiles as the map.
function land(map) {
  const heights = [...new Set(contours.map(([height]) => height))];
  const drawn = contours.map(([height, flat]) => {
    const points = [];
    for (let i = 0; i < flat.length; i += 2) points.push(xy(map.project([flat[i], flat[i + 1]])));
    const level = heights.indexOf(height);
    return { points, colour: LEVELS[level], width: 1.1, delay: 420 + level * 230, duration: 950 };
  });
  return [...drawn, { points: border.geometry.coordinates[0].map((p) => xy(map.project(p))), colour: PALETTE.ink, width: 1.6, delay: 0, duration: 1000 }];
}

// The finest step that still leaves only a few lines across the screen.
export function gridStep(span) {
  return [30, 20, 10, 5, 2, 1, 0.5].findLast((step) => span / step <= 7) ?? 30;
}

// Real meridians and parallels at round degrees, for a map seen straight from above.
function graticule(map, { clientWidth: w, clientHeight: h }) {
  const [a, b] = [map.unproject([0, 0]), map.unproject([w, h])];
  const step = gridStep(b.lng - a.lng);
  const lines = [];
  const add = (...points) => lines.push({ points, colour: PALETTE.contour, width: 1, delay: lines.length * 25, duration: 750 });
  for (let lon = Math.ceil(a.lng / step) * step; lon <= b.lng; lon += step) {
    const { x } = map.project([lon, 0]);
    add([x, 0], [x, h]);
  }
  for (let lat = Math.ceil(Math.max(-80, b.lat) / step) * step; lat <= Math.min(80, a.lat); lat += step) {
    const { y } = map.project([a.lng, lat]);
    add([0, y], [w, y]);
  }
  return lines;
}

function draw(canvas, scene) {
  if (!canvas.transferControlToOffscreen || !globalThis.Worker) return trace(canvas, scene);
  const worker = new Worker(new URL('./trace.worker.js', import.meta.url), { type: 'module' });
  const away = canvas.transferControlToOffscreen();
  worker.postMessage({ canvas: away, ...scene }, [away]);
  return worker;
}

export async function playOpening({ map, container, country, rise }) {
  const canvas = document.createElement('canvas');
  canvas.id = 'opening';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  const { clientWidth: width, clientHeight: height } = container;
  const worker = draw(canvas, { width, height, ratio: window.devicePixelRatio, still: calm(), lines: country ? land(map) : graticule(map, container) });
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
  await Promise.all([Promise.race([touched, wait(calm() ? 0 : DRAW_MS[country ? 'country' : 'world'])]), Promise.race([ground, touched, wait(PATIENCE_MS)])]);
  container.classList.remove('waiting');
  await wait(calm() ? 0 : 450);
  canvas.classList.add('done');
  setTimeout(() => {
    canvas.remove();
    worker?.terminate();
  }, 400);
  if (!map.getSource('dem-terrain')) await new Promise((done) => map.once('style.load', done));
  const move = calm() ? 0 : RISE_MS;
  rise(move);
  await wait(move * 0.75);
  ready();
}
