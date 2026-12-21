import { consensusAt, agreement, nowIndex, MODELS } from './forecast.js';
import { skyAt, kindOf, compass } from './weather.js';
import { findWarnings, outlook } from './warnings.js';
import { lineChart, barChart } from './charts.js';
import { icon } from './icons.js';
import {
  MODEL_LABEL, agreementText, temp, num, wind, windWithUnit, toTemp, toWind,
  elevationLabel, coordLabel, dayName, shortDay, escapeHtml,
} from './format.js';
import { t, prefs } from './i18n.js';

export const HOURS_SHOWN = 48;

const skyWord = (kind) => t(kind === 'rain' ? 'skyRain' : kind === 'snow' ? 'skySnow' : kind);
const direction = (degrees) => t('directions').split(',')[compass(degrees)];
const closeButton = () => `<button class="close" type="button" aria-label="${t('close')}">✕</button>`;

function head({ lat, lon, elevation, name, mine }, saved) {
  const label = mine ? t('locate') : name;
  const title = label ?? elevationLabel(elevation);
  const under = label ? `${elevationLabel(elevation)} · ${coordLabel(lat, lon)}` : coordLabel(lat, lon);
  return (
    `<header class="where"><div class="place"><span class="elev">${escapeHtml(title)}</span><span class="coords">${escapeHtml(under)}</span></div>` +
    (saved === null ? '' : `<button class="save" type="button" aria-pressed="${saved}">${saved ? `★ ${t('saved')}` : `☆ ${t('save')}`}</button>`) +
    closeButton() +
    `</header>`
  );
}

export function renderLoading(ctx) {
  return `${head(ctx, null)}<p class="status">${t('fetching')}</p>`;
}

export function renderError(ctx, message) {
  return `${head(ctx, null)}<p class="status">${escapeHtml(message)}</p><button class="retry" type="button">${t('retry')}</button>`;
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

const WARNING_TITLES = { gusts: 'wGusts', rain: 'wRain', snow: 'wSnow', heat: 'wHeat', cold: 'wCold' };

function warningText(w) {
  const title = WARNING_TITLES[w.id] ?? `${w.id}${w.level === 3 ? 'Likely' : 'Possible'}`;
  const peak = {
    gusts: () => t('upTo', { value: windWithUnit(w.peak) }),
    rain: () => `${t('upTo', { value: `${num(w.peak)} ${t('mm')}` })} ${t('in24')}`,
    snow: () => `${t('upTo', { value: `${num(w.peak)} ${t('cm')}` })} ${t('in24')}`,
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
    ? t(`${what}${o.wet.now ? 'Until' : 'From'}`, { time: hhmm(o.wet.time) })
    : t(o.wet.now ? `${what}On` : 'dry');
  return (
    `<section class="coming"><h2>${t('coming')}</h2><ul>` +
    `<li class="c-rain">${icon(o.wet.time || o.wet.now ? what : 'clear', false, 24)}<span>${wet}</span></li>` +
    (o.gust ? `<li class="c-wind"><i aria-hidden="true">≋</i><span>${t('gustPeak', { value: windWithUnit(o.gust.value), time: hhmm(o.gust.time) })}</span></li>` : '') +
    (o.low ? `<li class="c-low"><i aria-hidden="true">↓</i><span>${t('lowest', { value: temp(o.low.value), time: hhmm(o.low.time) })}</span></li>` : '') +
    `</ul></section>`
  );
}

// A coloured card holding a few related numbers. Values from fewer than 3 models say so.
function group(kind, title, rows) {
  const cells = rows
    .map(([label, value, unit = '', count]) => {
      const few = count && count < 3 ? `<em>${count} ${t(count > 1 ? 'models' : 'model')}</em>` : '';
      return `<div><span>${label}</span><b>${value}<small> ${unit}</small></b>${few}</div>`;
    })
    .join('');
  return `<section class="group g-${kind}"><h2>${title}</h2><div class="cells">${cells}</div></section>`;
}

function nowTab(parsed) {
  const i = nowIndex(parsed);
  const at = (v) => consensusAt(parsed, v, i);
  const temps = at('temperature_2m');
  const vals = temps.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const night = at('is_day').value === 0;
  const dir = at('wind_direction_10m').values[0]?.value;
  const rain3 = [0, 1, 2].reduce((s, k) => s + (consensusAt(parsed, 'precipitation', i + k).value ?? 0), 0);
  const show = (label, v, unit, digits = 0, scale = 1) => {
    const c = at(v);
    return [label, c.value === null ? '–' : num(c.value * scale, digits), c.value === null ? '' : unit, c.count];
  };
  const day = (v) => consensusAt(parsed, v, 0, 'daily');
  const sun = (v) => hhmm(MODELS.map((m) => parsed.daily[v]?.[m]?.[0]).find(Boolean));
  return (
    `<div class="hero sky-${sky?.kind ?? 'cloudy'}${night ? ' night' : ''}">` +
    `<div class="hero-top">${sky ? icon(sky.kind, night, 64) : ''}<div><div class="temp">${temp(temps.value)}</div>` +
    (range(vals) ? `<div class="span">${range(vals)} ${t('acrossModels')}</div>` : '') +
    `</div></div>` +
    `<div class="hero-words"><b>${sky ? skyWord(sky.kind) : ''}</b><span>${t('feels')} ${temp(at('apparent_temperature').value)}</span></div>` +
    `<p class="windline">${dir === undefined ? '' : `<span class="arrow" style="--from:${dir}deg" aria-hidden="true">↓</span>`}` +
    `${t('wind')} <b>${windWithUnit(at('wind_speed_10m').value)}</b> ${dir === undefined ? '' : `${t('from')} ${direction(dir)}`}` +
    ` · ${t('gusts')} <b>${wind(at('wind_gusts_10m').value)}</b></p></div>` +
    agreeLine(agreement('temperature_2m', vals)) +
    warningsBlock(parsed, i) +
    comingBlock(parsed, i) +
    group('rain', t('gRain'), [[t('next3'), num(rain3, 1), t('mm')], show(t('chance'), 'precipitation_probability', '%')]) +
    group('air', t('gAir'), [
      show(t('humidity'), 'relative_humidity_2m', '%'),
      show(t('cloud'), 'cloud_cover', '%'),
      show(t('pressure'), 'pressure_msl', t('hpa')),
      show(t('visibility'), 'visibility', t('km'), 1, 0.001),
    ]) +
    group('sun', t('gSun'), [
      [t('sunrise'), sun('sunrise')],
      [t('sunset'), sun('sunset')],
      show(t('uvNow'), 'uv_index', '', 1),
      [t('uvToday'), num(day('uv_index_max').value, 1), '', day('uv_index_max').count],
    ]) +
    group('snow', t('gSnow'), [
      show(t('freezing'), 'freezing_level_height', t('m')),
      show(t('snowDepth'), 'snow_depth', t('cm'), 0, 100),
    ])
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
    `${num(m('precipitation'), 1)} ${t('mm')}, ${num(m('precipitation_probability'))}% · ${t('wind').toLowerCase()} ${wind(m('wind_speed_10m'))}, ${t('gusts')} ${windWithUnit(m('wind_gusts_10m'))}`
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
      return i % 3 === 0 ? { i, text: clock } : null;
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
    `<div class="hours"><div class="skies">${skies}</div>` +
    `<h3 class="temp-h">${t('cTemp')} °${prefs.temp.toUpperCase()} <small>${t('cTempKey')}</small></h3>` +
    lineChart({ values: med('temperature_2m', toTemp), low: edge('temperature_2m', Math.min), high: edge('temperature_2m', Math.max), labels, unit: '°' }) +
    `<h3 class="rain-h">${t('cRain')}</h3>` +
    barChart({ values: med('precipitation'), labels }) +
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
    const a = agreement('temperature_2m_max', values);
    const left = lo.value === null ? 0 : ((lo.value - min) / span) * 100;
    const width = hi.value === null || lo.value === null ? 0 : ((hi.value - lo.value) / span) * 100;
    const snow = day('snowfall_sum', d).value;
    const sun = (v) => hhmm(MODELS.map((m) => parsed.daily[v]?.[m]?.[d]).find(Boolean));
    return (
      `<li class="sky-${sky?.kind ?? 'cloudy'}"><div class="top"><span class="dn">${dayName(date, d)}</span>${sky ? icon(sky.kind) : ''}<span class="cw">${sky ? skyWord(sky.kind) : ''}</span></div>` +
      `<div class="bar-row"><span>${temp(lo.value)}</span><span class="track"><span style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span><span>${temp(hi.value)}</span></div>` +
      (range(values) ? `<p class="spread">${t('highAcross')}: ${range(values)}</p>` : '') +
      `<p class="facts"><span class="rain">${t('rain')} ${num(day('precipitation_sum', d).value, 1)} ${t('mm')}, ${num(day('precipitation_probability_max', d).value)}%</span>` +
      (snow >= 0.1 ? `<span class="rain">${t('snow')} ${num(snow, 1)} ${t('cm')}</span>` : '') +
      `<span class="wind">${t('wind')} ${wind(day('wind_speed_10m_max', d).value)}, ${t('gusts')} ${windWithUnit(day('wind_gusts_10m_max', d).value)}</span>` +
      `<span>${t('uv')} ${num(day('uv_index_max', d).value, 1)}</span><span>${t('sunTimes')} ${sun('sunrise')} ${t('to')} ${sun('sunset')}</span></p>` +
      agreeLine(a) +
      `</li>`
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
      `<td>${temp(of('temperature_2m', m))}</td><td>${wind(of('wind_speed_10m', m))}</td><td>${num(of('precipitation', m), 1)}</td></tr>`
    );
  }).join('');
  const heads = parsed.dailyTimes.map((date, d) => `<th>${shortDay(date, d)}</th>`).join('');
  const highs = MODELS.map(
    (m) => `<tr><th>${MODEL_LABEL[m]}</th>${parsed.dailyTimes.map((_, d) => `<td>${temp(of('temperature_2m_max', m, d, 'daily'))}</td>`).join('')}</tr>`,
  ).join('');
  return (
    `<h2>${t('eachNow')}</h2><div class="scroll"><table><thead><tr><th>${t('thModel')}</th><th>${t('thSky')}</th><th>${t('thTemp')}</th><th>${t('wind')} ${t(prefs.wind)}</th><th>${t('rain')} ${t('mm')}</th></tr></thead><tbody>${rows}</tbody></table></div>` +
    `<h2>${t('dailyHigh')}</h2><div class="scroll"><table><thead><tr><th>${t('thModel')}</th>${heads}</tr></thead><tbody>${highs}</tbody></table></div>`
  );
}

const TABS = { now: nowTab, hours: hoursTab, week: weekTab, models: modelsTab };

export function renderView(tab, parsed, ctx, saved) {
  const elevation = ctx.elevation ?? parsed.elevation;
  const source = '<a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a>';
  return (
    head({ ...ctx, elevation }, saved) +
    TABS[tab](parsed) +
    `<footer class="credit">${t('credit', { elevation: escapeHtml(elevationLabel(elevation)), source })}</footer>`
  );
}

export function renderSaved(spots) {
  const top = `<header class="where"><div class="place"><span class="elev">${t('savedSpots')}</span></div>${closeButton()}</header>`;
  if (!spots.length) return `${top}<p class="status">${t('savedEmpty')}</p>`;
  return (
    `${top}<ul class="list">` +
    spots
      .map((s, i) =>
        `<li><button type="button" class="open" data-i="${i}"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(coordLabel(s.lat, s.lon))}</span></button>` +
        `<button type="button" class="remove" data-i="${i}" aria-label="${t('remove')} ${escapeHtml(s.name)}">🗑</button></li>`)
      .join('') +
    `</ul>`
  );
}

export function renderResults(places) {
  if (!places.length) return `<li class="none">${t('nothing')}</li>`;
  const kinds = Object.fromEntries(t('kinds').split(',').map((pair) => pair.split(':')));
  const kindName = (kind) => (prefs.lang === 'en' ? kind : kinds[kind]);
  return places
    .map((p, i) => `<li><button type="button" data-i="${i}"><b>${escapeHtml(p.name)}</b><span>${escapeHtml([kindName(p.kind), p.area].filter(Boolean).join(' · '))}</span></button></li>`)
    .join('');
}
