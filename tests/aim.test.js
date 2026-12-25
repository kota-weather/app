import { describe, expect, it } from 'vitest';
import { aim } from '../src/aim.js';
import { isSlow } from '../src/motion.js';

// A mountain seen from the side: rows below 100 are its near slope, rows above are a plain far behind it.
const M = 1 / 111320;
const scene = (behind) => (x, y) => (y >= 100 ? { lng: x * 5 * M, lat: (200 - y) * 20 * M } : behind(x, y));
const plain = scene((x, y) => ({ lng: x * 40 * M, lat: (16000 + (100 - y) * 60) * M }));
const sky = scene(() => null);
const row = (spot) => Math.round(200 - spot.lat / M / 20);

describe('aim', () => {
  it('takes the summit when the finger is a little above it', () => {
    for (const y of [99, 96, 90, 85]) expect(Math.abs(row(aim(plain, { x: 0, y })) - 100)).toBeLessThanOrEqual(2);
  });
  it('takes the summit when only the sky is behind it', () => {
    for (const y of [99, 90]) expect(Math.abs(row(aim(sky, { x: 0, y })) - 100)).toBeLessThanOrEqual(2);
  });
  it('leaves a tap on the slope where it is', () => {
    for (const y of [100, 101, 130]) expect(row(aim(plain, { x: 0, y }))).toBe(y);
  });
  it('still reaches the land behind when the finger is clearly above the mountain', () => {
    expect(aim(plain, { x: 0, y: 60 }).lat / M).toBeCloseTo(16000 + 40 * 60, 3);
  });
  it('leaves taps on level ground alone, also where it runs off into the distance', () => {
    const level = (x, y) => (y <= 0 ? null : { lng: (x / y) * 100 * M, lat: (90000 / y) * M });
    for (const y of [20, 60, 300]) expect(aim(level, { x: 0, y })).toEqual(level(0, y));
  });
  it('gives nothing for the open sky', () => {
    expect(aim(sky, { x: 0, y: 20 })).toBeNull();
  });
});

describe('isSlow', () => {
  const frames = (...gaps) => gaps.reduce((all, gap) => [...all, all.at(-1) + gap], [0]);
  it('goes by the usual frame, not by a single hitch', () => {
    expect(isSlow(frames(16, 17, 400, 16, 17))).toBe(false);
    expect(isSlow(frames(33, 40, 16, 35, 38))).toBe(true);
    expect(isSlow([0])).toBe(false);
  });
});
