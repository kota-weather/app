import { num } from './format.js';

// Small hand-drawn SVG charts. One measure per chart, a shared step width so they line up.
export const STEP = 34;
const H = 112;
const TOP = 18;
const BOTTOM = 92;

const x = (i) => STEP / 2 + i * STEP;
const known = (v) => typeof v === 'number' && Number.isFinite(v);

function frame(n, labels, body) {
  const ticks = labels
    .map(({ i, text, day }) =>
      (day ? `<line class="day" x1="${x(i) - STEP / 2}" x2="${x(i) - STEP / 2}" y1="4" y2="${BOTTOM}"/>` : '') +
      `<text class="tick${day ? ' dayname' : ''}" x="${x(i)}" y="${H - 4}">${text}</text>`)
    .join('');
  return (
    `<svg class="chart" width="${n * STEP}" height="${H}" viewBox="0 0 ${n * STEP} ${H}">` +
    `<line class="base" x1="0" x2="${n * STEP}" y1="${BOTTOM}" y2="${BOTTOM}"/>${body}${ticks}</svg>`
  );
}

const path = (points) => points.map(([px, py], k) => `${k ? 'L' : 'M'}${px},${py.toFixed(1)}`).join('');

export function lineChart({ values, low, high, second, labels, unit, every = 3 }) {
  const all = [values, low, high, second].flatMap((s) => s ?? []).filter(known);
  const min = Math.min(...all);
  const span = Math.max(...all) - min || 1;
  const y = (v) => BOTTOM - 8 - ((v - min) / span) * (BOTTOM - TOP - 14);
  const points = (series) => series.map((v, i) => (known(v) ? [x(i), y(v)] : null)).filter(Boolean);
  let body = '';
  if (low && high && points(high).length) {
    body += `<path class="range" d="${path(points(high))}${path(points(low).reverse()).replace('M', 'L')}Z"/>`;
  }
  if (second) body += `<path class="second" d="${path(points(second))}"/>`;
  body += `<path class="main" d="${path(points(values))}"/>`;
  values.forEach((v, i) => {
    if (i % every === 0 && known(v)) {
      body += `<circle class="point" cx="${x(i)}" cy="${y(v).toFixed(1)}" r="4"/>` +
        `<text class="value" x="${x(i)}" y="${(y(v) - 9).toFixed(1)}">${Math.round(v)}${unit}</text>`;
    }
  });
  return frame(values.length, labels, body);
}

export function barChart({ values, labels, floor = 2, digits = 1 }) {
  const max = Math.max(floor, ...values.filter(known));
  const body = values
    .map((v, i) => {
      // Too little to show even in the last decimal.
      if (!(v >= 0.5 / 10 ** digits)) return '';
      const h = Math.max(3, (v / max) * (BOTTOM - TOP));
      return (
        `<rect class="bar" x="${x(i) - STEP / 2 + 3}" y="${(BOTTOM - h).toFixed(1)}" width="${STEP - 6}" height="${h.toFixed(1)}" rx="4"/>` +
        `<text class="value" x="${x(i)}" y="${(BOTTOM - h - 4).toFixed(1)}">${num(v, digits)}</text>`
      );
    })
    .join('');
  return frame(values.length, labels, body);
}
