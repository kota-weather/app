import { describe, it, expect } from 'vitest';
import {
  MODELS,
  buildUrl,
  parseForecast,
  median,
  consensusAt,
  confidenceLabel,
  nowIndex,
  usableElevation,
} from '../src/forecast.js';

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

  it('outlier model lowers confidence but barely moves the median', () => {
    const json = fixture({ temperature_2m_gem_seamless: [14, 14, 14] });
    const parsed = parseForecast(json);
    const c = consensusAt(parsed, 'temperature_2m', 0);
    expect(c.value).toBeLessThan(4.6);
    expect(confidenceLabel('temperature_2m', c.spread, c.count)).toBe('low');
  });

  it('returns null value when every model is missing', () => {
    const parsed = parseForecast({ hourly: { time: times }, utc_offset_seconds: 0 });
    const c = consensusAt(parsed, 'temperature_2m', 0);
    expect(c.value).toBeNull();
    expect(c.count).toBe(0);
  });
});

describe('confidenceLabel', () => {
  it('uses temperature thresholds of 2 and 4 degrees', () => {
    expect(confidenceLabel('temperature_2m', 2, 5)).toBe('high');
    expect(confidenceLabel('temperature_2m', 2.1, 5)).toBe('medium');
    expect(confidenceLabel('temperature_2m', 4, 5)).toBe('medium');
    expect(confidenceLabel('temperature_2m', 4.1, 5)).toBe('low');
  });
  it('uses wind thresholds of 6 and 12 km/h', () => {
    expect(confidenceLabel('wind_speed_10m', 6, 5)).toBe('high');
    expect(confidenceLabel('wind_speed_10m', 12, 5)).toBe('medium');
    expect(confidenceLabel('wind_speed_10m', 12.5, 5)).toBe('low');
  });
  it('is unknown with fewer than two models', () => {
    expect(confidenceLabel('temperature_2m', 0, 1)).toBe('unknown');
    expect(confidenceLabel('temperature_2m', null, 0)).toBe('unknown');
  });
});

describe('nowIndex', () => {
  it('finds the current hour in the place local time', () => {
    const parsed = parseForecast(fixture());
    // 19:30 UTC = 20:30 local (offset +3600)
    expect(nowIndex(parsed, new Date('2026-12-21T19:30:00Z'))).toBe(1);
  });
  it('clamps to the first step when now is before the data', () => {
    const parsed = parseForecast(fixture());
    expect(nowIndex(parsed, new Date('2026-12-20T00:00:00Z'))).toBe(0);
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
