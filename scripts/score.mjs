// Scores each model's day-ahead temperature against what weather stations measured.
// Usage: node scripts/score.mjs <folder> [days back]. Without a number it looks ten days back,
// or three months on the first run. What the app learns from is made by learn.mjs.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { MODELS, median } from '../src/forecast.js';

export const STATIONS = [
  { id: 'MKI0000LWSK', name: 'Skopje', kind: 'valley' },
  { id: 'MKI0000LWOH', name: 'Ohrid', kind: 'valley' },
  { id: 'MKM00013591', name: 'Shtip', kind: 'valley' },
  { id: 'MKM00013599', name: 'Kavadarci', kind: 'valley' },
  { id: 'ALM00013629', name: 'Korcha', kind: 'valley' },
  { id: 'MKM00013576', name: 'Mavrovo', kind: 'mountain' },
  { id: 'RIM00013378', name: 'Kopaonik', kind: 'mountain' },
  { id: 'BUM00015615', name: 'Musala', kind: 'mountain' },
];
// The finer ECMWF model is scored too, but it is not part of Kota's median.
const SCORED = [...MODELS, 'ecmwf_ifs'];
const KOTA = 'kota_median';
const HOUR = 3600000;
// The archive's marks for a value that is doubtful or wrong.
const BAD = new Set(['2', '3', '6', '7']);

// Leaves out a reading at least this far above, or below, both the one before and the one after it, when those two agree.
// Of such jumps in the trial data two in three were false.
const JUMP = 5;
export function withoutJumps(readings) {
  const sorted = [...readings].sort((a, b) => a.at - b.at);
  return sorted.filter(({ at, value }, i) => {
    // The same moment is often written twice, so the neighbours are the nearest readings of another moment.
    let [b, a] = [i - 1, i + 1];
    while (sorted[b]?.at === at) b--;
    while (sorted[a]?.at === at) a++;
    const [before, after] = [sorted[b], sorted[a]];
    if (!before || !after || at - before.at > 1.1 * HOUR || after.at - at > 1.1 * HOUR) return true;
    const [up, down] = [value - before.value, value - after.value];
    return up * down <= 0 || Math.min(Math.abs(up), Math.abs(down)) < JUMP || Math.abs(before.value - after.value) > JUMP / 2;
  });
}

// The measured temperature at each full hour: the reading closest to it, at most ten minutes away.
export function readStation(text) {
  const [head, ...rows] = text.split('\n').filter(Boolean).map((line) => line.split('|'));
  const col = Object.fromEntries(head.map((name, i) => [name, i]));
  const hours = new Map();
  const readings = [];
  let place = null;
  for (const row of rows) {
    const value = Number.parseFloat(row[col.temperature]);
    if (!Number.isFinite(value) || BAD.has(row[col.temperature_Quality_Code])) continue;
    readings.push({ at: Date.parse(`${row[col.DATE]}Z`), value, row });
  }
  for (const { at, value, row } of withoutJumps(readings)) {
    const hour = Math.round(at / HOUR) * HOUR;
    const off = Math.abs(at - hour);
    if (off > HOUR / 6 || off >= (hours.get(hour)?.off ?? Infinity)) continue;
    hours.set(hour, { value, off });
    place ??= { lat: Number(row[col.LATITUDE]), lon: Number(row[col.LONGITUDE]), elevation: Number(row[col.ELEVATION]) };
  }
  return { place, measured: new Map([...hours].map(([hour, h]) => [hour, h.value])) };
}

// Per day and model: how many hours, the summed size of the errors, and their sum (above zero is too warm).
// An hour counts only when every model has a value, so that all are judged on the same hours.
export function score(measured, hourly) {
  const days = {};
  hourly.time.forEach((seconds, i) => {
    const real = measured.get(seconds * 1000);
    if (real === undefined) return;
    const values = Object.fromEntries(SCORED.map((m) => [m, hourly[`temperature_2m_previous_day1_${m}`]?.[i]]));
    if (Object.values(values).some((v) => typeof v !== 'number')) return;
    values[KOTA] = median(MODELS.map((m) => values[m]));
    const date = new Date(seconds * 1000).toISOString().slice(0, 10);
    const day = (days[date] ??= {});
    for (const [model, v] of Object.entries(values)) {
      const sum = (day[model] ??= [0, 0, 0]);
      sum[0] += 1;
      sum[1] = Math.round((sum[1] + Math.abs(v - real)) * 100) / 100;
      sum[2] = Math.round((sum[2] + v - real) * 100) / 100;
    }
  });
  return days;
}

// A readable table for each station and for the valleys and mountains together.
export function report(all) {
  const table = (title, names) => {
    const totals = {};
    const dates = new Set();
    for (const name of names) {
      for (const [date, models] of Object.entries(all[name] ?? {})) {
        dates.add(date);
        for (const [model, [n, abs, sum]] of Object.entries(models)) {
          const t = (totals[model] ??= [0, 0, 0]);
          t[0] += n;
          t[1] += abs;
          t[2] += sum;
        }
      }
    }
    if (!dates.size) return `## ${title}\n\nNo measurements.\n`;
    const [first, last] = [[...dates].sort()[0], [...dates].sort().at(-1)];
    const rows = Object.entries(totals).sort((a, b) => a[1][1] / a[1][0] - b[1][1] / b[1][0])
      .map(([model, [n, abs, sum]]) => `| ${model} | ${(abs / n).toFixed(2)} | ${sum > 0 ? '+' : ''}${(sum / n).toFixed(2)} | ${n} |`);
    return `## ${title}\n\n${first} to ${last}, ${dates.size} days\n\n| Model | Average error °C | Too warm (+) or cold (-) | Hours |\n|---|---|---|---|\n${rows.join('\n')}\n`;
  };
  const of = (kind) => STATIONS.filter((s) => s.kind === kind).map((s) => s.name);
  return ['# Day-ahead temperature scores\n', 'Measurements: NOAA GHCNh. Forecasts: Open-Meteo.com (CC BY 4.0).\n',
    table('Valley stations', of('valley')), table('Mountain stations', of('mountain')),
    ...STATIONS.map((s) => table(s.name, [s.name]))].join('\n');
}

// The archives sometimes drop a connection or ask to wait, so a request is tried three times. Returns the answer's text.
async function get(url, headers) {
  for (let left = 2; ; left--) {
    try {
      const res = await fetch(url, { headers, signal: AbortSignal.timeout(180000) });
      if (!res.ok) throw Object.assign(new Error(`${res.status} from ${new URL(url).host}`), { status: res.status });
      return await res.text();
    } catch (err) {
      if (!left || err.status === 404) throw err;
      await new Promise((r) => setTimeout(r, err.status === 429 ? 61000 : 5000));
    }
  }
}

// A year of one station is up to 30 MB and grows at its end, so for the last days only the end is asked for.
// Without the first line of the file nobody knows the columns; it is the same in every file and asked for once.
const TAIL = 400000;
let head;
async function lastReadings(url) {
  head ??= get(url, { Range: 'bytes=0-9999' }).then((text) => text.slice(0, text.indexOf('\n')));
  // A station that fails must not take the first line from the others.
  const columns = await head.catch((err) => ((head = undefined), Promise.reject(err)));
  const text = await get(url, { Range: `bytes=-${TAIL}` });
  // Cut in the middle of a line, or whole when the file is small.
  return `${columns}${text.slice(text.indexOf('\n'))}`;
}

// One station's measurements beside the forecasts of `models` for its place: `rows` of [seconds, measured, values].
// `whole` reads the full files, for looking back further than about two weeks.
export async function compare(id, start, end, models, { whole = false } = {}) {
  const years = [...new Set([start.slice(0, 4), end.slice(0, 4)])];
  const texts = [];
  for (const year of years) {
    const url = `https://www.ncei.noaa.gov/oa/global-historical-climatology-network/hourly/access/by-year/${year}/psv/GHCNh_${id}_${year}.psv`;
    // A new year's file appears some days late.
    texts.push(await (whole ? get(url) : lastReadings(url)).catch((err) => (years.length > 1 ? null : Promise.reject(err))));
  }
  const parts = texts.filter(Boolean).map(readStation);
  const place = parts.find((p) => p.place)?.place;
  if (!place) throw new Error('no readings');
  const measured = new Map(parts.flatMap((p) => [...p.measured]));
  const [from, to] = [Date.parse(start), Date.parse(end) + 24 * HOUR];
  if (![...measured.keys()].some((at) => at >= from && at < to)) throw new Error('no readings lately');
  const query = new URLSearchParams({
    latitude: place.lat, longitude: place.lon, elevation: Math.round(place.elevation),
    hourly: 'temperature_2m_previous_day1', models: models.join(','), start_date: start, end_date: end, timeformat: 'unixtime',
  });
  const { hourly } = JSON.parse(await get(`https://previous-runs-api.open-meteo.com/v1/forecast?${query}`));
  const rows = hourly.time.map((t, i) => [t, measured.get(t * 1000), ...models.map((m) => hourly[`temperature_2m_previous_day1_${m}`]?.[i] ?? NaN)]);
  return { measured, hourly, rows: rows.filter(([, real]) => real !== undefined) };
}

async function main(folder, back) {
  const file = `${folder}/scores.json`;
  let all = {};
  try {
    all = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
  const days = Number(back) || (Object.keys(all).length ? 10 : 92);
  const date = (ms) => new Date(ms).toISOString().slice(0, 10);
  const [start, end] = [date(Date.now() - days * 24 * HOUR), date(Date.now() - 24 * HOUR)];
  const failed = [];

  for (const station of STATIONS) {
    try {
      const { measured, hourly } = await compare(station.id, start, end, SCORED, { whole: true });
      const scored = score(measured, hourly);
      // Days are replaced, not added to, so running twice changes nothing.
      all[station.name] = { ...all[station.name], ...scored };
      console.log(`${station.name}: ${Object.keys(scored).length} days`);
    } catch (err) {
      failed.push(station.name);
      console.error(`${station.name}: ${err.message}`);
    }
  }
  if (failed.length === STATIONS.length) throw new Error('No station could be scored');
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, JSON.stringify(all));
  writeFileSync(`${folder}/README.md`, report(all));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2] ?? 'scores', process.argv[3]);
