import { prefs } from '../src/i18n.js';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { MODELS, parseForecast } from '../src/forecast.js';
import { setPrefs } from '../src/i18n.js';
import { renderSaved } from '../src/render.js';
import { answerTrip, asked, newTrip, readTrip, relabel, renderTrip, tripPlaces } from '../src/tripView.js';

afterEach(() => setPrefs({ lang: 'en' }));
const NOW = Date.parse('2026-12-27T00:00Z');
const calm = { temperature_2m: 15, apparent_temperature: 15, precipitation: 0, snowfall: 0, wind_gusts_10m: 10, weather_code: 1, is_day: 1 };
function forecast(change = {}) {
  const time = Array.from({ length: 192 }, (_, i) => NOW / 1000 + i * 3600);
  const hourly = { time };
  for (const [name, value] of Object.entries({ ...calm, ...change })) for (const m of MODELS) hourly[`${name}_${m}`] = time.map(() => value);
  return parseForecast({ utc_offset_seconds: 0, timezone: 'GMT', hourly, daily: { time: Array.from({ length: 8 }, (_, d) => NOW / 1000 + d * 86400) } });
}
const spots = [{ name: 'Trnovo', lat: 41.05, lon: 21.26 }, { name: 'Pelister <b>', lat: 41, lon: 21.18, height: 2601 }];
const places = tripPlaces(spots, { name: 'Trnovo', lat: 41.05, lon: 21.26 }, (s) => s.name);

describe('the trip planner', () => {
  it('offers the saved places, and the open one only when it is not among them', () => {
    expect(places.map((p) => [p.title, p.height])).toEqual([['Trnovo', null], ['Pelister <b>', 2601]]);
    expect(tripPlaces(spots, { lat: 1, lon: 2 }, () => '')).toHaveLength(3);
    expect(renderTrip(newTrip(places))).toContain('Pelister &lt;b&gt;');
    expect(renderTrip(newTrip(places))).not.toContain('Pelister <b>');
  });
  it('can be found before anything is saved, and then says what it needs', () => {
    expect(renderSaved([])).toContain('Plan a trip');
    expect(renderTrip(newTrip([]))).toContain('at least two places');
    expect(renderTrip(newTrip(places.slice(0, 1)))).not.toContain('<form');
  });
  it('reads the form, with numbers kept within their limits', () => {
    const data = new FormData();
    for (const v of [1, 0]) data.append('at', v);
    data.append('after', '99');
    data.append('from', '-3');
    data.append('to', 'x');
    expect(readTrip(newTrip(places), data)).toMatchObject({ stops: [{ at: 1, after: 0 }, { at: 0, after: 48 }], from: 0, to: 0 });
  });
  it('asks once for each place and says what the weather is like there', async () => {
    const ask = vi.fn(async (p) => ({ at: NOW, parsed: forecast(p.height ? { wind_gusts_10m: 95 } : {}) }));
    const done = await answerTrip(newTrip(places), ask, NOW);
    expect(ask).toHaveBeenCalledTimes(2);
    vi.useFakeTimers({ now: NOW });
    const html = renderTrip(done);
    setPrefs({ lang: 'mk' });
    const mk = renderTrip(done);
    vi.useRealTimers();
    expect(html).toContain('Better not.');
    expect(html).toContain('gusts 95 km/h <span>Pelister &lt;b&gt;');
    expect(html).toContain('<h3>Today</h3>');
    expect(mk).toContain('Подобро не.');
    expect(html + mk).not.toMatch(/undefined|NaN|\{\w+\}/);
  });
  it('works out what was asked even when the form changes while it waits', async () => {
    const trip = newTrip(places);
    const unused = trip.places.findIndex((_, i) => !trip.stops.some((s) => s.at === i));
    const done = await answerTrip(trip, async () => {
      trip.stops = trip.stops.map((s) => ({ ...s, at: unused >= 0 ? unused : 9 }));
      return { at: NOW, parsed: forecast() };
    }, NOW);
    expect(done.days).toHaveLength(7);
  });
  it('tells a changed form from the one that was sent', () => {
    const trip = newTrip(places);
    expect(asked(trip)).toBe(asked({ ...trip, places: [] }));
    expect(asked({ ...trip, from: trip.from + 1 })).not.toBe(asked(trip));
  });
  it('keeps each stop on its place when the saved list has changed order', () => {
    const now = [...places].reverse().map((p) => ({ ...p, title: `${p.title}!` }));
    expect(relabel(places, now).map((p) => p.title)).toEqual(places.map((p) => `${p.title}!`));
    expect(relabel(places, [])).toEqual(places);
  });
  it('says when to start on a good day', async () => {
    const done = await answerTrip(newTrip(places), async () => ({ at: NOW, parsed: forecast() }), NOW);
    expect(renderTrip(done)).toContain('<b>Good.</b> Best start from 05:00 to 14:00');
    expect(renderTrip(done)).not.toContain('class="kept"');
  });
  it('says how old a kept forecast is, and trusts it less', async () => {
    const DAY = 86400000;
    const made = NOW - 5 * DAY;
    const done = await answerTrip(newTrip(places), async (p) => ({ parsed: forecast(), at: p.height ? made : NOW, kept: Boolean(p.height) }), NOW);
    expect(done.keptAt).toBe(made);
    expect(done.days.map((d) => [d.sure, d.aged])).toEqual([...Array(5).fill(['rough', true]), ...Array(2).fill(['rough', false])]);
    vi.useFakeTimers({ now: NOW });
    const html = renderTrip(done);
    vi.useRealTimers();
    expect(html).toContain('Not updated · forecast from 2');
    expect(html).toContain('From an old forecast');
  });
});

describe('the trip panel, further', () => {
  const places = [{ lat: 41, lon: 21, title: 'A' }, { lat: 42, lon: 21, title: 'B' }];
  const trip = { places, stops: [{ at: 0, after: 0 }, { at: 1, after: 3 }], from: 0, to: 23, days: [], state: 'failed' };
  it('says why the forecast could not be had', () => {
    expect(renderTrip({ ...trip, why: () => 'The weather service is busy' })).toContain('The weather service is busy');
  });
  const day = { date: '2026-12-22', window: { from: '2026-12-22T08:00', to: '2026-12-22T10:00' }, go: true, best: { level: 0, reasons: [] }, starts: Array.from({ length: 24 }, (_, h) => ({ time: `2026-12-22T${String(h).padStart(2, '0')}:00`, level: 0 })) };
  const strip = () => renderTrip({ ...trip, state: 'done', first: { dailyTimes: ['2026-12-22'], timeZone: 'UTC', utcOffsetSeconds: 0, moments: [], times: [] }, days: [day] })
    .match(/<div class="starts".*?<\/div>/)[0].match(/<span[^>]*>(.*?)<\/span>/g).map((s) => s.replace(/<[^>]+>/g, ''));
  it('labels only every third hour of a long strip, so the digits do not run together', () => {
    expect(strip().slice(0, 4)).toEqual(['00', '&nbsp;', '&nbsp;', '03']);
  });
  it('follows the 12-hour clock', () => {
    const kept = prefs.clock;
    prefs.clock = 'h12';
    expect([strip()[0], strip()[3], strip()[15]]).toEqual(['12am', '3am', '3pm']);
    prefs.clock = kept;
  });
});
