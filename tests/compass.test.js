import { describe, expect, it } from 'vitest';
import { smoothCompass } from '../src/compass.js';

const setup = () => {
  const on = {};
  const moves = [];
  const frames = [];
  const button = { style: {}, setPointerCapture() {}, addEventListener: (type, fn) => (on[type] ??= fn) };
  let camera = { bearing: 0, pitch: 40 };
  const map = { getBearing: () => camera.bearing, getPitch: () => camera.pitch, getMaxPitch: () => 60, stop() {}, jumpTo: (to, data) => moves.push([(camera = to), data]) };
  smoothCompass(map, { _compass: button, _handler: { off() {} } }, (fn) => frames.push(fn));
  return { on, moves, frames };
};
const at = (clientX, clientY) => ({ clientX, clientY, button: 0, pointerId: 1 });

describe('dragging the compass', () => {
  it('moves the map once a frame, and says it is finished only when the finger lifts', () => {
    const { on, moves, frames } = setup();
    on.pointerdown(at(0, 0));
    for (let x = 10; x <= 50; x += 10) on.pointermove(at(x, 0));
    expect(frames).toHaveLength(1);
    frames[0]();
    on.pointerup();
    expect(moves.map(([camera, data]) => [camera.bearing, data])).toEqual([[40, { turning: true }], [40, undefined]]);
  });

  it('leaves a tap alone', () => {
    const { on, moves } = setup();
    on.pointerdown(at(0, 0));
    on.pointermove(at(2, 2));
    on.pointerup();
    expect(moves).toEqual([]);
  });
});
