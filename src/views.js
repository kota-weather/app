// Layers that draw the "whiteboard" map and would cover or clutter the satellite image.
const DRAWN = ['heights', 'hillshade', 'ice', 'ice-cap', 'built', 'buildings', 'water', 'waterway', 'streets', 'roads', 'road-names', 'contour-minor', 'contour-major', 'contour-labels'];

// How the map opens: as chosen before, otherwise the whole world.
export function startView(stored) {
  const view = { satellite: false, onlyCountry: false, pins: false };
  for (const key of Object.keys(view)) if (typeof stored?.[key] === 'boolean') view[key] = stored[key];
  return view;
}

// Decided once and kept, so that a later change of the usual choice does not swap the area under someone.
export function keptView(storage) {
  let stored = null;
  try {
    stored = JSON.parse(storage.getItem('view'));
  } catch {
    // The defaults are fine.
  }
  const view = startView(stored);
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
    'satellite-first': show(satellite),
    satellite: show(satellite),
    closeup: show(satellite),
    ...Object.fromEntries(DRAWN.map((id) => [id, show(!satellite)])),
    'outside-mask': show(onlyCountry),
    'country-outline': show(onlyCountry),
  };
}
