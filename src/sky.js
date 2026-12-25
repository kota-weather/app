// The moving sky behind the current weather. Everything in it comes from the forecast: how much
// cloud, how hard it rains or snows, how strong the wind is and which way it pushes.
import { calm } from './motion.js';

const FRAME_MS = 33;
// Same picture for the same weather, instead of a new one on every redraw.
function random(seed) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

// How the forecast numbers become a picture. Separate so it can be checked.
export function skyPlan({ cloud = 0, rain = 0, snow = 0, wind = 0, from = 270 }) {
  const falling = snow > 0 || rain >= 0.1;
  return {
    clouds: Math.round((cloud / 100) * 9),
    drops: falling && !snow ? Math.min(140, Math.round(18 + rain * 28)) : 0,
    flakes: snow > 0 ? Math.min(110, Math.round(20 + snow * 35)) : 0,
    // Wind from the west pushes to the right of the picture, as on a map with north up.
    push: -Math.sin((from * Math.PI) / 180) * Math.min(wind, 90),
  };
}

export function startSky(canvas, weather) {
  const plan = skyPlan(weather);
  const ctx = canvas.getContext('2d');
  const rnd = random(7);
  const many = (n, make) => Array.from({ length: n }, make);
  const clouds = many(plan.clouds, () => ({ x: rnd(), y: rnd() * 0.5, r: 0.13 + rnd() * 0.14, a: 0.1 + rnd() * 0.12 }));
  const drops = many(plan.drops, () => ({ x: rnd(), y: rnd(), v: 0.8 + rnd() * 0.5 }));
  const flakes = many(plan.flakes, () => ({ x: rnd(), y: rnd(), v: 0.09 + rnd() * 0.08, r: 1 + rnd() * 1.8, p: rnd() * 6 }));
  const stars = weather.night ? many(Math.round(46 * (1 - (weather.cloud ?? 0) / 100)), () => ({ x: rnd(), y: rnd() * 0.8, r: 0.5 + rnd(), p: rnd() * 6 })) : [];
  let w = 0;
  let h = 0;
  let last = 0;
  let clock = 0;
  let raf = 0;

  function size() {
    const scale = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function paint(dt) {
    clock += dt;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    for (const s of stars) {
      ctx.globalAlpha = 0.45 + 0.35 * Math.sin(clock * 0.8 + s.p);
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, 7);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (!weather.night && weather.sun !== null && (weather.cloud ?? 0) < 85) {
      // The sun stands where it is between sunrise (left) and sunset (right).
      const x = w * (0.5 + weather.sun * 0.42);
      const y = h * (0.75 - Math.sin(weather.sun * Math.PI) * 0.5);
      const glow = ctx.createRadialGradient(x, y, 4, x, y, 90);
      glow.addColorStop(0, 'rgba(255,222,120,.95)');
      glow.addColorStop(0.2, 'rgba(255,214,100,.45)');
      glow.addColorStop(1, 'rgba(255,214,100,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    }
    for (const c of clouds) {
      c.x += (plan.push * 0.0006 + 0.002) * dt;
      if (c.x > 1.3) c.x = -0.3;
      if (c.x < -0.3) c.x = 1.3;
      const r = c.r * w;
      const g = ctx.createRadialGradient(c.x * w, c.y * h, 0, c.x * w, c.y * h, r);
      g.addColorStop(0, `rgba(235,241,246,${c.a})`);
      g.addColorStop(0.6, `rgba(235,241,246,${c.a * 0.7})`);
      g.addColorStop(1, 'rgba(235,241,246,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(0, c.y * h * 0.5);
      ctx.scale(1, 0.5);
      ctx.fillRect(c.x * w - r, c.y * h - r, r * 2, r * 2);
      ctx.restore();
    }
    const slant = plan.push / 90;
    ctx.strokeStyle = 'rgba(205,228,255,.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of drops) {
      d.y += d.v * dt * 1.4;
      d.x += slant * d.v * dt * 0.7;
      if (d.y > 1) Object.assign(d, { y: -0.08, x: rnd() * 1.4 - 0.2 });
      ctx.moveTo(d.x * w, d.y * h);
      ctx.lineTo(d.x * w + slant * 9, d.y * h + 11 * d.v);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (const f of flakes) {
      f.y += f.v * dt;
      f.x += (slant * 0.12 + Math.sin(clock + f.p) * 0.012) * dt;
      if (f.y > 1) Object.assign(f, { y: -0.03, x: rnd() * 1.2 - 0.1 });
      ctx.beginPath();
      ctx.arc(f.x * w, f.y * h, f.r, 0, 7);
      ctx.fill();
    }
  }

  const loop = (now) => {
    if (!canvas.isConnected) return stop();
    raf = requestAnimationFrame(loop);
    if (now - last < FRAME_MS || canvas.closest('[data-moving]')) return;
    paint(Math.min(0.1, (now - last) / 1000));
    last = now;
  };
  // Rests while scrolled out of sight, to spare the battery. Browsers pause hidden pages themselves.
  const watch = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(raf);
    if (entry.isIntersecting && !calm()) raf = requestAnimationFrame(loop);
  });
  const resize = new ResizeObserver(() => {
    size();
    paint(0);
  });
  function stop() {
    cancelAnimationFrame(raf);
    watch.disconnect();
    resize.disconnect();
  }
  size();
  paint(0);
  watch.observe(canvas);
  resize.observe(canvas);
  return stop;
}
