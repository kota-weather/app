// One dot per model on a horizontal strip, plus the median marked in survey orange.
export function dotStripSvg(values, med, { min, max, width = 240, height = 28 } = {}) {
  if (!values || values.length === 0 || med === null || med === undefined) return '';
  const lo0 = min ?? Math.min(...values, med);
  const hi0 = max ?? Math.max(...values, med);
  const pad = hi0 === lo0 ? 1 : (hi0 - lo0) * 0.12;
  const lo = lo0 - pad;
  const hi = hi0 + pad;
  const margin = 8;
  const x = (v) => margin + ((v - lo) / (hi - lo)) * (width - margin * 2);
  const mid = height / 2;
  const dots = values
    .map((v) => `<circle class="dot" cx="${x(v).toFixed(1)}" cy="${mid}" r="4"/>`)
    .join('');
  const mx = x(med).toFixed(1);
  return (
    `<svg class="dotstrip" viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="Model values and median">` +
    `<line class="axis" x1="${margin}" x2="${width - margin}" y1="${mid}" y2="${mid}"/>` +
    dots +
    `<line class="median" x1="${mx}" x2="${mx}" y1="3" y2="${height - 3}"/>` +
    `</svg>`
  );
}
