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

  // Level 2 from `warn`, level 3 from `severe`, judged on the median.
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

// How many hours in a row, from the first, have anything to say about rain: an amount or a sky.
export function hoursKnown(parsed, start, count) {
  let n = 0;
  while (n < count && (skyAt(parsed, start + n) !== null || consensusAt(parsed, 'precipitation', start + n + 1).value !== null)) n++;
  return n;
}
// Adding an unknown amount gives an unknown total.
const plus = (a, b) => (a === null || b === null ? null : a + b);

// Wet hours joined into spells: the one answer to when it rains, used everywhere in the panel.
// An hour is wet when most models show rain or snow at its start, or when the median amount can be measured.
// The current hour follows the sky shown at the top. A pause of up to two dry hours does not split a spell.
export function wetSpells(parsed, start, count = AHEAD) {
  const spells = [];
  for (let i = start; i < Math.min(parsed.times.length - 1, start + count); i++) {
    const sky = skyAt(parsed, i);
    // Each hourly amount belongs to the hour before its time, so the rain of this hour stands at the next one.
    const amount = consensusAt(parsed, 'precipitation', i + 1).value;
    const mm = amount ?? 0;
    const wetSky = sky !== null && isWet(sky.kind);
    if (!(wetSky || (mm >= 0.05 && (i > start || !sky)))) continue;
    const last = spells.at(-1);
    const light = wetSky ? sky.kind === 'drizzle' : null;
    if (last && i - last.to <= 2) {
      Object.assign(last, { to: i + 1, total: plus(last.total, amount), peak: Math.max(last.peak, mm), light: light === null ? last.light : light && last.light !== false });
    } else spells.push({ from: i, to: i + 1, total: amount, peak: mm, light });
  }
  return spells;
}

// What changes in the next 24 hours, for when there is nothing to warn about.
export function outlook(parsed, start) {
  const hours = [];
  for (let i = start; i < Math.min(parsed.times.length, start + 24); i++) hours.push(i);
  const med = (name, i) => consensusAt(parsed, name, i).value;
  const spell = wetSpells(parsed, start).find((s) => s.from < start + 24);
  const now = spell?.from === start;
  const known = hoursKnown(parsed, start, 24);
  const change = now ? spell.to : spell?.from;
  const best = (name, sign) => hours.reduce((found, i) => {
    const value = med(name, i);
    return value !== null && (!found || value * sign > found.value * sign) ? { value, time: parsed.times[i] } : found;
  }, null);
  return {
    // Without data for the hours in question, nothing is said about rain: neither dry, nor when it stops.
    known: spell ? !now || known >= Math.min(24, change - start + 1) : known === 24,
    wet: {
      now,
      time: change < start + 24 ? parsed.times[change] : null,
      // The sky decides first: light snow can be too little to measure.
      snow: spell !== undefined && (skyAt(parsed, spell.from)?.kind === 'snow' || (med('snowfall', spell.from + 1) ?? 0) > 0),
      light: spell?.light === true,
    },
    gust: best('wind_gusts_10m', 1),
    low: best('temperature_2m', -1),
  };
}
