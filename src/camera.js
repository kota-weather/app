// Works out the camera that shows an outline as large as the free part of the screen allows, tilted or not.
import { mercLat, mercY } from './field.js';

// The map library's lens: the camera stands 1.5 screen heights from the middle of the map.
const LENS = 1.5;
const TILE = 512;
const RAD = Math.PI / 180;

const toWorld = ([lon, lat]) => [(lon + 180) / 360, mercY(lat)];

// Where a point of the map lands on a screen of the given size, with north up.
export function place(point, { center, zoom, pitch }, { width, height }) {
  const size = TILE * 2 ** zoom;
  const [x, y] = toWorld(point);
  const [cx, cy] = toWorld(center);
  const [dx, dy] = [(x - cx) * size, (y - cy) * size];
  const distance = LENS * height;
  // Points to the south lean towards the camera and look larger.
  const k = distance / Math.max(1, distance - dy * Math.sin(pitch * RAD));
  return [width / 2 + dx * k, height / 2 + dy * Math.cos(pitch * RAD) * k];
}

export function frame(points, screen, free, pitch) {
  const world = points.map(toWorld);
  const [xs, ys] = [world.map((p) => p[0]), world.map((p) => p[1])];
  let [cx, cy] = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  let zoom = Math.log2((free.right - free.left) / (Math.max(...xs) - Math.min(...xs)) / TILE);
  const camera = () => ({ center: [cx * 360 - 180, mercLat(cy)], zoom, pitch });
  // Perspective makes size and place depend on each other, so it closes in step by step.
  for (let i = 0; i < 20; i++) {
    const seen = points.map((p) => place(p, camera(), screen));
    const [sx, sy] = [seen.map((p) => p[0]), seen.map((p) => p[1])];
    const [left, right, top, bottom] = [Math.min(...sx), Math.max(...sx), Math.min(...sy), Math.max(...sy)];
    const size = TILE * 2 ** zoom;
    cx += ((left + right) / 2 - (free.left + free.right) / 2) / size;
    cy += ((top + bottom) / 2 - (free.top + free.bottom) / 2) / size / Math.cos(pitch * RAD);
    zoom += Math.log2(Math.min((free.right - free.left) / (right - left), (free.bottom - free.top) / (bottom - top)));
  }
  return camera();
}

// The part of the screen that search, tools, timeline and bar leave free.
export function freeArea({ width, height }) {
  const wide = width >= 720 || (width > height && height <= 500);
  if (wide) return { left: 16, right: width - 84, top: Math.min(76, height * 0.2), bottom: height - 58 - Math.min(100, height * 0.24) };
  // On a phone the country is as wide as the screen; the summary stands above it.
  return { left: 6, right: width - 6, top: Math.min(190, height * 0.25), bottom: height - 58 - 96 };
}

// A tall screen has height to spare, so less tilt makes the country larger there.
export const homePitch = ({ width, height }) => (height > width * 1.3 ? 35 : 50);

// Tilted and this close over high mountains, the screen is one bare grey slope: the free height data has nothing
// finer to show, and nothing else is there. It looks frozen, so the view steps back to where it still reads.
export const MOUNTAIN_ZOOM = 14.5;
export const tooClose = ({ zoom, pitch, height }) => zoom > MOUNTAIN_ZOOM && pitch > 50 && height > 1500;

// The globe's ring, light and winds are drawn for a globe seen straight on, north up. So the map straightens itself
// on the way out: as tilted and turned as liked from CLOSE in, flat and north up from FAR out.
const [FAR, CLOSE] = [2.5, 5];
export function straightenFarOut({ zoom, pitch, bearing }) {
  const free = Math.min(1, Math.max(0, (zoom - FAR) / (CLOSE - FAR)));
  const within = (angle, most) => Math.max(-most, Math.min(most, angle));
  return free === 1 ? {} : { pitch: within(pitch, 80 * free), bearing: within(bearing, 180 * free) };
}
