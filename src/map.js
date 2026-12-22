import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 runs its tile work in a separate file that the bundler must be told to include.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { buildStyle, contourTiles, RELIEF } from './mapStyle.js';
import { prefs, t } from './i18n.js';
import { BOUNDS } from './bounds.js';
import { usableElevation } from './forecast.js';
import { border, inCountry } from './country.js';
import { viewVisibility } from './views.js';
import { calm } from './motion.js';
import { frame, freeArea, homePitch } from './camera.js';

maplibregl.setWorkerUrl(workerUrl);

const AROUND = [[BOUNDS.west - 1.5, BOUNDS.south - 4], [BOUNDS.east + 1.5, BOUNDS.north + 4]];
// Below this zoom the terrain tiles are too coarse to read a spot's height from.
const SHARP_ZOOM = 11;

const ofClass = (...names) => ['in', ['get', 'class'], ['literal', names]];
const NAMES = { peaks: ['has', 'name'], 'places-small': ofClass('village', 'suburb', 'hamlet'), 'places-large': ofClass('city', 'town') };

export function createMap(container, { view, onPick, onOutside }) {
  // The whole country, as large as this screen allows.
  function home(tilted = true) {
    const screen = { width: container.clientWidth, height: container.clientHeight };
    return { ...frame(border.geometry.coordinates[0], screen, freeArea(screen), tilted ? homePitch(screen) : 0), bearing: 0 };
  }
  const map = new maplibregl.Map({
    container,
    style: buildStyle(),
    // Start flat; the opening tilts it up.
    ...home(false),
    maxPitch: 80,
    minZoom: view.onlyCountry ? 5.6 : 1.5,
    maxZoom: 14,
    maxBounds: view.onlyCountry ? AROUND : undefined,
    attributionControl: false,
    cooperativeGestures: false,
  });
  map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
  // The credits start folded; the button opens them.
  const foldCredits = () => {
    const credits = container.querySelector('.maplibregl-ctrl-attrib');
    credits?.classList.remove('maplibregl-compact-show');
    credits?.removeAttribute('open');
  };
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: false }), 'top-right');

  // Drawn height of the mountains, changed smoothly.
  let relief = 0.01;
  let reliefFrame = 0;
  function raise(target, ms) {
    cancelAnimationFrame(reliefFrame);
    const from = relief;
    const start = performance.now();
    const step = (now) => {
      const k = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1;
      relief = from + (target - from) * (1 - (1 - k) ** 3);
      map.setTerrain({ source: 'dem-terrain', exaggeration: relief });
      if (k < 1) reliefFrame = requestAnimationFrame(step);
    };
    step(start);
  }

  const pinEl = document.createElement('div');
  pinEl.className = 'pin';
  pinEl.innerHTML = '<i></i><b></b>';
  const pin = new maplibregl.Marker({ element: pinEl, anchor: 'center' });
  function dropPin(lngLat) {
    pin.setLngLat(lngLat).addTo(map);
    pinEl.classList.remove('drop');
    void pinEl.offsetWidth; // Restarts the drop.
    pinEl.classList.add('drop');
  }

  // While the whole country is framed, it stays framed when the screen turns or changes size.
  let atHome = view.onlyCountry;
  let turned = 0;
  map.on('resize', () => {
    clearTimeout(turned);
    turned = setTimeout(() => atHome && view.onlyCountry && map.jumpTo(home()), 200);
  });
  function goHome(duration = 1200) {
    atHome = true;
    map.easeTo({ ...home(), duration });
  }

  // Where the camera was before it flew to a spot, so closing the spot can go back.
  let before = null;
  map.on('movestart', (e) => {
    if (!e.originalEvent) return;
    before = null;
    atHome = false;
  });
  // Bring a spot to the middle of the part of the map the panel leaves free.
  function flyTo(lat, lon, zoom, cover) {
    before ??= { atHome, center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() };
    atHome = false;
    map.flyTo({ center: [lon, lat], zoom, offset: [cover.left / 2, -cover.bottom / 2], duration: 1500, curve: 1.3 });
  }

  map.on('click', (e) => {
    const { lat, lng } = e.lngLat.wrap();
    if (Math.abs(lat) > 85 || (view.onlyCountry && !inCountry(lat, lng))) return onOutside?.();
    const drawn = map.getZoom() >= SHARP_ZOOM ? map.queryTerrainElevation(e.lngLat) : null;
    const elevation = usableElevation(drawn === null ? null : drawn / relief);
    dropPin([lng, lat]);
    onPick({ lat, lon: lng, elevation });
  });

  function applyView() {
    for (const [id, visibility] of Object.entries(viewVisibility(view))) map.setLayoutProperty(id, 'visibility', visibility);
    // Names from abroad would stick out over the border half cut off.
    for (const [id, own] of Object.entries(NAMES)) map.setFilter(id, view.onlyCountry ? ['all', own, ['within', border]] : own);
  }
  map.once('style.load', applyView);

  // Names and heights on the map in the chosen language and unit.
  let contourUnit = prefs.height;
  function applyTexts() {
    if (!map.getLayer('peaks')) return;
    const { lang, height } = prefs;
    // At home the local name is Cyrillic already; abroad it could be in any script.
    const local = view.onlyCountry ? ['name', 'name:latin'] : ['name:latin', 'name'];
    const keys = lang === 'mk' ? ['name:mk', ...local] : ['name:latin', 'name'];
    const name = ['coalesce', ...keys.map((key) => ['get', key])];
    const high = (key) => ['concat', ['to-string', ['get', key]], ` ${t(height)}`];
    map.setLayoutProperty('places-small', 'text-field', name);
    map.setLayoutProperty('places-large', 'text-field', name);
    map.setLayoutProperty('towns', 'text-field', ['get', lang]);
    map.setLayoutProperty('peaks', 'text-field', ['concat', name, '\n', high(height === 'ft' ? 'ele_ft' : 'ele')]);
    map.setLayoutProperty('contour-labels', 'text-field', high('ele'));
    if (contourUnit !== height) map.getSource('contours').setTiles(contourTiles(height));
    contourUnit = height;
  }
  map.once('style.load', applyTexts);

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
    // Whether the screen shows the country as a whole rather than one part of it.
    overview: () => view.onlyCountry && map.getZoom() < home().zoom + 0.6,
    // A tapped spot keeps the zoom unless the map is still far out.
    follow: (lat, lon, cover) => flyTo(lat, lon, map.getZoom() < 8.5 ? 9.6 : map.getZoom(), cover),
    show: (lat, lon, cover) => flyTo(lat, lon, SHARP_ZOOM, cover),
    set(key, value) {
      view[key] = value;
      applyView();
      if (key !== 'onlyCountry') return;
      map.setMaxBounds(value ? AROUND : null);
      map.setMinZoom(value ? 5.6 : 1.5);
      if (!value) atHome = false;
      else if (map.getZoom() < 6.5 || !inCountry(map.getCenter().lat, map.getCenter().lng)) goHome();
    },
    setPitch: (pitch) => map.easeTo({ pitch, duration: 600 }),
    // The land rises out of the flat drawing.
    rise() {
      setTimeout(foldCredits, 2500);
      raise(RELIEF, calm() ? 0 : 1800);
      goHome(1800);
    },
  };
}
