// The first seconds: the border draws itself while the map loads, then the land fades in and rises.
import { border } from './country.js';
import { calm } from './motion.js';

const DRAW_MS = 1500;
// On a slow connection, show what has arrived after a moment, still under the drawn border.
const PATIENCE_MS = 3500;
const LONGEST_MS = 12000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function playOpening(map, container, rise) {
  const points = border.geometry.coordinates[0].map((p) => map.project(p));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.id = 'opening';
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path pathLength="1" d="M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}Z"/>`;
  document.body.append(svg);
  container.classList.add('waiting');
  const loaded = new Promise((done) => map.once('load', done));
  // Touching the map ends the wait: from then on it moves under the drawn border.
  const touched = new Promise((done) => container.addEventListener('pointerdown', done, { once: true }));
  await Promise.all([wait(calm() ? 0 : DRAW_MS), Promise.race([loaded, wait(PATIENCE_MS)])]);
  container.classList.remove('waiting');
  await Promise.race([loaded, touched, wait(LONGEST_MS)]);
  svg.classList.add('done');
  await wait(calm() ? 0 : 350);
  svg.remove();
  if (map.isStyleLoaded() || map.getSource('dem-terrain')) rise();
  else map.once('load', rise);
}
