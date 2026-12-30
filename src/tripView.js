// The trip planner in the panel: a route through saved places, and for each day whether to go and when to start (trip.js).
import { todayIndex } from './forecast.js';
import { coordLabel, dayName, escapeHtml, hourLabel, num, rainWithUnit, snowWithUnit, temp, windWithUnit } from './format.js';
import { prefs, t } from './i18n.js';
import { glyph } from './icons.js';
import { keptText } from './render.js';
import { planTrip } from './trip.js';

export const MAX_STOPS = 6;
export const MAX_HOURS = 48;
const LEVELS = ['tripGood', 'tripFine', 'tripCare', 'tripNo'];
const SURE = { fair: 'tripFair', rough: 'tripRough' };
const VALUE = {
  gusts: windWithUnit, rain: rainWithUnit, snow: snowWithUnit, fall: rainWithUnit, heat: temp, cold: temp, feels: temp, rainTotal: rainWithUnit, snowTotal: snowWithUnit, fallTotal: rainWithUnit, thunder: num, ice: num,
};
const WORDS = {
  gusts: 'tGusts', rain: 'tRain', snow: 'tSnow', fall: 'tFall', feels: 'tFeels', rainTotal: 'tRainTotal', snowTotal: 'tSnowTotal', fallTotal: 'tFallTotal', thunder: 'tThunder', ice: 'tIce', fog: 'tFog', dark: 'tDark',
};

const hour = (value, most) => Math.min(most, Math.max(0, Number(String(value).replace(',', '.')) || 0));

// A new trip starts and ends at the first place.
// The same places in the same order, under their names of now: the stops point at them by number.
export const relabel = (places, now) => places.map((p) => now.find((n) => n.lat === p.lat && n.lon === p.lon) ?? p);

// What a trip was planned for. While the form differs from it, the plan is not made anew behind the person's back.
export const asked = ({ stops, from, to }) => JSON.stringify([stops.map((s) => [s.at, s.after]), from, to]);

export const newTrip = (places) => ({
  places, stops: [{ at: 0, after: 0 }, { at: Math.min(1, places.length - 1), after: 3 }, { at: 0, after: 6 }], from: 5, to: 14, state: 'new', days: [],
});

// What stands in the form now. The first stop is the start itself.
export function readTrip(trip, data) {
  const at = data.getAll('at').map(Number);
  const after = data.getAll('after').map((v) => hour(v, MAX_HOURS));
  return { ...trip, stops: at.map((place, i) => ({ at: place, after: i ? after[i - 1] : 0 })), from: Math.round(hour(data.get('from'), 23)), to: Math.round(hour(data.get('to'), 23)) };
}

export function renderTripHead() {
  return `<header class="where"><button class="back" type="button" aria-label="${t('tripBack')}">${glyph('next')}</button><div class="place"><span class="elev">${t('trip')}</span></div><button class="close" type="button" aria-label="${t('close')}">${glyph('close')}</button></header>`;
}

const reason = ({ id, value, stop, time }) => {
  const amount = value === null ? '' : VALUE[id](value);
  return `<li>${WORDS[id] ? t(WORDS[id], { value: amount }) : amount} <span>${escapeHtml(stop)}, ${hourLabel(time)}</span></li>`;
};

// The strip is narrow: a bare hour, on the clock chosen, and with many starts only every third one.
function startLabel(time, i, count) {
  if (count > 16 && i % 3) return '&nbsp;';
  const hour = Number(time.slice(11, 13));
  // On the 12-hour clock morning and evening share their numbers, so each says which it is, under the number.
  return prefs.clock === 'h12' ? `${hour % 12 || 12}<small>${t(hour < 12 ? 'amShort' : 'pmShort')}</small>` : time.slice(11, 13);
}

function dayRow(day, away) {
  const name = dayName(day.date, away);
  if (!day.best) return `<li><h3>${name}</h3><p>${t('tripUnknown')}</p></li>`;
  const { from, to } = day.window;
  const start = !day.go ? t('tripAnyHour') : from === to ? t('tripStartAt', { time: hourLabel(from) }) : t('tripStart', { from: hourLabel(from), to: hourLabel(to) });
  const more = [day.best.doubt ? 'tripDoubt' : null, day.aged ? 'tripAged' : SURE[day.sure]].filter(Boolean).map((key) => t(key)).join(' ');
  return (
    `<li><h3>${name}</h3><p class="verdict l${day.best.level}"><i aria-hidden="true"></i><b>${t(LEVELS[day.best.level])}</b> ${start}</p>` +
    (day.best.reasons.length ? `<ul class="why-day">${day.best.reasons.map(reason).join('')}</ul>` : '') +
    (more ? `<p class="note">${more}</p>` : '') +
    `<div class="starts" aria-hidden="true">${day.starts.map((s, i) => `<span class="l${s.level}">${startLabel(s.time, i, day.starts.length)}</span>`).join('')}</div></li>`
  );
}

function answer({ state, days, first, keptAt, why }) {
  if (state === 'busy') return `<p class="status">${t('fetching')}</p>`;
  if (state === 'failed') return `<p class="status">${why ? escapeHtml(why()) : t('failed')}</p>`;
  if (state !== 'done') return '';
  const today = todayIndex(first);
  const kept = keptAt ? `<p class="kept"><span>${keptText(keptAt, globalThis.navigator?.onLine === false ? 'offline' : 'old')}</span></p>` : '';
  return `<h2>${t('tripDays')}</h2>${kept}<ul class="trip-days">${days.map((d) => dayRow(d, first.dailyTimes.indexOf(d.date) - today)).join('')}</ul>`;
}

export function renderTrip(trip) {
  const { places, stops, from, to } = trip;
  if (places.length < 2) return `<p class="status">${t('tripFew')}</p>`;
  const choice = (at) => places.map((p, i) => `<option value="${i}"${i === at ? ' selected' : ''}>${escapeHtml(p.title)}</option>`).join('');
  const rows = stops.map((s, i) => (
    `<li><select name="at" aria-label="${t('tripStop', { n: i + 1 })}">${choice(s.at)}</select>` +
    (i ? `<label><span class="unseen">${t('tripAfter')}</span>+<input name="after" type="number" inputmode="decimal" min="0" max="${MAX_HOURS}" step="0.5" value="${s.after}" /> ${t('tripH')}</label>` +
      `<button type="button" class="less" data-i="${i}" aria-label="${t('remove')} ${t('tripStop', { n: i + 1 })}"${stops.length < 2 ? ' disabled' : ''}>${glyph('trash')}</button>` : `<span class="begin">${t('tripBegin')}</span>`) + `</li>`
  ));
  return (
    `<form class="trip"><p class="note">${t('tripHow')}</p><ol class="stops">${rows.join('')}</ol>` +
    (stops.length < MAX_STOPS ? `<button type="button" class="more-stops">${t('tripAdd')}</button>` : '') +
    `<div class="between"><label>${t('tripFrom')} <input name="from" type="number" inputmode="numeric" min="0" max="23" value="${from}" /></label><label>${t('to')} <input name="to" type="number" inputmode="numeric" min="0" max="23" value="${to}" /></label></div>` +
    `<button type="submit" class="find">${t('tripPlan')}</button></form><div role="status">${answer(trip)}</div><p class="note">${t('tripLimits')}</p>`
  );
}

// The places a route can go through: the saved ones, and the one that is open.
export const tripPlaces = (spots, pick, titleOf) => [...spots, ...(pick && !spots.some((s) => s.lat.toFixed(4) === pick.lat.toFixed(4) && s.lon.toFixed(4) === pick.lon.toFixed(4)) ? [pick] : [])]
  .map((s) => ({ lat: s.lat, lon: s.lon, height: s.height ?? null, title: titleOf(s) || coordLabel(s.lat, s.lon) }));

// `forecastFor` gives the forecast of a place as { parsed, at, kept }: when it was made, and whether it is one kept from
// earlier because a new one could not be had. Each place is asked for once.
export async function answerTrip(trip, forecastFor, now = Date.now()) {
  // What was asked for is read now: the form may change while the forecasts are on their way.
  const { places, stops: asked, from, to } = trip;
  const used = [...new Set(asked.map((s) => s.at))];
  const found = new Map(await Promise.all(used.map(async (at) => [at, await forecastFor(places[at])])));
  const stops = asked.map((s) => ({ name: places[s.at].title, parsed: found.get(s.at).parsed, after: s.after }));
  const first = [...stops].sort((a, b) => a.after - b.after)[0].parsed;
  const oldest = (all) => (all.length ? Math.min(...all.map((f) => f.at)) : null);
  const all = [...found.values()];
  return { ...trip, state: 'done', first, keptAt: oldest(all.filter((f) => f.kept)), days: planTrip(stops, now, { from, to, read: oldest(all) }) };
}
