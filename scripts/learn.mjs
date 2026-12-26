// Works out which models came closest to the weather stations of the region in the past month.
// Usage: node scripts/learn.mjs <folder>   writes trust.json, which the app reads (src/learn.js), and live.json, how much the
// learning changed on each day since it began in the app, which the website shows.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MODELS } from '../src/forecast.js';
import { trustAt } from '../src/learn.js';
import { LEARNED, compare } from './score.mjs';

// Where the stations below are, and so where the result counts.
export const BOX = { west: 18.3, east: 25.8, south: 39.3, north: 44.3 };
// Every station of the archive in that box that measured in autumn 2026, without three whose height is recorded wrongly.
const STATIONS = `ALI0000LATI ALM00013600 ALM00013601 ALM00013610 ALM00013611 ALM00013619 ALM00013623 ALM00013624 ALM00013629
BKM00014654 BUI0000LBGO BUI0000LBPG BUI0000LBPL BUI0000LBSF BUM00015502 BUM00015525 BUM00015600 BUM00015615 BUMU0015625 BUMU0015712 BUMU0015730
GRI0000LGKM GRI0000LGKV GRI0000LGKZ GRM00016606 GRM00016613 GRM00016618 GRMU0016622 GRMU0016641 GRMU0016648 ITI0000LIBY KVI0000BKPR
MJI0000LYPG MJI0000LYTI MJI0000LYTV MJM00013363 MJM00013459 MJM00013461 MJM00013463 MKI0000LWOH MKI0000LWSK MKM00013493 MKM00013571 MKM00013575
MKM00013576 MKM00013580 MKM00013585 MKM00013588 MKM00013590 MKM00013591 MKM00013593 MKM00013594 MKM00013595 MKM00013597 MKM00013598 MKM00013599 MKMU0013582
RII0000LYNI RIM00013278 RIM00013289 RIM00013295 RIM00013367 RIM00013369 RIM00013370 RIM00013376 RIM00013378 RIM00013383 RIM00013384 RIM00013389 RIM00013397 RIM00013489
ROM00015455 ROM00015465 ROM00015469 ROM00015470 ROM00015482 ROM00015490 ROM00015494 ROM00015498`.split(/\s+/);
const DAYS = 30;
const ENOUGH_HOURS = 40;
const ENOUGH_STATIONS = 30;
// A station this far from the median of all models has a wrong height or a broken thermometer.
const TOO_FAR = 3.5;

// Every station counts the same, however often it measures. `all` has one entry of scored days per station.
export function rank(all, { enough = ENOUGH_STATIONS } = {}) {
  const total = Object.fromEntries(MODELS.map((m) => [m, 0]));
  let stations = 0;
  let upto = '';
  for (const days of all) {
    const miss = (model) => {
      const [n, abs] = Object.values(days).reduce((s, d) => [s[0] + d[model][0], s[1] + d[model][1]], [0, 0]);
      return n < ENOUGH_HOURS ? Infinity : abs / n;
    };
    if (!(miss('kota_median') <= TOO_FAR)) continue;
    stations++;
    for (const m of MODELS) total[m] += miss(m);
    upto = Object.keys(days).reduce((a, b) => (a > b ? a : b), upto);
  }
  if (stations < enough) throw new Error(`Only ${stations} stations could be used`);
  const misses = Object.entries(total).map(([m, sum]) => [m, Math.round((sum / stations) * 100) / 100]).sort((a, b) => a[1] - b[1]);
  return { upto, stations, models: misses.slice(0, 4).map(([m]) => m), misses: Object.fromEntries(misses) };
}

// The four models the app leaned towards from its first day of learning on, by the day they were published.
const FIRST = { '2026-12-26': ['icon_seamless', 'meteofrance_seamless', 'ecmwf_aifs025_single', 'ukmo_seamless'] };
const ENOUGH_FOR_A_DAY = 50;

// The list that counted for a day's forecast, made the day before: the newest one published by then.
export function listFor(lists, day) {
  const before = Object.keys(lists).filter((d) => d < day).sort().at(-1);
  return before ? lists[before] : null;
}

// For each day the average miss without and with the learning, every station counting the same, and the number of stations.
// A day already kept is replaced only by one with at least as many stations.
export function liveDays(all, kept = {}, { enough = ENOUGH_FOR_A_DAY } = {}) {
  const sums = {};
  for (const days of all) {
    const total = Object.values(days).reduce((s, d) => [s[0] + d.kota_median[0], s[1] + d.kota_median[1]], [0, 0]);
    if (!(total[1] / total[0] <= TOO_FAR)) continue;
    for (const [day, { kota_median: plain, [LEARNED]: learned }] of Object.entries(days)) {
      if (!learned) continue;
      const sum = (sums[day] ??= [0, 0, 0]);
      sum[0] += plain[1] / plain[0];
      sum[1] += learned[1] / learned[0];
      sum[2]++;
    }
  }
  const round = (v) => Math.round(v * 1000) / 1000;
  const fresh = Object.entries(sums).filter(([day, [, , n]]) => n >= Math.max(enough, kept[day]?.[2] ?? 0)).map(([day, [p, l, n]]) => [day, [round(p / n), round(l / n), n]]);
  return Object.fromEntries(Object.entries({ ...kept, ...Object.fromEntries(fresh) }).sort(([a], [b]) => (a < b ? -1 : 1)));
}

function readLive(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return { lists: FIRST, days: {} };
  }
}

async function main(folder) {
  const live = readLive(`${folder}/live.json`);
  const trustOn = (day, { lat, lon }) => {
    const models = listFor(live.lists, day);
    return models && trustAt({ models, box: BOX }, lat, lon);
  };
  const date = (back) => new Date(Date.now() - back * 24 * 3600000).toISOString().slice(0, 10);
  const all = [];
  const queue = [...STATIONS];
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let id; (id = queue.shift()); ) {
      try {
        // Measurements arrive about four days late.
        all.push((await compare(id, date(DAYS + 4), date(1), trustOn)).scored);
      } catch (err) {
        console.error(`${id}: ${err.message}`);
      }
    }
  }));
  const trust = { ...rank(all), box: BOX };
  mkdirSync(folder, { recursive: true });
  writeFileSync(`${folder}/trust.json`, JSON.stringify(trust));
  // The days are scored with the lists of earlier days, so today's joins only now.
  live.days = liveDays(all, live.days);
  live.lists[date(0)] = trust.models;
  writeFileSync(`${folder}/live.json`, JSON.stringify(live));
  console.log(trust, live.days);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'scores');
