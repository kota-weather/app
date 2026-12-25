import { expect, test, vi } from 'vitest';
import { standOnGround } from '../src/pins.js';

function setup() {
  const handlers = {};
  const map = { on: (type, f) => (handlers[type] = f) };
  const pin = { at: [20.8, 42], getLngLat: () => pin.at, setLngLat: vi.fn() };
  const frames = [];
  const seat = standOnGround(map, 'dem', () => [pin], (f) => frames.push(f));
  const draw = () => frames.splice(0).forEach((f) => f());
  return { handlers, pin, seat, draw };
}

test('a pin is placed again when the terrain under it arrives', () => {
  const { handlers, pin, draw } = setup();
  handlers.sourcedata({ sourceId: 'dem', tile: {} });
  draw();
  expect(pin.setLngLat).toHaveBeenCalledWith([20.8, 42]);
});

test('other map data does not move it', () => {
  const { handlers, pin, draw } = setup();
  handlers.sourcedata({ sourceId: 'roads', tile: {} });
  handlers.sourcedata({ sourceId: 'dem' });
  draw();
  expect(pin.setLngLat).not.toHaveBeenCalled();
});

test('many tiles in one frame place it once, and a later one places it again', () => {
  const { handlers, pin, seat, draw } = setup();
  for (let i = 0; i < 5; i++) handlers.sourcedata({ sourceId: 'dem', tile: {} });
  seat();
  draw();
  expect(pin.setLngLat).toHaveBeenCalledTimes(1);
  seat();
  draw();
  expect(pin.setLngLat).toHaveBeenCalledTimes(2);
});

test('a pin that is not on the map is left alone', () => {
  const { handlers, pin, draw } = setup();
  pin.at = undefined;
  handlers.sourcedata({ sourceId: 'dem', tile: {} });
  draw();
  expect(pin.setLngLat).not.toHaveBeenCalled();
});
