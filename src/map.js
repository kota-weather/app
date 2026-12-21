import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 runs its tile work in a separate file that the bundler must be told to include.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { buildStyle } from './mapStyle.js';
import { BOUNDS, inBounds } from './bounds.js';
import { usableElevation } from './forecast.js';
import { inCountry } from './country.js';
import { viewVisibility } from './views.js';

maplibregl.setWorkerUrl(workerUrl);

export const PITCHES = [0, 45, 60, 75];
const DEFAULT_PITCH = 60;

export function createMap(container, { view, onPick, onOutside }) {
  const map = new maplibregl.Map({
    container,
    style: buildStyle(),
    // Start with the whole country on screen, whatever its size.
    bounds: [
      [20.45, 40.85],
      [23.04, 42.38],
    ],
    fitBoundsOptions: { padding: 12 },
    pitch: DEFAULT_PITCH,
    maxPitch: 80,
    minZoom: 5.8,
    maxZoom: 14,
    maxBounds: [
      [BOUNDS.west - 1.5, BOUNDS.south - 4],
      [BOUNDS.east + 1.5, BOUNDS.north + 4],
    ],
    attributionControl: { compact: true },
    cooperativeGestures: false,
  });

  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showZoom: false }), 'top-right');

  const pinEl = document.createElement('div');
  pinEl.className = 'pin';
  const pin = new maplibregl.Marker({ element: pinEl, anchor: 'center' });

  map.on('click', (e) => {
    const { lat, lng } = e.lngLat;
    if (!(view.onlyCountry ? inCountry(lat, lng) : inBounds(lat, lng))) {
      onOutside?.();
      return;
    }
    const elevation = usableElevation(map.queryTerrainElevation(e.lngLat));
    pin.setLngLat(e.lngLat).addTo(map);
    onPick({ lat, lon: lng, elevation });
  });

  function applyView() {
    for (const [id, visibility] of Object.entries(viewVisibility(view))) {
      map.setLayoutProperty(id, 'visibility', visibility);
    }
  }
  map.once('style.load', applyView);

  // Names on the map in the chosen language.
  let language = null;
  function setLanguage(lang, unit) {
    language = [lang, unit];
    if (!map.getLayer('peaks')) return;
    const keys = lang === 'mk' ? ['name:mk', 'name', 'name:latin'] : ['name:latin', 'name'];
    const name = ['coalesce', ...keys.map((key) => ['get', key])];
    const metres = ['concat', ['to-string', ['get', 'ele']], ` ${unit}`];
    map.setLayoutProperty('places-small', 'text-field', name);
    map.setLayoutProperty('places-large', 'text-field', name);
    map.setLayoutProperty('peaks', 'text-field', ['concat', name, '\n', metres]);
    map.setLayoutProperty('contour-labels', 'text-field', metres);
  }
  map.once('style.load', () => language && setLanguage(...language));

  return {
    map,
    setLanguage,
    clearPin: () => pin.remove(),
    // Jump to a place chosen by search, saved list or location, keeping the pin above the panel.
    show(lat, lon) {
      pin.setLngLat([lon, lat]).addTo(map);
      map.flyTo({ center: [lon, lat], zoom: 11, offset: [0, -map.getContainer().clientHeight * 0.18], duration: 1200 });
    },
    toggle(key) {
      view[key] = !view[key];
      applyView();
      return view[key];
    },
    setPitch(pitch) {
      map.easeTo({ pitch, duration: 500 });
    },
    nextPitch() {
      const current = map.getPitch();
      const next = PITCHES.find((p) => p > current + 2) ?? PITCHES[0];
      map.easeTo({ pitch: next, duration: 500 });
      return next;
    },
  };
}
