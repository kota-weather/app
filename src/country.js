import border from './border.json';

export { border };

const RING = border.geometry.coordinates[0];

// Ray casting: a point is inside if a line going east from it crosses the border an odd number of times.
export function inCountry(lat, lon) {
  let inside = false;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) {
    const [x1, y1] = RING[i];
    const [x2, y2] = RING[j];
    if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) inside = !inside;
  }
  return inside;
}

export function outsideMask() {
  const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, RING] } };
}
