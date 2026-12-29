const at = ([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`;

// A soft line running down the page through every point, never further left or right than the real values.
export function downPath(points, start = 'M') {
  if (!points.length) return '';
  return start + at(points[0]) + points.slice(1).map(([px, py], k) => {
    const [qx, qy] = points[k];
    const half = (py - qy) / 2;
    return `C${at([qx, qy + half])} ${at([px, py - half])} ${at([px, py])}`;
  }).join('');
}
