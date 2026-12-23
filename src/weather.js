import { modelsOf } from './forecast.js';

// From mildest to worst, so a tie can be broken towards the worse weather.
const KINDS = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'thunder'];

// WMO weather codes, as used by Open-Meteo.
export function kindOf(code) {
  if (code >= 95) return 'thunder';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 51 && code <= 57) return 'drizzle';
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'cloudy';
  if (code === 1 || code === 2) return 'partly';
  return 'clear';
}

export function codesAt(parsed, index, scope = 'hourly') {
  return modelsOf(parsed).map((m) => parsed[scope]?.weather_code?.[m]?.[index]).filter((c) => typeof c === 'number');
}

const WET = ['drizzle', 'rain', 'snow', 'thunder'];
export const isWet = (kind) => WET.includes(kind);

// First whether it is wet at all, which needs half of the models, then the most common kind.
export function skyAt(parsed, index, scope = 'hourly') {
  const count = {};
  const kinds = codesAt(parsed, index, scope).map(kindOf);
  const wet = kinds.filter(isWet).length * 2 >= kinds.length;
  for (const kind of kinds) if (isWet(kind) === wet) count[kind] = (count[kind] ?? 0) + 1;
  const [kind] = Object.keys(count).sort((a, b) => count[b] - count[a] || KINDS.indexOf(b) - KINDS.indexOf(a));
  return kind ? { kind } : null;
}

// 0 is north, then clockwise in eighths. The names live with the other texts.
export function compass(degrees) {
  return Math.round(degrees / 45) % 8;
}
