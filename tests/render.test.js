import { describe, it, expect } from 'vitest';
import { renderRuns, renderView, skyWeather, sunPlace, whenInText, SPOT_TABS } from '../src/render.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const times = Array.from({ length: 72 }, (_, i) => `2026-12-${22 + Math.floor(i / 24)}T${String(i % 24).padStart(2, '0')}:00`);
const all = (block, name, value) => MODELS.forEach((m) => (block[`${name}_${m}`] = value));
function forecast(missing = false) {
  const hourly = { time: times };
  const daily = { time: ['2026-12-22', '2026-12-23', '2026-12-24'] };
  if (!missing) {
    for (const [v, x] of Object.entries({ temperature_2m: 4, cloud_cover: 80, wind_speed_10m: 12, wind_direction_10m: 270, is_day: 1, weather_code: 3, precipitation: 0, freezing_level_height: 1900 })) all(hourly, v, times.map(() => x));
    all(daily, 'sunrise', daily.time.map((d) => `${d}T07:00`));
    all(daily, 'sunset', daily.time.map((d) => `${d}T16:00`));
    all(daily, 'temperature_2m_max', [8, 7, 9]);
    all(daily, 'temperature_2m_min', [1, 0, 2]);
  }
  return parseForecast({ elevation: 1064, utc_offset_seconds: 3600, hourly, daily });
}

describe('times in sentences', () => {
  it('always names the day, so tomorrow is never read as today', () => {
    expect(whenInText(forecast(), '2026-12-22T18:00')).toBe('today 18:00');
    expect(whenInText(forecast(), '2026-12-23T16:00')).toBe('tomorrow 16:00');
  });
});

describe('sun', () => {
  it('is halfway at midday and down at night, by the clock of the place', () => {
    expect(sunPlace(forecast(), new Date('2026-12-22T10:30:00Z')).at).toBeCloseTo(0.5);
    expect(sunPlace(forecast(), new Date('2026-12-22T20:00:00Z')).at).toBeNull();
    expect(sunPlace(forecast(true))).toBeNull();
  });
});

describe('moving sky', () => {
  it('shows no rain when none is forecast', () => {
    expect(skyWeather(forecast(), new Date('2026-12-22T11:00:00Z'))).toMatchObject({ cloud: 80, rain: 0, snow: 0, wind: 12, night: false });
  });
});

describe('ensemble runs', () => {
  it('shows the chance as a number and in plain words', () => {
    const html = renderRuns([0, 0.1, 2, 9]);
    expect(html).toContain('50%');
    expect(html).toContain('About 5 in 10 forecasts');
    expect(renderRuns([0, 0, 0])).toContain('Hardly any');
    expect(renderRuns([])).toBe('');
  });
});

describe('missing rain data', () => {
  it('is written as missing, not as dry or zero', () => {
    const p = forecast();
    p.hourly.precipitation = {};
    p.hourly.weather_code = {};
    const now = renderView('now', p, { elevation: 300 });
    expect(now).toContain('Not enough data about rain');
    expect(now).not.toMatch(/Dry for|0\.0 mm/);
    expect(renderView('hours', p, { elevation: 300 })).not.toContain('No precipitation expected');
  });
});

describe('every view', () => {
  it('copes with full and with missing data', () => {
    for (const p of [forecast(), forecast(true)]) {
      for (const tab of SPOT_TABS) {
        const html = renderView(tab, p, { elevation: null });
        expect(html).not.toMatch(/NaN|undefined|Infinity/);
      }
    }
  });
});
