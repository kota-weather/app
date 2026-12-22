import { num } from './format.js';

// Small hand-drawn charts. They share a step width, so the hours line up from one to the next.
export const STEP = 34;
const TOP = 22;

const x = (i) => STEP / 2 + i * STEP;
const known = (v) => typeof v === 'number' && Number.isFinite(v);
const at = ([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`;

// A soft line through every point that never rises or falls beyond the real values.
export function softPath(points, start = 'M') {
  if (!points.length) return '';
  const slope = points.slice(1).map(([px, py], k) => (py - points[k][1]) / (px - points[k][0]));
  const lean = points.map((_, k) => {
    const [a, b] = [slope[k - 1], slope[k]];
    return a === undefined || b === undefined || a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return start + at(points[0]) + points.slice(1).map(([px, py], k) => {
    const [qx, qy] = points[k];
    const third = (px - qx) / 3;
    return `C${at([qx + third, qy + lean[k] * third])} ${at([px - third, py - lean[k + 1] * third])} ${at([px, py])}`;
  }).join('');
}

// The median over the range of all models. Night hours are shaded, the warmest and coldest hour marked.
export function lineChart({ values, low, high, night = [], labels, unit, every = 3, height = 176 }) {
  const n = values.length;
  const bottom = height - 22;
  const all = [values, low, high].flatMap((s) => s ?? []).filter(known);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const span = max - min || 1;
  const y = (v) => bottom - 10 - ((v - min) / span) * (bottom - TOP - 14);
  const points = (series) => series.map((v, i) => (known(v) ? [x(i), y(v)] : null)).filter(Boolean);
  let body = night.map((dark, i) => (dark ? `<rect class="night" x="${i * STEP}" y="0" width="${STEP + 0.5}" height="${bottom}"/>` : '')).join('');
  if (all.length) {
    const step = span <= 8 ? 2 : span <= 20 ? 5 : 10;
    for (let v = Math.ceil(min / step) * step; v <= max; v += step) body += `<line class="grid" x1="0" x2="${n * STEP}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}"/>`;
  }
  if (low && high && points(high).length) {
    // Backwards along the lowest values: the same soft line, drawn from right to left.
    body += `<path class="range" d="${softPath(points(high))}${softPath(points(low).reverse(), 'L')}Z"/>`;
  }
  body += `<path class="main" d="${softPath(points(values))}"/>`;
  const median = values.filter(known);
  const marks = median.length ? [values.indexOf(Math.max(...median)), values.indexOf(Math.min(...median))] : [];
  values.forEach((v, i) => {
    if (!known(v)) return;
    const mark = marks.includes(i);
    if (!mark && (i % every || marks.some((m) => Math.abs(m - i) < 2))) return;
    if (mark) body += `<circle class="point" cx="${x(i)}" cy="${y(v).toFixed(1)}" r="4"/>`;
    body += `<text class="value${mark ? ' mark' : ''}" x="${x(i)}" y="${(y(v) - 10).toFixed(1)}">${Math.round(v)}${unit}</text>`;
  });
  const ticks = labels
    .map(({ i, text, day }) =>
      (day ? `<line class="day" x1="${x(i) - STEP / 2}" x2="${x(i) - STEP / 2}" y1="0" y2="${bottom}"/>` : '') +
      `<text class="tick${day ? ' dayname' : ''}" x="${x(i)}" y="${height - 5}">${text}</text>`)
    .join('');
  return `<svg class="chart" width="${n * STEP}" height="${height}" viewBox="0 0 ${n * STEP} ${height}">${body}${ticks}</svg>`;
}

// One number every few hours.
export const numberRow = (values, every = 3) => `<div class="chart nums">${values.map((v, i) => `<span>${i % every || !known(v) ? '' : num(v)}</span>`).join('')}</div>`;
