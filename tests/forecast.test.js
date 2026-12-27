import { describe, it, expect } from 'vitest';
import {
  MODELS,
  buildUrl,
  parseForecast,
  median,
  consensusAt,
  nowIndex,
  todayIndex,
  modelsOf,
  isCurrent,
  usableElevation,
  fetchForecast,
} from '../src/forecast.js';
import { skyAt } from '../src/weather.js';

const times = ['2026-12-21T19:00', '2026-12-21T20:00', '2026-12-21T21:00'];

function fixture(overrides = {}) {
  const hourly = { time: times };
  const vals = {
    ecmwf_ifs025: [4.0, 3.5, 3.0],
    gfs_seamless: [4.5, 4.0, 3.6],
    icon_seamless: [3.8, 3.2, 2.9],
    meteofrance_seamless: [4.2, 3.8, 3.1],
    gem_seamless: [5.0, 4.4, 3.9],
  };
  for (const m of MODELS) hourly[`temperature_2m_${m}`] = vals[m];
  Object.assign(hourly, overrides);
  return {
    elevation: 2310,
    utc_offset_seconds: 3600,
    hourly,
    daily: { time: ['2026-12-21'], temperature_2m_max_ecmwf_ifs025: [5.1] },
  };
}

describe('buildUrl', () => {
  it('includes all five models and elevation only when given', () => {
    const withElev = new URL(buildUrl(41.7, 20.6, 2310));
    expect(withElev.searchParams.get('models').split(',')).toEqual(MODELS);
    expect(withElev.searchParams.get('elevation')).toBe('2310');
    expect(withElev.searchParams.get('latitude')).toBe('41.7');
    expect(withElev.searchParams.get('timezone')).toBe('auto');
    const without = new URL(buildUrl(41.7, 20.6));
    expect(without.searchParams.has('elevation')).toBe(false);
  });
});

describe('an answer from a single model', () => {
  it('is read for every variable', () => {
    const one = parseForecast({ hourly: { time: times, temperature_2m: [4, 3, 2], weather_code: [3, 3, 61] }, daily: { time: ['2026-12-21'], sunrise: ['2026-12-21T07:00'] } });
    expect(modelsOf(one)).toEqual(['best_match']);
    expect(consensusAt(one, 'temperature_2m', 1).value).toBe(3);
    expect(skyAt(one, 0).kind).toBe('cloudy');
    expect(one.daily.sunrise.best_match).toEqual(['2026-12-21T07:00']);
    expect(modelsOf(parseForecast(fixture()))).toEqual(MODELS);
  });
});

describe('median', () => {
  it('ignores nulls and handles even counts', () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([null, undefined])).toBeNull();
  });
});

describe('consensusAt', () => {
  it('skips null models and reports count and spread', () => {
    const json = fixture({ temperature_2m_gfs_seamless: [null, null, null] });
    const parsed = parseForecast(json);
    const c = consensusAt(parsed, 'temperature_2m', 0);
    expect(c.count).toBe(4);
    expect(c.values.map((v) => v.model)).not.toContain('gfs_seamless');
    expect(c.value).toBeCloseTo(4.1, 5);
    expect(c.spread).toBeCloseTo(1.2, 5);
  });

  it('outlier model barely moves the median', () => {
    const json = fixture({ temperature_2m_gem_seamless: [14, 14, 14] });
    const parsed = parseForecast(json);
    const c = consensusAt(parsed, 'temperature_2m', 0);
    expect(c.value).toBeLessThan(4.6);
  });

  it('returns null value when every model is missing', () => {
    const parsed = parseForecast({ hourly: { time: times }, utc_offset_seconds: 0 });
    const c = consensusAt(parsed, 'temperature_2m', 0);
    expect(c.value).toBeNull();
    expect(c.count).toBe(0);
  });
});

describe('nowIndex', () => {
  it('finds the current hour in the place local time', () => {
    const parsed = parseForecast(fixture());
    // 19:30 UTC = 20:30 local (offset +3600)
    expect(nowIndex(parsed, new Date('2026-12-21T19:30:00Z'))).toBe(1);
  });
  it('does not pass another hour off as now', () => {
    const parsed = parseForecast(fixture());
    expect(nowIndex(parsed, new Date('2026-12-20T00:00:00Z'))).toBe(-1);
    expect(nowIndex(parsed, new Date('2026-12-30T00:00:00Z'))).toBe(-1);
  });
});

describe('isCurrent', () => {
  it('needs both the hour and the day', () => {
    const now = new Date('2026-12-21T19:30:00Z');
    expect(isCurrent(parseForecast(fixture()), now)).toBe(true);
    expect(isCurrent(parseForecast({ ...fixture(), daily: { time: [] } }), now)).toBe(false);
  });
});

describe('the figures of a day', () => {
  const stamps = Array.from({ length: 192 }, (_, h) => Date.parse('2026-12-21T23:00Z') / 1000 + h * 3600);
  // 1 mm that falls from 23:00 to midnight on the first day stands at 00:00 of the second.
  const parsed = parseForecast({
    timezone: 'Europe/Skopje', utc_offset_seconds: 3600,
    hourly: { time: stamps, precipitation_ecmwf_ifs025: stamps.map((_, i) => (i === 24 || i === 168 ? 1 : 0)), temperature_2m_ecmwf_ifs025: stamps.map((_, i) => i % 24) },
    daily: { time: Array.from({ length: 8 }, (_, d) => stamps[0] + d * 86400), precipitation_sum_ecmwf_ifs025: Array(8).fill(9) },
  });
  it('are added up from its own hours, not taken from the service', () => {
    expect(parsed.daily.precipitation_sum.ecmwf_ifs025.slice(0, 7)).toEqual([1, 0, 0, 0, 0, 0, 1]);
    expect(parsed.daily.temperature_2m_max.ecmwf_ifs025[0]).toBe(23);
  });
  it('cover seven days, with one more asked for so the last one is whole', () => {
    expect(parsed.dailyTimes).toHaveLength(7);
    expect(new URL(buildUrl(41, 21)).searchParams.get('forecast_days')).toBe('8');
  });
});

describe('real moments', () => {
  const at = (iso) => Date.parse(iso) / 1000;
  // The clocks in Skopje go forward on 28 March 2027 at 01:00 GMT. The service keeps one distance from GMT.
  const spring = parseForecast({
    timezone: 'Europe/Skopje', utc_offset_seconds: 3600,
    hourly: { time: Array.from({ length: 48 }, (_, h) => at('2027-03-26T23:00Z') + h * 3600) },
    daily: { time: [at('2027-03-26T23:00Z'), at('2027-03-27T23:00Z')], sunrise_ecmwf_ifs025: [at('2027-03-27T04:31Z'), at('2027-03-28T04:29Z')], sunset_ecmwf_ifs025: [0, null] },
  });
  it('follow the change of the clocks', () => {
    expect(spring.times[0]).toBe('2027-03-27T00:00');
    expect(spring.times.slice(25, 27)).toEqual(['2027-03-28T01:00', '2027-03-28T03:00']);
    expect(spring.daily.sunrise.ecmwf_ifs025).toEqual(['2027-03-27T05:31', '2027-03-28T06:29']);
    expect(spring.daily.sunset.ecmwf_ifs025).toEqual([null, null]);
    expect(spring.times[nowIndex(spring, new Date('2027-03-28T10:30Z'))]).toBe('2027-03-28T12:00');
  });
  it('name today by the date at the place', () => {
    expect(spring.dailyTimes).toEqual(['2027-03-27', '2027-03-28']);
    expect(todayIndex(spring, new Date('2027-03-27T22:59Z'))).toBe(0);
    expect(todayIndex(spring, new Date('2027-03-27T23:00Z'))).toBe(1);
    expect(todayIndex(spring, new Date('2027-04-09T12:00Z'))).toBe(-1);
  });
  it('give each day its own hours when the clocks go back', () => {
    // 25 October 2026 has 25 hours in Skopje. The service would end that day at 23:00 and shift the days after it.
    const from = at('2026-10-23T22:00Z');
    const hours = Array.from({ length: 96 }, (_, h) => from + h * 3600);
    const wet = [at('2026-10-25T22:00Z'), at('2026-10-25T23:00Z')];
    const p = parseForecast({
      timezone: 'Europe/Skopje', utc_offset_seconds: 7200,
      hourly: { time: hours, precipitation_ecmwf_ifs025: hours.map((s) => (s === wet[0] ? 5 : s === wet[1] ? 2 : 0)), temperature_2m_ecmwf_ifs025: hours.map((s) => (s === wet[0] ? 20 : 10)) },
      daily: { time: [0, 1, 2, 3].map((d) => from + d * 86400), precipitation_sum_ecmwf_ifs025: [9, 0, 7, 0], temperature_2m_max_ecmwf_ifs025: [11, 10, 20, 10] },
    });
    expect(p.dailyTimes).toEqual(['2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27']);
    // Rain stands at the end of its hour, so both amounts fell on the 25th. The last day misses hours.
    expect(p.daily.precipitation_sum.ecmwf_ifs025).toEqual([0, 7, 0, null]);
    expect(p.daily.temperature_2m_max.ecmwf_ifs025).toEqual([10, 20, 10, null]);
  });
  it('are made only from days without a missing hour, at whatever hour the clocks change', () => {
    const day = (timezone, offset, from, leave = () => false) => {
      const time = Array.from({ length: 72 }, (_, h) => at(from) + h * 3600).filter((_, h) => !leave(h));
      const p = parseForecast({ timezone, utc_offset_seconds: offset * 3600, hourly: { time, precipitation_ecmwf_ifs025: time.map(() => 1) }, daily: { time: [0, 1].map((d) => at(from) + d * 86400) } });
      return p.daily.precipitation_sum.ecmwf_ifs025;
    };
    // In Nuuk the clocks go forward at 22:00, so that day ends with the hour from 22.
    expect(day('America/Nuuk', -2, '2026-03-28T02:00Z')).toEqual([23, 24]);
    expect(day('UTC', 0, '2026-06-01T00:00Z')).toEqual([24, 24]);
    expect(day('UTC', 0, '2026-06-01T00:00Z', (h) => h === 12)).toEqual([null, 24]);
    // Asked after the clocks went back, the list begins with the second hour of that day.
    expect(day('Europe/Skopje', 1, '2026-10-24T23:00Z')).toEqual([24, 24]);
  });
  it('keep the totals where the clocks change by half an hour', () => {
    // Lord Howe Island, 5 April 2026: from GMT+11 to GMT+10:30.
    const from = at('2026-04-03T13:00Z');
    const hours = Array.from({ length: 168 }, (_, h) => from + h * 3600);
    const p = parseForecast({
      timezone: 'Australia/Lord_Howe', utc_offset_seconds: 39600,
      hourly: { time: hours, precipitation_ecmwf_ifs025: hours.map(() => 1) },
      daily: { time: hours.filter((_, h) => h % 24 === 0), precipitation_sum_ecmwf_ifs025: Array(7).fill(24) },
    });
    expect(p.dailyTimes[4]).toBe('2026-04-08');
    expect(p.daily.precipitation_sum.ecmwf_ifs025.slice(0, 6)).toEqual([24, 25, 24, 24, 24, 24]);
    expect(p.daily.precipitation_sum.ecmwf_ifs025[6]).toBeNull();
  });
  it('fall back to the distance from GMT for an unknown zone', () => {
    const p = parseForecast({ timezone: 'Mars/Base', utc_offset_seconds: 7200, hourly: { time: [at('2026-12-22T10:00Z')] } });
    expect(p.times).toEqual(['2026-12-22T12:00']);
  });
});

describe('request limit', () => {
  it('is reported as busy, not as a broken connection', async () => {
    await expect(fetchForecast(41, 21, null, { fetchImpl: async () => ({ ok: false, status: 429, json: async () => ({}) }) })).rejects.toThrow('busy');
  });
});

describe('usableElevation', () => {
  it('rejects 0, null and NaN that appear when terrain tiles have not loaded', () => {
    expect(usableElevation(0)).toBeNull();
    expect(usableElevation(null)).toBeNull();
    expect(usableElevation(NaN)).toBeNull();
    expect(usableElevation(undefined)).toBeNull();
  });
  it('keeps real elevations, including the country low point of about 50 m', () => {
    expect(usableElevation(2310)).toBe(2310);
    expect(usableElevation(50)).toBe(50);
  });
});
