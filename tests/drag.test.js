import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { nearDrag } from '../src/drag.js';

const point = (y) => ({ x: 100, y, clone() { return { ...this }; } });

describe('dragging far up a tilted map', () => {
  it('is solved as if made nearer', () => {
    const out = nearDrag({ around: point(100), panDelta: {} }, 800);
    expect(out.around.y).toBe(480);
    expect(out.around.x).toBe(100);
  });
  it('leaves near drags and two-finger zooming alone', () => {
    for (const change of [{ around: point(600), panDelta: {} }, { around: point(100), panDelta: {}, zoomDelta: 0.1 }, { around: point(100) }]) {
      expect(nearDrag(change, 800)).toBe(change);
    }
  });
  it('still finds the steps of the map library it wraps, also after an update', () => {
    const library = readFileSync('node_modules/maplibre-gl/dist/maplibre-gl.mjs', 'utf8');
    for (const name of ['_handlerManager', '_resolveAround']) expect(library).toContain(name);
  });
});
