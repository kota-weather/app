import { inScript } from './latin.js';
import { consensusAt, agreement, hourFrom, HOUR_BEFORE, isCurrent, nowIndex, placeTime, todayIndex, modelsOf } from './forecast.js';
import { UPDATES } from './updates.js';
import { codeFrom, skyAt, kindOf, isWet, compass } from './weather.js';
import { findWarnings, hoursKnown, outlook, wetSpells } from './warnings.js';
import { lineChart, numberRow } from './charts.js';
import { colour } from './field.js';
import { icon, glyph } from './icons.js';
import { SNOW_CM, WET_MM } from './runs.js';
import {
  MODEL_LABEL, agreementText, temp, num, wind, windWithUnit, toTemp, toWind, rainWithUnit, rainAmount, rainNumber, snowWithUnit, pressureWithUnit, distanceWithUnit,
  elevationLabel, coordLabel, dayName, shortDay, escapeHtml,
  clockText, hourLabel,
} from './format.js';
import { t, prefs, CHOICES } from './i18n.js';

export const HOURS_SHOWN = 48;

const skyWord = (kind) => t(kind === 'rain' ? 'skyRain' : kind === 'snow' ? 'skySnow' : kind);
const direction = (degrees) => t('directions').split(',')[compass(degrees)];
const closeButton = () => `<button class="close" type="button" aria-label="${t('close')}">${glyph('close')}</button>`;
export const saveLabel = (saved, kept = true) => `${glyph('star')}${t(saved ? (kept ? 'saved' : 'savedNow') : 'save')}`;

export const SPOT_TABS = ['now', 'hours', 'week'];
const TAB_TEXT = { now: 'tabNow', hours: 'tabHours', week: 'tabWeek' };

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
function agreeLine(a) {
  if (a.level === 'unknown') return `<p class="agree">${agreementText(a)}</p>`;
  return `<button type="button" class="agree ${a.level}"><span class="dot" aria-hidden="true"></span>${agreementText(a)}${glyph('next', 14)}</button>`;
}

const range = (values) => (values.length > 1 ? `${temp(Math.min(...values))} ${t('to')} ${temp(Math.max(...values))}` : '');
const hhmm = (iso) => (iso ? hourLabel(iso) : '–');

// Days from today at the place, or null for a day the forecast does not have.
function dayAt(parsed, iso, now) {
  const d = parsed.dailyTimes.indexOf(iso.slice(0, 10));
  return d < 0 ? null : d - todayIndex(parsed, now);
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
  const wet = !o.known ? t('rainUnknown') : o.wet.time
    ? t(`${what}${o.wet.now ? 'Until' : 'From'}`, { time: whenInText(parsed, o.wet.time) })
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

const minutes = (iso) => Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16));
const localMinutes = (parsed, now) => minutes(placeTime(parsed, now.getTime()));

// Where the sun is between rising (0) and setting (1), or null when it is down.
export function sunPlace(parsed, now = new Date()) {
  const [rise, set] = ['sunrise', 'sunset'].map((v) => modelsOf(parsed).map((m) => parsed.daily[v]?.[m]?.[todayIndex(parsed, now)]).find(Boolean));
  if (!rise || !set) return null;
  const k = (localMinutes(parsed, now) - minutes(rise)) / (minutes(set) - minutes(rise));
  return { rise, set, length: minutes(set) - minutes(rise), at: k >= 0 && k <= 1 ? k : null, now: localMinutes(parsed, now) };
}

// The height of the sun through the whole day. The horizon crosses the curve at sunrise and sunset.
function sunBlock(sun) {
  if (!sun || sun.length <= 0) return '';
  const DAY = 1440;
  const middle = minutes(sun.rise) + sun.length / 2;
  const x = (m) => (m / DAY) * 320;
  const y = (m) => 54 - 42 * Math.cos((2 * Math.PI * (m - middle)) / DAY);
  const horizon = y(minutes(sun.rise)).toFixed(1);
  const curve = Array.from({ length: 73 }, (_, k) => `${k ? 'L' : 'M'}${x(k * 20).toFixed(1)} ${y(k * 20).toFixed(1)}`).join('');
  const label = (iso, side) => `<text class="${side < 0 ? 'before' : 'after'}" x="${(x(minutes(iso)) + side * 8).toFixed(1)}" y="${horizon - 7}">${hhmm(iso)}</text>`;
  return (
    `<section class="sunpath${sun.at === null ? ' down' : ''}"><h2>${t('sunTimes')}</h2><svg viewBox="0 0 320 104" aria-hidden="true">` +
    `<defs><clipPath id="up"><rect width="320" height="${horizon}"/></clipPath><clipPath id="under"><rect y="${horizon}" width="320" height="104"/></clipPath></defs>` +
    `<path class="light" clip-path="url(#up)" d="${curve}V104H0Z"/><path class="dark" clip-path="url(#under)" d="${curve}V${horizon}H0Z"/>` +
    `<line class="ground" x1="0" x2="320" y1="${horizon}" y2="${horizon}"/><path class="way" d="${curve}"/><path class="way lit" clip-path="url(#up)" d="${curve}"/>` +
    `<circle cx="${x(sun.now).toFixed(1)}" cy="${y(sun.now).toFixed(1)}" r="7"/>${label(sun.rise, -1)}${label(sun.set, 1)}</svg>` +
    `<p>${t('daylight', { h: Math.floor(sun.length / 60), m: sun.length % 60 })}</p></section>`
  );
}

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
    from: at('wind_direction_10m').values[0]?.value ?? 270,
    night: at('is_day').value === 0,
    sun: sunPlace(parsed, now)?.at ?? null,
  };
}

const summitNote = (parsed) => (parsed.summit ? `<p class="note">${t('onSummit')}</p>` : '');

// One value each, two to a row. A tap opens a window over the page with how that value goes over the next 24 hours:
// one line every 3 hours, with its time, a bar and the figure itself.
function detailTiles(parsed, i, list) {
  const tiles = list.map(({ id, label, v, value, write, more, range: [low, high], amount }) => {
    const now = hourFrom(parsed, v, i);
    const series = Array.from({ length: 24 }, (_, k) => hourFrom(parsed, v, i + k).value);
    const known = series.filter((x) => x !== null);
    const [min, max] = [Math.min(...known), Math.max(...known)];
    // Where a value sits between low and high. An amount that is there is never called by the word for none.
    const place = (x) => Math.min(1, Math.max(0, (x - low) / (high - low)));
    const words = t(`scale_${id}`).split('|');
    const word = (x) => words[Math.max(x > 0 && (id === 'next3' || id === 'snow') ? 1 : 0, Math.min(2, Math.floor(place(x) * 3)))];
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

function nowTab(parsed, elevation) {
  const i = nowIndex(parsed);
  const at = (v) => hourFrom(parsed, v, i);
  const temps = at('temperature_2m');
  const vals = temps.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const night = at('is_day').value === 0;
  const dir = at('wind_direction_10m').values[0]?.value;
  const next3 = [0, 1, 2].map((k) => hourFrom(parsed, 'precipitation', i + k).value);
  const rain3 = next3.includes(null) ? null : next3.reduce((s, mm) => s + mm, 0);
  const day = (v) => consensusAt(parsed, v, todayIndex(parsed), 'daily').value;
  const percent = (v) => `${num(v)}%`;
  const uvToday = day('uv_index_max');
  const tiles = detailTiles(parsed, i, [
    { id: 'next3', range: [0, 10], amount: rain3, label: t('next3'), v: 'precipitation', value: rainAmount(rain3, wetSpells(parsed, i, 3).length > 0), write: rainWithUnit },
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
    `<div class="hero-words"><b>${sky ? skyWord(sky.kind) : ''}</b><span>${t('feels')} ${temp(at('apparent_temperature').value)}</span></div>` +
    `<p class="windline">${dir === undefined ? '' : `<span class="arrow" style="--from:${dir}deg">${glyph('down', 14)}</span>`}` +
    `${t('wind')} <b>${windWithUnit(at('wind_speed_10m').value)}</b> ${dir === undefined ? '' : `${t('from')} ${direction(dir)}`}, ` +
    `${t('gusts')} <b>${wind(at('wind_gusts_10m').value)}</b></p></div>` +
    agreeLine(agreement('temperature_2m', vals)) +
    summitNote(parsed) +
    warningsBlock(parsed, i) +
    comingBlock(parsed, i) +
    `<section class="runs"></section>` +
    (SHOW_FREEZING ? freezingBlock(at('freezing_level_height').value, elevation) : '') +
    sunBlock(sunPlace(parsed)) +
    tiles
  );
}

export function hourSlice(parsed) {
  const start = nowIndex(parsed);
  return parsed.times.slice(start, start + HOURS_SHOWN).map((time, k) => ({ time, i: start + k }));
}

export function hourReadout(parsed, hour) {
  const m = (v) => hourFrom(parsed, v, hour.i).value;
  const sky = skyAt(parsed, hour.i);
  return (
    `<b>${when(parsed, hour.time)}</b> ${sky ? skyWord(sky.kind) : ''} · ${temp(m('temperature_2m'))} (${t('feelsShort')} ${temp(m('apparent_temperature'))}) · ` +
    `${rainAmount(m('precipitation'), sky !== null && isWet(sky.kind))}, ${num(m('precipitation_probability'))}% · ${t('wind').toLowerCase()} ${wind(m('wind_speed_10m'))}, ${t('gusts')} ${windWithUnit(m('wind_gusts_10m'))}`
  );
}

// When it rains and how much, in words and numbers, with the blue of the map for how hard.
function spellsBlock(parsed, start) {
  const spells = wetSpells(parsed, start);
  const known = hoursKnown(parsed, start, HOURS_SHOWN) === HOURS_SHOWN;
  const rows = spells.map(({ from, to, total, peak }) => {
    const [r, g, b] = colour('rain', Math.max(0.3, peak)).map(Math.round);
    const [begin, end] = [parsed.times[from], parsed.times[to]];
    const until = begin.slice(0, 10) === end.slice(0, 10) ? hhmm(end) : when(parsed, end);
    return `<li><i style="background:rgb(${r} ${g} ${b})"></i><span>${when(parsed, begin)} ${t('to')} ${until}</span><b>${rainAmount(total, true)}</b></li>`;
  });
  return `<section class="spells"><h2>${t('layerRain')}</h2>${rows.length ? `<ul>${rows.join('')}</ul>` : ''}${known ? (rows.length ? '' : `<p>${t('sumDry', { h: HOURS_SHOWN })}</p>`) : `<p>${t(rows.length ? 'rainGaps' : 'rainUnknown')}</p>`}</section>`;
}

function hoursTab(parsed) {
  const hours = hourSlice(parsed);
  const med = (v, convert = (x) => x) => hours.map((h) => convert(hourFrom(parsed, v, h.i).value));
  const edge = (v, pick) => hours.map((h) => {
    const all = consensusAt(parsed, v, h.i).values.map((x) => x.value);
    return all.length ? toTemp(pick(...all)) : null;
  });
  const labels = hours
    .map((h, i) => {
      const clock = h.time.slice(11, 13);
      const newDay = clock === '00';
      if (i === 0) return { i, text: t('nowShort') };
      if (newDay) {
        return { i, text: shortDay(h.time.slice(0, 10), dayAt(parsed, h.time)), day: true };
      }
      // The hours next to midnight would run into the day name.
      return i % 3 === 0 && clock !== '23' && clock !== '01' ? { i, text: escapeHtml(clockText(clock)) } : null;
    })
    .filter(Boolean);
  const skies = hours
    .map((h, i) => {
      if (i % 3) return '<span></span>';
      const sky = skyAt(parsed, h.i);
      return `<span>${sky ? icon(sky.kind, consensusAt(parsed, 'is_day', h.i).value === 0, 26) : ''}</span>`;
    })
    .join('');
  return (
    `<p class="readout">${hourReadout(parsed, hours[0])}</p><p class="note">${t('tapChart')}</p>` +
    `<div class="hours"><span class="cursor"></span><div class="skies">${skies}</div>` +
    `<h3 class="temp-h">${t('cTemp')} °${prefs.temp.toUpperCase()} <small>${t('cTempKey')}</small></h3>` +
    lineChart({ night: hours.map((h) => consensusAt(parsed, 'is_day', h.i).value === 0), values: med('temperature_2m', toTemp), low: edge('temperature_2m', Math.min), high: edge('temperature_2m', Math.max), labels, unit: '°', height: 176 }) +
    `<h3>${t('cWind')} ${t(prefs.wind)}</h3>${numberRow(med('wind_speed_10m', toWind))}<h3 class="sub">${t('gusts')}</h3>${numberRow(med('wind_gusts_10m', toWind))}` +
    `</div>${spellsBlock(parsed, hours[0].i)}`
  );
}

function weekTab(parsed) {
  const day = (v, d) => consensusAt(parsed, v, d, 'daily');
  const today = todayIndex(parsed);
  const days = parsed.dailyTimes.map((date, d) => ({ date, d, hi: day('temperature_2m_max', d), lo: day('temperature_2m_min', d) })).filter(({ d }) => d >= today);
  const temps = days.flatMap((x) => [x.hi.value, x.lo.value]).filter((v) => v !== null);
  const min = Math.min(...temps);
  const span = Math.max(...temps) - min || 1;
  const rows = days.map(({ date, d, hi, lo }) => {
    const sky = skyAt(parsed, d, 'daily');
    const values = hi.values.map((v) => v.value);
    const left = lo.value === null ? 0 : ((lo.value - min) / span) * 100;
    const width = hi.value === null || lo.value === null ? 0 : ((hi.value - lo.value) / span) * 100;
    const snow = day('snowfall_sum', d).value;
    const chance = day('precipitation_probability_max', d).value;
    const sun = (v) => hhmm(modelsOf(parsed).map((m) => parsed.daily[v]?.[m]?.[d]).find(Boolean));
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    return (
      `<li><button type="button" class="day" aria-expanded="false" aria-controls="day${d}">` +
      `<span class="dn">${shortDay(date, d - today)}</span>${sky ? icon(sky.kind) : '<span></span>'}<span class="pop">${chance === null ? '' : `${num(chance)}%`}</span>` +
      `<span class="lo">${temp(lo.value)}</span><span class="track"><span style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span><span class="hi">${temp(hi.value)}</span></button>` +
      `<div class="more" id="day${d}" inert><div><p class="cw">${dayName(date, d - today)}${sky ? `: ${skyWord(sky.kind).toLowerCase()}` : ''}</p><dl class="facts-list">` +
      fact(t('rain'), rainAmount(day('precipitation_sum', d).value)) +
      (snow >= 0.1 ? fact(t('snow'), snowWithUnit(snow)) : '') +
      fact(t('wind'), windWithUnit(day('wind_speed_10m_max', d).value)) +
      fact(t('gusts'), windWithUnit(day('wind_gusts_10m_max', d).value)) +
      fact(t('uv'), num(day('uv_index_max', d).value, 1)) +
      fact(t('sunTimes'), `${sun('sunrise')} ${t('to')} ${sun('sunset')}`) +
      (range(values) ? fact(t('highAcross'), range(values)) : '') +
      `</dl>${agreeLine(agreement('temperature_2m_max', values))}</div></div></li>`
    );
  });
  return `<ul class="week">${rows.join('')}</ul>`;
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
  const days = parsed.dailyTimes.map((date, d) => ({ date, d })).filter(({ d }) => d >= today);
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

const TABS = { now: nowTab, hours: hoursTab, week: weekTab, models: modelsTab };

export function renderView(tab, parsed, ctx) {
  if (!isCurrent(parsed)) return renderError(t('clock'));
  const elevation = ctx.elevation ?? parsed.elevation;
  const source = '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a>';
  const licence = '<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>';
  return TABS[tab](parsed, elevation) + `<footer class="credit">${t('credit', { elevation: escapeHtml(elevationLabel(elevation)), source, licence })}</footer>`;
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
