// The first seconds with the whole world chosen. The globe is the map itself, seen from far out: it turns, the name
// stands under it, then the words leave and it takes the middle. Zooming in goes on into the very same map, and only
// then does the interface come in. Zooming all the way out again brings the globe to rest: the interface leaves,
// the winds return and it turns until it is zoomed into. Over it are drawn the glow, the light and the winds.
import { homeOutline } from './homeCountry.js';
import { t } from './i18n.js';
import { calm } from './motion.js';
import { PALETTE } from './mapStyle.js';
import { windField } from './winds.js';

/** When the words leave, in seconds from the start. */
const LEAVE = 2.9;
const LAT = 30;
// How large the globe stands when it is at rest, as a share of the screen: the far end of zooming out.
const REST = 0.435;
// On a slow connection, show what has arrived after a moment.
const PATIENCE_MS = 1500;
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v) => clamp(v) * clamp(v) * (3 - 2 * clamp(v));
const out = (v) => 1 - (1 - clamp(v)) ** 4;

// How close one tap on the globe goes: a country fills the screen.
const TAP_ZOOM = 5;
const IDLE_MS = 15000;
export const isTap = (from, e, now) => now - from.at < 400 && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 10;

/** The radius a map at this zoom and latitude gives its globe, in screen points. */
export const globeRadius = (zoom, lat) => (512 * 2 ** zoom) / (2 * Math.PI) / Math.cos((lat * Math.PI) / 180);
/** How large that globe looks from `far` above it, and the way back. */
export const seenRadius = (R, far) => (far * R) / Math.sqrt(far * far + 2 * far * R);
export const radiusFor = (seen, far) => (seen * seen + seen * Math.sqrt(seen * seen + far * far)) / far;
const zoomFor = (R, lat) => Math.log2((R * 2 * Math.PI * Math.cos((lat * Math.PI) / 180)) / 512);

// Coasts and borders that come with the app, so that the globe has its land before the map's own has arrived.
async function firstLand(map, view) {
  const countries = (await import('./countries.json')).default;
  if (map.getLayer('first-land')) return;
  map.addSource('first-land', { type: 'geojson', data: { type: 'FeatureCollection', features: Object.values(countries).map((geometry) => ({ type: 'Feature', properties: {}, geometry })) } });
  map.addLayer({
    id: 'first-land',
    type: 'line',
    source: 'first-land',
    maxzoom: 4,
    paint: { 'line-color': view.satellite ? '#fff' : PALETTE.ink, 'line-width': 0.8, 'line-opacity': ['interpolate', ['linear'], ['zoom'], 1.5, 0.45, 3.5, 0] },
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

/** The layer over the globe: its glow, light and winds, and whatever words are given. */
function makeCover(map, container, view, words) {
  const still = calm();
  const cover = document.createElement('div');
  cover.id = 'globe';
  cover.setAttribute('aria-hidden', 'true');
  cover.style.setProperty('--leave', `${LEAVE}s`);
  cover.innerHTML = `<canvas></canvas>${words}<p class="go">${t('globeZoom')}</p>`;
  document.body.append(cover);
  container.classList.add('space');
  document.body.classList.add('globe', 'opening');

  const canvas = cover.querySelector('canvas');
  const x = canvas.getContext('2d');
  const winds = windField(still ? 0 : 450);
  const sharp = Math.min(window.devicePixelRatio || 1, 2);
  // Measured again whenever the screen turns or changes size. `far` is how high the map's camera stands.
  const screen = {};
  const measure = () => {
    Object.assign(screen, { width: container.clientWidth, height: container.clientHeight });
    screen.far = screen.height / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
    screen.size = Math.min(screen.width, screen.height * 0.6);
    canvas.width = screen.width * sharp;
    canvas.height = screen.height * sharp;
  };
  measure();
  map.on('resize', measure);
  const remove = () => {
    map.off('resize', measure);
    map.off('render', paint);
    cover.remove();
  };

  // `t` is the time since the glow began, `wind` how strongly the winds show.
  function decorate(t, dt, wind) {
    // The screen can change size without the map saying so.
    if (screen.width !== container.clientWidth || screen.height !== container.clientHeight) measure();
    const { width, height, far } = screen;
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
    const halo = x.createRadialGradient(cx, cy, seen * 0.98, cx, cy, seen * 1.14);
    halo.addColorStop(0, 'rgba(96,152,196,.18)');
    halo.addColorStop(1, 'rgba(96,152,196,0)');
    disc(seen * 1.14, halo);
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
    // Light from the upper left. The photograph is dark already, so it gets a rim of air instead of a shadow.
    const shade = x.createRadialGradient(cx - seen * 0.35, cy - seen * 0.4, seen * 0.2, cx, cy, seen * 1.02);
    shade.addColorStop(0, 'rgba(255,255,255,.2)');
    shade.addColorStop(0.55, 'rgba(255,255,255,0)');
    shade.addColorStop(1, view.satellite ? 'rgba(10,30,60,.12)' : 'rgba(28,58,84,.3)');
    disc(seen, shade);
    if (view.satellite) {
      const air = x.createRadialGradient(cx, cy, seen * 0.92, cx, cy, seen);
      air.addColorStop(0, 'rgba(160,200,235,0)');
      air.addColorStop(1, 'rgba(170,210,245,.22)');
      disc(seen, air);
    }
    if (wind > 0) winds(x, { cx, cy, R, far, lon: lng, lat }, dt, wind, 1, view.satellite ? '255,255,255' : '38,98,146');
    x.beginPath();
    x.arc(cx, cy, seen, 0, 2 * Math.PI);
    x.strokeStyle = view.satellite ? 'rgba(170,205,235,.35)' : 'rgba(31,42,51,.3)';
    x.lineWidth = 1;
    x.stroke();
  }
  // What changes in how the globe moves comes and goes gently: how fast it turns and how strongly the winds show.
  let speed = 0;
  let shown = 0;
  let glow = 1;
  const towards = (from, to, dt, rate) => from + (to - from) * Math.min(1, dt * rate);
  /** Turns it on its own, gathering pace gently, and brings it to the middle at its resting size. Only while nobody
   *  is touching: a move cuts a gesture short. */
  const turn = (dt, to, zoom) => {
    speed = towards(speed, to, dt, 2);
    const { lng, lat } = map.getCenter();
    const bottom = towards(map.getPadding().bottom ?? 0, 0, dt, 4);
    const [pitch, bearing] = [towards(map.getPitch(), 0, dt, 4), towards(map.getBearing(), 0, dt, 4)];
    map.jumpTo({ center: [lng - dt * speed, lat], zoom: towards(map.getZoom(), zoom(lat), dt, 4), pitch, bearing, padding: { top: 0, left: 0, right: 0, bottom: bottom < 0.5 ? 0 : bottom } });
  };
  /** Touched: the turning runs out in a quick slowing glide, which the person's own gesture takes over. */
  const glide = () => {
    if (speed > 0.5) {
      const { lng, lat } = map.getCenter();
      map.easeTo({ center: [lng - speed * 0.2, lat], duration: 400, easing: (k) => 1 - (1 - k) ** 2 });
    }
    speed = 0;
  };
  // Painted in the same frame as the map, after it. Painted on its own, the layer used the camera of the frame
  // before while the globe was dragged, and the winds slid over it.
  let asked;
  let painted = performance.now();
  function paint() {
    if (!asked) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - painted) / 1000);
    painted = now;
    shown = towards(shown, asked.wind, dt, 6);
    canvas.style.opacity = glow;
    decorate(asked.t, dt, shown);
  }
  map.on('render', paint);
  const draw = (t, dt, wind) => {
    asked = { t, wind };
    // With less motion this is called from the map's own frame already, and asking for another would not end.
    if (still) paint();
    else map.triggerRepaint();
  };
  /** Takes the layer away: the glow quickly, the winds more slowly, while the turning runs out. */
  function leave() {
    let last = performance.now();
    const began = last;
    const frame = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      glow = Math.max(0, 1 - (now - began) / 550);
      draw(9, dt, 0);
      if (glow > 0) requestAnimationFrame(frame);
      else remove();
    };
    requestAnimationFrame(frame);
  }
  return { cover, draw, turn, glide, leave, spinAt: (v) => (speed = v), screen, still };
}

export async function playGlobe({ map, container, view, zone, rise }) {
  const letters = [...'Kota'].map((c, i) => `<i style="--i:${i}">${c}</i>`).join('');
  container.classList.add('waiting');
  const overlay = makeCover(map, container, view, `<div class="brand"><b>${letters}</b><hr><p>${t('tagline')}</p></div>`);
  const { cover, draw, spinAt, screen, still } = overlay;
  const globe = watchGlobe({ map, container, view });

  let lon = map.getCenter().lng;
  let started = null;
  let last = null;
  let frame = 0;
  let ended = false;
  const place = (t, dt, settled) => {
    // A quick turn at first that settles into a slow one.
    const pace = still ? 0 : 9 + 95 * (1 - clamp(t / 1.6)) ** 2;
    spinAt(pace);
    lon -= dt * pace;
    // With less motion it stands above the name while that is read, then steps to the middle.
    const mid = still ? (settled ? 1 : 0) : ease((t - LEAVE - 0.2) / 1.25);
    const { far, size, height } = screen;
    const seen = size * (0.385 * (0.72 + 0.28 * out(t / 1.3)) + 0.05 * mid);
    map.jumpTo({ center: [lon, LAT], zoom: zoomFor(radiusFor(seen, far), LAT), padding: { top: 0, left: 0, right: 0, bottom: height * 0.19 * (1 - mid) } });
  };

  let finished;
  const gone = new Promise((done) => (finished = done));
  // Zoomed into for the first time: the country goes dark again and the map takes the whole screen.
  function entered() {
    if (map.getLayer('home-lit')) map.setPaintProperty('home-lit', 'fill-opacity', 0);
    if (map.getLayer('home-edge')) map.setPaintProperty('home-edge', 'line-opacity', 0);
    setTimeout(() => {
      for (const layer of ['home-lit', 'home-edge']) if (map.getLayer(layer)) map.removeLayer(layer);
      if (map.getSource('home-lit')) map.removeSource('home-lit');
    }, 500);
    // Once the zoom that brought the person in is over.
    const settle = () => map.getPadding().bottom && map.easeTo({ padding: { top: 0, left: 0, right: 0, bottom: 0 }, duration: 600 });
    if (map.isMoving()) map.once('moveend', settle);
    else settle();
    finished(globe);
  }
  // Once the words have left, or at the first touch, this is the resting globe: it turns, its winds blow and it
  // cannot be made smaller, until it is zoomed into.
  function handOver(touch) {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    clearTimeout(reading);
    map.off('resize', stand);
    // With less motion nothing would carry it to the middle afterwards, least of all after an early touch.
    if (still) place(9, 0, true);
    container.removeEventListener('pointerdown', handOver, true);
    container.removeEventListener('wheel', handOver, true);
    if (touch) cover.classList.add('held');
    cover.classList.add('resting');
    globe.rest(overlay, entered, touch);
  }

  function step(now) {
    started ??= now;
    const t = (now - started) / 1000;
    const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
    last = now;
    place(t, dt);
    draw(t, dt, ease((t - 0.25) / 0.9));
    if (t > LEAVE + 1.5) return handOver();
    frame = requestAnimationFrame(step);
  }
  // With less motion it is drawn once, and again only when the screen changes, until the name has been read.
  let reading;
  const stand = () => {
    place(9, 0, false);
    draw(9, 0, 0);
  };

  if (!map.getSource('dem-terrain')) await new Promise((done) => map.once('style.load', done));
  place(0, 0);
  await firstLand(map, view).catch(() => {});
  // The country the person is in is lit. Without its outline the globe simply turns unlit.
  homeOutline(zone).then((outline) => outline && !ended && lightHome(map, outline)).catch(() => {});
  // The coasts are what makes it a globe. The app's own come at once; the rest of the map fills in under them.
  await new Promise((done) => {
    let patience;
    const finish = () => {
      clearTimeout(patience);
      map.off('sourcedata', check);
      done();
    };
    const check = () => {
      if (!map.getSource('first-land') || !map.isSourceLoaded('first-land')) return;
      // The photograph is waited for too, in its coarse form, so that it does not arrive in patches.
      if (view.satellite && !map.isSourceLoaded('satellite-first')) return;
      finish();
    };
    map.on('sourcedata', check);
    patience = setTimeout(finish, PATIENCE_MS);
  });
  container.classList.remove('waiting');
  cover.classList.add('playing');
  container.addEventListener('pointerdown', handOver, true);
  container.addEventListener('wheel', handOver, { passive: true, capture: true });
  rise(0);
  if (still) {
    stand();
    map.on('resize', stand);
    reading = setTimeout(() => handOver(), (LEAVE + 1.5) * 1000);
  } else frame = requestAnimationFrame(step);
  return gone;
}

/**
 * Keeps the whole world from being zoomed out past the resting globe, and brings the globe to rest there.
 * `areaChanged` is to be called when the choice between one country and the world changes.
 */
export function watchGlobe({ map, container, view }) {
  const restRadius = (far) => radiusFor(Math.min(container.clientWidth, container.clientHeight * 0.6) * REST, far);
  // Read once, like the closest zoom below: asked from inside the limit, the map applies the limit again, without end.
  const lens = Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
  const far = () => container.clientHeight / 2 / lens;
  // The globe looks larger towards the poles at the same zoom, so the limit goes by the latitude.
  // A globe taken early is still smaller than at rest; the limit then starts from its size.
  let floor = Infinity;
  const closest = map.getMaxZoom();
  const areaChanged = () => map.setTransformConstrain(view.onlyCountry ? null : (center, zoom) => {
    const lat = Math.max(-80, Math.min(80, center.lat));
    return { center: new center.constructor(center.lng, lat), zoom: Math.min(closest, Math.max(zoom, zoomFor(Math.min(floor, restRadius(far())), lat))) };
  });

  function upright(held) {
    const how = held ? 'disable' : 'enable';
    map.touchPitch[how]();
    map.dragRotate[how]();
    map.touchZoomRotate[`${how}Rotation`]();
    map.keyboard[`${how}Rotation`]();
  }

  let resting = false;
  function rest(overlay = makeCover(map, container, view, ''), onLeave, touch) {
    resting = true;
    const { cover, draw, turn, glide, leave: fade, still } = overlay;
    cover.classList.add('playing', 'resting');
    floor = globeRadius(map.getZoom(), map.getCenter().lat);
    areaChanged();
    const fingers = new Set(touch?.type === 'pointerdown' ? [touch.pointerId] : []);
    // One tap goes in, so a phone can be used with one hand: a finger that went down and up in place.
    let tap = touch?.type === 'pointerdown' ? { x: touch.clientX, y: touch.clientY, at: performance.now() } : null;
    let touched = touch ? performance.now() : -Infinity;
    if (touch) glide();
    let started = null;
    let last = null;
    let frame = 0;
    const down = (e) => {
      tap = fingers.size ? null : { x: e.clientX, y: e.clientY, at: performance.now() };
      glide();
      fingers.add(e.pointerId);
      touched = performance.now();
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      touched = performance.now();
      if (e.type !== 'pointerup' || !tap || fingers.size || !isTap(tap, e, touched)) return;
      tap = null;
      // Beside the globe there is nothing to go to.
      const { width, height } = container.getBoundingClientRect();
      const { lat } = map.getCenter();
      const seen = seenRadius(globeRadius(map.getZoom(), lat), far());
      if (Math.hypot(e.clientX - width / 2, e.clientY - height / 2) > seen) return;
      // After the map's own handling of the tap, so that it does not also choose a spot.
      setTimeout(() => {
        returnWhenLeft();
        const around = map.unproject([e.clientX, e.clientY]);
        hand = performance.now();
        map.flyTo({ center: around, zoom: TAP_ZOOM, duration: still ? 0 : 1400 }, { originalEvent: e });
      });
    };
    const wheel = () => {
      glide();
      touched = performance.now();
    };
    container.addEventListener('pointerdown', down, true);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    container.addEventListener('wheel', wheel, { passive: true, capture: true });
    map.doubleClickZoom.disable();
    // The ring, light and winds are drawn for a globe seen straight on, north up. Tilted or turned, the globe
    // slid out from under them.
    upright(true);
    // Only a tilted or turned map is set straight: anything else would cut the zoom the person is making.
    if (map.getPitch() || map.getBearing()) map.easeTo({ pitch: 0, bearing: 0, duration: still ? 0 : 500 });

    // A screen turned or resized gets the globe at its new resting size, and is not taken for a zoom.
    // Taken only when the map has resized, which is a moment after the screen has: in between, the globe would
    // look too large for a shrunk screen and pass for zoomed into.
    let full = restRadius(far());
    const refit = () => {
      full = floor = restRadius(far());
      map.jumpTo({ zoom: zoomFor(full, map.getCenter().lat) });
    };
    map.on('resize', refit);

    function leave() {
      resting = false;
      cancelAnimationFrame(frame);
      map.off('resize', refit);
      if (still) map.off('render', step);
      container.removeEventListener('pointerdown', down, true);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      container.removeEventListener('wheel', wheel, true);
      map.doubleClickZoom.enable();
      upright(false);
      cover.classList.add('done');
      fade();
      // The interface comes back part by part.
      document.body.classList.add('returning');
      document.body.classList.remove('opening', 'globe');
      setTimeout(() => {
        document.body.classList.remove('returning');
        if (!resting) container.classList.remove('space');
      }, 900);
      onLeave?.();
    }

    function step(time) {
      if (!resting) return;
      const now = still ? performance.now() : time;
      started ??= now;
      const t = still ? 9 : (now - started) / 1000;
      const dt = Math.min(0.05, (now - (last ?? now)) / 1000);
      last = now;
      const { lat } = map.getCenter();
      const radius = globeRadius(map.getZoom(), lat);
      if (radius > full * 1.04) return leave();
      floor = Math.max(floor, Math.min(full, radius));
      // It turns on its own again a little after the last touch.
      if (!still && !fingers.size && now - touched > 700 && !map.isMoving()) turn(dt, 9, (at) => zoomFor(full, at));
      draw(t, dt, ease(t / 0.5));
      if (!still) frame = requestAnimationFrame(step);
    }
    // With less motion nothing moves by itself, so it is drawn only when the map is.
    if (still) map.on('render', step);
    frame = requestAnimationFrame(step);
  }

  // Gone in with a tap and then nothing touched: the globe comes back and turns again.
  function returnWhenLeft() {
    const signs = ['pointerdown', 'wheel', 'keydown'];
    const stay = () => {
      clearTimeout(waiting);
      for (const sign of signs) window.removeEventListener(sign, stay, true);
    };
    const waiting = setTimeout(() => {
      stay();
      if (view.onlyCountry || resting) return;
      map.once('moveend', () => !resting && rest());
      const { lng, lat } = map.getCenter();
      map.flyTo({ center: [lng, LAT], zoom: zoomFor(restRadius(far()), LAT), pitch: 0, bearing: 0, duration: calm() ? 0 : 1800 });
    }, IDLE_MS);
    for (const sign of signs) window.addEventListener(sign, stay, true);
  }

  // Only the person's own zooming puts the globe to rest, not a flight the app makes.
  let hand = -Infinity;
  for (const type of ['wheel', 'pointerdown', 'pointerup']) container.addEventListener(type, () => (hand = performance.now()), { passive: true });
  map.on('zoom', () => {
    if (resting || view.onlyCountry || performance.now() - hand > 1500 || document.body.classList.contains('opening')) return;
    if (globeRadius(map.getZoom(), map.getCenter().lat) <= restRadius(far()) * 1.03) rest();
  });
  return { areaChanged, rest };
}
