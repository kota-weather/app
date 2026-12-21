// Small weather drawings, coloured by CSS.
const sun = (cx, cy, r) =>
  `<circle class="sun" cx="${cx}" cy="${cy}" r="${r}"/>` +
  [0, 45, 90, 135, 180, 225, 270, 315]
    .map((a) => `<line class="ray" x1="${cx}" y1="${cy - r - 2}" x2="${cx}" y2="${cy - r - 4.5}" transform="rotate(${a} ${cx} ${cy})"/>`)
    .join('');
const moon = '<path class="moon" d="M20 6a10 10 0 1 0 7 15A11 11 0 0 1 20 6z"/>';
const cloud = (dy = 0) => `<path class="cloud" transform="translate(0 ${dy})" d="M9 25a5.5 5.5 0 0 1 .5-11 7.5 7.5 0 0 1 14.3 1.2A5 5 0 0 1 23 25z"/>`;
const lines = (cls, xs, y1, y2) => xs.map((x) => `<line class="${cls}" x1="${x}" y1="${y1}" x2="${x - 2}" y2="${y2}"/>`).join('');

export function icon(kind, night = false, size = 28) {
  const body = {
    clear: night ? moon : sun(16, 16, 6.5),
    partly: (night ? moon : sun(21, 11, 5)) + cloud(3),
    cloudy: cloud(),
    fog: cloud(-4) + '<path class="mist" d="M6 25h20M9 29h16"/>',
    drizzle: cloud(-4) + lines('drop', [13, 21], 24, 27),
    rain: cloud(-4) + lines('drop', [11, 17, 23], 23, 30),
    snow: cloud(-4) + [11, 17, 23].map((x) => `<circle class="flake" cx="${x}" cy="27" r="1.8"/>`).join(''),
    thunder: cloud(-4) + '<path class="bolt" d="M18 19l-6 8h4l-2 5 7-8h-4z"/>',
  }[kind];
  return `<svg class="wx" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${body ?? ''}</svg>`;
}
