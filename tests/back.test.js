import { describe, it, expect } from 'vitest';
import { createBack } from '../src/back.js';

function setup(layers) {
  const alive = [];
  class Watcher {
    constructor() { alive.push(this); }
    destroy() { alive.splice(alive.indexOf(this), 1); }
    // What the browser does when back is pressed.
    press() { this.destroy(); this.onclose(); }
  }
  const back = createBack({ isOpen: () => layers.length > 0, step: () => layers.pop(), Watcher });
  return { back, alive };
}

describe('the back button', () => {
  it('leaves the app alone while nothing is open', () => {
    const { back, alive } = setup([]);
    back.sync();
    expect(alive).toHaveLength(0);
  });
  it('closes one thing at a time, and after the last one leaves the app alone again', () => {
    const layers = ['panel', 'menu'];
    const { back, alive } = setup(layers);
    back.sync();
    back.sync();
    expect(alive).toHaveLength(1);
    alive[0].press();
    expect(layers).toEqual(['panel']);
    expect(alive).toHaveLength(1);
    alive[0].press();
    expect(layers).toEqual([]);
    expect(alive).toHaveLength(0);
  });
  it('lets go when the last thing was closed another way', () => {
    const layers = ['panel'];
    const { back, alive } = setup(layers);
    back.sync();
    layers.pop();
    back.sync();
    expect(alive).toHaveLength(0);
  });
  it('does nothing in a browser that cannot do this', () => {
    const back = createBack({ isOpen: () => true, step: () => {}, Watcher: undefined });
    expect(() => back.sync()).not.toThrow();
  });
});
