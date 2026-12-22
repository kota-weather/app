// Ground height under a forecast grid, loaded once per grid.
import { mercY } from './field.js';
import { loadHeights } from './heights.js';

export const WIDTH = 440;
const loaded = new WeakMap();

// Pixels for a box at a given width, keeping its shape on the map.
export function heightFor({ west, east, north, south }, width) {
  return Math.max(2, Math.round((width * (mercY(south) - mercY(north)) * 360) / (east - west)));
}

export function groundUnder(field) {
  if (!loaded.has(field)) loaded.set(field, loadHeights(field, WIDTH, heightFor(field.box, WIDTH)));
  return loaded.get(field);
}

export function groundAt(ground, { box: b }, lat, lon) {
  const height = ground.length / WIDTH;
  const x = Math.round(((lon - b.west) / (b.east - b.west)) * (WIDTH - 1));
  const y = Math.round(((mercY(lat) - mercY(b.north)) / (mercY(b.south) - mercY(b.north))) * (height - 1));
  return ground[y * WIDTH + x] ?? 0;
}
