// What stations all over the world taught about the wind: small decision trees that read the ten models and the time of day,
// and say by how much the middle of the models is usually off. Taught once, on 361 stations and all four seasons of 2026.
// Judged on other stations and seasons it lowered the miss by about 4%, still so three days ahead. Rain gained nothing real.
import { MODELS } from './models.js';
import trees from './wind.json';

const HOUR = 3600000;
// Halfway helped at more stations than the whole way did.
const SHARE = 0.5;
// It was taught with at least this many models.
const LEAST = 6;

// Each tree is a list of nodes: [answer], or [which number, limit, 1 when a missing number goes left, left, right].
export function missOf(numbers) {
  return trees.trees.reduce((sum, tree) => {
    let node = tree[0];
    while (node.length > 1) {
      const [which, limit, missingLeft, left, right] = node;
      const v = numbers[which];
      node = tree[(Number.isFinite(v) ? v <= limit : missingLeft) ? left : right];
    }
    return sum + node[0];
  }, trees.base);
}

// `winds` holds [model, km/h] pairs, `middle` their median. The time of day is that of the sun, from the moment and longitude.
export function betterWind(middle, winds, temperature, ms, lon) {
  const by = new Map(winds.filter(([, v]) => Number.isFinite(v)));
  if (middle === null || by.size < LEAST || !Number.isFinite(ms) || !Number.isFinite(lon)) return middle;
  const all = [...by.values()];
  const mean = all.reduce((a, b) => a + b, 0) / all.length;
  const angle = ((ms / HOUR + lon / 15) * Math.PI) / 12;
  const numbers = [
    middle, ...MODELS.map((m) => by.get(m)), Math.min(...all), Math.max(...all), Math.sqrt(all.reduce((s, v) => s + (v - mean) ** 2, 0) / all.length),
    temperature, Math.sin(angle), Math.cos(angle),
  ];
  return Math.max(0, middle + SHARE * missOf(numbers));
}
