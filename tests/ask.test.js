import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ask, pauseAfter } from '../src/ask.js';

const url = 'https://example.com/x';
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('ask', () => {
  it('gives up on a service that never answers, and calls the request off', async () => {
    let signal;
    const waiting = expect(ask(url, { fetchImpl: (_, o) => ((signal = o.signal), new Promise(() => {})) })).rejects.toThrow('slow');
    await vi.advanceTimersByTimeAsync(20000);
    await waiting;
    expect(signal.aborted).toBe(true);
  });
  it('gives up on an answer that stops half way', async () => {
    const waiting = expect(ask(url, { fetchImpl: async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) })).rejects.toThrow('slow');
    await vi.advanceTimersByTimeAsync(20000);
    await waiting;
  });
  it('can be called off by whoever asked', async () => {
    const own = new AbortController();
    const fetchImpl = (_, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('off'))));
    const waiting = expect(ask(url, { fetchImpl, signal: own.signal })).rejects.toThrow('off');
    own.abort();
    await waiting;
  });
  it('says which limit was reached', async () => {
    const fetchImpl = async () => ({ ok: false, status: 429, json: async () => ({ reason: 'Daily API request limit exceeded. Please try again tomorrow.' }) });
    await expect(ask(url, { fetchImpl })).rejects.toMatchObject({ message: 'busy', pause: { limit: 'day' } });
  });
});

describe('the pause after a refusal', () => {
  const now = Date.UTC(2026, 11, 22, 22, 30);
  it('follows the service, and the limit it names', () => {
    expect(pauseAfter('', '30', now)).toEqual({ ms: 30000, limit: 'minute' });
    expect(pauseAfter('', new Date(now + 2 * 3600000).toUTCString(), now)).toEqual({ ms: 7200000, limit: 'hour' });
    expect(pauseAfter('', 'soon', now)).toEqual({ ms: 61000, limit: 'minute' });
    expect(pauseAfter('Minutely API request limit exceeded.', null, now)).toEqual({ ms: 61000, limit: 'minute' });
    expect(pauseAfter('Hourly API request limit exceeded.', null, now)).toEqual({ ms: 30 * 60000 + 5000, limit: 'hour' });
    expect(pauseAfter('Daily API request limit exceeded.', null, now)).toEqual({ ms: 90 * 60000 + 5000, limit: 'day' });
  });
});
