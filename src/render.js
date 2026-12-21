import { consensusAt, agreement, nowIndex, MODELS } from './forecast.js';
import { skyAt, kindOf, compass, KIND_WORDS } from './weather.js';
import { findWarnings } from './warnings.js';
import { lineChart, barChart } from './charts.js';
import { icon } from './icons.js';
import { MODEL_LABEL, agreementText, temp, num, elevationLabel, coordLabel, dayName, escapeHtml } from './format.js';

export const HOURS_SHOWN = 48;

function head({ lat, lon, elevation, name }, saved) {
  const title = name ?? elevationLabel(elevation);
  const under = name ? `${elevationLabel(elevation)} · ${coordLabel(lat, lon)}` : coordLabel(lat, lon);
  return (
    `<header class="where"><div><span class="elev">${escapeHtml(title)}</span><span class="coords">${escapeHtml(under)}</span></div>` +
    `<button class="save" type="button" aria-pressed="${saved}">${saved ? '★ Saved' : '☆ Save'}</button></header>`
  );
}

export function renderLoading(ctx) {
  return `${head(ctx, false)}<p class="status">Fetching five weather models for this spot.</p>`;
}

export function renderError(ctx, message) {
  return `${head(ctx, false)}<p class="status">${escapeHtml(message)}</p><button class="retry" type="button">Try again</button>`;
}

// Five small marks, one per model: filled ones agree. Deliberately quiet.
function agreeLine(a, values) {
  if (a.level === 'unknown') return `<p class="agree">${agreementText(a)}</p>`;
  const pips = Array.from({ length: a.total }, (_, i) => `<i class="${i < a.agree ? 'on' : ''}"></i>`).join('');
  return (
    `<p class="agree ${a.level}"><span class="pips" aria-hidden="true">${pips}</span>${agreementText(a)}` +
    `<span class="range">${temp(Math.min(...values))} to ${temp(Math.max(...values))}</span></p>`
  );
}

const hhmm = (iso) => escapeHtml(String(iso ?? '').slice(11, 16) || '–');

function when(parsed, iso) {
  const d = parsed.dailyTimes.indexOf(iso.slice(0, 10));
  return `${d < 0 ? '' : dayName(iso.slice(0, 10), d)} ${hhmm(iso)}`;
}

function warningsBlock(parsed, start) {
  const list = findWarnings(parsed, start);
  if (!list.length) return `<p class="calm">No warnings for the next 48 hours.</p>`;
  return (
    `<ul class="warnings">` +
    list
      .map((w) =>
        `<li class="level${w.level}"><span class="mark" aria-hidden="true">${w.level === 3 ? '!!' : '!'}</span><div><strong>${w.title}</strong>` +
        `<span>${when(parsed, w.from)} to ${when(parsed, w.to)} · ${w.unit === ' models' ? `up to ${w.peak} models` : `up to ${w.peak}${w.unit}`}</span></div></li>`)
      .join('') +
    `</ul><p class="note">Worked out from the models. Not an official warning.</p>`
  );
}

function tile(label, value, unit, count, extra = '') {
  const few = count && count < 3 ? `<em>${count} model${count > 1 ? 's' : ''}</em>` : '';
  return `<li><span>${label}</span><b>${value}<small>${unit}</small></b>${extra}${few}</li>`;
}

function nowTab(parsed) {
  const i = nowIndex(parsed);
  const at = (v) => consensusAt(parsed, v, i);
  const t = at('temperature_2m');
  const vals = t.values.map((v) => v.value);
  const sky = skyAt(parsed, i);
  const night = consensusAt(parsed, 'is_day', i).value === 0;
  const dir = at('wind_direction_10m').values[0]?.value;
  const rain3 = [0, 1, 2].reduce((s, k) => s + (consensusAt(parsed, 'precipitation', i + k).value ?? 0), 0);
  const show = (v, digits = 0, scale = 1) => {
    const c = at(v);
    return [c.value === null ? '–' : num(c.value * scale, digits), c.count];
  };
  const day = (v) => consensusAt(parsed, v, 0, 'daily');
  const sun = (v) => hhmm(MODELS.map((m) => parsed.daily[v]?.[m]?.[0]).find(Boolean));
  const [humid, humidN] = show('relative_humidity_2m');
  const [press, pressN] = show('pressure_msl');
  const [cloud, cloudN] = show('cloud_cover');
  const [vis, visN] = show('visibility', 1, 0.001);
  const [uv, uvN] = show('uv_index', 1);
  const [freeze, freezeN] = show('freezing_level_height');
  const [depth, depthN] = show('snow_depth', 0, 100);
  const [chance, chanceN] = show('precipitation_probability');
  return (
    `<div class="now">${sky ? icon(sky.kind, night, 56) : ''}<div class="temp">${temp(t.value)}</div>` +
    `<div class="cond"><b>${sky?.word ?? ''}</b><span>Feels like ${temp(at('apparent_temperature').value)}</span></div></div>` +
    `<p class="windline"><span class="arrow" style="--from:${dir ?? 0}deg" aria-hidden="true">↓</span>` +
    `Wind <b>${num(at('wind_speed_10m').value)}</b> km/h ${dir === undefined ? '' : `from ${compass(dir)}`}` +
    ` · gusts <b>${num(at('wind_gusts_10m').value)}</b></p>` +
    agreeLine(agreement('temperature_2m', vals), vals) +
    warningsBlock(parsed, i) +
    `<ul class="tiles">` +
    tile('Rain, next 3 h', num(rain3, 1), ' mm') +
    tile('Chance of rain', chance, ' %', chanceN) +
    tile('Humidity', humid, ' %', humidN) +
    tile('Cloud cover', cloud, ' %', cloudN) +
    tile('Pressure', press, ' hPa', pressN) +
    tile('Visibility', vis, ' km', visN) +
    tile('UV index', uv, '', uvN, `<i>today up to ${num(day('uv_index_max').value, 1)}</i>`) +
    tile('Freezing level', freeze, ' m', freezeN) +
    tile('Snow on ground', depth, ' cm', depthN) +
    tile('Sunrise', sun('sunrise'), '') +
    tile('Sunset', sun('sunset'), '') +
    `</ul>`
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
    `<b>${when(parsed, hour.time)}</b> ${sky?.word ?? ''} · ${temp(m('temperature_2m'))} (feels ${temp(m('apparent_temperature'))}) · ` +
    `${num(m('precipitation'), 1)} mm, ${num(m('precipitation_probability'))}% · wind ${num(m('wind_speed_10m'))}, gusts ${num(m('wind_gusts_10m'))} km/h`
  );
}

function hoursTab(parsed) {
  const hours = hourSlice(parsed);
  const med = (v) => hours.map((h) => consensusAt(parsed, v, h.i).value);
  const edge = (v, pick) => hours.map((h) => {
    const all = consensusAt(parsed, v, h.i).values.map((x) => x.value);
    return all.length ? pick(...all) : null;
  });
  const labels = hours
    .map((h, i) => {
      const clock = h.time.slice(11, 13);
      const newDay = clock === '00';
      if (i === 0) return { i, text: 'Now' };
      if (newDay) {
        const d = parsed.dailyTimes.indexOf(h.time.slice(0, 10));
        return { i, text: dayName(h.time.slice(0, 10), d).slice(0, d === 1 ? 8 : 3), day: true };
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
    `<p class="readout">${hourReadout(parsed, hours[0])}</p><p class="note">Tap a chart to read any hour. Swipe for 48 hours.</p>` +
    `<div class="hours"><div class="skies">${skies}</div>` +
    `<h3 class="temp-h">Temperature °C <small>line: middle model · shade: all models</small></h3>` +
    lineChart({ values: med('temperature_2m'), low: edge('temperature_2m', Math.min), high: edge('temperature_2m', Math.max), labels, unit: '°' }) +
    `<h3 class="rain-h">Rain and snow, mm per hour</h3>` +
    barChart({ values: med('precipitation'), labels }) +
    `<h3 class="wind-h">Wind km/h <small>solid: wind · dashed: gusts</small></h3>` +
    lineChart({ values: med('wind_speed_10m'), second: med('wind_gusts_10m'), labels, unit: '' }) +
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
      `<li><div class="top"><span class="dn">${dayName(date, d)}</span>${sky ? icon(sky.kind) : ''}<span class="cw">${sky?.word ?? ''}</span></div>` +
      `<div class="bar-row"><span>${temp(lo.value)}</span><span class="track"><span style="left:${left.toFixed(1)}%;width:${width.toFixed(1)}%"></span></span><span>${temp(hi.value)}</span></div>` +
      `<p class="facts"><span class="rain">Rain ${num(day('precipitation_sum', d).value, 1)} mm, ${num(day('precipitation_probability_max', d).value)}%</span>` +
      (snow >= 0.1 ? `<span class="rain">Snow ${num(snow, 1)} cm</span>` : '') +
      `<span class="wind">Wind ${num(day('wind_speed_10m_max', d).value)}, gusts ${num(day('wind_gusts_10m_max', d).value)} km/h</span>` +
      `<span>UV ${num(day('uv_index_max', d).value, 1)}</span><span>Sun ${sun('sunrise')} to ${sun('sunset')}</span></p>` +
      agreeLine(a, values) +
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
      `<tr><th>${MODEL_LABEL[m]}</th><td>${typeof code === 'number' ? KIND_WORDS[kindOf(code)] : '–'}</td>` +
      `<td>${temp(of('temperature_2m', m))}</td><td>${num(of('wind_speed_10m', m))}</td><td>${num(of('precipitation', m), 1)}</td></tr>`
    );
  }).join('');
  const heads = parsed.dailyTimes.map((date, d) => `<th>${dayName(date, d).slice(0, d < 2 ? 8 : 3)}</th>`).join('');
  const highs = MODELS.map(
    (m) => `<tr><th>${MODEL_LABEL[m]}</th>${parsed.dailyTimes.map((_, d) => `<td>${temp(of('temperature_2m_max', m, d, 'daily'))}</td>`).join('')}</tr>`,
  ).join('');
  return (
    `<h2>Each model right now</h2><table><thead><tr><th>Model</th><th>Sky</th><th>Temp</th><th>Wind km/h</th><th>Rain mm</th></tr></thead><tbody>${rows}</tbody></table>` +
    `<h2>Daily high, model by model</h2><div class="scroll"><table><thead><tr><th>Model</th>${heads}</tr></thead><tbody>${highs}</tbody></table></div>`
  );
}

const TABS = { now: nowTab, hours: hoursTab, week: weekTab, models: modelsTab };

export function renderView(tab, parsed, ctx, saved) {
  const elevation = ctx.elevation ?? parsed.elevation;
  return (
    head({ ...ctx, elevation }, saved) +
    TABS[tab](parsed) +
    `<footer class="credit">Adjusted to ${escapeHtml(elevationLabel(elevation))}. ` +
    `Weather data by <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). ` +
    `The spot you pick is sent to Open-Meteo to get its forecast, and nothing is stored on any server of ours. ` +
    `A planning aid, not a safety tool: mountain weather can change fast.</footer>`
  );
}

export function renderSaved(spots) {
  if (!spots.length) return `<h2>Saved spots</h2><p class="status">Nothing saved yet. Pick a spot and tap Save.</p>`;
  return (
    `<h2>Saved spots</h2><ul class="list">` +
    spots
      .map((s, i) =>
        `<li><button type="button" class="open" data-i="${i}"><b>${escapeHtml(s.name)}</b><span>${escapeHtml(coordLabel(s.lat, s.lon))}</span></button>` +
        `<button type="button" class="remove" data-i="${i}" aria-label="Remove ${escapeHtml(s.name)}">✕</button></li>`)
      .join('') +
    `</ul>`
  );
}

export function renderResults(places) {
  if (!places.length) return '<li class="none">Nothing found in North Macedonia. Try the Latin or Cyrillic spelling.</li>';
  return places
    .map((p, i) => `<li><button type="button" data-i="${i}"><b>${escapeHtml(p.name)}</b><span>${escapeHtml([p.kind, p.area].filter(Boolean).join(' · '))}</span></button></li>`)
    .join('');
}
