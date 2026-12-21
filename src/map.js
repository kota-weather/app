import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre 6 runs its tile work in a separate file that the bundler must be told to include.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { buildStyle } from './mapStyle.js';
import { BOUNDS, inBounds } from './bounds.js';
import { usableElevation } from './forecast.js';

maplibregl.setWorkerUrl(workerUrl);

export const PITCHES = [0, 45, 60, 75];
const DEFAULT_PITCH = 60;

export function createMap(container, { onPick, onOutside }) {
  const map = new maplibregl.Map({
    container,
    style: buildStyle(),
    center: [21.75, 41.6],
    zoom: 7.4,
    pitch: DEFAULT_PITCH,
    maxPitch: 80,
    minZoom: 6.5,
    maxZoom: 14,
    maxBounds: [
      [BOUNDS.west - 0.6, BOUNDS.south - 0.5],
      [BOUNDS.east + 0.6, BOUNDS.north + 0.5],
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
    if (!inBounds(lat, lng)) {
      onOutside?.();
      return;
    }
    const elevation = usableElevation(map.queryTerrainElevation(e.lngLat));
    pin.setLngLat(e.lngLat).addTo(map);
    onPick({ lat, lon: lng, elevation });
  });

  return {
    map,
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
