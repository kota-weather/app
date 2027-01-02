import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 runs its tile work in a separate file that the bundler must be told to include.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { standOnGround } from './pins.js';
import { keepFitted } from './fit.js';
import { smoothCompass } from './compass.js';
import { buildStyle, contourTiles, PALETTE, RELIEF } from './mapStyle.js';
import { prefs, t } from './i18n.js';
import { BOUNDS } from './bounds.js';
import { usableElevation } from './forecast.js';
import { border, inCountry } from './country.js';
import { viewVisibility } from './views.js';
import { calm, isSlow } from './motion.js';
import { NAME_IS_LATIN } from './labels.js';
import { aim } from './aim.js';
import { calmFarDrags } from './drag.js';
import { latinExpression } from './latin.js';
import { frame, freeArea, homePitch, tooClose, straightenFarOut, MOUNTAIN_ZOOM } from './camera.js';

maplibregl.setWorkerUrl(workerUrl);

// A small ringed dot. As an icon it comes and goes together with its name.
function townDot() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 24, height: 24 });
  const c = canvas.getContext('2d');
  c.arc(12, 12, 8.5, 0, 7);
  c.fillStyle = '#fff';
  c.strokeStyle = PALETTE.ink;
  c.lineWidth = 4.5;
  c.fill();
  c.stroke();
  return c.getImageData(0, 0, 24, 24);
}

const AROUND = [[BOUNDS.west - 1.5, BOUNDS.south - 4], [BOUNDS.east + 1.5, BOUNDS.north + 4]];
// Below this zoom the terrain tiles are too coarse to read a spot's height from.
const SHARP_ZOOM = 11;

const ofClass = (...names) => ['in', ['get', 'class'], ['literal', names]];
const NAMES = { peaks: ['has', 'name'], 'places-small': ofClass('village', 'suburb', 'hamlet'), 'places-large': ofClass('city', 'town') };

// Where the world view opens: as far out as the map goes, with Europe in the middle.
const WORLD = { center: [18, 30], zoom: 1.5, pitch: 0, bearing: 0 };

// `left` is how the app was left: { camera, tilt }.
export function createMap(container, { view, left, onPick, onOutside, onSky }) {
  // The tilt the person chose, if any.
  let { tilt } = left;
  // The whole country, as large as this screen allows.
  function home(tilted = true) {
    const screen = { width: container.clientWidth, height: container.clientHeight };
    return { ...frame(border.geometry.coordinates[0], screen, freeArea(screen), tilted ? tilt ?? homePitch(screen) : 0), bearing: 0 };
  }
  const map = new maplibregl.Map({
    container,
    // The whole world is a globe from far out, which flattens into the usual map on the way in.
    style: view.onlyCountry ? buildStyle() : { ...buildStyle(), projection: { type: 'globe' } },
    // Start flat with north up; the opening goes on to how it was left.
    ...(view.onlyCountry ? home(false) : WORLD),
    maxPitch: 80,
    minZoom: view.onlyCountry ? 5.6 : 0,
    maxZoom: 16,
    maxBounds: view.onlyCountry ? AROUND : undefined,
    attributionControl: false,
    cooperativeGestures: false,
    // A second tap chooses a spot again instead of zooming.
    doubleClickZoom: false,
    transformCameraUpdate: straightenFarOut,
  });
  calmFarDrags(map);
  keepFitted(map, container);
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  // The OpenStreetMap rules want its credit seen at the start. It may go after five seconds, or as soon as
  // the map is used. One short line does that; the full list is folded behind the button from the beginning.
  const link = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const credit = Object.assign(document.createElement('p'), { id: 'credit' });
  credit.innerHTML = ['© ' + link('https://www.openstreetmap.org/copyright', 'OpenStreetMap'), link('https://www.openmaptiles.org/', 'OpenMapTiles'), link('https://open-meteo.com', 'Open-Meteo'), ...(view.satellite ? [link('https://cloudless.eox.at', 'EOxCloudless')] : [])].join(' · ');
  container.classList.add('early');
  container.querySelector('.maplibregl-ctrl-bottom-left').append(credit);
  const foldCredits = () => {
    if (container.classList.contains('early')) {
      container.classList.remove('early');
      credit.remove();
    }
    const credits = container.querySelector('.maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
  };
  const compass = new maplibregl.NavigationControl({ visualizePitch: true, showZoom: false });
  map.addControl(compass, 'top-right');
  smoothCompass(map, compass);

  container.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#credit')) return;
    // Opened by the person, it stays open while they use its links.
    if (container.classList.contains('early') || !e.target.closest('.maplibregl-ctrl-attrib')) foldCredits();
  });

  // Drawn height of the mountains, raised once. Setting the terrain anew would throw away everything drawn
  // on it, so only the height of the one that is there changes.
  let relief = 0.01;
  let seatPins = () => {};
  function stretch() {
    if (!map.terrain) return;
    map.terrain.exaggeration = relief;
    map.terrain.resetElevationCache();
    map.triggerRepaint();
    seatPins();
  }
  map.on('terrain', stretch);
  let reliefFrame = 0;
  function raise(target, ms) {
    cancelAnimationFrame(reliefFrame);
    const from = relief;
    const start = performance.now();
    const step = (now) => {
      const k = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1;
      relief = from + (target - from) * (1 - (1 - k) ** 3);
      stretch();
      if (k < 1) reliefFrame = requestAnimationFrame(step);
    };
    step(start);
  }

  const pinEl = document.createElement('div');
  pinEl.className = 'pin';
  // A raindrop upside down: its tip stands on the exact spot.
  pinEl.innerHTML = '<i></i><svg viewBox="0 0 32 42" aria-hidden="true"><path d="M16 41C16 41 1.5 25.5 1.5 15.5a14.5 14.5 0 0 1 29 0C30.5 25.5 16 41 16 41Z"/><circle cx="16" cy="15.5" r="5.5"/></svg>';
  const pin = new maplibregl.Marker({ element: pinEl, anchor: 'bottom' });
  function dropPin(lngLat) {
    pin.setLngLat(lngLat).addTo(map);
    pinEl.classList.remove('drop');
    void pinEl.offsetWidth; // Restarts the drop.
    pinEl.classList.add('drop');
  }

  // Where the person is: a dot of its own, there whether or not a spot is chosen. A tap opens its forecast.
  const meEl = document.createElement('button');
  meEl.type = 'button';
  meEl.className = 'me';
  const me = new maplibregl.Marker({ element: meEl });
  function showMe(lat, lon, label, onOpen) {
    meEl.setAttribute('aria-label', label);
    meEl.onclick = (e) => {
      e.stopPropagation();
      onOpen();
    };
    me.setLngLat([lon, lat]).addTo(map);
  }

  // Small pins for the saved spots. A tap on one opens it.
  let marks = [];
  seatPins = standOnGround(map, 'dem-terrain', () => [pin, me, ...marks]);
  let marked = '';
  function showSaved(list, onOpen) {
    const sign = JSON.stringify(list);
    if (sign === marked) return;
    marked = sign;
    for (const mark of marks) mark.remove();
    marks = list.map(({ lat, lon, title }, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'savedpin';
      el.setAttribute('aria-label', title);
      el.title = title;
      el.innerHTML = '<svg viewBox="0 0 32 42" aria-hidden="true"><path d="M16 41C16 41 1.5 25.5 1.5 15.5a14.5 14.5 0 0 1 29 0C30.5 25.5 16 41 16 41Z"/><circle cx="16" cy="15.5" r="5.5"/></svg>';
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpen(i);
      });
      return new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([lon, lat]).addTo(map);
    });
  }

  // The camera from before the saved spots were all brought into view, to go back to.
  let held = null;
  function fitSaved(list, cover) {
    if (!list.length) return;
    held ??= { center: map.getCenter().wrap().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), atHome };
    atHome = false;
    const bounds = list.reduce((all, s) => all.extend([s.lon, s.lat]), new maplibregl.LngLatBounds());
    // Flat and from above, so no spot hides behind a mountain.
    map.fitBounds(bounds, { padding: { top: 90, right: 80, left: cover.left + 40, bottom: cover.bottom + 40 }, maxZoom: SHARP_ZOOM, pitch: 0, bearing: 0, duration: 1200 });
  }
  function unfitSaved() {
    if (!held) return;
    const { atHome: wasHome, ...there } = held;
    held = null;
    if (wasHome) goHome();
    else map.flyTo({ ...there, duration: 1200 });
  }
  // A spot chosen from there keeps the map where it is; closing it goes back to where it all started.
  function keepView() {
    before ??= held;
    held = null;
  }

  // While the whole country is framed, it stays framed when the screen turns or changes size.
  let atHome = view.onlyCountry && !left.camera;
  let turned = 0;
  map.on('resize', () => {
    clearTimeout(turned);
    turned = setTimeout(() => atHome && view.onlyCountry && map.jumpTo(home()), 200);
  });
  function goHome(duration = 1200) {
    atHome = true;
    map.easeTo({ ...home(), duration });
  }
  // The camera to remember: null while the whole country is framed.
  function camera() {
    const kept = before ?? held;
    if (kept) return kept.atHome ? null : kept;
    if (atHome) return null;
    const { lng, lat } = map.getCenter().wrap();
    return { center: [lng, lat], zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
  }

  // Only after the person's own zooming. The end of a wheel zoom does not say whose it was, its start does.
  let byHand = false;
  map.on('movestart', (e) => e.originalEvent && (byHand = true));
  map.on('moveend', (e) => {
    if (e.turning || !byHand || map.isMoving()) return;
    byHand = false;
    if (!map.terrain) return;
    const drawn = map.queryTerrainElevation(map.getCenter());
    if (drawn !== null && tooClose({ zoom: map.getZoom(), pitch: map.getPitch(), height: drawn / relief })) map.easeTo({ zoom: MOUNTAIN_ZOOM, duration: 500 });
  });

  // Where the camera was before it flew to a spot, so closing the spot can go back.
  let before = null;
  map.on('movestart', (e) => {
    if (!e.originalEvent) return;
    before = held = null;
    atHome = false;
  });
  // Bring a spot to the middle of the part of the map the panel leaves free.
  function flyTo(lat, lon, zoom, cover) {
    keepView();
    before ??= { center: map.getCenter().wrap().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing(), atHome };
    atHome = false;
    map.flyTo({ center: [lon, lat], zoom, offset: [cover.left / 2, -cover.bottom / 2], duration: 1500, curve: 1.3 });
  }

  // The ground under a point of the screen, or null for the sky. The map answers for the sky with a place
  // behind the eye, so whatever lies behind the lower edge of the screen is not what was tapped.
  function groundAt(x, y) {
    const { clientWidth, clientHeight } = container;
    const spot = map.unproject([x, y]);
    if (y > clientHeight / 2) return spot;
    const near = map.unproject([clientWidth / 2, clientHeight]);
    const turn = (map.getBearing() * Math.PI) / 180;
    const ahead = (spot.lng - near.lng) * Math.cos((near.lat * Math.PI) / 180) * Math.sin(turn) + (spot.lat - near.lat) * Math.cos(turn);
    return ahead > 0 ? spot : null;
  }

  map.on('click', (e) => {
    // On the opening globe a tap chooses nothing.
    if (document.body.classList.contains('globe')) return;
    const ground = aim(groundAt, e.point);
    if (!ground) return onSky?.();
    // Beside the globe the map still answers, with a place on its edge that shows somewhere else.
    // So it does for the sky of a tilted globe. The tap itself is checked, not the edge it was moved to, and the map
    // stays round until about zoom 12. Close in, the relief makes the way back less exact.
    if (!view.onlyCountry && map.getZoom() < 12 && map.project(map.unproject(e.point)).dist(e.point) > (map.getZoom() < 9 ? 6 : 24)) return onSky?.();
    const { lat, lng } = ground.wrap();
    if (Math.abs(lat) > 85 || (view.onlyCountry && !inCountry(lat, lng))) return onOutside?.();
    const drawn = map.getZoom() >= SHARP_ZOOM ? map.queryTerrainElevation(ground) : null;
    const elevation = usableElevation(drawn === null ? null : drawn / relief);
    dropPin([lng, lat]);
    onPick({ lat, lon: lng, elevation });
  });

  function applyView() {
    for (const [id, visibility] of Object.entries(viewVisibility(view))) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visibility);
    filterNames();
  }
  let readable = [];
  function filterNames() {
    for (const [id, own] of Object.entries(NAMES)) map.setFilter(id, ['all', own, ...readable]);
  }
  map.once('style.load', applyView);
  map.once('style.load', () => map.addImage('town', townDot(), { pixelRatio: 3 }));

  // Names and heights on the map in the chosen language and unit.
  let contourUnit = prefs.height;
  function applyTexts() {
    if (!map.getLayer('peaks')) return;
    const { lang, height } = prefs;
    // At home the local name is Cyrillic already; abroad it could be in any script.
    const local = view.onlyCountry ? ['name', 'name:latin'] : ['name:latin', 'name'];
    const keys = lang === 'mk' ? ['name:mk', ...local] : ['name:en', 'name:latin', 'name'];
    const name = ['coalesce', ...keys.map((key) => ['get', key])];
    // Abroad, names known only in other letters are left to labels.js, which spells them in Latin ones where it can.
    readable = lang === 'en' && !view.onlyCountry ? [NAME_IS_LATIN] : [];
    filterNames();
    const high = (key) => ['concat', ['to-string', ['get', key]], ` ${t(height)}`];
    map.setLayoutProperty('places-small', 'text-field', name);
    map.setLayoutProperty('places-large', 'text-field', name);
    // Streets abroad and at home are often named only in Cyrillic.
    map.setLayoutProperty('road-names', 'text-field', lang === 'en' ? latinExpression(name) : name);
    map.setLayoutProperty('towns', 'text-field', ['get', lang]);
    // Some peaks have a name but no height.
    const peak = height === 'ft' ? 'ele_ft' : 'ele';
    map.setLayoutProperty('peaks', 'text-field', ['case', ['has', peak], ['concat', name, '\n', high(peak)], name]);
    map.setLayoutProperty('contour-labels', 'text-field', high('ele'));
    if (contourUnit !== height) map.getSource('contours').setTiles(contourTiles(height));
    contourUnit = height;
  }
  map.once('style.load', applyTexts);

  // A phone that cannot keep up while the land rises gets a slightly less sharp map, and with it smooth movement.
  function easeOff(ms) {
    const times = [];
    const count = (now) => {
      times.push(now);
      if (now - times[0] < ms) return requestAnimationFrame(count);
      if (isSlow(times)) {
        // Never under two points of the picture for one of the screen's, or the whole map turns blurry.
        const ratio = map.getPixelRatio();
        map.setPixelRatio(Math.max(Math.min(2, ratio), ratio * 0.8));
      }
    };
    requestAnimationFrame(count);
  }

  return {
    map,
    applyTexts,
    clearPin() {
      pin.remove();
      if (before?.atHome) goHome();
      else if (before) map.flyTo({ ...before, duration: 1200 });
      before = null;
    },
    dropPin,
    removePin: () => pin.remove(),
    showMe,
    hideMe: () => me.remove(),
    showSaved,
    fitSaved,
    unfitSaved,
    keepView,
    hidePin: (hide) => pinEl.classList.toggle('away', hide),
    // Whether the screen shows the country as a whole rather than one part of it.
    overview: () => view.onlyCountry && map.getZoom() < home().zoom + 0.6,
    // A tapped spot keeps the zoom unless the map is still far out.
    follow: (lat, lon, cover) => flyTo(lat, lon, map.getZoom() < 8.5 ? 9.6 : map.getZoom(), cover),
    show: (lat, lon, cover) => flyTo(lat, lon, SHARP_ZOOM, cover),
    set(key, value) {
      // Choosing the area already shown changes nothing, the way back included.
      if (key === 'onlyCountry' && view.onlyCountry === value) return;
      view[key] = value;
      applyView();
      if (key !== 'onlyCountry') return;
      // The camera to go back to belonged to the other area.
      before = held = null;
      map.setMaxBounds(value ? AROUND : null);
      map.setMinZoom(value ? 5.6 : 0);
      map.setProjection({ type: value ? 'mercator' : 'globe' });
      if (!value) atHome = false;
      else if (map.getZoom() < 6.5 || !inCountry(map.getCenter().lat, map.getCenter().lng)) goHome();
    },
    setPitch(pitch) {
      tilt = pitch;
      if (atHome) goHome(600);
      else map.easeTo({ pitch, duration: 600 });
    },
    camera,
    getTilt: () => tilt,
    // The land rises out of the flat drawing, while the camera goes to where it was left.
    rise(ms) {
      setTimeout(foldCredits, 5000);
      raise(RELIEF, ms);
      if (ms) easeOff(ms);
      // Someone who already moves the map keeps it.
      // The whole world stays as it opened.
      if (!view.onlyCountry || map.isMoving() || before) return;
      if (atHome) goHome(ms);
      // A place left in the world view can lie outside the country; then the whole country is shown.
      else if (left.camera && inCountry(left.camera.center[1], left.camera.center[0])) map.easeTo({ ...left.camera, duration: ms });
      else goHome(ms);
    },
  };
}
