import { describe, it, expect } from 'vitest';
import {
  COLS, ROWS, FIELD_MODELS, COUNTRY_BOX, LAPSE, boxAround, colour, fieldUrl, gridPoints, mercLat, mercY, paint, parseField, sample, sampleAt,
} from '../src/field.js';
import { tilesFor } from '../src/heights.js';

const answer = (temp, elevation) => ({
  elevation,
  hourly: {
    time: ['2026-12-22T12:00'],
    ...Object.fromEntries(FIELD_MODELS.flatMap((m, i) => [
      [`temperature_2m_${m}`, [temp + i - 2]], [`precipitation_${m}`, [i]], [`precipitation_probability_${m}`, [null]],
    ])),
  },
});
const answers = Array.from({ length: COLS * ROWS }, () => answer(10, 1000));

describe('grid', () => {
  it('covers the box from corner to corner', () => {
    const p = gridPoints(COUNTRY_BOX);
    expect(p).toHaveLength(COLS * ROWS);
    expect(p[0].lat).toBeCloseTo(COUNTRY_BOX.north);
    expect(p[0].lon).toBeCloseTo(COUNTRY_BOX.west);
    expect(p.at(-1).lat).toBeCloseTo(COUNTRY_BOX.south);
    expect(p.at(-1).lon).toBeCloseTo(COUNTRY_BOX.east);
    expect(new URL(fieldUrl(COUNTRY_BOX)).searchParams.get('latitude').split(',')).toHaveLength(COLS * ROWS);
  });
  it('converts latitude to map position and back', () => {
    expect(mercLat(mercY(41.6))).toBeCloseTo(41.6);
    expect(mercLat(mercY(-33))).toBeCloseTo(-33);
  });
  it('stays on the globe at its edges', () => {
    const b = boxAround(80, 179, 4, 400, 800);
    expect(b.east).toBeLessThanOrEqual(180);
    expect(b.north).toBeLessThan(86);
    expect(b.south).toBeLessThan(b.north);
  });
});

describe('field', () => {
  const field = parseField(answers, COUNTRY_BOX);
  it('takes the middle model and moves temperature to sea level', () => {
    expect(field.rain[0][0]).toBe(2);
    expect(field.temp[0][0]).toBeCloseTo(10 + 1000 * LAPSE);
    expect(field.chance[0][0]).toBeNull();
    expect(field.times[0]).toBe(Date.UTC(2026, 11, 22, 12));
  });
  it('refuses an answer that does not match the grid', () => {
    expect(() => parseField([], COUNTRY_BOX)).toThrow();
    expect(() => parseField({ error: true }, COUNTRY_BOX)).toThrow();
  });
  it('blends between points and skips missing ones', () => {
    const frame = Array.from({ length: COLS * ROWS }, (_, i) => i % COLS);
    expect(sample(frame, 0.5, 0.3)).toBeCloseTo(5.5);
    expect(sample(frame, 1, 1)).toBeCloseTo(COLS - 1);
    frame[0] = null;
    expect(sample(frame, 0.01, 0)).toBeCloseTo(1);
    expect(sample(Array(COLS * ROWS).fill(null), 0.5, 0.5)).toBeNull();
  });
  it('knows nothing outside its box', () => {
    expect(sampleAt(field, field.rain[0], 41.5, 21.5)).toBeCloseTo(2);
    expect(sampleAt(field, field.rain[0], 45, 21.5)).toBeNull();
  });
  it('paints high ground colder than low ground', () => {
    const pixels = new Uint8ClampedArray(4 * 4);
    paint(pixels, 2, 2, 'temp', field.temp[0], [0, 3200, 0, 3200]);
    const [low, high] = [[...pixels.slice(0, 3)], [...pixels.slice(4, 7)]];
    expect(low[0]).toBeGreaterThan(low[2]); // warm
    expect(high[2]).toBeGreaterThan(high[0]); // frost
  });
});

describe('fast painting', () => {
  it('gives the same colours as the plain calculation', () => {
    const frame = Array.from({ length: COLS * ROWS }, (_, i) => (i % 9) * 1.1);
    const pixels = new Uint8ClampedArray(30 * 20 * 4);
    paint(pixels, 30, 20, 'rain', frame);
    for (const [x, y] of [[0, 0], [7, 3], [15, 11], [29, 19]]) {
      const want = colour('rain', sample(frame, x / 29, y / 19));
      const got = pixels.slice((y * 30 + x) * 4, (y * 30 + x) * 4 + 4);
      want.forEach((c, k) => expect(Math.abs(c - got[k])).toBeLessThan(12));
    }
  });
});

describe('height tiles', () => {
  it('uses few tiles, from a country to a continent', () => {
    for (const box of [COUNTRY_BOX, boxAround(41, 21, 4, 400, 800)]) {
      const { tiles } = tilesFor(box);
      expect(tiles.length).toBeGreaterThan(0);
      expect(tiles.length).toBeLessThanOrEqual(20);
    }
  });
});

describe('colour', () => {
  it('leaves dry places clear and darkens with rain', () => {
    expect(colour('rain', 0)[3]).toBe(0);
    expect(colour('rain', null)[3]).toBe(0);
    expect(colour('rain', 8)[0]).toBeLessThan(colour('rain', 1)[0]);
    expect(colour('rain', 99)).toEqual(colour('rain', 10));
  });
});
