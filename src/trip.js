// The weather along a planned trip, by fixed rules: when to start, when not to go, and which route.
// A stop is { name, parsed, after }: a place, its forecast, and the hours from the start until it is reached.
import { hourFrom, median, modelsOf, placeTime } from './forecast.js';
import { fallEither } from './warnings.js';
import { codesAt, kindOf } from './weather.js';

const HOUR = 3600000;
// The steps, in hours, in which rain and snow along the way are added up.
const PART = 0.5;

// From which value an hour is worth a note (1), needs care (2) or speaks against going (3).
// Gusts, heat, cold and the totals use the limits of the app's own warnings for care and against.
export const LIMITS = {
  gusts: { variable: 'wind_gusts_10m', steps: [40, 60, 90] },
  rain: { steps: [0.3, 4, 10] },
  snow: { steps: [0.2, 1, 3] },
  heat: { variable: 'temperature_2m', steps: [30, 35, 40] },
  cold: { variable: 'temperature_2m', steps: [0, -10, -20], below: true },
  feels: { variable: 'apparent_temperature', steps: [-10, -20, -30], below: true },
};
const SHARES = { thunder: (c) => c >= 95, ice: (c) => [56, 57, 66, 67].includes(c) };
// What falls in 24 hours, from which it needs care or speaks against going.
const TOTALS = { rainTotal: ['mm', [30, 60]], snowTotal: ['cm', [10, 30]] };
// Where nothing tells rain from snow: danger only when it would be one either way, else care as soon as one of them asks for it.
const eitherWay = (rain, snow) => (Math.min(rain, snow) === 3 ? 3 : Math.min(2, Math.max(rain, snow)));
// Without these from at least three models nothing is said: no thunder in the data is not the same as no thunder.
const NEEDED = ['temperature_2m', 'precipitation', 'wind_gusts_10m'];
const LEAST = 3;

const levelOf = ({ steps, below }, value) => (value === null ? 0 : steps.filter((s) => (below ? value <= s : value >= s)).length);

// One hour at one place. `level` is null when the forecast does not reach it: unknown is not good weather.
// `doubt` tells that at least a quarter of the models see it worse than the middle, badly enough to need care.
export function rateHour(parsed, index) {
  const least = Math.min(LEAST, modelsOf(parsed).length);
  const codes = index < 0 ? [] : codesAt(parsed, index);
  if (codes.length < least || NEEDED.some((v) => hourFrom(parsed, v, index).count < least)) return { level: null, reasons: [], doubt: false };
  const reasons = [];
  let doubt = false;
  // Rain amounts count melted snow too, so only what falls as water is judged as rain.
  const [asRain, asSnow] = fallEither(parsed, index + 1);
  const either = eitherWay(levelOf(LIMITS.rain, median(asRain.mm)), levelOf(LIMITS.snow, median(asSnow.cm)));
  // What is surely rain and surely snow. An amount that can be both only counts as "rain or snow".
  const fall = { rain: asSnow.mm, snow: asRain.cm };
  for (const [id, limit] of Object.entries(LIMITS)) {
    const values = fall[id] ?? hourFrom(parsed, limit.variable, index).values.map((v) => v.value);
    const value = fall[id] ? median(values) : hourFrom(parsed, limit.variable, index).value;
    const level = levelOf(limit, value);
    if (level) reasons.push({ id, level, value });
    const worst = { rain: asRain.mm, snow: asSnow.cm }[id] ?? values;
    const worse = worst.filter((v) => levelOf(limit, v) > Math.max(level, fall[id] ? either : 0, 1)).length;
    if (worse >= 2 && worse * 4 >= worst.length) doubt = true;
  }
  if (either > Math.max(0, ...reasons.filter((r) => fall[r.id]).map((r) => r.level))) reasons.push({ id: 'fall', level: either, value: median(asRain.mm) });
  for (const [id, match] of Object.entries(SHARES)) {
    const n = codes.filter(match).length;
    const share = n / Math.max(codes.length, 1);
    if (n >= 2 && share >= 0.4) reasons.push({ id, level: share >= 0.6 ? 3 : 2, value: Math.round(share * 100) });
    else if (n >= 2 && share >= 0.25) doubt = true;
  }
  const fog = codes.filter((c) => kindOf(c) === 'fog').length;
  if (fog * 2 >= codes.length && fog) reasons.push({ id: 'fog', level: 1, value: null });
  const light = modelsOf(parsed).map((m) => parsed.hourly.is_day?.[m]?.[index]);
  if (median(light) === 0) reasons.push({ id: 'dark', level: 1, value: null });
  return { level: Math.max(0, ...reasons.map((r) => r.level)), reasons, doubt, mm: median(asSnow.mm), cm: median(asRain.cm), mmMost: median(asRain.mm), cmMost: median(asSnow.cm) };
}

const momentOf = (parsed, i) => parsed.moments[i] ?? Date.parse(`${parsed.times[i]}Z`);

function hourAt(parsed, ms) {
  const first = momentOf(parsed, 0);
  const i = Math.floor((ms - first) / HOUR);
  return i >= 0 && i < parsed.times.length ? i : -1;
}

// The whole trip for one start. Each half hour on the way is judged at the stop that is nearest in time.
export function rateStart(stops, start) {
  const end = stops.at(-1).after;
  const known = new Map(stops.map((s) => [s, new Map()]));
  const look = (stop, after) => {
    const index = hourAt(stop.parsed, start + after * HOUR);
    if (!known.get(stop).has(index)) known.get(stop).set(index, { stop: stop.name, time: stop.parsed.times[index] ?? null, ...rateHour(stop.parsed, index) });
    return known.get(stop).get(index);
  };
  const nearest = (after) => stops.reduce((best, s) => (Math.abs(s.after - after) < Math.abs(best.after - after) ? s : best));
  const whole = Array.from({ length: Math.ceil(end) + 1 }, (_, h) => Math.min(h, end));
  // Every stop is also judged at the moment it is reached, such as a summit between two whole hours. Two stops can share a name.
  // What falls is added up over the way itself, half an hour at a time, and ends with the arrival.
  const parts = [];
  for (let from = 0; from < end; from += PART) {
    const long = Math.min(PART, end - from);
    const h = look(nearest(from + long / 2), from + long / 2);
    parts.push({ h, ...Object.fromEntries(['mm', 'cm', 'mmMost', 'cmMost'].map((unit) => [unit, h[unit] * long])) });
  }
  // The same hour at the same stop counts once. The hours between two stops count too: a ridge can be dangerous until just before it is reached.
  const hours = [...new Set([...whole.map((after) => look(nearest(after), after)), ...stops.map((s) => look(s, s.after)), ...parts.map((p) => p.h)])];
  if (hours.some((h) => h.level === null)) return { start, level: null, score: Infinity, reasons: [], doubt: false };
  // Steady rain can be harmless in every single hour and still too much for a day.
  const added = [];
  const total = (unit, steps) => {
    const sums = parts.map(({ h }, i) => ({ h, sum: parts.slice(i, i + 24 / PART).reduce((s, x) => s + x[unit], 0) }));
    const top = sums.reduce((a, b) => (b.sum > a.sum ? b : a), { sum: 0 });
    const over = steps.filter((s) => top.sum >= s).length;
    return { level: over && over + 1, value: top.sum, stop: top.h?.stop, time: top.h?.time };
  };
  for (const [id, [unit, steps]] of Object.entries(TOTALS)) {
    const sure = total(unit, steps);
    if (sure.level) added.push({ id, ...sure });
  }
  const [rain, snow] = Object.values(TOTALS).map(([unit, steps]) => total(`${unit}Most`, steps));
  const either = eitherWay(rain.level, snow.level);
  if (either > Math.max(0, ...added.map((r) => r.level))) added.push({ id: 'fallTotal', ...rain, level: either });
  const worst = new Map(added.map((r) => [r.id, r]));
  for (const h of hours) {
    for (const r of h.reasons) {
      const known = worst.get(r.id);
      if (!known || r.level > known.level) worst.set(r.id, { ...r, stop: h.stop, time: h.time });
    }
  }
  return {
    start,
    level: Math.max(...hours.map((h) => h.level), ...added.map((r) => r.level)),
    // One dangerous hour outweighs any number of merely unpleasant ones.
    score: [{ reasons: added }, ...hours].reduce((sum, h) => sum + h.reasons.reduce((s, r) => s + [0, 1, 10, 100][r.level], 0), 0),
    reasons: [...worst.values()].sort((a, b) => b.level - a.level),
    doubt: hours.some((h) => h.doubt),
  };
}

// Forecasts get weaker with every day: said in words, not as a made-up number.
export const surenessOf = (day) => (day <= 2 ? 'good' : day <= 4 ? 'fair' : 'rough');

// Every day with its best start. `from` and `to` are the hours of the day in which the trip may begin, at the first stop;
// 20 to 4 is the evening and the early morning of the same date. `read` is when the oldest of the forecasts was made: how sure
// a day is depends on that, and `aged` tells that it is less sure than it would be with a new forecast.
export function planTrip(stops, now, { from = 5, to = 18, days = 7, read = now } = {}) {
  if (!stops.length) return [];
  const may = (hour) => (from <= to ? hour >= from && hour <= to : hour >= from || hour <= to);
  const route = [...stops].sort((a, b) => a.after - b.after);
  const home = route[0].parsed;
  const out = [];
  for (const date of [...new Set(home.times.map((t) => t.slice(0, 10)))]) {
    const starts = [];
    let ahead = false;
    home.times.forEach((t, i) => {
      const hour = Number(t.slice(11, 13));
      if (t.slice(0, 10) !== date || !may(hour) || momentOf(home, i) < now) return;
      ahead = true;
      const rated = rateStart(route, momentOf(home, i));
      if (rated.level !== null) starts.push({ ...rated, time: t });
    });
    if (!ahead) continue;
    if (out.length === days) break;
    const best = starts.reduce((a, b) => (a && (a.level < b.level || (a.level === b.level && a.score <= b.score)) ? a : b), null);
    // The hours around the best start that are just as safe and nearly as pleasant.
    let window = null;
    if (best) {
      const alike = (s) => s && s.level === best.level && s.score <= best.score + 2;
      let [a, b] = [starts.indexOf(best), starts.indexOf(best)];
      while (alike(starts[a - 1]) && starts[a].start - starts[a - 1].start === HOUR) a--;
      while (alike(starts[b + 1]) && starts[b + 1].start - starts[b].start === HOUR) b++;
      window = { from: starts[a].time, to: starts[b].time };
    }
    const sureFrom = (ms) => surenessOf(Math.round((Date.parse(date) - Date.parse(placeTime(home, ms).slice(0, 10))) / (24 * HOUR)));
    const sure = sureFrom(Math.min(read, now));
    out.push({ date, best, window, go: best === null ? null : best.level < 3, sure, aged: sure !== sureFrom(now), starts });
  }
  return out;
}

// Routes for the same day, best first. A route without a forecast comes last.
export function compareRoutes(plans, date) {
  const best = (p) => p.days.find((d) => d.date === date)?.best ?? null;
  return plans.map((p) => ({ name: p.name, best: best(p) })).sort((a, b) =>
    (a.best === null) - (b.best === null) || (a.best && (a.best.level - b.best.level || a.best.score - b.best.score)) || 0);
}
