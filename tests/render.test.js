import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { renderHead, renderRuns, renderSaved, renderSettings, renderView, skyWeather, sunPlace, whenInText, SPOT_TABS } from '../src/render.js';
import { prefs } from '../src/i18n.js';
import { snowWithUnit } from '../src/format.js';
import { icon, starsFor } from '../src/icons.js';
import { parseForecast, MODELS } from '../src/forecast.js';

beforeEach(() => vi.useFakeTimers({ now: new Date('2026-12-22T11:30:00Z') }));
afterEach(() => vi.useRealTimers());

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

describe('the saved list', () => {
  const spots = [{ name: 'A', lat: 41, lon: 21, own: true }, { name: 'B', lat: 42, lon: 21, own: true }];
  it('offers to bring a removed place back where it stood', () => {
    const html = renderSaved(spots, null, false, { spot: { name: '<C>', lat: 43, lon: 21, own: true }, at: 1 });
    expect(html.indexOf('>A<')).toBeLessThan(html.indexOf('&lt;C&gt; removed'));
    expect(html.indexOf('class="undo"')).toBeLessThan(html.indexOf('>B<'));
  });
  it('still offers it when that was the only place', () => {
    expect(renderSaved([], null, false, { spot: spots[0], at: 0 })).toContain('class="undo"');
    expect(renderSaved([])).not.toContain('class="undo"');
  });
});

describe('times in sentences', () => {
  it('always names the day, so tomorrow is never read as today', () => {
    expect(whenInText(forecast(), '2026-12-22T18:00')).toBe('today 18:00');
    expect(whenInText(forecast(), '2026-12-23T16:00')).toBe('tomorrow 16:00');
  });
});

describe('a forecast that is still open after midnight', () => {
  it('moves today on, with its sun, and leaves yesterday out', () => {
    const p = forecast();
    p.daily.sunrise = { [MODELS[0]]: ['2026-12-22T07:00', '2026-12-23T07:09', '2026-12-24T07:10'] };
    vi.setSystemTime(new Date('2026-12-22T23:30:00Z'));
    expect(whenInText(p, '2026-12-23T16:00')).toBe('today 16:00');
    expect(sunPlace(p).rise).toBe('2026-12-23T07:09');
    const week = renderView('week', p, { elevation: 300 });
    expect(week.match(/class="dn">[^<]+/g)).toEqual(['class="dn">Today', 'class="dn">Tomorrow']);
  });
  it('says so when it no longer covers the present', () => {
    vi.setSystemTime(new Date('2027-01-05T12:00:00Z'));
    for (const tab of SPOT_TABS) expect(renderView(tab, forecast(), {})).toContain('does not cover the present time');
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
    const html = renderRuns([0, 0.1, 2, 9].map((rain) => ({ rain, snow: 0 })));
    expect(html).toContain('50%');
    expect(html).toContain('About 5 in 10 forecasts');
    expect(html).toContain('Chance of rain');
    expect(html).not.toMatch(/snow/i);
    expect(renderRuns([0, 0, 0].map((rain) => ({ rain, snow: 0 })))).toContain('Hardly any');
    expect(renderRuns([])).toBe('');
  });
  it('never leaves open whether it is rain or snow', () => {
    const dry = [{ rain: 0, snow: 0 }];
    expect(renderRuns(dry, [5, 12])).not.toMatch(/snow/i);
    expect(renderRuns(dry, [-8, -2])).not.toMatch(/rain/i);
    expect(renderRuns(dry, [-2, 5])).toContain('Dry');
    expect(renderRuns(dry, [-2, 5])).not.toMatch(/rain|snow(?!\w)/i);
    const snow = renderRuns([{ rain: 0, snow: 10 }, { rain: 0, snow: 0 }]);
    expect(snow).toContain('Chance of snow');
    expect(snow).toContain('7.0 cm');
    expect(snow).not.toMatch(/rain/i);
    const both = renderRuns([{ rain: 3, snow: 0 }, { rain: 3, snow: 4 }, { rain: 3, snow: 0 }, { rain: 0, snow: 0 }]);
    expect(both).toMatch(/Chance of rain.*75%.*Chance of snow.*25%/s);
  });
});

describe('rain in one hour', () => {
  it('stands at the same hour everywhere', () => {
    const p = forecast();
    // The service gives 3 mm at 15:00 for the rain between 14:00 and 15:00.
    for (const m of MODELS) p.hourly.precipitation[m] = times.map((_, i) => (i === 15 ? 3 : 0));
    const hours = renderView('hours', p, {});
    // Its row is the one of 14:00, which stands for that hour and the next.
    expect(hours).toContain('>3.0 mm<');
    expect(hours).toContain('Today 14:00 to 15:00');
    vi.setSystemTime(new Date('2026-12-22T13:30:00Z'));
    expect(renderView('models', p, {})).toContain('>3.0<');
    // The models have no tab; the agreement line and the settings lead to them.
    expect(renderHead({ lat: 41, lon: 21 }, false, 'models')).toContain('class="seg none"');
    expect(renderHead({ lat: 41, lon: 21 }, false, 'now').match(/data-tab/g)).toHaveLength(4);
    expect(renderView('now', p, {})).toMatch(/<button type="button" class="agree /);
    expect(renderSettings()).toContain('data-open="models"');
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

describe('the sun and the moon', () => {
  it('counts the light left, then the time until it comes back', () => {
    vi.setSystemTime(new Date('2026-12-22T10:30:00Z'));
    expect(renderView('now', forecast(), {})).toContain('>4 h 30 min<');
    vi.setSystemTime(new Date('2026-12-22T20:00:00Z'));
    const night = renderView('now', forecast(), {});
    expect(night).toContain('>10 h 0 min<');
    expect(night).toContain('until sunrise');
  });
  it('has two stars only under a sky with hardly any cloud', () => {
    expect([starsFor(0), starsFor(14), starsFor(40), starsFor(null)]).toEqual([2, 2, 1, 1]);
    expect(icon('clear', true, 32, 2).match(/class="star"/g)).toHaveLength(2);
    expect(icon('clear', true).match(/class="star"/g)).toHaveLength(1);
  });
});

describe('a row of two hours', () => {
  const rows = (change) => {
    const p = forecast();
    for (const m of MODELS) change(p.hourly, m);
    return renderView('hours', p, {});
  };
  const first = (html) => html.slice(html.indexOf('<li>'), html.indexOf('</li>'));
  // The list starts at 12:00, which is the twelfth place.
  it('takes the wet sky of either hour', () => {
    expect(first(rows((h, m) => (h.weather_code[m] = times.map((_, i) => (i === 13 ? 63 : 0)))))).toContain('Rain');
  });
  it('gives no sum or strongest gust from half the figures', () => {
    const html = first(rows((h, m) => {
      h.weather_code[m] = times.map(() => 63);
      h.precipitation[m] = times.map((_, i) => (i === 13 ? null : 1));
      h.wind_gusts_10m = { ...h.wind_gusts_10m, [m]: times.map((_, i) => (i === 13 ? null : 30)) };
    }));
    expect(html).not.toContain('class="falls"');
    expect(html).toContain('<dt>gusts up to</dt><dd>–</dd>');
  });
  it('has every hour in the range of its day', () => {
    expect(rows((h, m) => (h.temperature_2m[m] = times.map((_, i) => (i === 13 ? 15 : 4))))).toContain('from 4° to 15°');
  });
});

describe('the countdown to the sun', () => {
  const skopje = () => {
    const p = forecast();
    p.timeZone = 'Europe/Skopje';
    return p;
  };
  it('counts the hour that is skipped when the clocks go forward', () => {
    const p = skopje();
    const days = ['2026-03-28', '2026-03-29'];
    p.times = days.flatMap((d) => Array.from({ length: 24 }, (_, i) => `${d}T${String(i).padStart(2, '0')}:00`));
    p.dailyTimes = days;
    for (const m of MODELS) {
      p.daily.sunrise[m] = ['2026-03-28T05:30', '2026-03-29T06:30'];
      p.daily.sunset[m] = ['2026-03-28T17:50', '2026-03-29T18:50'];
    }
    expect(sunPlace(p, new Date('2026-03-28T19:00:00Z')).left).toBe(9 * 60 + 30);
  });
  it('is left out when tomorrow has no sunrise', () => {
    const p = forecast();
    for (const m of MODELS) p.daily.sunrise[m] = ['2026-12-22T07:00'];
    vi.setSystemTime(new Date('2026-12-22T20:00:00Z'));
    expect(sunPlace(p).left).toBeNull();
    expect(renderView('now', p, {})).not.toContain('until sunrise');
  });
});

describe('snow too little to show in inches', () => {
  it('is not written as zero', () => {
    const kept = prefs.snow;
    prefs.snow = 'in';
    expect(snowWithUnit(0.1)).toContain('under 0.1');
    expect(snowWithUnit(0)).toContain('0.0');
    prefs.snow = kept;
  });
});
