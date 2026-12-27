// How the app was left on this device: the camera, the tilt, the layer and the last spot.
const LAYERS = ['rain', 'chance', 'temp'];
const within = (v, min, max) => typeof v === 'number' && v >= min && v <= max;

// The height written on the map for a peak, or null.
export const mapHeight = (v) => (within(v, -500, 9000) ? v : null);

export function cleanState(raw) {
  const state = { camera: null, tilt: null, layer: null, spot: null, open: false };
  const c = raw?.camera;
  if (Array.isArray(c?.center) && within(c.center[0], -180, 180) && within(c.center[1], -85, 85) && within(c.zoom, 0, 16) && within(c.pitch, 0, 80) && within(c.bearing, -180, 180)) {
    state.camera = { center: [c.center[0], c.center[1]], zoom: c.zoom, pitch: c.pitch, bearing: c.bearing };
  }
  if (within(raw?.tilt, 0, 80)) state.tilt = raw.tilt;
  if (LAYERS.includes(raw?.layer)) state.layer = raw.layer;
  const s = raw?.spot;
  if (within(s?.lat, -85, 85) && within(s?.lon, -180, 180)) {
    state.spot = { lat: s.lat, lon: s.lon, elevation: within(s.elevation, -500, 9000) ? s.elevation : null };
    if (typeof s.name === 'string') state.spot.name = s.name;
    if (s.mine === true) state.spot.mine = true;
    if (s.measured === true) state.spot.measured = true;
    if (s.picked === true) state.spot.picked = true;
    if (mapHeight(s.height) !== null) state.spot.height = s.height;
    if (s.own === true) state.spot.own = true;
    state.open = raw.open === true;
  }
  return state;
}

export function createMemory(storage) {
  let state = cleanState(null);
  try {
    state = cleanState(JSON.parse(storage.getItem('left')));
  } catch {
    // Nothing usable stored: a first visit.
  }
  return {
    state,
    keep(changes) {
      Object.assign(state, changes);
      try {
        storage.setItem('left', JSON.stringify(state));
      } catch {
        // Not remembered.
      }
    },
  };
}
