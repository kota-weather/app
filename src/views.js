// Layers that draw the "whiteboard" map and would cover or clutter the satellite image.
const DRAWN = ['heights', 'hillshade', 'built', 'buildings', 'water', 'waterway', 'streets', 'roads', 'road-names', 'contour-minor', 'contour-major', 'contour-labels'];

// How the map opens: as chosen before, otherwise Macedonia for a device on Macedonian time and the world for the rest.
export function startView(stored, zone) {
  const view = { satellite: false, onlyCountry: zone === 'Europe/Skopje', pins: false };
  for (const key of Object.keys(view)) if (typeof stored?.[key] === 'boolean') view[key] = stored[key];
  return view;
}

// Decided once and kept: a journey to another time zone must not swap the area under the last place and camera.
export function keptView(storage, zone) {
  let stored = null;
  try {
    stored = JSON.parse(storage.getItem('view'));
  } catch {
    // The defaults are fine.
  }
  const view = startView(stored, zone);
  try {
    storage.setItem('view', JSON.stringify(view));
  } catch {
    // Not remembered, still applied.
  }
  return view;
}

export function viewVisibility({ satellite, onlyCountry }) {
  const show = (on) => (on ? 'visible' : 'none');
  return {
    satellite: show(satellite),
    closeup: show(satellite),
    ...Object.fromEntries(DRAWN.map((id) => [id, show(!satellite)])),
    'outside-mask': show(onlyCountry),
    'country-outline': show(onlyCountry),
  };
}
