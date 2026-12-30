import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { renderView, skyWeather, whenInText } from '../src/render.js';
import { parseForecast, MODELS } from '../src/forecast.js';

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-22T11:30:00Z') }));
afterEach(() => vi.useRealTimers());

const stamps = (days) => Array.from({ length: days * 24 }, (_, i) => new Date(Date.UTC(2026, 11, 22, i)).toISOString().slice(0, 16));
const dates = (days) => Array.from({ length: days }, (_, d) => stamps(days)[d * 24].slice(0, 10));

// Ten models that agree, except where `change` says otherwise.
function forecast(change = () => {}, days = 3) {
  const times = stamps(days);
  const hourly = { time: times };
  const flat = { temperature_2m: 4, cloud_cover: 80, wind_speed_10m: 12, wind_direction_10m: 270, is_day: 1, weather_code: 3, precipitation: 0, snowfall: 0 };
  for (const [v, x] of Object.entries(flat)) for (const m of MODELS) hourly[`${v}_${m}`] = times.map(() => x);
  change((name, fill) => MODELS.forEach((m, k) => (hourly[`${name}_${m}`] = times.map((_, i) => fill(i, k)))));
  return parseForecast({ utc_offset_seconds: 0, hourly, daily: { time: dates(days) } });
}

const rows = (html) => html.split('<li>').slice(1);

describe('the sky of a day', () => {
  it('counts rain in the last hour before midnight to the day it fell in', () => {
    // Stamped 00:00 tomorrow: it fell from 23:00 to 24:00 today.
    const p = forecast((set) => {
      set('precipitation', (i) => (i === 24 ? 2 : 0));
      set('weather_code', (i) => (i === 24 ? 63 : 3));
    });
    const [today, tomorrow] = rows(renderView('week', p, {}));
    expect(today).toContain('Rain, 2.0 mm');
    expect(tomorrow).not.toContain('Rain,');
  });
});

describe('a day of much rain and a little snow', () => {
  const day = (snow, rain) => rows(renderView('week', forecast((set) => {
    // Twenty hours of rain, then one of snow. The water in a centimetre of snow is about 1.4 mm.
    set('precipitation', (i) => (i >= 1 && i <= 20 ? rain : i === 21 ? snow / 0.7 : 0));
    set('snowfall', (i) => (i === 21 ? snow : 0));
    set('weather_code', (i) => (i === 21 ? 71 : i >= 1 && i <= 20 ? 61 : 3));
  }), {}))[0];
  it('is named a rain day, with the water of the day', () => {
    expect(day(0.2, 1)).toContain('Rain, 20.3 mm');
  });
  it('stays a snow day when the snow is the most of it', () => {
    expect(day(14, 0.05)).toContain('Snow, 14.0 cm');
  });
});

describe('the next three hours', () => {
  const panel = (change) => renderView('now', forecast(change), {}).match(/<template id="panel-next3">(.*?)<\/template>/s)[1];
  it('gives its lines and range in the same three-hour sums as its figure', () => {
    // It is 11:30, so these are the hours stamped 12, 13 and 14, of which the last two are wet.
    const html = panel((set) => set('precipitation', (i) => (i === 13 || i === 14 ? 2 : 0)));
    expect(html).toContain('<p class="big">4.0 mm');
    expect(html).toContain('<b>4.0 mm</b></li>');
    expect(html).toContain('0.0 mm to 4.0 mm');
  });
  it('is not called dry when something is forecast but too little to measure', () => {
    const html = panel((set) => set('weather_code', (i) => (i === 14 ? 51 : 3)));
    expect(html).toContain('under 0.1 mm');
    expect(html).not.toContain('<span>Dry</span></p><div class="scale">');
  });
});

describe('the wind direction', () => {
  it('is that of the models together, not of the first one', () => {
    const p = forecast((set) => set('wind_direction_10m', (i, model) => (model === 0 ? 90 : 270)));
    expect(renderView('now', p, {})).toContain('from W');
    expect(skyWeather(p, new Date('2026-12-22T11:00:00Z')).from).toBeCloseTo(270);
  });
  it('averages across north', () => {
    const p = forecast((set) => set('wind_direction_10m', (i, model) => (model % 2 ? 350 : 10)));
    expect(renderView('now', p, {})).toContain('from N');
  });
});

describe('a day past the seven listed', () => {
  it('is still called tomorrow when it is', () => {
    vi.setSystemTime(new Date('2026-12-28T11:30:00Z'));
    expect(whenInText(forecast(undefined, 9), '2026-12-29T01:00')).toBe('tomorrow 01:00');
  });
});

describe('a day with no snow total', () => {
  it('stays a day of snow when the forecasts say snow', () => {
    const p = forecast((set) => {
      set('precipitation', () => 0.5);
      set('snowfall', () => null);
      set('weather_code', () => 73);
    });
    const [today] = rows(renderView('week', p, {}));
    expect(today).toContain('Snow');
    expect(today).not.toContain('Rain');
  });
});
