// Warnings worked out from the model numbers. They are not official weather warnings.
import { consensusAt } from './forecast.js';
import { codesAt, isWet, skyAt } from './weather.js';

const AHEAD = 48;

export function findWarnings(parsed, start) {
  const end = Math.min(parsed.times.length, start + AHEAD);
  const hours = [];
  for (let i = start; i < end; i++) hours.push(i);
  const med = (v, i) => consensusAt(parsed, v, i).value;
  const found = [];
  const add = (id, level, hit, peak) =>
    found.push({ id, level, from: parsed.times[hit[0]], to: parsed.times[hit[hit.length - 1]], peak });

  // Level 2 from `warn`, level 3 from `severe`, judged on the middle model.
  const limit = (id, value, warn, severe, sign = 1) => {
    const series = hours.map((i) => [i, value(i)]).filter(([, v]) => v !== null && v * sign >= warn * sign);
    if (!series.length) return;
    const peak = sign * Math.max(...series.map(([, v]) => v * sign));
    add(id, peak * sign >= severe * sign ? 3 : 2, series.map(([i]) => i), peak);
  };

  // Thunder and ice depend on what share of the models forecast them: 2 in 5 is possible, 3 in 5 likely.
  const codes = (id, match) => {
    let most = 0;
    let top = 0;
    const hit = hours.filter((i) => {
      const all = codesAt(parsed, i);
      const n = all.filter(match).length;
      const share = n / Math.max(all.length, 1);
      if (n < 2 || share < 0.4) return false;
      most = Math.max(most, n);
      top = Math.max(top, share);
      return true;
    });
    if (hit.length) add(id, top >= 0.6 ? 3 : 2, hit, most);
  };

  // Totals over the worst 24 hours in the window.
  const total = (id, variable, warn, severe) => {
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
    if (best >= warn) add(id, best >= severe ? 3 : 2, span, Math.round(best));
  };

  codes('thunder', (c) => c >= 95);
  codes('ice', (c) => [56, 57, 66, 67].includes(c));
  limit('gusts', (i) => med('wind_gusts_10m', i), 60, 90);
  total('rain', 'precipitation', 30, 60);
  total('snow', 'snowfall', 10, 30);
  limit('heat', (i) => med('temperature_2m', i), 35, 40);
  limit('cold', (i) => med('temperature_2m', i), -10, -20, -1);

  return found.sort((a, b) => b.level - a.level);
}

// What changes in the next 24 hours, for when there is nothing to warn about.
export function outlook(parsed, start) {
  const hours = [];
  for (let i = start; i < Math.min(parsed.times.length, start + 24); i++) hours.push(i);
  const med = (name, i) => consensusAt(parsed, name, i).value;
  // Same rule as the sky shown at the top, so the two can never contradict each other.
  const wetAt = (i) => {
    const sky = skyAt(parsed, i);
    return sky ? isWet(sky.kind) : (med('precipitation', i) ?? 0) >= 0.1;
  };
  const now = hours.length > 0 && wetAt(hours[0]);
  const change = hours.find((i) => wetAt(i) !== now);
  const wetHour = now ? hours[0] : change;
  const best = (name, sign) => hours.reduce((found, i) => {
    const value = med(name, i);
    return value !== null && (!found || value * sign > found.value * sign) ? { value, time: parsed.times[i] } : found;
  }, null);
  return {
    wet: { now, time: parsed.times[change] ?? null, snow: wetHour !== undefined && (med('snowfall', wetHour) ?? 0) > 0 },
    gust: best('wind_gusts_10m', 1),
    low: best('temperature_2m', -1),
  };
}
