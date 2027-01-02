import { describe, it, expect } from 'vitest';
import { frame, freeArea, homePitch, place, tooClose, straightenFarOut } from '../src/camera.js';
import { border } from '../src/country.js';

const points = border.geometry.coordinates[0];
const SCREENS = [[320, 568], [360, 740], [375, 812], [430, 932], [568, 320], [667, 375], [932, 430], [768, 1024], [1024, 768], [1280, 800]];

describe('framing the country', () => {
  it('touches the free part of every screen on two sides and never leaves it', () => {
    for (const [width, height] of SCREENS) {
      const screen = { width, height };
      const free = freeArea(screen);
      const camera = frame(points, screen, free, homePitch(screen));
      const seen = points.map((p) => place(p, camera, screen));
      const [xs, ys] = [seen.map((p) => p[0]), seen.map((p) => p[1])];
      const [w, h] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
      expect(Math.min(...xs)).toBeGreaterThan(free.left - 1);
      expect(Math.max(...xs)).toBeLessThan(free.right + 1);
      expect(Math.min(...ys)).toBeGreaterThan(free.top - 1);
      expect(Math.max(...ys)).toBeLessThan(free.bottom + 1);
      expect(Math.max(w / (free.right - free.left), h / (free.bottom - free.top))).toBeCloseTo(1, 2);
    }
  });
  it('is larger on a tall phone than the old tilt made it', () => {
    const screen = { width: 375, height: 812 };
    const tall = (pitch) => {
      const camera = frame(points, screen, freeArea(screen), pitch);
      const ys = points.map((p) => place(p, camera, screen)[1]);
      return Math.max(...ys) - Math.min(...ys);
    };
    expect(tall(homePitch(screen))).toBeGreaterThan(tall(55) * 1.3);
  });
});

describe('too close over the mountains', () => {
  it('steps back only when tilted, close and high', () => {
    expect(tooClose({ zoom: 16, pitch: 75, height: 2400 })).toBe(true);
    expect(tooClose({ zoom: 16, pitch: 75, height: 250 })).toBe(false);
    expect(tooClose({ zoom: 16, pitch: 0, height: 2400 })).toBe(false);
    expect(tooClose({ zoom: 14.5, pitch: 75, height: 2400 })).toBe(false);
  });
});

describe('straightenFarOut', () => {
  it('leaves the map alone close in, and has it flat and north up by the time the globe shows', () => {
    expect(straightenFarOut({ zoom: 9, pitch: 70, bearing: 120 })).toEqual({});
    expect(straightenFarOut({ zoom: 3.75, pitch: 70, bearing: -120 })).toEqual({ pitch: 40, bearing: -90 });
    expect(straightenFarOut({ zoom: 3.75, pitch: 10, bearing: 5 })).toEqual({ pitch: 10, bearing: 5 });
    const flat = straightenFarOut({ zoom: 1.5, pitch: 70, bearing: -120 });
    expect(Math.abs(flat.pitch) + Math.abs(flat.bearing)).toBe(0);
  });
});
