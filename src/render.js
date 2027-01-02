import { inScript } from './latin.js';
import { consensusAt, agreement, hourFrom, HOUR_BEFORE, isCurrent, nowIndex, placeTime, todayIndex, modelsOf } from './forecast.js';
import { UPDATES } from './updates.js';
import { codeFrom, skyAt, kindOf, isWet, compass } from './weather.js';
import { findWarnings, hoursKnown, outlook, wetSpells } from './warnings.js';
import { colour } from './field.js';
import { icon, glyph, starsFor, sunAt } from './icons.js';
import { SNOW_CM, WET_MM } from './runs.js';
import {
  MODEL_LABEL, agreementText, temp, num, wind, windWithUnit, toTemp, toWind, rainWithUnit, rainAmount, rainNumber, snowWithUnit, pressureWithUnit, distanceWithUnit,
  elevationLabel, coordLabel, dayName, shortDay, escapeHtml,
  clockText, hourLabel,
} from './format.js';
import { t, prefs, CHOICES } from './i18n.js';

export const HOURS_SHOWN = 24;

const skyWord = (kind) => t(kind === 'rain' ? 'skyRain' : kind === 'snow' ? 'skySnow' : kind);
const direction = (degrees) => t('directions').split(',')[compass(degrees)];
const closeButton = () => `<button class="close" type="button" aria-label="${t('close')}">${glyph('close')}</button>`;
export const saveLabel = (saved, kept = true) => `${glyph('star')}${t(saved ? (kept ? 'saved' : 'savedNow') : 'save')}`;

export const SPOT_TABS = ['now', 'week', 'fortnight'];
const TAB_TEXT = { now: 'tabNow', week: 'tabWeek', fortnight: 'tabFortnight' };

// The fixed top of the panel: which spot this is, and its three tabs. The models are a view without a tab.
export function spotTitle({ name, own, mine, near }) {
  if (own) return name;
  if (mine) return t('locate');
  return (name ? inScript(name, prefs.lang) : null) ?? (near ? (near.at ? near.name : t('nearPlace', { place: near.name })) : t('spot'));
}

export function renderHead({ lat, lon, elevation, ...spot }, saved, tab, kept) {
  const known = elevation !== null && elevation !== undefined;
  const title = spotTitle(spot);
  const under = known ? `${elevationLabel(elevation)}, ${coordLabel(lat, lon)}` : coordLabel(lat, lon);
  return (
    `<header class="where"><div class="place"><span class="elev">${escapeHtml(title)}</span><span class="coords">${escapeHtml(under)}</span></div>` +
    (saved === null ? '' : `<button class="save" type="button" aria-pressed="${saved}">${saveLabel(saved, kept)}</button>`) +
    closeButton() +
    `</header>` +
    `<nav class="seg${SPOT_TABS.includes(tab) ? '' : ' none'}" style="--at:${Math.max(0, SPOT_TABS.indexOf(tab))}">` +
    SPOT_TABS.map((id) => `<button type="button" data-tab="${id}" aria-current="${id === tab}">${t(TAB_TEXT[id])}</button>`).join('') +
    `</nav>`
  );
}

export function renderLoading() {
  return `<div class="hero loading"><p>${t('fetching')}</p></div>`;
}

// The reason behind a reached limit, for who wants to know.
export const renderWhy = () => `<details class="why"><summary>${t('why')}</summary><p>${t('whyBusy')}</p></details>`;

export function renderError(message, busy = false) {
  return `<p class="status">${escapeHtml(message)}</p>${busy ? renderWhy() : ''}<button class="retry" type="button">${t('retry')}</button>`;
}

// Says that the forecast below is an earlier one, and from when.
// `why` is 'busy' while a new one is still on its way, 'offline', or 'old' when it could not be had.
export function keptText(at, why, now = Date.now()) {
  const [then, today] = [new Date(at), new Date(now)];
  const clock = clockText(`${String(then.getHours()).padStart(2, '0')}:${String(then.getMinutes()).padStart(2, '0')}`);
  const time = then.toDateString() === today.toDateString() ? clock : `${then.getDate()} ${t('months').split(',')[then.getMonth()]}, ${clock}`;
  return t({ busy: 'keptBusy', offline: 'keptOffline', old: 'keptOld' }[why], { time });
}

export function renderKept(at, why, now = Date.now()) {
  return `<p class="kept" role="status"><span>${keptText(at, why, now)}</span>${why === 'busy' ? '' : `<button class="retry" type="button">${t('retry')}</button>`}</p>`;
}

// A dot in the agreement colour and the count. Deliberately quiet. It opens the comparison of models.
// Where it cannot be tapped through to the comparison, as in the window of an hour, it is only read.
function agreeLine(a, plain = false) {
  if (a.level === 'unknown') return `<p class="agree">${agreementText(a)}</p>`;
  const dot = '<span class="dot" aria-hidden="true"></span>';
  if (plain) return `<p class="agree ${a.level}">${dot}${agreementText(a)}</p>`;
  return `<button type="button" class="agree ${a.level}">${dot}${agreementText(a)}${glyph('next', 14)}</button>`;
}

const range = (values) => (values.length > 1 ? `${temp(Math.min(...values))} ${t('to')} ${temp(Math.max(...values))}` : '');
const hhmm = (iso) => (iso ? hourLabel(iso) : '–');

// Days from today at the place, or null for a day the forecast does not have.
function dayAt(parsed, iso, now) {
  const today = parsed.dailyTimes[todayIndex(parsed, now)];
  // Counted from the dates: the hours reach one day past the days that are listed.
  return today ? Math.round((Date.parse(iso.slice(0, 10)) - Date.parse(today)) / 86400000) : null;
}

function when(parsed, iso) {
  const d = dayAt(parsed, iso);
  return `${d === null ? '' : dayName(iso.slice(0, 10), d)} ${hhmm(iso)}`;
}

// The same inside a sentence, always with the day, so tomorrow's 16:00 is never read as today's.
export function whenInText(parsed, iso) {
  const d = dayAt(parsed, iso);
  return d === 0 || d === 1 ? t(d ? 'tomorrowAt' : 'todayAt', { time: hhmm(iso) }) : hhmm(iso);
}

// A gust is the fastest the wind gets, so it is "up to" a speed. With no figure there is only a dash.
const gustsText = (value, shown) => (value === null ? `${t('gusts')} –` : `${t('gustsTo')} ${shown}`);

const WARNING_TITLES = { gusts: 'wGusts', rain: 'wRain', snow: 'wSnow', fall: 'wFall', heat: 'wHeat', cold: 'wCold' };

function warningText(w) {
  const title = WARNING_TITLES[w.id] ?? `${w.id}${w.level === 3 ? 'Likely' : 'Possible'}`;
  const peak = {
    gusts: () => t('upTo', { value: windWithUnit(w.peak) }),
    rain: () => `${t('upTo', { value: rainWithUnit(w.peak) })} ${t('in24')}`,
    snow: () => `${t('upTo', { value: snowWithUnit(w.peak) })} ${t('in24')}`,
    fall: () => `${t('upTo', { value: rainWithUnit(w.peak) })} ${t('in24')}`,
    heat: () => t('upTo', { value: temp(w.peak) }),
    cold: () => temp(w.peak),
  }[w.id];
  return { title: t(title), peak: peak ? peak() : t('upToModels', { n: w.peak }) };
}

// Up to three periods, then how many more there are.
function periodsText(parsed, periods) {
  const shown = periods.slice(0, 3).map(({ from, to }) => (from === to ? when(parsed, from) : `${when(parsed, from)} ${t('to')} ${from.slice(0, 10) === to.slice(0, 10) ? hhmm(to) : when(parsed, to)}`));
  return shown.join(', ') + (periods.length > 3 ? ` +${periods.length - 3}` : '');
}

function warningsBlock(parsed, start) {
  const list = findWarnings(parsed, start);
  if (!list.length) return '';
  return (
    `<ul class="warnings">` +
    list
      .map((w) => {
        const { title, peak } = warningText(w);
        return (
          `<li class="level${w.level}"><span class="mark" aria-hidden="true">!</span><div><strong>${title}</strong>` +
          `<span>${periodsText(parsed, w.periods)} · ${peak}</span></div></li>`
        );
      })
      .join('') +
    `</ul><p class="note">${t('notOfficial')}</p>`
  );
}

// The next 24 hours in three short lines.
function comingBlock(parsed, start) {
  const o = outlook(parsed, start);
  const what = o.wet.snow ? 'snow' : o.wet.light ? 'drizzle' : 'rain';
  // Today the hour alone: "until today 18:00" does not read as a sentence, least of all in Macedonian.
  const hour = o.wet.time && (dayAt(parsed, o.wet.time) === 1 ? t('tomorrowHour', { time: hhmm(o.wet.time) }) : hhmm(o.wet.time));
  const wet = !o.known ? t('rainUnknown') : o.wet.time
    ? t(`${what}${o.wet.now ? 'Until' : 'From'}`, { time: hour })
    : t(o.wet.now ? `${what}On` : 'dry');
  return (
    `<section class="coming"><h2>${t('coming')}</h2><ul>` +
    `<li class="c-rain">${o.known || o.wet.now ? icon(o.wet.time || o.wet.now ? what : 'clear', false, 24) : '<i></i>'}<span>${wet}</span></li>` +
    (o.gust ? `<li class="c-wind"><i>${glyph('wind', 20)}</i><span>${t('gustPeak', { value: windWithUnit(o.gust.value), time: whenInText(parsed, o.gust.time) })}</span></li>` : '') +
    (o.low ? `<li class="c-low"><i>${glyph('down', 20)}</i><span>${t('lowest', { value: temp(o.low.value), time: whenInText(parsed, o.low.time) })}</span></li>` : '') +
    `</ul></section>`
  );
}

// The chance of rain and the chance of snow, each as the share of forecasts that expect it. They are never put
// together as "rain or snow": only what is expected gets a number, and when both are, each has its own.
export function renderRuns(runs, degrees = []) {
  if (!runs?.length) return '';
  const block = (title, amounts, text) =>
    `<h2>${t(title)}</h2><div class="runs-line"><b>${Math.round((amounts.length / runs.length) * 100)}%</b></div><p>${text}</p>`;
  const tensOf = (amounts) => Math.round((amounts.length / runs.length) * 10);
  const expected = [['runsRain', 'rain', rainAmount], ['runsSnow', 'snow', (mm) => snowWithUnit(mm * SNOW_CM)]]
    .map(([title, kind, write]) => ({ title, write, amounts: runs.map((run) => run[kind]).filter((mm) => mm >= WET_MM).sort((a, b) => a - b) }))
    .filter(({ amounts }) => tensOf(amounts) > 0);
  if (!expected.length) {
    // Nothing is expected. Where the temperature leaves no doubt what it would be, only that is named.
    const known = degrees.filter(Number.isFinite);
    const title = !known.length ? 'runsTitle' : Math.min(...known) >= 3 ? 'runsRain' : Math.max(...known) <= -1 ? 'runsSnow' : 'runsTitle';
    // Where it could be either, one word says what matters: dry. Neither rain nor snow needs naming.
    if (title === 'runsTitle') return `<h2>${t(title)}</h2><div class="runs-line"><b>${t('runsDry')}</b></div><p>${t('runsNone')}</p>`;
    return block(title, runs.filter((run) => run.rain + run.snow >= WET_MM), t('runsNoneOne'));
  }
  return expected
    .map(({ title, write, amounts }) => {
      const tens = tensOf(amounts);
      return block(title, amounts, `${t(tens === 10 ? 'runsAll' : 'runsLine', { n: tens })} ${t('runsAmount', { value: write(amounts[Math.floor(amounts.length / 2)]) })}`);
    })
    .join('');
}

// Set aside for now, to keep the panel short. Turn on to bring the drawing back.
const SHOW_FREEZING = false;

// Your height and the freezing level on one mountain, drawn to scale.
function freezingBlock(level, elevation) {
  if (level === null || elevation === null || elevation === undefined) return '';
  const top = Math.max(3000, level * 1.1, elevation * 1.1);
  const y = (m) => 100 - (Math.max(0, m) / top) * 88;
  const gap = Math.abs(level - elevation);
  // Both labels stay readable when the two heights nearly meet.
  const near = Math.abs(y(level) - y(elevation)) < 13;
  const labelY = near ? y(level) + (level >= elevation ? -13 : 13) : y(level);
  const slope = 'M0 100L38 74L62 80L104 40L122 50L160 12L196 46L214 40L262 82L284 76L320 100Z';
  return (
    `<section class="freeze"><h2>${t('freezing')}</h2>` +
    `<svg viewBox="0 0 320 104" role="img" aria-label="${escapeHtml(t(level >= elevation ? 'freezeAbove' : 'freezeBelow', { value: elevationLabel(gap) }))}">` +
    `<defs><clipPath id="cold"><rect x="0" y="0" width="320" height="${y(level).toFixed(1)}"/></clipPath></defs>` +
    `<path class="rock" d="${slope}"/><path class="ice" clip-path="url(#cold)" d="${slope}"/>` +
    `<line class="zero" x1="0" x2="320" y1="${y(level).toFixed(1)}" y2="${y(level).toFixed(1)}"/>` +
    `<text x="0" y="${(labelY - 4).toFixed(1)}">0° ${escapeHtml(elevationLabel(level))}</text>` +
    `<line class="me" x1="160" x2="250" y1="${y(elevation).toFixed(1)}" y2="${y(elevation).toFixed(1)}"/><circle class="me" cx="160" cy="${y(elevation).toFixed(1)}" r="5"/>` +
    `<text x="254" y="${(y(elevation) + 4).toFixed(1)}">${t('you')}</text></svg>` +
    `<p>${t(level >= elevation ? 'freezeAbove' : 'freezeBelow', { value: elevationLabel(gap) })}</p></section>`
  );
}

// Where the sun does not rise, both times are the same; where it does not set, they are a whole day apart.
function lit(rise, set) {
  if (!rise || !set) return false;
  const length = Date.parse(`${set}Z`) - Date.parse(`${rise}Z`);
  return length > 0 && length < 86400000;
}

// The moment a clock of the place shows a written time. Counted this way, a night on which the clocks change has
// its true length.
function momentOf(parsed, iso) {
  const written = Date.parse(`${iso}Z`);
  const near = written - parsed.utcOffsetSeconds * 1000;
  return near + written - Date.parse(`${placeTime(parsed, near)}Z`);
}

// Where the sun is between rising (0) and setting (1), or null when it is down, and the minutes until it next
// sets or rises, or null when the forecast does not say.
export function sunPlace(parsed, now = new Date()) {
  const moment = Math.floor(now.getTime() / 60000) * 60000;
  const of = (d) => ['sunrise', 'sunset'].map((v) => modelsOf(parsed).map((m) => parsed.daily[v]?.[m]?.[d]).find(Boolean));
  let day = todayIndex(parsed, now);
  // Far north and south the sun can set after midnight: until then it is still yesterday's.
  const [, last] = of(day - 1);
  if (last && momentOf(parsed, last) > moment && lit(...of(day - 1))) day -= 1;
  const [rise, set] = of(day);
  if (!rise || !set) return null;
  const [up, down] = [momentOf(parsed, rise), momentOf(parsed, set)];
  const at = lit(rise, set) && moment >= up && moment <= down ? (moment - up) / (down - up) : null;
  const next = at !== null ? set : moment < up ? rise : sunriseOn(parsed, day + 1);
  const left = next ? Math.round((momentOf(parsed, next) - moment) / 60000) : null;
  return { rise, set, length: lit(rise, set) ? Math.round((down - up) / 60000) : 0, at, left };
}

// Contour lines of a mountain, the horizon the sun travels over.
const RIDGE = [[0, 128], [40, 114], [72, 117], [118, 88], [142, 93], [180, 70], [232, 109], [262, 104], [306, 121], [348, 107], [390, 118]];
const ridge = (down) => RIDGE.reduce((d, [x, y], i) => {
  if (!i) return `M${x} ${y + down}`;
  const [px, py] = RIDGE[i - 1];
  const half = (x - px) / 2;
  return `${d}C${px + half} ${py + down} ${x - half} ${y + down} ${x} ${y + down}`;
}, '');

// How long the light lasts, or how long until it comes back, with the sun where it is on its way.
function sunBlock(sun) {
  if (!sun || sun.length <= 0) return '';
  const day = sun.at !== null;
  // A point of the arc M24 132 C80 8 310 8 366 132.
  const along = (k, p0, p1, p2, p3) => (1 - k) ** 3 * p0 + 3 * (1 - k) ** 2 * k * p1 + 3 * (1 - k) * k * k * p2 + k ** 3 * p3;
  const disc = day ? sunAt(+along(sun.at, 24, 80, 310, 366).toFixed(1), +along(sun.at, 132, 8, 8, 132).toFixed(1), 14) : '';
  return (
    `<section class="sunpath" aria-label="${t('sunTimes')}"><svg viewBox="0 0 390 150">` +
    // The mountain hides the sun and its way by cutting them off, not by covering them: a cover would show as a box.
    // Its lines fade out at both ends.
    `<defs><clipPath id="above"><path d="${ridge(0).replace('M', 'M-40 128L')}H430V-60H-40Z"/></clipPath>` +
    '<linearGradient id="fade" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="390" y2="0"><stop class="out" offset="0"/><stop offset=".16"/><stop offset=".84"/><stop class="out" offset="1"/></linearGradient></defs>' +
    `<g clip-path="url(#above)"><path class="way" d="M24 132C80 8 310 8 366 132"/><g class="wx">${disc}</g></g>` +
    [0, 9, 18, 27].map((down) => `<path class="contour" stroke="url(#fade)" style="opacity:${1 - down / 39}" d="${ridge(down)}"/>`).join('') +
    (sun.left === null ? '' : `<text class="left" x="8" y="26">${t('hm', { h: Math.floor(sun.left / 60), m: sun.left % 60 })}</text>` +
      `<text class="under" x="8" y="46">${t(day ? 'lightLeft' : 'toSunrise')}</text>`) +
    '</svg>' +
    `<p><span>${t('sunrise')} <b>${hhmm(sun.rise)}</b></span><span>${t('sunset')} <b>${hhmm(sun.set)}</b></span></p></section>`
  );
}

const sunriseOn = (parsed, d) => modelsOf(parsed).map((m) => parsed.daily.sunrise?.[m]?.[d]).find(Boolean);

// Drawn again by itself every minute while it is on the screen.
export const sunSection = (parsed) => sunBlock(sunPlace(parsed));

// The weather the panel takes its tint from.
export function mood(parsed) {
  const i = nowIndex(parsed);
  return consensusAt(parsed, 'is_day', i).value === 0 ? 'night' : skyAt(parsed, i)?.kind ?? 'cloudy';
}

// What the moving sky needs to know. All of it is forecast data.
export function skyWeather(parsed, now = new Date()) {
  const i = nowIndex(parsed, now);
  const at = (v) => hourFrom(parsed, v, i);
  const kind = skyAt(parsed, i)?.kind;
  const rain = at('precipitation').value ?? 0;
  const wet = ['drizzle', 'rain', 'thunder'].includes(kind);
  return {
    cloud: at('cloud_cover').value ?? 0,
    rain: wet ? Math.max(rain, 0.1) : 0,
    snow: kind === 'snow' ? Math.max(at('snowfall').value ?? 0, 0.1) : 0,
    wind: at('wind_speed_10m').value ?? 0,
    from: at('wind_direction_10m').value ?? 270,
    night: at('is_day').value === 0,
    sun: sunPlace(parsed, now)?.at ?? null,
  };
}

const summitNote = (parsed) => (parsed.summit ? `<p class="note">${t('onSummit')}</p>` : '');

// One value each, two to a row. A tap opens a window over the page with how that value goes over the next 24 hours:
// one line every 3 hours, with its time, a bar and the figure itself.
function detailTiles(parsed, i, list) {
  const tiles = list.map(({ id, label, v, value, write, more, range: [low, high], amount, span = 1, wet }) => {
    const now = hourFrom(parsed, v, i);
    // With a span, every entry is the sum of that many hours from its own, or unknown when one of them is.
    const series = Array.from({ length: 24 }, (_, k) => {
      const hours = Array.from({ length: span }, (_, h) => hourFrom(parsed, v, i + k + h).value);
      return hours.includes(null) ? null : hours.reduce((a, b) => a + b);
    });
    // The range is that of the entries listed, so sums are not mixed with what is not shown.
    const known = series.filter((x, k) => x !== null && (span === 1 || k % span === 0));
    const [min, max] = [Math.min(...known), Math.max(...known)];
    // Where a value sits between low and high. An amount that is there is never called by the word for none.
    const place = (x) => Math.min(1, Math.max(0, (x - low) / (high - low)));
    const words = t(`scale_${id}`).split('|');
    const word = (x) => words[Math.max((x > 0 && (id === 'next3' || id === 'snow')) || wet ? 1 : 0, Math.min(2, Math.floor(place(x) * 3)))];
    const steps = (x) => {
      const full = x === null || x <= low ? 0 : Math.max(1, Math.ceil(place(x) * 5));
      return Array.from({ length: 5 }, (_, n) => (n < full ? '<i class="on"></i>' : '<i></i>')).join('');
    };
    const lines = series.map((x, k) => (k % 3 ? '' :
      `<li><span>${hourLabel(parsed.times[i + k] ?? '')}</span><span class="steps" aria-hidden="true">${steps(x)}</span><b>${x === null ? '–' : write(x)}</b></li>`)).join('');
    // Where the value sits between low and high, with a word for the low end, the middle and the high end.
    const at = amount === undefined ? now.value : amount;
    const scale = at === null ? '' :
      `<div class="scale"><i style="left:${Math.round(place(at) * 100)}%"></i></div>` +
      `<p class="words">${words.map((w) => `<span>${w}</span>`).join('')}</p>`;
    const shown = value ?? (now.value === null ? '–' : write(now.value));
    return (
      `<button type="button" class="tile" data-panel="${id}" aria-haspopup="dialog"><span>${label}</span>` +
      `<b>${shown}</b>` +
      (now.count && now.count < 3 ? `<small>${now.count} ${t(now.count > 1 ? 'models' : 'model')}</small>` : '') +
      `</button>` +
      `<template id="panel-${id}"><div class="card"><header><h2 id="more-title">${label}</h2>${closeButton()}</header><p class="big">${shown}${at === null ? '' : ` <span>${word(at)}</span>`}</p>${scale}` +
      (known.length ? `<p>${t('next24', { min: write(min), max: write(max) })}</p><ol>${lines}</ol>` : '') +
      (more ? `<p>${more}</p>` : '') +
      `</div></template>`
    );
  });
  return `<section><h2>${t('details')}</h2><p class="note">${t('tapMore')}</p><div class="tiles">${tiles.join('')}</div></section>`;
}

function nowTab(parsed, elevation, day_, show) {
  const i = nowIndex(parsed);
  const at = (v) => hourFrom(parsed, v, i);
  const temps = at('temperature_2m');
  const vals = temps.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const night = at('is_day').value === 0;
  const dir = at('wind_direction_10m').value ?? undefined;
  const next3 = [0, 1, 2].map((k) => hourFrom(parsed, 'precipitation', i + k).value);
  const rain3 = next3.includes(null) ? null : next3.reduce((s, mm) => s + mm, 0);
  const day = (v) => consensusAt(parsed, v, todayIndex(parsed), 'daily').value;
  const percent = (v) => `${num(v)}%`;
  const uvToday = day('uv_index_max');
  const wet3 = wetSpells(parsed, i, 3).length > 0;
  const tiles = detailTiles(parsed, i, [
    { id: 'next3', range: [0, 10], span: 3, wet: wet3, amount: rain3, label: t('next3'), v: 'precipitation', value: rainAmount(rain3, wet3), write: rainWithUnit },
    { id: 'chance', range: [0, 100], label: t('chance'), v: 'precipitation_probability', write: percent },
    { id: 'humidity', range: [0, 100], label: t('humidity'), v: 'relative_humidity_2m', write: percent },
    { id: 'cloud', range: [0, 100], label: t('cloud'), v: 'cloud_cover', write: percent },
    { id: 'visibility', range: [0, 20000], label: t('visibility'), v: 'visibility', write: distanceWithUnit },
    { id: 'pressure', range: [983, 1043], label: t('pressure'), v: 'pressure_msl', write: pressureWithUnit },
    { id: 'uv', range: [0, 11], label: t('uvNow'), v: 'uv_index', write: (x) => num(x, 1), more: uvToday === null ? '' : `${t('uvToday')}: ${num(uvToday, 1)}` },
    { id: 'snow', range: [0, 1], label: t('snowDepth'), v: 'snow_depth', write: (x) => snowWithUnit(x * 100) },
  ]);
  return (
    `<div class="hero sky-${sky?.kind ?? 'cloudy'}${night ? ' night' : ''}"><canvas aria-hidden="true"></canvas>` +
    `<div class="temp" data-value="${temps.value === null ? '' : Math.round(toTemp(temps.value))}">${temp(temps.value)}</div>` +
    (range(vals) ? `<div class="span">${range(vals)} ${t('acrossModels')}</div>` : '') +
    agreeLine(agreement('temperature_2m', vals)) +
    `<div class="hero-words"><b>${sky ? skyWord(sky.kind) : ''}</b><span>${t('feels')} ${temp(at('apparent_temperature').value)}</span></div>` +
    `<p class="windline">${dir === undefined ? '' : `<span class="arrow" style="--from:${dir}deg">${glyph('down', 14)}</span>`}` +
    `${t('wind')} <b>${windWithUnit(at('wind_speed_10m').value)}</b> ${dir === undefined ? '' : `${t('from')} ${direction(dir)}`}, ` +
    `${gustsText(at('wind_gusts_10m').value, `<b>${windWithUnit(at('wind_gusts_10m').value)}</b>`)}</p></div>` +
    summitNote(parsed) +
    warningsBlock(parsed, i) +
    nextHours(parsed, i, show) +
    comingBlock(parsed, i) +
    (SHOW_FREEZING ? freezingBlock(at('freezing_level_height').value, elevation) : '') +
    sunSection(parsed) +
    tiles
  );
}

// One hour of the strip. It carries all three figures, and the tab chosen above shows one of them.
function hourCell(parsed, i, first) {
  const at = (v) => hourFrom(parsed, v, i).value;
  const sky = skyAt(parsed, i);
  const [temperature, fallen, blowing] = [at('temperature_2m'), at('precipitation'), at('wind_speed_10m')];
  const figure = (kind, text, unit) => `<b class="v-${kind}">${text}${unit ? `<small>${unit}</small>` : ''}</b>`;
  return (
    `<li${first ? ' class="first"' : ''}><button type="button" class="hour" data-hour="${i}" aria-haspopup="dialog"><span>${first ? t('nowShort') : hhmm(parsed.times[i])}</span>` +
    (sky ? `${icon(sky.kind, at('is_day') === 0, 28, starsFor(at('cloud_cover')))}<span class="sr">${skyWord(sky.kind)}</span>` : '<i></i>') +
    figure('temp', temp(temperature)) +
    figure('rain', fallen === null ? '–' : rainNumber(fallen), t(prefs.rain)) +
    figure('wind', wind(blowing), t(prefs.wind)) +
    '</button></li>'
  );
}

// Everything about one hour, in the window that opens when it is tapped.
export function hourCard(parsed, i) {
  const at = (v) => hourFrom(parsed, v, i).value;
  const temps = hourFrom(parsed, 'temperature_2m', i);
  const vals = temps.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const time = parsed.times[i];
  const dir = at('wind_direction_10m') ?? undefined;
  const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const percent = (label, x) => (x === null ? '' : fact(label, `${num(x)}%`));
  return (
    `<div class="card"><header><h2 id="more-title">${shortDay(time.slice(0, 10), 2)} ${Number(time.slice(8, 10))}, ${hhmm(time)}</h2>${closeButton()}</header>` +
    `<p class="hour-big">${sky ? icon(sky.kind, at('is_day') === 0, 44, starsFor(at('cloud_cover'))) : ''}<b>${temp(temps.value)}</b><span>${sky ? skyWord(sky.kind) : ''}</span></p>` +
    '<dl class="facts-list">' +
    fact(t('feels'), temp(at('apparent_temperature'))) +
    fact(t('rain'), at('precipitation') === null ? '–' : rainWithUnit(at('precipitation'))) +
    percent(t('chance'), at('precipitation_probability')) +
    fact(t('wind'), `${windWithUnit(at('wind_speed_10m'))}${dir === undefined ? '' : ` ${t('from')} ${direction(dir)}`}`) +
    fact(t('gusts'), windWithUnit(at('wind_gusts_10m'))) +
    percent(t('humidity'), at('relative_humidity_2m')) +
    percent(t('cloud'), at('cloud_cover')) +
    (range(vals) ? fact(t('acrossModels'), range(vals)) : '') +
    `</dl>${agreeLine(agreement('temperature_2m', vals), true)}</div>`
  );
}

// Hours side by side, swiped through from the first to the last, with a mark where a new date begins.
function hourStrip(parsed, indexes, now = false) {
  return `<ol class="strip">${indexes.map((i, k) => {
    const date = parsed.times[i].slice(0, 10);
    const turns = k && date !== parsed.times[indexes[k - 1]].slice(0, 10);
    return (turns ? `<li class="date">${shortDay(date, 2)} ${Number(date.slice(8))}</li>` : '') + hourCell(parsed, i, now && !k);
  }).join('')}</ol>`;
}

const SHOWN = { temp: 'layerTemp', rain: 'skyRain', wind: 'wind' };
const hourly = (show = 'temp', strip, rain = '') =>
  `<div class="hourly" data-show="${show}"><div class="shows" role="group">` +
  Object.entries(SHOWN).map(([id, word]) => `<button type="button" data-show="${id}" aria-pressed="${id === show}">${t(word)}</button>`).join('') +
  `</div>${rain}${strip}</div>`;

// When it rains in these hours and how much, with the blue of the map for how hard.
function spellsBlock(parsed, start) {
  const spells = wetSpells(parsed, start, HOURS_SHOWN);
  const known = hoursKnown(parsed, start, HOURS_SHOWN) === HOURS_SHOWN;
  const rows = spells.map(({ from, to, total, peak }) => {
    const [r, g, b] = colour('rain', Math.max(0.3, peak)).map(Math.round);
    const [begin, end] = [parsed.times[from], parsed.times[to]];
    const until = begin.slice(0, 10) === end.slice(0, 10) ? hhmm(end) : when(parsed, end);
    return `<li><i style="background:rgb(${r} ${g} ${b})"></i><span>${when(parsed, begin)} ${t('to')} ${until}</span><b>${rainAmount(total, true)}</b></li>`;
  });
  return `<div class="spells">${rows.length ? `<ul>${rows.join('')}</ul>` : ''}${known ? (rows.length ? '' : `<p>${t('sumDry', { h: HOURS_SHOWN })}</p>`) : `<p>${t(rows.length ? 'rainGaps' : 'rainUnknown')}</p>`}</div>`;
}

// The next 24 hours, every one of them. What is told about rain as a whole sits under its own tab.
function nextHours(parsed, start, show) {
  const indexes = parsed.times.slice(start, start + HOURS_SHOWN).map((time, k) => start + k);
  const rain = `<div class="rain-only"><section class="runs"></section>${spellsBlock(parsed, start)}</div>`;
  return `<section class="next24"><h2>${t('hoursTitle')}</h2>${hourly(show, hourStrip(parsed, indexes, true), rain)}</section>`;
}

// One day of a forecast: what it is like, how much falls, and everything told about it when opened.
function dayInfo(parsed, d) {
  const day = (v) => consensusAt(parsed, v, d, 'daily');
  const [hi, lo] = [day('temperature_2m_max'), day('temperature_2m_min')];
  let sky = skyAt(parsed, d, 'daily');
  const values = hi.values.map((v) => v.value);
  const rain = day('precipitation_sum').value;
  const snow = day('snowfall_sum').value;
  const chance = day('precipitation_probability_max').value;
  // What the day is like, in words, with how much falls when something does.
  // With more water from rain than from snow it is a day of rain. A centimetre of snow holds 1/0.7 mm.
  const rainy = rain !== null && snow !== null && rain >= 0.1 && rain - snow / 0.7 > snow / 0.7;
  if (rainy && sky?.kind === 'snow') sky = { kind: 'rain' };
  const amount = snow >= 0.1 && !rainy ? snowWithUnit(snow) : rain >= 0.1 ? rainAmount(rain) : '';
  const words = [sky ? skyWord(sky.kind) : '', amount].filter(Boolean).join(', ');
  const [rise, set] = ['sunrise', 'sunset'].map((v) => modelsOf(parsed).map((m) => parsed.daily[v]?.[m]?.[d]).find(Boolean));
  const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const facts =
    '<dl class="facts-list">' +
    fact(t('rain'), rainAmount(rain)) +
    (chance === null ? '' : fact(t('chanceDay'), `${num(chance)}%`)) +
    (snow >= 0.1 ? fact(t('snow'), snowWithUnit(snow)) : '') +
    fact(t('wind'), windWithUnit(day('wind_speed_10m_max').value)) +
    fact(t('gusts'), windWithUnit(day('wind_gusts_10m_max').value)) +
    fact(t('uv'), num(day('uv_index_max').value, 1)) +
    (rise && set && !lit(rise, set) ? '' : fact(t('sunTimes'), `${hhmm(rise)} ${t('to')} ${hhmm(set)}`)) +
    (range(values) ? fact(t('highAcross'), range(values)) : '') +
    `</dl>${agreeLine(agreement('temperature_2m_max', values))}`;
  return { hi: hi.value, lo: lo.value, sky, amount, words, facts };
}

// The days from today on, at most this many: their place in the forecast and their date.
function daysAhead(parsed, most) {
  const today = todayIndex(parsed);
  return parsed.dailyTimes.map((date, d) => ({ date, d })).filter(({ d }) => d >= today).slice(0, most);
}

// The days with their dates. Today's hours are on the first screen, so its row leads there; any other opens
// to its own hours and what else is known about the day.
function weekTab(parsed, elevation, day_, show) {
  const today = todayIndex(parsed);
  const rows = daysAhead(parsed, 7).map(({ date, d }) => {
    const { hi, lo, sky, amount, words, facts } = dayInfo(parsed, d);
    const first = d === today;
    const indexes = first ? [] : parsed.times.flatMap((time, i) => (time.startsWith(date) ? [i] : []));
    return (
      `<li><button type="button" class="day" ${first ? 'data-goto="now"' : `aria-expanded="false" aria-controls="day${d}"`}>` +
      `<span class="dt"><span class="dn">${dayName(date, d - today)}</span><span class="date">${dateText(date)}</span><small${amount ? ' class="falls"' : ''}>${words}</small></span>${sky ? icon(sky.kind, false, 36) : '<span></span>'}` +
      `<span class="hi">${temp(hi)}</span><span class="lo">${temp(lo)}</span></button>` +
      (first ? '' : `<div class="more" id="day${d}" inert><div>${indexes.length ? hourly(show, hourStrip(parsed, indexes)) : ''}${facts}</div></div>`) +
      '</li>'
    );
  });
  return `<ul class="week">${rows.join('')}</ul>`;
}

// "1 January"
const dateText = (date) => `${Number(date.slice(8))} ${t('months').split(',')[Number(date.slice(5, 7)) - 1]}`;

// Two weeks as a calendar, seven days to a row, starting today. The second week is drawn as less sure.
function fortnightTab(parsed, elevation, chosen) {
  const today = todayIndex(parsed);
  const days = daysAhead(parsed, 14).map((x) => ({ ...x, ...dayInfo(parsed, x.d) }));
  // The day being read stays open when new numbers arrive, as long as it is still listed.
  const at = Math.max(0, days.findIndex(({ date }) => date === chosen));
  const heads = days.slice(0, 7).map(({ date }) => `<span aria-hidden="true">${shortDay(date, 2)}</span>`).join('');
  const cells = days.map(({ date, d, hi, lo, sky }, i) => (
    `<button type="button" class="cell${i >= 7 ? ' later' : ''}" data-d="${d}" data-date="${date}" aria-pressed="${i === at}" aria-label="${dayName(date, d - today)} ${Number(date.slice(8))}, ${sky ? skyWord(sky.kind) : ''} ${temp(hi)} ${temp(lo)}">` +
    `<small>${Number(date.slice(8))}</small>${sky ? icon(sky.kind, false, 30) : '<span></span>'}<b>${temp(hi)}</b><span class="lo">${temp(lo)}</span></button>`
  )).join('');
  const open = days.map(({ date, d, words, facts }, i) => (
    `<section class="picked" data-d="${d}"${i !== at ? ' hidden' : ''}><h3>${dayName(date, d - today)}, ${dateText(date)}</h3><p>${words}</p>${facts}</section>`
  )).join('');
  return `<div class="cal">${heads}${cells}</div><p class="note">${t('laterLess')}</p>${open}`;
}

// Centred under its heading, while the digits still line up from row to row.
const cell = (text) => `<span class="n">${text}</span>`;

function modelsTab(parsed) {
  const i = nowIndex(parsed);
  const of = (v, m, k = HOUR_BEFORE.includes(v) ? i + 1 : i, scope = 'hourly') => parsed[scope]?.[v]?.[m]?.[k];
  const rows = modelsOf(parsed).map((m) => {
    const code = codeFrom(parsed.hourly.weather_code?.[m], i);
    return (
      `<tr><th>${MODEL_LABEL[m]}</th><td>${typeof code === 'number' ? skyWord(kindOf(code)) : '–'}</td>` +
      `<td>${cell(temp(of('temperature_2m', m)))}</td><td>${cell(wind(of('wind_speed_10m', m)))}</td><td>${cell(rainNumber(of('precipitation', m)))}</td></tr>`
    );
  }).join('');
  const today = todayIndex(parsed);
  const days = daysAhead(parsed, 7);
  const heads = days.map(({ date, d }) => `<th>${shortDay(date, d - today)}</th>`).join('');
  const highs = modelsOf(parsed).map(
    (m) => `<tr><th>${MODEL_LABEL[m]}</th>${days.map(({ d }) => `<td>${cell(temp(of('temperature_2m_max', m, d, 'daily')))}</td>`).join('')}</tr>`,
  ).join('');
  const learned = parsed.trust ? `<p class="note">${t('learned', { models: parsed.trust.models.map((m) => MODEL_LABEL[m]).join(', ') })}</p>` : '';
  return (
    `<h2>${t('eachNow')}</h2>${learned}${summitNote(parsed)}<div class="scroll"><table class="each"><thead><tr><th>${t('thModel')}</th><th>${t('thSky')}</th><th>${t('thTemp')}<small>°${prefs.temp.toUpperCase()}</small></th><th>${t('wind')}<small>${t(prefs.wind)}</small></th><th>${t('rain')}<small>${t(prefs.rain)}</small></th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `<h2>${t('dailyHigh')}</h2><div class="scroll"><table><thead><tr><th>${t('thModel')}</th>${heads}</tr></thead><tbody>${highs}</tbody></table></div>`
  );
}

const TABS = { now: nowTab, week: weekTab, fortnight: fortnightTab, models: modelsTab };

export function renderView(tab, parsed, ctx) {
  if (!isCurrent(parsed)) return renderError(t('clock'));
  const elevation = ctx.elevation ?? parsed.elevation;
  const source = '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a>';
  const licence = '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
  return TABS[tab](parsed, elevation, ctx.day, ctx.show) + `<footer class="credit">${t('credit', { elevation: escapeHtml(elevationLabel(elevation)), source, licence })}</footer>`;
}

export const renderSavedHead = () => `<header class="where"><div class="place"><span class="elev">${t('savedSpots')}</span></div>${closeButton()}</header>`;

export const savedTitle = ({ name, own }) => (own ? name : name ? inScript(name, prefs.lang) : t('spot'));

// `removed` is the spot just taken off, with its place in the list: there a line offers to bring it back.
const planButton = () => `<button type="button" class="onmap plan"><span>${t('trip')}</span>${glyph('next')}</button>`;

export function renderSaved(spots, editing = null, always = false, removed = null) {
  if (!spots.length && !removed) return `<p class="status">${t('savedEmpty')}</p>${planButton()}`;
  const rows = spots.map((s, i) => {
    const title = escapeHtml(savedTitle(s));
    if (i === editing) {
      return `<li><form class="rename" data-i="${i}"><input name="name" maxlength="60" autocomplete="off" value="${title}" aria-label="${t('rename')}" /><button type="submit">${t('save')}</button></form></li>`;
    }
    return (
      `<li><button type="button" class="open" data-i="${i}"><b>${title}</b><span>${escapeHtml(coordLabel(s.lat, s.lon))}</span></button>` +
      `<button type="button" class="edit" data-i="${i}" aria-label="${t('rename')} ${title}">${glyph('pencil')}</button>` +
      `<button type="button" class="remove" data-i="${i}" aria-label="${t('remove')} ${title}">${glyph('trash')}</button></li>`
    );
  });
  if (removed) rows.splice(removed.at, 0, `<li class="gone"><span>${t('removed', { name: escapeHtml(savedTitle(removed.spot)) })}</span><button type="button" class="undo">${t('undo')}</button></li>`);
  return (
    `<button type="button" class="onmap" aria-pressed="${always}"><span>${t('savedPins')}</span><b>${t(always ? 'pinsOn' : 'pinsOff')}</b></button>` +
    planButton() +
    `<ul class="list">${rows.join('')}</ul>`
  );
}

const SETTINGS = {
  lang: 'language', label: 'labelUnit', clock: 'clockUnit', temp: 'temperatureUnit', wind: 'windUnit', height: 'heightUnit',
  rain: 'rainUnit', snow: 'snowUnit', pressure: 'pressureUnit', distance: 'distanceUnit',
};
const CHOICE_TEXT = { lang: { en: 'English', mk: 'Македонски' }, temp: { c: '°C', f: '°F' } };
const LABEL_TEXT = { none: 'valueNone', temp: 'layerTemp', wind: 'layerWindShort', rain: 'layerRain', chance: 'layerChance' };

const kindOfRow = (pref) => (pref === 'label' ? ' class="words"' : CHOICES[pref].length === 2 ? ' class="short"' : '');

function updateEntry({ date, ...lines }) {
  const [year, month, day] = date.split('-').map(Number);
  return `<h3>${day} ${t('months').split(',')[month - 1]} ${year}</h3><ul>${lines[prefs.lang].map((line) => `<li>${line}</li>`).join('')}</ul>`;
}

// The pop-up behind "What's new": the latest changes, with the older ones folded below.
export function renderUpdates() {
  const [latest, ...earlier] = UPDATES;
  return `<div class="card"><header><h2 id="news-title">${t('updates')}</h2>${closeButton()}</header>${updateEntry(latest)}` +
    (earlier.length ? `<details><summary>${t('earlier')}</summary>${earlier.map(updateEntry).join('')}</details>` : '') +
    `</div>`;
}

// What else a language can be found by, besides its own name.
const LANGUAGE_WORDS = { en: 'англиски angliski', mk: 'Macedonian makedonski' };

const choiceButton = (pref, v, more = '') =>
  `<button type="button" data-pref="${pref}" data-value="${v}"${more} aria-pressed="${prefs[pref] === v}">${CHOICE_TEXT[pref]?.[v] ?? t(pref === 'label' ? LABEL_TEXT[v] : v)}</button>`;

const chosen = (title, value, open) =>
  `<button type="button" class="compare" data-open="${open}" aria-haspopup="dialog">${t(title)}<span>${value}${glyph('next', 16)}</span></button>`;
const windowHead = (title) => `<header><h2 id="choose-title">${t(title)}</h2>${closeButton()}</header>`;

// Languages are many, so their window has a search.
export function renderLanguages() {
  return (
    `<div class="card choices">${windowHead('language')}` +
    `<input type="search" autocomplete="off" aria-label="${t('findLanguage')}" placeholder="${t('findLanguage')}">` +
    `<div class="languages" role="group" aria-label="${t('language')}">` +
    CHOICES.lang.map((v) => choiceButton('lang', v, ` data-find="${`${CHOICE_TEXT.lang[v]} ${LANGUAGE_WORDS[v]}`.toLowerCase()}"`)).join('') +
    `</div><p class="note" role="status" hidden>${t('noLanguage')}</p></div>`
  );
}

// A setting as a row of buttons, the chosen one pressed.
const settingRow = ([pref, title]) =>
  `<span id="set-${pref}"${kindOfRow(pref)}>${t(title)}</span><div${kindOfRow(pref)} role="group" aria-labelledby="set-${pref}" style="--n:${pref === 'label' ? 2 : CHOICES[pref].length}">` +
  CHOICES[pref].map((v) => choiceButton(pref, v)).join('') +
  `</div>`;

export function renderUnits() {
  return `<div class="card choices">${windowHead('units')}<div class="rows">${Object.entries(SETTINGS).filter(([pref]) => pref !== 'lang' && pref !== 'label').map(settingRow).join('')}</div></div>`;
}

// Language and units each open their own window; the rest is here.
export function renderSettings() {
  return chosen('language', CHOICE_TEXT.lang[prefs.lang], 'language') +
    chosen('units', '', 'units') +
    settingRow(['label', SETTINGS.label]) +
    `<button type="button" class="compare" data-open="models">${t('compareModels')}${glyph('next', 16)}</button>` +
    `<button type="button" class="compare" data-open="updates">${t('updates')}${glyph('next', 16)}</button>` +
    `<a class="compare" href="https://tally.so/r/Eq0e62" target="_blank" rel="noopener noreferrer">${t('report')}${glyph('next', 16)}</a>` +
    `<details class="privacy"><summary>${t('privacy')}</summary><p>${t('privacySent')}</p><p>${t('privacyKept')}</p><p>${t('privacyCount')}</p><p>${t('privacyReport')}</p><p>${t('privacyNone')}</p>` +
    `<p><a href="./licences.txt" target="_blank" rel="noopener">${t('licences')}</a></p></details>`;
}

export function renderResults(places) {
  if (!places.length) return `<li class="none">${t('nothing')}</li>`;
  const kinds = Object.fromEntries(t('kinds').split(',').map((pair) => pair.split(':')));
  const kindName = (kind) => (kind === 'Saved' ? t('tabSaved') : prefs.lang === 'en' ? kind : kinds[kind]);
  return places
    .map((p, i) => `<li><button type="button" data-i="${i}"><b>${escapeHtml(p.name)}</b><span>${escapeHtml([kindName(p.kind), p.height && elevationLabel(p.height), p.area].filter(Boolean).join(' · '))}</span></button></li>`)
    .join('');
}
