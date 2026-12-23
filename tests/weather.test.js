import { describe, it, expect } from 'vitest';
import { codeFrom, kindOf, skyAt, compass } from '../src/weather.js';
import { parseForecast, MODELS } from '../src/forecast.js';

const parsed = (codes) =>
  parseForecast({
    hourly: {
      time: ['2026-12-21T12:00', '2026-12-21T13:00'],
      ...Object.fromEntries(MODELS.map((m, i) => [`weather_code_${m}`, [codes[i], codes[i]]])),
    },
  });

describe('kindOf', () => {
  it('maps weather codes to plain kinds', () => {
    expect([0, 2, 3, 45, 53, 63, 75, 82, 86, 95].map(kindOf)).toEqual(
      ['clear', 'partly', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'rain', 'snow', 'thunder'],
    );
  });
});

describe('skyAt', () => {
  it('takes the kind most models give', () => {
    expect(skyAt(parsed([61, 63, 3, 61, 0]), 0).kind).toBe('rain');
  });
  it('breaks a tie towards the worse weather', () => {
    expect(skyAt(parsed([95, 95, 61, 61, 3]), 0).kind).toBe('thunder');
  });
  it('needs half of the models before it calls the weather wet', () => {
    expect(skyAt(parsed([51, 51, 51, 3, 3, 1, 1, 0, 0, 0]), 0).kind).toBe('clear');
    expect(skyAt(parsed([51, 51, 51, 61, 61, 1, 1, 0, 0, 0]), 0).kind).toBe('drizzle');
  });
  it('is null without data', () => {
    expect(skyAt(parsed([null, null, null, null, null]), 0)).toBeNull();
  });
});

describe('codeFrom', () => {
  it('reads rain an hour on and cloud or fog at the time itself', () => {
    const codes = [45, 3, 61, 0, 2];
    expect([0, 1, 2, 3].map((i) => codeFrom(codes, i))).toEqual([45, 61, 0, 0]);
  });
  it('knows nothing about an hour whose end is missing', () => {
    expect(codeFrom([3, null], 0)).toBeNull();
    expect(codeFrom([3], 0)).toBeNull();
  });
});

describe('compass', () => {
  it('names where the wind comes from', () => {
    expect([0, 44, 180, 270, 359].map(compass)).toEqual([0, 1, 4, 6, 0]);
  });
});
