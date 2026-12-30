// The map pin: a slim eight-sided gem that turns above the chosen spot, drawn as seen from where the camera is.
// From straight above it is a square on the spot; the more the map is tilted, the higher it floats.
const ORANGE = [226, 98, 43];
const DARK = [140, 50, 14];
const LIGHT = [255, 178, 132];
const RADIUS = 10;
const HALF = 22;
const HEIGHT = 40;

const mix = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * k))})`;

// `pitch` and `yaw` in radians, `lift` is added to the height (the drop and the hover). Only the faces turned to the
// camera are drawn: the gem is convex, so those never cover each other.
export function faces(pitch, yaw, lift = 0) {
  const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
  // Points in space: x east, y up, z south.
  const corners = [[0, HALF, 0], [0, -HALF, 0]];
  for (let k = 0; k < 4; k++) {
    const a = yaw + (k * Math.PI) / 2;
    corners.push([RADIUS * Math.cos(a), 0, RADIUS * Math.sin(a)]);
  }
  const out = [];
  for (let k = 0; k < 4; k++) {
    for (const end of [0, 1]) {
      const [a, b, c] = [end, 2 + k, 2 + ((k + 1) % 4)].map((i) => corners[i]);
      const u = b.map((v, i) => v - a[i]);
      const w = c.map((v, i) => v - a[i]);
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      if (n.reduce((sum, v, i) => sum + v * (a[i] + b[i] + c[i]), 0) < 0) n = n.map((v) => -v);
      // The direction to the camera is (0, cos, sin).
      if (n[1] * cos + n[2] * sin <= 1e-9) continue;
      const lit = Math.max(0, (-0.55 * n[0] + 0.75 * n[1] + 0.35 * n[2]) / Math.hypot(...n));
      const colour = lit < 0.55 ? mix(DARK, ORANGE, lit / 0.55) : mix(ORANGE, LIGHT, Math.min(1, (lit - 0.55) / 0.45));
      const points = [a, b, c].map(([x, y, z]) => `${x.toFixed(2)},${(z * cos - (y + HEIGHT + lift) * sin).toFixed(2)}`);
      out.push({ end, colour, points: points.join(' ') });
    }
  }
  return out;
}

// The whole pin at one moment. `age` is the time since it was put down, `now` drives the turning, both in ms.
export function diamond({ pitch, bearing, age, now }) {
  const flat = Math.cos(pitch);
  const ellipse = (r, rest) => `<ellipse rx="${r.toFixed(1)}" ry="${(r * flat).toFixed(1)}" ${rest}/>`;
  const drop = age < 600 ? (1 - age / 600) ** 2 * 60 : 0;
  const hover = now ? Math.sin(now / 450) * 3 : 0;
  // One ripple where it lands.
  const k = (age - 550) / 800;
  return (
    (k > 0 && k < 1 ? ellipse(8 + 26 * k, `fill="none" stroke="rgb(${ORANGE})" stroke-width="2" opacity="${(1 - k).toFixed(2)}"`) : '') +
    ellipse(10, 'fill="rgba(31,42,51,.12)"') + ellipse(6.5, 'fill="rgba(31,42,51,.2)"') +
    faces(pitch, (now ? now / 900 : 0) - bearing + 0.4, drop + hover)
      .map((f) => `<polygon points="${f.points}" fill="${f.colour}" stroke="${f.colour}" stroke-width=".6" stroke-linejoin="round"/>`)
      .join('')
  );
}
