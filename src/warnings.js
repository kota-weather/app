// Warnings worked out from the model numbers. They are not official weather warnings.
import { consensusAt, hourFrom, median, modelsOf } from './forecast.js';
import { codesAt, isWet, kindOf, skyAt } from './weather.js';

const AHEAD = 48;

// Precipitation counts melted snow as well. 7 cm of fresh snow is 10 mm of water, the service's own rule.
const CM_PER_MM = 0.7;
// Where neither tells, the temperature does: clearly above freezing it is rain, clearly below it is snow.
const RAIN_FROM = 3;
const SNOW_TO = -1;
// What falls in each model: `mm` as water and `cm` as snow. A model that gives no snow amount is read by its sky. Where that
// does not tell rain from snow either, its temperature decides. Close to freezing, or without one, its amount stands in `either`, in mm of water: it is not nothing.
export function fallAt(parsed, i) {
  const fall = { mm: [], cm: [], either: [] };
  for (const model of modelsOf(parsed)) {
    const [water, flakes] = ['precipitation', 'snowfall'].map((v) => parsed.hourly[v]?.[model]?.[i]);
    let kind = kindOf(parsed.hourly.weather_code?.[model]?.[i]);
    if (!['drizzle', 'rain', 'snow'].includes(kind)) {
      const degrees = parsed.hourly.temperature_2m?.[model]?.[i];
      if (Number.isFinite(degrees)) kind = degrees >= RAIN_FROM ? 'rain' : degrees <= SNOW_TO ? 'snow' : kind;
    }
    if (Number.isFinite(flakes)) {
      fall.cm.push(flakes);
      if (Number.isFinite(water)) fall.mm.push(Math.max(0, water - flakes / CM_PER_MM));
    } else if (Number.isFinite(water)) {
      if (water > 0 && !['drizzle', 'rain', 'snow'].includes(kind)) {
        fall.either.push(water);
        continue;
      }
      fall.mm.push(kind === 'snow' ? 0 : water);
      fall.cm.push(kind === 'snow' ? water * CM_PER_MM : 0);
    }
  }
  return fall;
}

// The same with every unclear amount taken as rain, and with every one taken as snow.
export function fallEither(parsed, i) {
  const { mm, cm, either } = fallAt(parsed, i);
  const none = either.map(() => 0);
  return [{ mm: [...mm, ...either], cm: [...cm, ...none] }, { mm: [...mm, ...none], cm: [...cm, ...either.map((v) => v * CM_PER_MM)] }];
}

export function findWarnings(parsed, start) {
  const end = Math.min(parsed.times.length, start + AHEAD);
  const hours = [];
  for (let i = start; i < end; i++) hours.push(i);
  // Rain, snow and gusts are given for the hour before each time, so the hours ahead start one step on.
  const passed = hours.map((i) => i + 1).filter((i) => i < parsed.times.length);
  const med = (v, i) => consensusAt(parsed, v, i).value;
  const found = [];
  // Hours joined into periods. Like in the rain spells, a pause of up to two hours does not split one,
  // except for gusts: calm hours are not part of a gust warning.
  // `before` and `after` widen the period to the whole hour that a value describes.
  const add = (id, level, hit, peak, { before = 0, after = 0, pause = 2 } = {}) => {
    const periods = [];
    for (const i of hit) {
      const last = periods.at(-1);
      if (last && i - last[1] <= pause + 1) last[1] = i;
      else periods.push([i, i]);
    }
    found.push({ id, level, peak, periods: periods.map(([a, b]) => ({ from: parsed.times[a - before], to: parsed.times[b + after] })) });
  };

  // Level 2 from `warn`, level 3 from `severe`, judged on the median.
  const limit = (id, value, warn, severe, sign = 1, over = hours) => {
    const series = over.map((i) => [i, value(i)]).filter(([, v]) => v !== null && v * sign >= warn * sign);
    if (!series.length) return;
    const peak = sign * Math.max(...series.map(([, v]) => v * sign));
    add(id, peak * sign >= severe * sign ? 3 : 2, series.map(([i]) => i), peak, over === passed ? { before: 1, pause: 0 } : {});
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
    if (hit.length) add(id, top >= 0.6 ? 3 : 2, hit, most, { after: 1 });
  };

  // Totals over the worst 24 hours in the window, said as one period because the total belongs to all of it.
  const total = (id, value, warn, severe, seen = found) => {
    let best = 0;
    let span = [];
    for (const i of passed) {
      const window = passed.filter((k) => k >= i && k < i + 24);
      const sum = window.reduce((s, k) => s + (value(k) ?? 0), 0);
      if (sum > best) {
        best = sum;
        span = window.filter((k) => value(k) > 0);
      }
    }
    if (best >= warn) seen.push({ id, level: best >= severe ? 3 : 2, peak: Math.round(best), periods: [{ from: parsed.times[span[0] - 1], to: parsed.times[span.at(-1)] }] });
  };

  codes('thunder', (c) => c >= 95);
  codes('ice', (c) => [56, 57, 66, 67].includes(c));
  limit('gusts', (i) => med('wind_gusts_10m', i), 60, 90, 1, passed);
  total('rain', (i) => median(fallAt(parsed, i).mm), 30, 60);
  total('snow', (i) => median(fallAt(parsed, i).cm), 10, 30);
  // Where nothing tells rain from snow, there is a warning when the amount is too much either way.
  const either = [[], []];
  total('fall', (i) => median(fallEither(parsed, i)[0].mm), 30, 60, either[0]);
  total('fall', (i) => median(fallEither(parsed, i)[1].cm), 10, 30, either[1]);
  const known = Math.max(0, ...found.filter((w) => w.id === 'rain' || w.id === 'snow').map((w) => w.level));
  const level = Math.min(...either.map(([w]) => w?.level ?? 0));
  if (level > known) found.push({ ...either[0][0], level });
  limit('heat', (i) => med('temperature_2m', i), 35, 40);
  limit('cold', (i) => med('temperature_2m', i), -10, -20, -1);

  return found.sort((a, b) => b.level - a.level);
}

// How many hours in a row, from the first, have anything to say about rain: an amount or a sky.
export function hoursKnown(parsed, start, count) {
  let n = 0;
  while (n < count && (skyAt(parsed, start + n) !== null || hourFrom(parsed, 'precipitation', start + n).value !== null)) n++;
  return n;
}
// Adding an unknown amount gives an unknown total.
const plus = (a, b) => (a === null || b === null ? null : a + b);

// Wet hours joined into spells: the one answer to when it rains, used everywhere in the panel.
// An hour is wet when most models show rain or snow in it, or when the median amount can be measured.
// A pause of up to two dry hours does not split a spell. Over an unknown hour the total is unknown too.
export function wetSpells(parsed, start, count = AHEAD) {
  const spells = [];
  for (let i = start; i < Math.min(parsed.times.length - 1, start + count); i++) {
    const sky = skyAt(parsed, i);
    const amount = hourFrom(parsed, 'precipitation', i).value;
    const mm = amount ?? 0;
    const wetSky = sky !== null && isWet(sky.kind);
    if (!wetSky && mm < 0.05) continue;
    const last = spells.at(-1);
    const light = wetSky ? sky.kind === 'drizzle' : null;
    if (last && i - last.to <= 2) {
      const whole = hoursKnown(parsed, last.to, i - last.to) === i - last.to;
      Object.assign(last, { to: i + 1, total: whole ? plus(last.total, amount) : null, peak: Math.max(last.peak, mm), light: light === null ? last.light : light && last.light !== false });
    } else spells.push({ from: i, to: i + 1, total: amount, peak: mm, light });
  }
  return spells;
}

// What changes in the next 24 hours, for when there is nothing to warn about.
export function outlook(parsed, start) {
  const hours = [];
  for (let i = start; i < Math.min(parsed.times.length, start + 24); i++) hours.push(i);
  const med = (name, i) => hourFrom(parsed, name, i).value;
  const spell = wetSpells(parsed, start).find((s) => s.from < start + 24);
  const now = spell?.from === start;
  const known = hoursKnown(parsed, start, 24);
  const change = now ? spell.to : spell?.from;
  const best = (name, sign) => hours.reduce((found, i) => {
    const value = med(name, i);
    return value !== null && (!found || value * sign > found.value * sign) ? { value, time: parsed.times[i] } : found;
  }, null);
  return {
    // Without data for the hours in question, nothing is said about rain: neither dry, nor when it starts or stops.
    known: spell ? known >= Math.min(24, change - start + (now ? 1 : 0)) : known === 24,
    wet: {
      now,
      time: change < start + 24 ? parsed.times[change] : null,
      // The sky decides first: light snow can be too little to measure.
      snow: spell !== undefined && (skyAt(parsed, spell.from)?.kind === 'snow' || (med('snowfall', spell.from) ?? 0) > 0),
      light: spell?.light === true,
    },
    gust: best('wind_gusts_10m', 1),
    low: best('temperature_2m', -1),
  };
}
