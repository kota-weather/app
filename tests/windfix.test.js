import { describe, it, expect } from 'vitest';
import { MODELS, addSummitWind, consensusAt, parseForecast } from '../src/forecast.js';
import { betterWind, missOf } from '../src/windfix.js';

// Real hours, with the answer of the program that taught the trees.
const TAUGHT = [
  [[7.65,13.0,9.4,7.2,8.1,4.7,2.9,6.8,10.1,4.6,9.1,2.9,13.0,2.85,13.15,-0.68,0.73],-0.6],
  [[3.1,5.1,2.1,2.2,3.3,5.9,1.8,2.9,6.5,0.8,13.0,0.8,13.0,3.38,22.55,0.45,0.9],-0.5],
  [[24.55,23.8,24.3,38.3,27.1,33.3,24.8,24.1,22.3,28.7,24.1,22.3,38.3,4.81,3.55,0.71,-0.7],2.79],
  [[7.2,6.5,12.9,5.5,13.6,5.4,7.9,11.2,5.8,4.4,10.0,4.4,13.6,3.19,12.3,-0.96,0.27],-0.63],
  [[6.55,4.9,7.1,11.5,8.7,4.9,7.4,10.4,4.3,2.9,6.0,2.9,11.5,2.62,30.35,0.18,-0.98],1.05],
  [[5.75,8.7,5.4,10.7,3.9,4.3,3.3,7.2,8.6,3.1,6.1,3.1,10.7,2.47,24.15,0.82,-0.58],0.03],
  [[10.45,14.8,10.5,10.4,9.8,10.5,7.6,10.8,10.1,7.9,10.9,7.6,14.8,1.85,15.85,-0.22,-0.97],0.54],
  [[7.9,8.8,8.2,3.5,4.7,6.3,11.4,7.6,6.1,8.4,8.7,3.5,11.4,2.16,24.75,0.87,0.5],-1.51],
  [[20.4,24.1,20.4,24.6,18.9,18.6,null,22.7,13.3,25.2,18.9,13.3,25.2,3.6,9.65,-0.44,-0.9],1.0],
  [[8.6,8.5,8.4,11.2,8.8,9.4,5.7,6.8,9.0,8.7,5.9,5.7,11.2,1.59,7.6,0.11,0.99],-0.1],
  [[14.85,14.9,10.8,22.6,null,15.6,null,14.8,7.6,9.6,20.6,7.6,22.6,4.87,1.95,0.46,-0.89],1.87],
  [[34.95,34.9,39.0,40.3,null,31.1,null,38.5,30.2,29.5,35.0,29.5,40.3,3.95,-0.25,0.01,1.0],-1.51],
];
const START = Date.parse('2026-12-27T00:00Z') / 1000;
function forecast(wind = 20, gust = 60) {
  const time = Array.from({ length: 192 }, (_, i) => START + i * 3600);
  const hourly = { time };
  MODELS.forEach((m, k) => {
    hourly[`wind_speed_10m_${m}`] = time.map(() => wind + k);
    hourly[`wind_gusts_10m_${m}`] = time.map(() => gust);
    hourly[`temperature_2m_${m}`] = time.map(() => 8);
  });
  return { ...parseForecast({ utc_offset_seconds: 0, timezone: 'GMT', hourly, daily: { time: [START] } }), lon: 21 };
}
const windAt = (parsed, i) => consensusAt(parsed, 'wind_speed_10m', i).value;

describe('what the stations taught about the wind', () => {
  it('gives the same answers as where it was taught', () => {
    for (const [numbers, answer] of TAUGHT) expect(missOf(numbers)).toBeCloseTo(answer, 1);
  });
  it('leaves the middle of the models alone when too little is known', () => {
    const winds = MODELS.map((m) => [m, 20]);
    expect(betterWind(20, winds, 8, START * 1000, 21)).not.toBe(20);
    expect(betterWind(20, winds.slice(0, 5), 8, START * 1000, 21)).toBe(20);
    expect(betterWind(20, winds, 8, START * 1000, undefined)).toBe(20);
    expect(betterWind(null, [], 8, START * 1000, 21)).toBeNull();
    expect(betterWind(0, MODELS.map((m) => [m, 0]), 8, START * 1000, 21)).toBeGreaterThanOrEqual(0);
  });
  it('counts for three days, is gone a day later, and never adds to the correction on summits', () => {
    const parsed = forecast();
    expect(windAt(parsed, 30)).not.toBe(24.5);
    expect(windAt(parsed, 100)).toBe(24.5);
    const summit = addSummitWind(forecast(), new Map(parsed.moments.map((ms) => [ms, 24.5])));
    expect(windAt(summit, 30)).toBe(24.5);
  });
  it('shows as the strongest wind of a day the strongest of its hours', () => {
    const parsed = forecast();
    const hours = Array.from({ length: 24 }, (_, i) => windAt(parsed, i));
    expect(Math.max(...hours)).not.toBe(24.5);
    expect(consensusAt(parsed, 'wind_speed_10m_max', 0, 'daily').value).toBe(Math.max(...hours));
  });
  it('shows as the strongest gust of a day the strongest of its hours, also when each model has it at another time', () => {
    const parsed = forecast();
    MODELS.forEach((m, k) => (parsed.hourly.wind_gusts_10m[m] = parsed.hourly.wind_gusts_10m[m].map((_, i) => (i === k + 5 ? 85 : 10))));
    expect(consensusAt(parsed, 'wind_gusts_10m_max', 0, 'daily').value).toBe(10);
  });
  it('says no strongest wind of a day with an hour missing, also on a summit', () => {
    const parsed = addSummitWind(forecast(), new Map());
    const day = (name) => consensusAt(parsed, name, 0, 'daily').value;
    expect([day('wind_speed_10m_max'), day('wind_gusts_10m_max')]).toEqual([24.5, 60]);
    for (const name of ['wind_speed_10m', 'wind_gusts_10m']) for (const m of MODELS) parsed.hourly[name][m][9] = null;
    expect([day('wind_speed_10m_max'), day('wind_gusts_10m_max')]).toEqual([null, null]);
  });
  it('never lifts the wind above the gusts', () => {
    for (let i = 0; i < 48; i++) expect(windAt(forecast(2, 6.5), i)).toBeLessThanOrEqual(6.5);
  });
});
