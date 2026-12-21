// Warnings worked out from the model numbers. They are not official weather warnings.
import { consensusAt } from './forecast.js';
import { codesAt } from './weather.js';

const AHEAD = 48;

export function findWarnings(parsed, start) {
  const end = Math.min(parsed.times.length, start + AHEAD);
  const hours = [];
  for (let i = start; i < end; i++) hours.push(i);
  const med = (v, i) => consensusAt(parsed, v, i).value;
  const found = [];
  const add = (id, level, title, hit, peak, unit) =>
    found.push({ id, level, title, from: parsed.times[hit[0]], to: parsed.times[hit[hit.length - 1]], peak, unit });

  // Level 2 from `warn`, level 3 from `severe`, judged on the middle model.
  const limit = (id, title, value, warn, severe, unit, sign = 1) => {
    const series = hours.map((i) => [i, value(i)]).filter(([, v]) => v !== null && v * sign >= warn * sign);
    if (!series.length) return;
    const peak = sign * Math.max(...series.map(([, v]) => v * sign));
    add(id, peak * sign >= severe * sign ? 3 : 2, title, series.map(([i]) => i), peak, unit);
  };

  // Thunder and ice depend on how many models forecast them at all.
  const codes = (id, title, match) => {
    let most = 0;
    const hit = hours.filter((i) => {
      const n = codesAt(parsed, i).filter(match).length;
      most = Math.max(most, n);
      return n >= 2;
    });
    if (hit.length) add(id, most >= 3 ? 3 : 2, `${title} ${most >= 3 ? 'likely' : 'possible'}`, hit, most, ' models');
  };

  // Totals over the worst 24 hours in the window.
  const total = (id, title, variable, warn, severe, unit) => {
    let best = 0;
    let span = [];
    for (const i of hours) {
      const window = hours.filter((k) => k >= i && k < i + 24);
      const sum = window.reduce((s, k) => s + (med(variable, k) ?? 0), 0);
      if (sum > best) {
        best = sum;
        span = window.filter((k) => med(variable, k) > 0);
      }
    }
    if (best >= warn) add(id, best >= severe ? 3 : 2, title, span, Math.round(best), unit);
  };

  codes('thunder', 'Thunderstorms', (c) => c >= 95);
  codes('ice', 'Freezing rain', (c) => [56, 57, 66, 67].includes(c));
  limit('gusts', 'Strong wind gusts', (i) => med('wind_gusts_10m', i), 60, 90, ' km/h');
  total('rain', 'Heavy rain', 'precipitation', 30, 60, ' mm in 24 h');
  total('snow', 'Heavy snow', 'snowfall', 10, 30, ' cm in 24 h');
  limit('heat', 'Great heat', (i) => med('temperature_2m', i), 35, 40, '°');
  limit('cold', 'Severe cold', (i) => med('temperature_2m', i), -10, -20, '°', -1);

  return found.sort((a, b) => b.level - a.level);
}
