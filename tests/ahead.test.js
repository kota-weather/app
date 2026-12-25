import { describe, it, expect } from 'vitest';
import { createAhead } from '../src/ahead.js';

function setup() {
  const clock = { now: 0 };
  const ahead = createAhead(() => clock.now);
  const sent = {};
  ahead.start('skopje', (signal) => {
    sent.signal = signal;
    return Promise.resolve('forecast');
  });
  return { ahead, clock, sent };
}

describe('a forecast asked for during the opening', () => {
  it('is handed over once, with the time it was asked at', async () => {
    const { ahead } = setup();
    const { answer, at } = ahead.take('skopje');
    expect(at).toBe(0);
    expect(await answer).toBe('forecast');
    expect(ahead.take('skopje')).toBeNull();
  });
  it('is called off when another spot was chosen first', () => {
    const { ahead, sent } = setup();
    expect(ahead.take('ohrid')).toBeNull();
    expect(sent.signal.aborted).toBe(true);
  });
  it('is not used when it has waited too long', () => {
    const { ahead, clock } = setup();
    clock.now = 21000;
    expect(ahead.take('skopje')).toBeNull();
  });
  it('is called off by the one who took it', () => {
    const { ahead, sent } = setup();
    const mine = new AbortController();
    ahead.take('skopje', mine.signal);
    expect(sent.signal.aborted).toBe(false);
    mine.abort();
    expect(sent.signal.aborted).toBe(true);
  });
});
