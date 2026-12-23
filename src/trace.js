// Draws lines that trace themselves from their first point to their last. Runs in a worker where it can,
// so the loading map does not hold it up, and on the page otherwise.

// The same curve as cubic-bezier(.6, 0, .3, 1) in CSS.
export function ease(x) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const at = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let [low, high] = [0, 1];
  for (let i = 0; i < 20; i++) {
    const s = (low + high) / 2;
    if (at(0.6, 0.3, s) < x) low = s;
    else high = s;
  }
  return at(0, 1, low);
}

export function lengthOf(points) {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return sum;
}

// Each line is { points: [[x, y], ...], colour, width, delay, duration }, with times in ms.
// `still` shows the finished drawing at once.
export function trace(canvas, { width, height, ratio, still, lines }) {
  const c = canvas.getContext('2d');
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  c.scale(ratio, ratio);
  c.lineJoin = 'round';
  const lengths = lines.map(({ points }) => lengthOf(points));
  const end = Math.max(...lines.map(({ delay, duration }) => delay + duration));
  const start = performance.now();
  const step = () => {
    const ms = still ? end : performance.now() - start;
    c.clearRect(0, 0, width, height);
    lines.forEach(({ points, colour, width: thick, delay, duration }, i) => {
      const shown = lengths[i] * ease((ms - delay) / duration);
      if (!shown) return;
      c.strokeStyle = colour;
      c.lineWidth = thick;
      c.setLineDash([shown, lengths[i]]);
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.stroke();
    });
    if (ms < end) requestAnimationFrame(step);
  };
  step();
}
