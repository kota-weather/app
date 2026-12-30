// The first seconds with the whole world chosen. The globe is the map itself, seen from far out: it turns, the name
// stands under it, then the words leave and it takes the middle. Zooming in goes on into the very same map, and only
// then does the interface come in. Over it are drawn the glow, the light and the winds.
import { homeOutline } from './homeCountry.js';
import { t } from './i18n.js';
import { calm } from './motion.js';
import { PALETTE } from './mapStyle.js';
import { windField } from './winds.js';

/** When the words leave, in seconds from the start. */
const LEAVE = 2.9;
const LAT = 30;
// On a slow connection, show what has arrived after a moment.
const PATIENCE_MS = 1500;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => clamp(v) * clamp(v) * (3 - 2 * clamp(v));
const out = (v) => 1 - (1 - clamp(v)) ** 4;

/** The radius a map at this zoom and latitude gives its globe, in screen points. */
export const globeRadius = (zoom, lat) => (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
/** How large that globe looks from `far` above it, and the way back. */
export const seenRadius = (R, far) => (far * R) / Math.sqrt(far * far + 2 * far * R);
export const radiusFor = (seen, far) => (seen * seen + seen * Math.sqrt(seen * seen + far * far)) / far;
const zoomFor = (R, lat) => Math.log2((R * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);

// Coasts and borders that come with the app, so that the globe has its land before the map's own has arrived.
async function firstLand(map) {
  const countries = (await import('./countries.json')).default;
  if (map.getLayer('first-land')) return;
  map.addSource('first-land', { type: 'geojson', data: { type: 'FeatureCollection', features: Object.values(countries).map((geometry) => ({ type: 'Feature', properties: {}, geometry })) } });
  map.addLayer({
    id: 'first-land',
    type: 'line',
    source: 'first-land',
    maxzoom: 4,
    paint: { 'line-color': PALETTE.ink, 'line-width': 0.8, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 0.45, 3.5, 0] },
  });
}

function lightHome(map, outline) {
  map.addSource('home-lit', { type: 'geojson', data: outline });
  map.addLayer({
    id: 'home-lit',
    type: 'fill',
    source: 'home-lit',
    paint: { 'fill-color': PALETTE.orange, 'fill-outline-color': '#fff', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 1, 3.5, 0], 'fill-opacity-transition': { duration: 400 } },
  });
  // An outline as well, so that even a small country is seen on the whole globe.
  map.addLayer({
    id: 'home-edge',
    type: 'line',
    source: 'home-lit',
    paint: { 'line-color': PALETTE.orange, 'line-width': 3, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 1, 3.5, 0], 'line-opacity-transition': { duration: 400 } },
  });
}

export async function playGlobe({ map, container, zone, rise }) {
  const still = calm();
  const cover = document.createElement('div');
  cover.id = 'globe';
  cover.setAttribute('aria-hidden', 'true');
  cover.style.setProperty('--leave', `${LEAVE}s`);
  const letters = [...'Kota'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
  cover.innerHTML = `<canvas></canvas><div class="brand"><b>${letters}</b><hr><p>${t('tagline')}</p></div><p class="go">${t('globeZoom')}</p>`;
  document.body.append(cover);
  container.classList.add('waiting', 'space');
  document.body.classList.add('globe');

  const canvas = cover.querySelector('canvas');
  const x = canvas.getContext('2d');
  const winds = windField(still ? 0 : 450);
  const { clientWidth: width, clientHeight: height } = container;
  const sharp = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = width * sharp;
  canvas.height = height * sharp;
  // The map's camera stands this far above the ground it looks at.
  const far = height / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
  const size = Math.min(width, height * 0.6);

  let lon = map.getCenter().lng;
  let driven = true;
  let started = null;
  let last = null;
  let frame = 0;
  let ended = false;
  let first = 0;
  const place = (t, dt) => {
    // A quick turn at first that settles into a slow one.
    if (!still) lon -= dt * (9 + 95 * (1 - clamp(t / 1.6)) ** 2);
    const mid = still ? 0 : ease((t - LEAVE - 0.2) / 1.25);
    const seen = size * (0.385 * (0.72 + 0.28 * out(t / 1.3)) + 0.05 * mid);
    map.jumpTo({ center: [lon, LAT], zoom: zoomFor(radiusFor(seen, far), LAT), padding: { top: 0, left: 0, right: 0, bottom: height * 0.19 * (1 - mid) } });
    first = radiusFor(size * 0.435, far);
  };

  function decorate(t, dt) {
    const { lng, lat } = map.getCenter();
    const R = globeRadius(map.getZoom(), lat);
    const seen = seenRadius(R, far);
    const cx = width / 2;
    const cy = (height - (map.getPadding().bottom ?? 0)) / 2;
    x.setTransform(sharp, 0, 0, sharp, 0, 0);
    x.clearRect(0, 0, width, height);
    const disc = (r, style) => {
      x.beginPath();
      x.arc(cx, cy, r, 0, 2 * Math.PI);
      x.fillStyle = style;
      x.fill();
    };
    // The glow and the shadow lie around the globe, never over it.
    x.save();
    x.beginPath();
    x.rect(0, 0, width, height);
    x.arc(cx, cy, seen, 0, 2 * Math.PI);
    x.clip('evenodd');
    const halo = x.createRadialGradient(cx, cy, seen * 0.96, cx, cy, seen * (1.08 + 0.3 * out((t - 0.15) / 1.2)));
    halo.addColorStop(0, 'rgba(96,152,196,.34)');
    halo.addColorStop(0.35, 'rgba(96,152,196,.12)');
    halo.addColorStop(1, 'rgba(96,152,196,0)');
    disc(seen * 1.45, halo);
    x.translate(cx, cy + seen * 1.2);
    x.scale(1, 0.1);
    const shadow = x.createRadialGradient(0, 0, 0, 0, 0, seen * 0.8);
    shadow.addColorStop(0, 'rgba(31,42,51,.2)');
    shadow.addColorStop(1, 'rgba(31,42,51,0)');
    x.beginPath();
    x.arc(0, 0, seen * 0.8, 0, 2 * Math.PI);
    x.fillStyle = shadow;
    x.fill();
    x.restore();
    const shade = x.createRadialGradient(cx - seen * 0.35, cy - seen * 0.4, seen * 0.2, cx, cy, seen * 1.02);
    shade.addColorStop(0, 'rgba(255,255,255,.2)');
    shade.addColorStop(0.55, 'rgba(255,255,255,0)');
    shade.addColorStop(1, 'rgba(28,58,84,.3)');
    disc(seen, shade);
    const wind = driven ? ease((t - 0.25) / 0.9) * (1 - ease((t - LEAVE - 0.05) / 1)) : 0;
    if (wind > 0) winds(x, { cx, cy, R, far, lon: lng, lat }, dt, wind, 1);
    x.beginPath();
    x.arc(cx, cy, seen, 0, 2 * Math.PI);
    x.strokeStyle = 'rgba(31,42,51,.3)';
    x.lineWidth = 1;
    x.stroke();
  }

  function step(now) {
    if (ended) return;
    started ??= now;
    const t = still ? 9 : (now - started) / 1000;
    const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
    last = now;
    if (driven) place(t, dt);
    decorate(t, dt);
    // Grown by the person's hand: on into the map.
    if (!driven && globeRadius(map.getZoom(), map.getCenter().lat) > first * 1.2) return finish();
    frame = requestAnimationFrame(step);
  }

  let finished;
  const gone = new Promise((done) => (finished = done));
  // A touch stops the turning, so that the person's fingers have the globe.
  const take = () => {
    driven = false;
    cover.classList.add('held');
  };
  function finish() {
    ended = true;
    cancelAnimationFrame(frame);
    container.removeEventListener('pointerdown', take);
    container.removeEventListener('wheel', take);
    map.doubleClickZoom.disable();
    cover.classList.add('done');
    document.body.classList.remove('opening', 'globe');
    if (map.getLayer('home-lit')) map.setPaintProperty('home-lit', 'fill-opacity', 0);
    if (map.getLayer('home-edge')) map.setPaintProperty('home-edge', 'line-opacity', 0);
    setTimeout(() => {
      cover.remove();
      container.classList.remove('space');
      for (const layer of ['home-lit', 'home-edge']) if (map.getLayer(layer)) map.removeLayer(layer);
      if (map.getSource('home-lit')) map.removeSource('home-lit');
    }, 500);
    // The map takes the whole screen again, once the zoom that brought the person in is over.
    const settle = () => map.getPadding().bottom && map.easeTo({ padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 600 });
    if (map.isMoving()) map.once('moveend', settle);
    else settle();
    finished();
  }

  if (!map.getSource('dem-terrain')) await new Promise((done) => map.once('style.load', done));
  place(0, 0);
  await firstLand(map).catch(() => {});
  // The country the person is in is lit. Without its outline the globe simply turns unlit.
  homeOutline(zone).then((outline) => outline && !ended && lightHome(map, outline)).catch(() => {});
  // The coasts are what makes it a globe. The app's own come at once; the rest of the map fills in under them.
  await new Promise((done) => {
    const check = () => {
      if (!map.getSource('first-land') || !map.isSourceLoaded('first-land')) return;
      map.off('sourcedata', check);
      done();
    };
    map.on('sourcedata', check);
    setTimeout(done, PATIENCE_MS);
  });
  container.classList.remove('waiting');
  cover.classList.add('playing');
  container.addEventListener('pointerdown', take);
  container.addEventListener('wheel', take, { passive: true });
  map.doubleClickZoom.enable();
  rise(0);
  frame = requestAnimationFrame(step);
  await gone;
}
