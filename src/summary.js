// One line about the whole country, from the grid of the layer that is on.
import { LAPSE, gridPoints, sampleAt } from './field.js';
import { BOUNDS } from './bounds.js';
import { inCountry } from './country.js';
import { hourAt, timeParts } from './overlay.js';
import { TOWNS } from './towns.js';
import { groundAt } from './ground.js';
import { num, temp } from './format.js';
import { prefs, t } from './i18n.js';

const WET_MM = 0.1;
// So much of a region must be wet before the region is named.
const SHARE = 0.25;

export function regionOf(lat, lon) {
  const u = (lon - BOUNDS.west) / (BOUNDS.east - BOUNDS.west) - 0.5;
  const v = 0.5 - (lat - BOUNDS.south) / (BOUNDS.north - BOUNDS.south);
  if (Math.abs(u) < 0.17 && Math.abs(v) < 0.17) return 'centre';
  return Math.abs(u) > Math.abs(v) ? (u < 0 ? 'west' : 'east') : v < 0 ? 'north' : 'south';
}

// Grid points inside the country, by region.
const POINTS = (box) => gridPoints(box).map((p, i) => ({ ...p, i })).filter((p) => inCountry(p.lat, p.lon)).map((p) => ({ i: p.i, region: regionOf(p.lat, p.lon) }));

// { state, regions, time, hours }: 'unknown' (no data), 'dry', 'few' (wet somewhere, but no region counts as wet), 'starts' (when and where first) or 'now' (where, and when it ends).
export function rainOutlook(field, now) {
  const points = POINTS(field.box);
  const wetIn = (h) => ['north', 'south', 'east', 'west', 'centre'].filter((region) => {
    const all = points.filter((p) => p.region === region);
    return all.length && all.filter((p) => field.values[h][p.i] >= WET_MM).length >= all.length * SHARE;
  });
  const start = hourAt(field, now);
  // Only the hours up to the first gap in the data are spoken about.
  const ahead = field.times.map((_, h) => h).slice(start);
  const gap = ahead.findIndex((h) => !points.length || points.some((p) => field.values[h][p.i] === null));
  const hours = gap < 0 ? ahead : ahead.slice(0, gap);
  if (!hours.length) return { state: 'unknown' };
  const first = hours.find((h) => wetIn(h).length);
  if (first === undefined) return { state: hours.some((h) => points.some((p) => field.values[h][p.i] >= WET_MM)) ? 'few' : 'dry', hours: hours.length };
  if (first > start) return { state: 'starts', regions: wetIn(first), time: field.times[first] };
  const end = hours.find((h) => !wetIn(h).length);
  return { state: 'now', hours: hours.length, regions: wetIn(first), time: end === undefined ? null : field.times[end] };
}

const where = (regions) => {
  if (regions.length >= 4) return t('inMost');
  const names = regions.map((r) => t(`in_${r}`));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t('and')} ${names.at(-1)}` : names[0];
};
// "tomorrow around 16:00", small letters inside a sentence.
function moment(ms, until = false) {
  // The line is only written for Macedonia, so in its time.
  const { day, time, zone } = timeParts(ms, true);
  const known = [t('today'), t('tomorrow')].includes(day);
  const word = known || prefs.lang === 'mk' ? day.toLowerCase() : day;
  return t('around', { day: known || until ? word : t('onDay', { day: word }), time: zone ? `${time} ${zone}` : time });
}

export function summaryText(measure, field, ground, now = Date.now()) {
  if (measure === 'rain') {
    const o = rainOutlook(field, now);
    if (o.state === 'unknown') return '';
    if (o.state === 'dry') return t('sumDry', { h: o.hours });
    if (o.state === 'few') return t('sumFew', { h: o.hours });
    if (o.state === 'starts') return t('sumStarts', { where: where(o.regions), when: moment(o.time) });
    return o.time ? t('sumUntil', { where: where(o.regions), when: moment(o.time, true) }) : t('sumNow', { where: where(o.regions), h: o.hours });
  }
  const start = hourAt(field, now);
  if (measure === 'chance') {
    let top = null;
    // Worked out once: asking for each hour anew made this line take 48 times as long.
    const points = POINTS(field.box);
    for (let h = start; h < field.times.length; h++) {
      for (const { i, region } of points) {
        const value = field.values[h][i];
        if (value !== null && (!top || value > top.value)) top = { value, region, time: field.times[h] };
      }
    }
    return top ? t('sumChance', { value: `${num(top.value)}%`, where: where([top.region]), when: moment(top.time) }) : '';
  }
  // Temperature: the warmest and the coldest town of the next 24 hours.
  let [high, low] = [null, null];
  for (let h = start; h < Math.min(field.times.length, start + 24); h++) {
    for (const [en, mk, lat, lon] of TOWNS) {
      const sea = sampleAt(field, field.values[h], lat, lon);
      if (sea === null || !ground) continue;
      const value = sea - LAPSE * groundAt(ground, field, lat, lon);
      const here = { value, name: prefs.lang === 'mk' ? mk : en };
      if (!high || value > high.value) high = here;
      if (!low || value < low.value) low = here;
    }
  }
  return high ? t('sumTemp', { high: temp(high.value), warm: high.name, low: temp(low.value), cold: low.name, h: 24 }) : '';
}
