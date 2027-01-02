// Ground height for every pixel of a map box, from the same free elevation tiles the 3D terrain uses.
import { mercY, sample } from './field.js';

export const DEM_URL = 'https://tiles.mapterhorn.com/{z}/{x}/{y}.webp';
const MAX_TILES = 20;

// The most detailed zoom that still needs only a handful of tiles.
export function tilesFor(box) {
  const x1 = (box.west + 180) / 360;
  const x2 = (box.east + 180) / 360;
  const y1 = mercY(box.north);
  const y2 = mercY(box.south);
  // The tiles are 512 pixels across, so one zoom less shows the same detail.
  for (let z = 8; z >= 0; z--) {
    const n = 2 ** z;
    const [left, right] = [Math.floor(x1 * n), Math.min(n - 1, Math.floor(x2 * n))];
    const [top, bottom] = [Math.floor(y1 * n), Math.min(n - 1, Math.floor(y2 * n))];
    if ((right - left + 1) * (bottom - top + 1) > MAX_TILES) continue;
    const tiles = [];
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) tiles.push({ z, x, y });
    return { n, x1, x2, y1, y2, tiles };
  }
  return null;
}

export async function loadHeights(field, width, height) {
  const { n, x1, x2, y1, y2, tiles } = tilesFor(field.box);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  // The colours are encoded numbers, so they must not be blended.
  ctx.imageSmoothingEnabled = false;
  await Promise.all(tiles.map(async ({ z, x, y }) => {
    try {
      // Without a time limit one hanging tile would leave the layer loading for good.
      const res = await fetch(DEM_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y), { signal: AbortSignal.timeout?.(8000) });
      if (!res.ok) return;
      const image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
      const sx = width / ((x2 - x1) * n);
      const sy = height / ((y2 - y1) * n);
      const [px, py] = [Math.floor((x - x1 * n) * sx), Math.floor((y - y1 * n) * sy)];
      ctx.drawImage(image, px, py, Math.ceil(sx) + 1, Math.ceil(sy) + 1);
    } catch {
      // That tile falls back to the forecast grid's own heights below.
    }
  }));
  const { data } = ctx.getImageData(0, 0, width, height);
  const out = new Float32Array(width * height);
  for (let i = 0; i < out.length; i++) {
    out[i] = data[i * 4 + 3]
      ? Math.max(0, data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768)
      : sample(field.ground, (i % width) / (width - 1), Math.floor(i / width) / (height - 1));
  }
  return out;
}
