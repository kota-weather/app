// North Macedonia bounding box. It also covers slivers of neighbouring countries,
// which is fine: the point is to keep the map and forecasts focused on this region.
export const BOUNDS = { west: 20.45, south: 40.85, east: 23.05, north: 42.4 };

export function inBounds(lat, lon) {
  return (
    lat >= BOUNDS.south && lat <= BOUNDS.north && lon >= BOUNDS.west && lon <= BOUNDS.east
  );
}
