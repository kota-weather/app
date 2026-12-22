import { inScript } from './latin.js';
import { consensusAt, agreement, nowIndex, MODELS } from './forecast.js';
import { skyAt, kindOf, compass } from './weather.js';
import { findWarnings, outlook } from './warnings.js';
import { lineChart, barChart } from './charts.js';
import { icon } from './icons.js';
import { WET_MM } from './runs.js';
import {
  MODEL_LABEL, agreementText, temp, num, wind, windWithUnit, toTemp, toWind, toRain, rainDigits, rainWithUnit, snowWithUnit, pressureWithUnit, distanceWithUnit,
  elevationLabel, coordLabel, dayName, shortDay, escapeHtml,
} from './format.js';
import { t, prefs, CHOICES } from './i18n.js';

export const HOURS_SHOWN = 48;

const skyWord = (kind) => t(kind === 'rain' ? 'skyRain' : kind === 'snow' ? 'skySnow' : kind);
const direction = (degrees) => t('directions').split(',')[compass(degrees)];
const closeButton = () => `<button class="close" type="button" aria-label="${t('close')}">✕</button>`;

export const SPOT_TABS = ['now', 'hours', 'week', 'models'];
const TAB_TEXT = { now: 'tabNow', hours: 'tabHours', week: 'tabWeek', models: 'tabModels' };

// The fixed top of the panel: which spot this is, and its four views.
export function spotTitle({ name, mine, near }) {
  if (mine) return t('locate');
  return (name && inScript(name, prefs.lang)) ?? (near ? (near.at ? near.name : t('nearPlace', { place: near.name })) : t('spot'));
}

export function renderHead({ lat, lon, elevation, ...spot }, saved, tab) {
  const known = elevation !== null && elevation !== undefined;
  const title = spotTitle(spot);
  const under = known ? `${elevationLabel(elevation)}, ${coordLabel(lat, lon)}` : coordLabel(lat, lon);
  return (
    `<header class="where"><div class="place"><span class="elev">${escapeHtml(title)}</span><span class="coords">${escapeHtml(under)}</span></div>` +
    (saved === null ? '' : `<button class="save" type="button" aria-pressed="${saved}">${saved ? `★ ${t('saved')}` : `☆ ${t('save')}`}</button>`) +
    closeButton() +
    `</header>` +
    `<nav class="seg" style="--at:${SPOT_TABS.indexOf(tab)}">` +
    SPOT_TABS.map((id) => `<button type="button" data-tab="${id}" aria-current="${id === tab}">${t(TAB_TEXT[id])}</button>`).join('') +
    `</nav>`
  );
}

export function renderLoading() {
  return `<div class="hero loading"><p>${t('fetching')}</p></div>`;
}

export function renderError(message) {
  return `<p class="status">${escapeHtml(message)}</p><button class="retry" type="button">${t('retry')}</button>`;
}

// Five small marks, one per model: filled ones agree. Deliberately quiet.
function agreeLine(a) {
  if (a.level === 'unknown') return `<p class="agree">${agreementText(a)}</p>`;
  const pips = Array.from({ length: a.total }, (_, i) => `<i class="${i < a.agree ? 'on' : ''}"></i>`).join('');
  return `<p class="agree ${a.level}"><span class="pips" aria-hidden="true">${pips}</span>${agreementText(a)}</p>`;
}

const range = (values) => (values.length > 1 ? `${temp(Math.min(...values))} ${t('to')} ${temp(Math.max(...values))}` : '');
const hhmm = (iso) => escapeHtml(String(iso ?? '').slice(11, 16) || '–');

function when(parsed, iso) {
  const d = parsed.dailyTimes.indexOf(iso.slice(0, 10));
  return `${d < 0 ? '' : dayName(iso.slice(0, 10), d)} ${hhmm(iso)}`;
}

// The same inside a sentence, always with the day, so tomorrow's 16:00 is never read as today's.
export function whenInText(parsed, iso) {
  const d = parsed.dailyTimes.indexOf(iso.slice(0, 10));
  return d === 0 || d === 1 ? t(d ? 'tomorrowAt' : 'todayAt', { time: hhmm(iso) }) : hhmm(iso);
}

const WARNING_TITLES = { gusts: 'wGusts', rain: 'wRain', snow: 'wSnow', heat: 'wHeat', cold: 'wCold' };

function warningText(w) {
  const title = WARNING_TITLES[w.id] ?? `${w.id}${w.level === 3 ? 'Likely' : 'Possible'}`;
  const peak = {
    gusts: () => t('upTo', { value: windWithUnit(w.peak) }),
    rain: () => `${t('upTo', { value: rainWithUnit(w.peak) })} ${t('in24')}`,
    snow: () => `${t('upTo', { value: snowWithUnit(w.peak) })} ${t('in24')}`,
    heat: () => t('upTo', { value: temp(w.peak) }),
    cold: () => temp(w.peak),
  }[w.id];
  return { title: t(title), peak: peak ? peak() : t('upToModels', { n: w.peak }) };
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
          `<span>${when(parsed, w.from)} ${t('to')} ${when(parsed, w.to)} · ${peak}</span></div></li>`
        );
      })
      .join('') +
    `</ul><p class="note">${t('notOfficial')}</p>`
  );
}

// The next 24 hours in three short lines.
function comingBlock(parsed, start) {
  const o = outlook(parsed, start);
  const what = o.wet.snow ? 'snow' : 'rain';
  const wet = o.wet.time
    ? t(`${what}${o.wet.now ? 'Until' : 'From'}`, { time: whenInText(parsed, o.wet.time) })
    : t(o.wet.now ? `${what}On` : 'dry');
  return (
    `<section class="coming"><h2>${t('coming')}</h2><ul>` +
    `<li class="c-rain">${icon(o.wet.time || o.wet.now ? what : 'clear', false, 24)}<span>${wet}</span></li>` +
    (o.gust ? `<li class="c-wind"><i aria-hidden="true">≋</i><span>${t('gustPeak', { value: windWithUnit(o.gust.value), time: whenInText(parsed, o.gust.time) })}</span></li>` : '') +
    (o.low ? `<li class="c-low"><i aria-hidden="true">↓</i><span>${t('lowest', { value: temp(o.low.value), time: whenInText(parsed, o.low.time) })}</span></li>` : '') +
    `</ul></section>`
  );
}

// The chance of rain or snow as ten drops, each standing for one in ten forecasts.
export function renderRuns(totals) {
  if (!totals?.length) return '';
  const wet = totals.filter((mm) => mm >= WET_MM);
  const share = wet.length / totals.length;
  const tens = Math.round(share * 10);
  const drop = '<svg viewBox="0 0 16 20"><path d="M8 1C8 1 1.5 8.6 1.5 13a6.5 6.5 0 0 0 13 0C14.5 8.6 8 1 8 1Z"/></svg>';
  return (
    `<h2>${t('runsTitle')}</h2><div class="runs-line"><b>${Math.round(share * 100)}%</b>` +
    `<span class="drops" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<i${i < tens ? ' class="on"' : ''} style="--n:${i}">${drop}</i>`).join('')}</span></div>` +
    `<p>${t(tens === 0 ? 'runsNone' : tens === 10 ? 'runsAll' : 'runsLine', { n: tens })}${tens ? ` ${t('runsAmount', { value: rainWithUnit(wet[Math.floor(wet.length / 2)]) })}` : ''}</p>`
  );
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
const localMinutes = (parsed, now) => minutes(new Date(now.getTime() + parsed.utcOffsetSeconds * 1000).toISOString());

// Where the sun is between rising (0) and setting (1), or null when it is down.
export function sunPlace(parsed, now = new Date()) {
  const [rise, set] = ['sunrise', 'sunset'].map((v) => MODELS.map((m) => parsed.daily[v]?.[m]?.[0]).find(Boolean));
  if (!rise || !set) return null;
  const k = (localMinutes(parsed, now) - minutes(rise)) / (minutes(set) - minutes(rise));
  return { rise, set, length: minutes(set) - minutes(rise), at: k >= 0 && k <= 1 ? k : null };
}

function sunBlock(sun) {
  if (!sun || sun.length <= 0) return '';
  const angle = Math.PI * (1 - (sun.at ?? 0));
  const [x, y] = [160 + 120 * Math.cos(angle), 74 - 58 * Math.sin(angle)];
  return (
    `<section class="sunpath"><h2>${t('sunTimes')}</h2><svg viewBox="0 0 320 96" aria-hidden="true">` +
    `<path class="way" d="M40 74A120 58 0 0 1 280 74"/><line class="ground" x1="8" x2="312" y1="74" y2="74"/>` +
    (sun.at === null ? '' : `<path class="gone" pathLength="1" style="--k:${sun.at.toFixed(3)}" d="M40 74A120 58 0 0 1 280 74"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/>`) +
    `<text x="40" y="91">${hhmm(sun.rise)}</text><text x="280" y="91">${hhmm(sun.set)}</text></svg>` +
    `<p>${t('daylight', { h: Math.floor(sun.length / 60), m: sun.length % 60 })}</p></section>`
  );
}

// What the moving sky needs to know. All of it is forecast data.
export function skyWeather(parsed, now = new Date()) {
  const i = nowIndex(parsed, now);
  const at = (v) => consensusAt(parsed, v, i);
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

function nowTab(parsed, elevation) {
  const i = nowIndex(parsed);
  const at = (v) => consensusAt(parsed, v, i);
  const temps = at('temperature_2m');
  const vals = temps.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const night = at('is_day').value === 0;
  const dir = at('wind_direction_10m').values[0]?.value;
  // Each hourly value is the rain of the hour before it, so the next three hours start one step on.
  const rain3 = [1, 2, 3].reduce((s, k) => s + (consensusAt(parsed, 'precipitation', i + k).value ?? 0), 0);
  const day = (v) => consensusAt(parsed, v, 0, 'daily').value;
  const row = (label, v, write) => {
    const c = at(v);
    return [label, c.value === null ? '–' : write(c.value), c.count];
  };
  const percent = (v) => `${num(v)}%`;
  const rows = [
    [t('next3'), rainWithUnit(rain3)],
    row(t('chance'), 'precipitation_probability', percent),
    row(t('humidity'), 'relative_humidity_2m', percent),
    row(t('cloud'), 'cloud_cover', percent),
    row(t('visibility'), 'visibility', distanceWithUnit),
    row(t('pressure'), 'pressure_msl', pressureWithUnit),
    row(t('uvNow'), 'uv_index', (v) => num(v, 1)),
    [t('uvToday'), num(day('uv_index_max'), 1)],
    row(t('snowDepth'), 'snow_depth', (v) => snowWithUnit(v * 100)),
  ];
  return (
    `<div class="hero sky-${sky?.kind ?? 'cloudy'}${night ? ' night' : ''}"><canvas aria-hidden="true"></canvas>` +
    `<div class="temp" data-value="${temps.value === null ? '' : Math.round(toTemp(temps.value))}">${temp(temps.value)}</div>` +
    (range(vals) ? `<div class="span">${range(vals)} ${t('acrossModels')}</div>` : '') +
    `<div class="hero-words"><b>${sky ? skyWord(sky.kind) : ''}</b><span>${t('feels')} ${temp(at('apparent_temperature').value)}</span></div>` +
    `<p class="windline">${dir === undefined ? '' : `<span class="arrow" style="--from:${dir}deg" aria-hidden="true">↓</span>`}` +
    `${t('wind')} <b>${windWithUnit(at('wind_speed_10m').value)}</b> ${dir === undefined ? '' : `${t('from')} ${direction(dir)}`}, ` +
    `${t('gusts')} <b>${wind(at('wind_gusts_10m').value)}</b></p></div>` +
    agreeLine(agreement('temperature_2m', vals)) +
    warningsBlock(parsed, i) +
    comingBlock(parsed, i) +
    `<section class="runs"></section>` +
    (SHOW_FREEZING ? freezingBlock(at('freezing_level_height').value, elevation) : '') +
    sunBlock(sunPlace(parsed)) +
    `<section><h2>${t('details')}</h2><dl class="facts-list">` +
    rows
      .map(([label, value, count]) => `<div><dt>${label}</dt><dd>${value}${count && count < 3 ? ` <small>${count} ${t(count > 1 ? 'models' : 'model')}</small>` : ''}</dd></div>`)
      .join('') +
    `</dl></section>`
  );
}

export function hourSlice(parsed) {
  const start = nowIndex(parsed);
  return parsed.times.slice(start, start + HOURS_SHOWN).map((time, k) => ({ time, i: start + k }));
}

export function hourReadout(parsed, hour) {
  const m = (v) => consensusAt(parsed, v, hour.i).value;
  const sky = skyAt(parsed, hour.i);
  return (
    `<b>${when(parsed, hour.time)}</b> ${sky ? skyWord(sky.kind) : ''} · ${temp(m('temperature_2m'))} (${t('feelsShort')} ${temp(m('apparent_temperature'))}) · ` +
    `${rainWithUnit(m('precipitation'))}, ${num(m('precipitation_probability'))}% · ${t('wind').toLowerCase()} ${wind(m('wind_speed_10m'))}, ${t('gusts')} ${windWithUnit(m('wind_gusts_10m'))}`
  );
}

function hoursTab(parsed) {
  const hours = hourSlice(parsed);
  const med = (v, convert = (x) => x) => hours.map((h) => convert(consensusAt(parsed, v, h.i).value));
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
        const d = parsed.dailyTimes.indexOf(h.time.slice(0, 10));
        return { i, text: shortDay(h.time.slice(0, 10), d), day: true };
      }
      // The hours next to midnight would run into the day name.
      return i % 3 === 0 && clock !== '23' && clock !== '01' ? { i, text: clock } : null;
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
    lineChart({ values: med('temperature_2m', toTemp), low: edge('temperature_2m', Math.min), high: edge('temperature_2m', Math.max), labels, unit: '°' }) +
    `<h3 class="rain-h">${t('cRain', { unit: t(prefs.rain) })}</h3>` +
    barChart({ values: med('precipitation', toRain), labels, floor: toRain(2), digits: rainDigits() }) +
    `<h3 class="wind-h">${t('cWind')} ${t(prefs.wind)} <small>${t('cWindKey')}</small></h3>` +
    lineChart({ values: med('wind_speed_10m', toWind), second: med('wind_gusts_10m', toWind), labels, unit: '' }) +
    `</div>`
  );
}

function weekTab(parsed) {
  const day = (v, d) => consensusAt(parsed, v, d, 'daily');
  const days = parsed.dailyTimes.map((date, d) => ({ date, d, hi: day('temperature_2m_max', d), lo: day('temperature_2m_min', d) }));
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
    const sun = (v) => hhmm(MODELS.map((m) => parsed.daily[v]?.[m]?.[d]).find(Boolean));
    const fact = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
    return (
      `<li><button type="button" class="day" aria-expanded="false" aria-controls="day${d}">` +
      `<span class="dn">${shortDay(date, d)}</span>${sky ? icon(sky.kind) : '<span></span>'}<span class="pop">${chance === null ? '' : `${num(chance)}%`}</span>` +
      `<span class="lo">${temp(lo.value)}</span><span class="track"><span style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span><span class="hi">${temp(hi.value)}</span></button>` +
      `<div class="more" id="day${d}" inert><div><p class="cw">${dayName(date, d)}${sky ? `: ${skyWord(sky.kind).toLowerCase()}` : ''}</p><dl class="facts-list">` +
      fact(t('rain'), rainWithUnit(day('precipitation_sum', d).value)) +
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

function modelsTab(parsed) {
  const i = nowIndex(parsed);
  const of = (v, m, k = i, scope = 'hourly') => parsed[scope]?.[v]?.[m]?.[k];
  const rows = MODELS.map((m) => {
    const code = of('weather_code', m);
    return (
      `<tr><th>${MODEL_LABEL[m]}</th><td>${typeof code === 'number' ? skyWord(kindOf(code)) : '–'}</td>` +
      `<td>${temp(of('temperature_2m', m))}</td><td>${wind(of('wind_speed_10m', m))}</td><td>${num(toRain(of('precipitation', m)), rainDigits())}</td></tr>`
    );
  }).join('');
  const heads = parsed.dailyTimes.map((date, d) => `<th>${shortDay(date, d)}</th>`).join('');
  const highs = MODELS.map(
    (m) => `<tr><th>${MODEL_LABEL[m]}</th>${parsed.dailyTimes.map((_, d) => `<td>${temp(of('temperature_2m_max', m, d, 'daily'))}</td>`).join('')}</tr>`,
  ).join('');
  return (
    `<h2>${t('eachNow')}</h2><div class="scroll"><table><thead><tr><th>${t('thModel')}</th><th>${t('thSky')}</th><th>${t('thTemp')}</th><th>${t('wind')} ${t(prefs.wind)}</th><th>${t('rain')} ${t(prefs.rain)}</th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `<h2>${t('dailyHigh')}</h2><div class="scroll"><table><thead><tr><th>${t('thModel')}</th>${heads}</tr></thead><tbody>${highs}</tbody></table></div>`
  );
}

const TABS = { now: nowTab, hours: hoursTab, week: weekTab, models: modelsTab };

export function renderView(tab, parsed, ctx) {
  const elevation = ctx.elevation ?? parsed.elevation;
  const source = '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a>';
  return TABS[tab](parsed, elevation) + `<footer class="credit">${t('credit', { elevation: escapeHtml(elevationLabel(elevation)), source })}</footer>`;
}

export const renderSavedHead = () => `<header class="where"><div class="place"><span class="elev">${t('savedSpots')}</span></div>${closeButton()}</header>`;

export function renderSaved(spots) {
  if (!spots.length) return `<p class="status">${t('savedEmpty')}</p>`;
  return (
    `<ul class="list">` +
    spots
      .map((s, i) =>
        `<li><button type="button" class="open" data-i="${i}"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(coordLabel(s.lat, s.lon))}</span></button>` +
        `<button type="button" class="remove" data-i="${i}" aria-label="${t('remove')} ${escapeHtml(s.name)}">🗑</button></li>`)
      .join('') +
    `</ul>`
  );
}

const SETTINGS = {
  lang: 'language', label: 'labelUnit', temp: 'temperatureUnit', wind: 'windUnit', height: 'heightUnit',
  rain: 'rainUnit', snow: 'snowUnit', pressure: 'pressureUnit', distance: 'distanceUnit',
};
const CHOICE_TEXT = { lang: { en: 'English', mk: 'Македонски' }, temp: { c: '°C', f: '°F' } };
const LABEL_TEXT = { none: 'valueNone', temp: 'layerTemp', wind: 'layerWindShort', rain: 'layerRain', chance: 'layerChance' };

const kindOfRow = (pref) => (pref === 'label' ? ' class="words"' : pref !== 'lang' && CHOICES[pref].length === 2 ? ' class="short"' : '');

// Every setting as a row of buttons, the chosen one pressed.
export function renderSettings() {
  return Object.entries(SETTINGS)
    .map(([pref, title]) =>
      `<span id="set-${pref}"${kindOfRow(pref)}>${t(title)}</span><div${kindOfRow(pref)} role="group" aria-labelledby="set-${pref}" style="--n:${CHOICES[pref].length}">` +
      CHOICES[pref]
        .map((v) => `<button type="button" data-pref="${pref}" data-value="${v}" aria-pressed="${prefs[pref] === v}">${CHOICE_TEXT[pref]?.[v] ?? t(pref === 'label' ? LABEL_TEXT[v] : v)}</button>`)
        .join('') +
      `</div>`)
    .join('');
}

export function renderResults(places) {
  if (!places.length) return `<li class="none">${t('nothing')}</li>`;
  const kinds = Object.fromEntries(t('kinds').split(',').map((pair) => pair.split(':')));
  const kindName = (kind) => (prefs.lang === 'en' ? kind : kinds[kind]);
  return places
    .map((p, i) => `<li><button type="button" data-i="${i}"><b>${escapeHtml(p.name)}</b><span>${escapeHtml([kindName(p.kind), p.area].filter(Boolean).join(' · '))}</span></button></li>`)
    .join('');
}
