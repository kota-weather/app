// The winds over the globe of the opening. They are drawn weather, not a forecast.
const RAD = Math.PI / 180;

// The winds: many fine trails carried by one flow, which is west and east by latitude plus a few turning storms.
const STORMS = [[-40, 48, 26, 16], [10, 58, -20, 13], [-120, 35, 22, 15], [75, -45, -26, 18], [150, 40, 22, 15], [-25, -40, -20, 14], [55, 15, 16, 11], [-75, 22, 20, 10]];
export function flow(lo, la) {
  let u = -13 * Math.cos((la * Math.PI) / 45);
  let v = 3.5 * Math.sin((lo * Math.PI) / 55 + (la * Math.PI) / 35);
  for (const [a, b, s, r] of STORMS) {
    const dx = ((((lo - a) % 360) + 540) % 360 - 180) * Math.cos(la * RAD);
    const dy = la - b;
    const w = ((s * Math.exp(-(dx * dx + dy * dy) / (r * r))) / r) * 1.6;
    u -= dy * w;
    v += dx * w;
  }
  return [u, v];
}
const STEP = 0.05;
const LONG = 18;
const fresh = (p) => Object.assign(p, { lo: Math.random() * 360 - 180, la: Math.asin(Math.random() * 1.9 - 0.95) / RAD, age: 0, life: 2 + Math.random() * 3, trail: [] });
function carry(p) {
  const [u, v] = flow(p.lo, p.la);
  p.lo += (u * STEP) / Math.max(0.35, Math.cos(p.la * RAD));
  p.la += v * STEP;
  p.age += STEP;
  // Each point is kept with what drawing it needs, so no frame has to work it out again.
  p.trail.push([p.lo * RAD, Math.sin(p.la * RAD), Math.cos(p.la * RAD)]);
  if (p.trail.length > LONG) p.trail.shift();
  if (p.age > p.life || Math.abs(p.la) > 78) fresh(p);
}
export function windField(count) {
  const parts = Array.from({ length: count }, () => {
    const p = fresh({});
    for (let n = Math.random() * 25; n > 0; n--) carry(p);
    return p;
  });
  let owed = 0;
  // The camera looks straight at `lon, lat` from `far` screen points above a globe of radius R.
  return (x, { cx, cy, R, far, lon, lat }, dt, alpha, u, colour = '38,98,146') => {
    owed += dt;
    for (; owed >= STEP; owed -= STEP) parts.forEach(carry);
    const [lon0, sin0, cos0] = [lon * RAD, Math.sin(lat * RAD), Math.cos(lat * RAD)];
    const horizon = R / (R + far) + 0.04;
    // Older parts of a trail are fainter and thinner: four strengths, each drawn in one go.
    const bands = [[], [], [], []];
    for (const p of parts) {
      const n = p.trail.length;
      if (n < 2 || Math.min(p.age / 0.5, (p.life - p.age) / 0.6) < 0.3) continue;
      let before = null;
      for (let i = 0; i < n; i++) {
        const [l, s, c] = p.trail[i];
        const d = l - lon0;
        const z = sin0 * s + cos0 * c * Math.cos(d);
        const at = z > horizon ? [cx + (R * c * Math.sin(d) * far) / (far + R * (1 - z)), cy - (R * (cos0 * s - sin0 * c * Math.cos(d)) * far) / (far + R * (1 - z))] : null;
        if (at && before) bands[Math.min(3, Math.floor(((i + LONG - n) / LONG) * 4))].push(before, at);
        before = at;
      }
    }
    x.lineCap = 'round';
    [[0.07, 0.8], [0.16, 1.1], [0.32, 1.4], [0.6, 1.7]].forEach(([a, w], k) => {
      const b = bands[k];
      x.beginPath();
      for (let i = 0; i < b.length; i += 2) {
        x.moveTo(...b[i]);
        x.lineTo(...b[i + 1]);
      }
      x.strokeStyle = `rgba(${colour},${a * alpha})`;
      x.lineWidth = w * u;
      x.stroke();
    });
  };
}
