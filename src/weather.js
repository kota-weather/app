import { MODELS } from './forecast.js';

// From mildest to worst, so a tie can be broken towards the worse weather.
const KINDS = ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'thunder'];

export const KIND_WORDS = {
  clear: 'Clear', partly: 'Partly cloudy', cloudy: 'Cloudy', fog: 'Fog',
  drizzle: 'Drizzle', rain: 'Rain', snow: 'Snow', thunder: 'Thunderstorm',
};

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
  return MODELS.map((m) => parsed[scope]?.weather_code?.[m]?.[index]).filter((c) => typeof c === 'number');
}

export function skyAt(parsed, index, scope = 'hourly') {
  const count = {};
  for (const code of codesAt(parsed, index, scope)) count[kindOf(code)] = (count[kindOf(code)] ?? 0) + 1;
  const [kind] = Object.keys(count).sort((a, b) => count[b] - count[a] || KINDS.indexOf(b) - KINDS.indexOf(a));
  return kind ? { kind, word: KIND_WORDS[kind] } : null;
}

export function compass(degrees) {
  return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(degrees / 45) % 8];
}
