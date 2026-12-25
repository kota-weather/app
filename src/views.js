// Layers that draw the "whiteboard" map and would cover or clutter the satellite image.
const DRAWN = ['heights', 'hillshade', 'built', 'buildings', 'water', 'waterway', 'streets', 'roads', 'road-names', 'contour-minor', 'contour-major', 'contour-labels'];

export function viewVisibility({ satellite, onlyCountry }) {
  const show = (on) => (on ? 'visible' : 'none');
  return {
    satellite: show(satellite),
    ...Object.fromEntries(DRAWN.map((id) => [id, show(!satellite)])),
    'outside-mask': show(onlyCountry),
    'country-outline': show(onlyCountry),
  };
}
