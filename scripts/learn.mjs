// Works out which four models together come closest to weather stations all over the world.
// Usage: node scripts/learn.mjs <folder>   keeps world.json (each day of the past year), and writes trust.json, which the app
// reads (src/learn.js), and live.json, how much the learning changed on each day since it began, which the website shows.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MODELS, median } from '../src/forecast.js';
import { SHARE } from '../src/learn.js';
import { compare } from './score.mjs';

// One station for every square of five degrees, so that places with many stations do not outvote the rest.
const STATIONS = new URL('./stations.json', import.meta.url);
// Measurements arrive about four days late, and some later.
const BACK = 14;
const YEAR = 365;
const ENOUGH_HOURS = 40;
const ENOUGH_STATIONS = 200;
const ENOUGH_DAYS = 60;
// A station this far from the median of all models has a wrong height or a broken thermometer.
const TOO_FAR = 3.5;
// The learning began in the app the day before.
const LIVE_FROM = '2026-12-27';

// Every way to pick four models, as places in MODELS.
export const FOURS = [];
for (let a = 0; a < MODELS.length; a++) for (let b = a + 1; b < MODELS.length; b++) for (let c = b + 1; c < MODELS.length; c++) for (let d = c + 1; d < MODELS.length; d++) FOURS.push([a, b, c, d]);
const placeOf = (models) => FOURS.findIndex((four) => four.every((i) => models.includes(MODELS[i])));

const dayOf = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);
const daysBefore = (day, n) => dayOf(Date.parse(day) / 1000 - n * 24 * 3600);

// For each day of one station: the average miss of the plain median, and how much each four changes it (below zero is closer).
// `rows` holds [seconds, measured, one value for each of MODELS]. A station that cannot be right gives nothing.
export function stationDays(rows) {
  const days = {};
  let hours = 0;
  let missed = 0;
  for (const [seconds, real, ...values] of rows) {
    if (!values.every(Number.isFinite)) continue;
    const day = (days[dayOf(seconds)] ??= { n: 0, plain: 0, change: new Float64Array(FOURS.length) });
    const all = median(values);
    const miss = Math.abs(all - real);
    hours++;
    missed += miss;
    day.n++;
    day.plain += miss;
    FOURS.forEach((four, i) => {
      const [a, b, c, d] = four.map((m) => values[m]);
      const middle = (a + b + c + d - Math.max(a, b, c, d) - Math.min(a, b, c, d)) / 2;
      day.change[i] += Math.abs(all + (middle - all) * SHARE - real) - miss;
    });
  }
  if (hours < ENOUGH_HOURS || missed / hours > TOO_FAR) return {};
  return Object.fromEntries(Object.entries(days).map(([date, { n, plain, change }]) => [date, { plain: plain / n, change: change.map((v) => v / n) }]));
}

// Joins the stations into [stations, plain miss, change of each four] per day, in thousandths of a degree, and adds
// them to the days already kept. A kept day is replaced only by one with at least as many stations.
export function addDays(kept, stations, { enough = ENOUGH_STATIONS } = {}) {
  const sums = {};
  for (const days of stations) {
    for (const [date, { plain, change }] of Object.entries(days)) {
      const sum = (sums[date] ??= Array(2 + FOURS.length).fill(0));
      sum[0]++;
      sum[1] += plain;
      change.forEach((v, i) => (sum[2 + i] += v));
    }
  }
  const fresh = Object.entries(sums).filter(([date, [n]]) => n >= Math.max(enough, kept[date]?.[0] ?? 0))
    .map(([date, [n, ...rest]]) => [date, [n, ...rest.map((v) => Math.round((v / n) * 1000))]]);
  return Object.fromEntries(Object.entries({ ...kept, ...Object.fromEntries(fresh) }).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// The four that together came closest over the past year, every day counting the same. The long memory is on purpose: in the
// trial, picking by the past month alone went wrong in spring, and what other seasons taught held in all four.
export function best(days, today, { enough = ENOUGH_DAYS } = {}) {
  const used = Object.entries(days).filter(([date]) => date >= daysBefore(today, YEAR));
  if (used.length < enough) throw new Error(`Only ${used.length} days are known`);
  const total = FOURS.map((_, i) => used.reduce((s, [, day]) => s + day[2 + i], 0));
  const at = total.indexOf(Math.min(...total));
  return { upto: used.at(-1)[0], days: used.length, models: FOURS[at].map((i) => MODELS[i]), change: Math.round(total[at] / used.length) / 1000 };
}

// The list that counted for a day's forecast, made the day before: the newest one published by then.
export function listFor(lists, day) {
  const before = Object.keys(lists).filter((d) => d < day).sort().at(-1);
  return before ? lists[before] : null;
}

// For each day in the app the average miss without and with the learning, and the number of stations.
export function liveDays(days, lists, from = LIVE_FROM) {
  const live = Object.entries(days).filter(([date]) => date >= from && listFor(lists, date))
    .map(([date, day]) => [date, [day[1] / 1000, (day[1] + day[2 + placeOf(listFor(lists, date))]) / 1000, day[0]]]);
  return Object.fromEntries(live);
}

function read(file, otherwise) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return otherwise;
  }
}

// One line for each day, so that a new day is a small change in the branch.
export const worldText = (days) => `{"models":${JSON.stringify(MODELS)},"days":{\n${Object.entries(days).map(([date, day]) => `"${date}":${JSON.stringify(day)}`).join(',\n')}\n}}\n`;

async function main(folder) {
  const today = dayOf(Date.now() / 1000);
  const queue = JSON.parse(readFileSync(STATIONS, 'utf8'));
  const count = queue.length;
  const stations = [];
  const failed = {};
  // The service refuses many requests at the same time.
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let id; (id = queue.shift()); ) {
      try {
        stations.push(stationDays((await compare(id, daysBefore(today, BACK), daysBefore(today, 1), MODELS)).rows));
      } catch (err) {
        failed[err.message] = (failed[err.message] ?? 0) + 1;
      }
    }
  }));
  const used = stations.filter((days) => Object.keys(days).length).length;
  console.log(`${used} of ${count} stations used`, failed);

  const world = read(`${folder}/world.json`, { models: MODELS, days: {} });
  // Kept days are worth nothing once other models are compared.
  const kept = world.models.join() === MODELS.join() ? world.days : {};
  const days = Object.fromEntries(Object.entries(addDays(kept, stations)).filter(([date]) => date >= daysBefore(today, YEAR)));
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/world.json`, worldText(days));
  const chosen = best(days, today);
  // Versions of the app from before 27 December 2026 want to know where the list counts: everywhere.
  writeFileSync(`${folder}/trust.json`, JSON.stringify({ ...chosen, box: { west: -180, east: 180, south: -90, north: 90 } }));
  // The days are judged with the lists of earlier days, so today's joins only now.
  const live = read(`${folder}/live.json`, { lists: {}, days: {} });
  live.days = { ...live.days, ...liveDays(days, live.lists) };
  live.lists[today] = chosen.models;
  writeFileSync(`${folder}/live.json`, JSON.stringify(live));
  console.log(chosen, live.days);
  if (used < ENOUGH_STATIONS) throw new Error(`Only ${used} stations could be used`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'scores');
