import { consensusAt, confidenceLabel, nowIndex } from './forecast.js';
import { dotStripSvg } from './dots.js';
import {
  MODEL_LABEL,
  CONFIDENCE_WORDS,
  temp,
  num,
  elevationLabel,
  coordLabel,
  dayName,
  hourLabel,
  escapeHtml,
} from './format.js';

function whereBlock({ lat, lon, elevation }) {
  return (
    `<header class="where"><span class="elev">${escapeHtml(elevationLabel(elevation))}</span>` +
    `<span class="coords">${escapeHtml(coordLabel(lat, lon))}</span></header>`
  );
}

export function renderLoading(ctx) {
  return `${whereBlock(ctx)}<p class="status">Fetching five weather models for this spot.</p>`;
}

export function renderError(ctx, message) {
  return (
    `${whereBlock(ctx)}<p class="status">${escapeHtml(message)}</p>` +
    `<button class="retry" type="button">Try again</button>`
  );
}

function peekBlock(parsed) {
  const i = nowIndex(parsed);
  const t = consensusAt(parsed, 'temperature_2m', i);
  const w = consensusAt(parsed, 'wind_speed_10m', i);
  const g = consensusAt(parsed, 'wind_gusts_10m', i);
  const label = confidenceLabel('temperature_2m', t.spread, t.count);
  const vals = t.values.map((v) => v.value);
  const lo = vals.length ? Math.min(...vals) : null;
  const hi = vals.length ? Math.max(...vals) : null;
  const range =
    label === 'unknown' || lo === null
      ? ''
      : `<span class="range">${temp(lo)} to ${temp(hi)} across ${t.count} models</span>`;
  return (
    `<div class="now">` +
    `<div class="temp">${temp(t.value)}</div>` +
    `<div class="wind"><span class="big">${num(w.value)}</span> km/h wind` +
    `<span class="gust">gusts ${num(g.value)} km/h</span></div>` +
    `</div>` +
    `<div class="conf conf-${label}">` +
    dotStripSvg(vals, t.value) +
    `<p class="confword">${CONFIDENCE_WORDS[label]}${range}</p>` +
    `</div>`
  );
}

function next48Block(parsed) {
  const start = nowIndex(parsed);
  const cols = [];
  for (let i = start; i < parsed.times.length && i <= start + 48; i += 3) {
    const t = consensusAt(parsed, 'temperature_2m', i);
    const w = consensusAt(parsed, 'wind_speed_10m', i);
    let rain = 0;
    for (let k = i; k < i + 3; k++) rain += consensusAt(parsed, 'precipitation', k).value ?? 0;
    cols.push(
      `<div class="col"><span class="t">${hourLabel(parsed.times[i])}</span>` +
        `<span class="v">${temp(t.value)}</span><span class="w">${num(w.value)}</span>` +
        `<span class="p">${num(rain, 1)}</span></div>`,
    );
  }
  return (
    `<section class="block"><h2>Next 48 hours</h2><div class="strip">` +
    `<div class="col labels"><span class="t"> </span><span class="v">Temp</span><span class="w">Wind km/h</span><span class="p">Rain mm</span></div>` +
    cols.join('') +
    `</div></section>`
  );
}

function weekBlock(parsed) {
  const rows = [];
  for (let d = 0; d < parsed.dailyTimes.length; d++) {
    const hi = consensusAt(parsed, 'temperature_2m_max', d, 'daily');
    const lo = consensusAt(parsed, 'temperature_2m_min', d, 'daily');
    const rain = consensusAt(parsed, 'precipitation_sum', d, 'daily');
    const wind = consensusAt(parsed, 'wind_speed_10m_max', d, 'daily');
    const label = confidenceLabel('temperature_2m_max', hi.spread, hi.count);
    rows.push(
      `<li class="day conf-${label}"><span class="dn">${dayName(parsed.dailyTimes[d], d)}</span>` +
        `<span class="hl">${temp(hi.value)} / ${temp(lo.value)}</span>` +
        `<span class="dr">${num(rain.value, 1)} mm</span>` +
        `<span class="dw">${num(wind.value)} km/h</span>` +
        `<span class="dc">${label === 'unknown' ? '' : CONFIDENCE_WORDS[label]}</span></li>`,
    );
  }
  return `<section class="block"><h2>Next 7 days</h2><ul class="week">${rows.join('')}</ul></section>`;
}

function modelsBlock(parsed) {
  const i = nowIndex(parsed);
  const t = consensusAt(parsed, 'temperature_2m', i);
  const w = consensusAt(parsed, 'wind_speed_10m', i);
  const windBy = Object.fromEntries(w.values.map((v) => [v.model, v.value]));
  const rows = [...t.values]
    .sort((a, b) => b.value - a.value)
    .map(
      (v) =>
        `<li><span>${escapeHtml(MODEL_LABEL[v.model] ?? v.model)}</span><span>${temp(v.value)}</span><span>${num(windBy[v.model])} km/h</span></li>`,
    );
  return (
    `<section class="block"><h2>Each model right now</h2>` +
    `<ul class="models">${rows.join('') || '<li>No model data</li>'}</ul></section>`
  );
}

export function renderForecast(parsed, ctx) {
  const elevation = ctx.elevation ?? parsed.elevation;
  const source = ctx.elevation !== null && ctx.elevation !== undefined ? 'from the terrain map' : 'from the weather service';
  return (
    whereBlock({ ...ctx, elevation }) +
    peekBlock(parsed) +
    next48Block(parsed) +
    weekBlock(parsed) +
    modelsBlock(parsed) +
    `<footer class="credit">Adjusted to ${escapeHtml(elevationLabel(elevation))}, ${source}. ` +
    `Weather data by <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). ` +
    `The spot you tap is sent to Open-Meteo to get its forecast, and nothing is stored on any server of ours. ` +
    `A planning aid, not a safety tool: mountain weather can change fast.</footer>`
  );
}
