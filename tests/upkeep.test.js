import { describe, expect, it } from 'vitest';
import { RETRY_MS, STALE_MS, askAnew, nextStep, restUntil } from '../src/upkeep.js';
import { nowIndex, parseForecast } from '../src/forecast.js';

// Two days in Skopje around the end of summer time, 25 October 2026 at 01:00 GMT.
const from = Date.parse('2026-10-24T22:00Z');
const parsed = parseForecast({ timezone: 'Europe/Skopje', utc_offset_seconds: 7200, hourly: { time: Array.from({ length: 48 }, (_, h) => from / 1000 + h * 3600) } });
const at = (iso) => Date.parse(iso);
const step = (now, more) => nextStep({ parsed, open: true, back: false, loadedAt: now, retryAt: 0, drawnHour: nowIndex(parsed, new Date(now)), now, ...more });

describe('an open forecast', () => {
  const noon = at('2026-10-25T11:00Z');
  it('is left alone while nothing changes', () => {
    expect(step(noon)).toBeNull();
    expect(step(noon, { loadedAt: noon - 2 * STALE_MS })).toBeNull();
  });
  it('is asked for again after coming back, and on a new day', () => {
    expect(step(noon, { back: true, loadedAt: noon - STALE_MS - 1 })).toBe('load');
    expect(step(at('2026-10-25T23:01Z'), { loadedAt: at('2026-10-25T22:50Z') })).toBe('load');
  });
  it('keeps trying for the new day after a failure, with a rest in between', () => {
    const night = at('2026-10-25T23:01Z');
    const old = { loadedAt: at('2026-10-25T22:50Z'), retryAt: restUntil(new Error('slow'), night), drawnHour: nowIndex(parsed, new Date(night)) };
    expect(step(night + 60000, old)).toBeNull();
    expect(step(night + RETRY_MS, old)).toBe('load');
  });
  it('waits as long as the service asks', () => {
    const night = at('2026-10-25T23:01Z');
    const asked = { pause: { ms: 2 * 3600000 } };
    const old = { loadedAt: at('2026-10-25T22:50Z'), retryAt: restUntil(asked, night) };
    expect(step(night + RETRY_MS, old)).toBeNull();
    expect(step(night + 2 * 3600000, old)).toBe('load');
  });
  it('moves on at each hour, also when the clock shows the same hour twice', () => {
    const second = at('2026-10-25T01:00Z');
    expect(step(second, { drawnHour: nowIndex(parsed, new Date(second - 1)) })).toBe('draw');
  });
});

describe('a forecast that could not be had', () => {
  const failure = { open: true, shown: false, loading: false, failed: true, limited: false };
  it('is asked for again when the connection or the person returns', () => {
    expect(askAnew(failure)).toBe(true);
    expect(askAnew({ ...failure, online: true })).toBe(true);
  });
  it('is sent anew when the connection returns while it was on its way', () => {
    const sent = { ...failure, failed: false, loading: true };
    expect(askAnew({ ...sent, online: true })).toBe(true);
    expect(askAnew(sent)).toBe(false);
  });
  it('is left alone at a limit, when closed, and when one is on screen', () => {
    expect(askAnew({ ...failure, limited: true, online: true })).toBe(false);
    expect(askAnew({ ...failure, open: false, online: true })).toBe(false);
    expect(askAnew({ ...failure, shown: true, online: true })).toBe(false);
  });
});

describe('a closed forecast', () => {
  it('never asks for anything', () => {
    const now = at('2026-10-25T23:01Z');
    expect(step(now, { open: false, back: true, loadedAt: from, drawnHour: -1 })).toBeNull();
  });
});
