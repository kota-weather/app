// Small weather drawings, coloured by CSS. The sun turns, clouds drift and what falls keeps falling; a device set
// to less motion shows them still.
const burst = (cx, cy, r) => {
  const points = Array.from({ length: 24 }, (_, i) => {
    const [a, q] = [(i * Math.PI) / 12, i % 2 ? r * 0.74 : r];
    return `${(cx + q * Math.cos(a)).toFixed(1)} ${(cy + q * Math.sin(a)).toFixed(1)}`;
  });
  return `<g class="spin"><path class="sun" d="M${points.join('L')}Z"/><circle class="core" cx="${cx}" cy="${cy}" r="${(r * 0.52).toFixed(1)}"/></g>`;
};
// A slim crescent, with a star beside it, or two under a sky with hardly any cloud.
const CRESCENT = 'M13.75 4.21A12 12 0 1 0 26.42 21.95A11 11 0 0 1 13.75 4.21Z';
const star = (x, y, r) => `<path class="star" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
const moon = (stars) => `<g transform="translate(-2 2) scale(.94)"><path class="moon" d="${CRESCENT}"/></g>` + (stars ? star(24, 8, 4.5) : '') + (stars > 1 ? star(29, 16, 2.8) : '');
const cloud = (move = '', tone = '') => `<g transform="translate(${move || '0 -2'})"><path class="cloud${tone}" d="M9 26a6.5 6.5 0 0 1-.6-13 8 8 0 0 1 15.4-1A7 7 0 0 1 23 26z"/></g>`;
const falling = (xs, draw) => xs.map((x, i) => `<g class="fall" style="animation-delay:-${(i * 0.8).toFixed(1)}s">${draw(x, i)}</g>`).join('');
const drops = (xs) => falling(xs, (x) => `<line class="drop" x1="${x}" y1="24" x2="${x - 2}" y2="29"/>`);

// How many stars stand beside the moon: the forecast's cloud cover in percent decides.
export const starsFor = (cloudCover) => (cloudCover !== null && cloudCover < 15 ? 2 : 1);

export function icon(kind, night = false, size = 28, stars = 1) {
  const wet = () => cloud('0 -5', ' dark');
  const body = {
    clear: () => (night ? moon(stars) : burst(16, 16, 13)),
    partly: () => (night ? `<g transform="translate(8 -3) scale(.75)">${moon(0)}</g>` : burst(21, 11, 10)) + cloud('-2 3', ' light'),
    cloudy: () => cloud(),
    fog: () => cloud('0 -5') + '<path class="mist" d="M6 25h20M9 29h16"/>',
    drizzle: () => wet() + drops([13, 21]),
    rain: () => wet() + drops([11, 17, 23]),
    snow: () => wet() + falling([10, 17, 24], (x, i) => `<circle class="flake" cx="${x}" cy="${i % 2 ? 28 : 26}" r="2.1"/>`),
    thunder: () => wet() + '<path class="bolt" d="M18 19l-6 8h4l-2 5 7-8h-4z"/>',
  }[kind];
  return `<svg class="wx" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true">${body?.() ?? ''}</svg>`;
}

// The sun by itself, to stand on a drawing.
export const sunAt = (x, y, r) => burst(x, y, r);

// Interface icons: one set, one stroke, the colour of the text around them.
const GLYPHS = {
  star: 'M12 4l2.5 5.2 5.7.8-4.1 4 1 5.7L12 17l-5.1 2.7 1-5.7-4.1-4 5.7-.8z',
  close: 'M6 6l12 12M18 6L6 18',
  pencil: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
  wind: 'M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 14h15a2.5 2.5 0 1 1-2.5 2.5',
  next: 'M9 5l7 7-7 7',
  down: 'M12 5v14M6.5 13.5L12 19l5.5-5.5',
};
export const glyph = (name, size = 18) => `<svg class="ui" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${GLYPHS[name]}"/></svg>`;
