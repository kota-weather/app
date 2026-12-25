import { describe, it, expect } from 'vitest';
import { readStation, score, report } from '../scripts/score.mjs';
import { MODELS } from '../src/forecast.js';

const head = 'DATE|LATITUDE|LONGITUDE|ELEVATION|temperature|temperature_Quality_Code';
const row = (date, value, quality = '1') => `${date}|42.0|21.6|238.0|${value}|${quality}`;
const at = Date.parse('2026-12-20T06:00:00Z');

describe('station readings', () => {
  it('takes the reading closest to the hour and leaves out doubtful ones', () => {
    const { measured, place } = readStation([head, row('2026-12-20T05:52:00', 1), row('2026-12-20T06:00:00', 2), row('2026-12-20T06:30:00', 9), row('2026-12-20T07:00:00', 50, '3')].join('\n'));
    expect([...measured]).toEqual([[at, 2]]);
    expect(place).toEqual({ lat: 42, lon: 21.6, elevation: 238 });
  });
});

describe('scoring', () => {
  const hourly = (skip) => {
    const out = { time: [at / 1000] };
    for (const m of [...MODELS, 'ecmwf_ifs']) out[`temperature_2m_previous_day1_${m}`] = [m === skip ? null : m === 'ecmwf_ifs' ? 0 : 5];
    return out;
  };
  it('counts the error and its direction, with Kota median of the ten models only', () => {
    const day = score(new Map([[at, 3]]), hourly())['2026-12-20'];
    expect(day.kota_median).toEqual([1, 2, 2]);
    expect(day.ecmwf_ifs).toEqual([1, 3, -3]);
  });
  it('leaves out an hour that any model lacks, so all are judged alike', () => {
    expect(score(new Map([[at, 3]]), hourly('gem_seamless'))).toEqual({});
  });
  it('writes the best model first', () => {
    const text = report({ Skopje: score(new Map([[at, 3]]), hourly()) });
    expect(text).toContain('| ecmwf_ifs | 3.00 | -3.00 | 1 |');
    expect(text.indexOf('| kota_median |')).toBeLessThan(text.indexOf('| ecmwf_ifs |'));
    expect(text).toContain('## Mountain stations\n\nNo measurements.');
  });
});
