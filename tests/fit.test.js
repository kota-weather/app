import { describe, it, expect, vi } from 'vitest';
import { keepFitted } from '../src/fit.js';

describe('the map and the size of the screen', () => {
  it('sizes the map anew only when it is drawn for another size, also without being told', () => {
    const container = { clientWidth: 390, clientHeight: 460 };
    const style = { width: '390.2px', height: '459.7px' };
    const map = { getCanvas: () => ({ style }), resize: vi.fn(() => Object.assign(style, { width: '390px', height: `${container.clientHeight}px` })) };
    let tick;
    keepFitted(map, container, { addEventListener: () => {}, setInterval: (f) => (tick = f) });
    tick();
    expect(map.resize).not.toHaveBeenCalled();
    container.clientHeight = 844;
    tick();
    tick();
    expect(map.resize).toHaveBeenCalledTimes(1);
    container.clientHeight = 0;
    tick();
    expect(map.resize).toHaveBeenCalledTimes(1);
  });
});
