import { describe, it, expect } from 'vitest';
import { MODELS, parseForecast } from '../src/forecast.js';
import { compareRoutes, planTrip, rateHour, rateStart, surenessOf } from '../src/trip.js';

const START = Date.UTC(2026, 5, 1);
const HOUR = 3600000;
const N = 24 * 8;
// Calm summer days, light from 5 to 20. Overrides: value(modelIndex, hourIndex).
function place(over = {}, { offset = 0 } = {}) {
  const base = { weather_code: 1, temperature_2m: 15, apparent_temperature: 15, wind_gusts_10m: 10, precipitation: 0, snowfall: 0 };
  const hourly = { time: Array.from({ length: N }, (_, i) => START / 1000 + i * 3600) };
  const names = { ...base, is_day: null };
  for (const v of Object.keys(names)) {
    MODELS.forEach((m, k) => {
      hourly[`${v}_${m}`] = hourly.time.map((_, i) => {
        const own = over[v]?.(k, i);
        if (own !== undefined) return own;
        return v === 'is_day' ? Number((i + offset) % 24 >= 5 && (i + offset) % 24 < 20) : base[v];
      });
    });
  }
  return parseForecast({ hourly, utc_offset_seconds: offset * 3600 });
}
const ids = (r) => r.reasons.map((x) => `${x.id}:${x.level}`);

describe('rateHour', () => {
  it('has nothing to say about a calm, light hour', () => {
    expect(rateHour(place(), 10)).toMatchObject({ level: 0, reasons: [], doubt: false });
  });
  it('uses the limits of the warnings for gusts', () => {
    const at = (v) => ids(rateHour(place({ wind_gusts_10m: () => v }), 10));
    expect([at(39), at(40), at(60), at(90)]).toEqual([[], ['gusts:1'], ['gusts:2'], ['gusts:3']]);
  });
  it('reads rain and gusts of the hour that starts, not of the one that ended', () => {
    const p = place({ precipitation: (_, i) => (i === 11 ? 5 : 0) });
    expect(ids(rateHour(p, 10))).toEqual(['rain:2']);
    expect(ids(rateHour(p, 11))).toEqual([]);
  });
  it('does not judge melted snow as rain, nor lets a little snow hide the rain', () => {
    expect(ids(rateHour(place({ precipitation: () => 2, snowfall: () => 1.5 }), 10))).toEqual(['snow:2']);
    expect(ids(rateHour(place({ precipitation: () => 15, snowfall: () => 0.2 }), 10))).toEqual(['rain:3', 'snow:1']);
  });
  it('calls thunder by the share of the models', () => {
    const at = (n) => rateHour(place({ weather_code: (k) => (k < n ? 95 : 1) }), 10);
    expect(ids(at(6))).toEqual(['thunder:3']);
    expect(ids(at(4))).toEqual(['thunder:2']);
    expect(at(3)).toMatchObject({ level: 0, doubt: true });
  });
  it('tells when a quarter of the models are worse than the middle', () => {
    expect(rateHour(place({ wind_gusts_10m: (k) => (k < 3 ? 80 : 10) }), 10)).toMatchObject({ level: 0, doubt: true });
    expect(rateHour(place({ wind_gusts_10m: (k) => (k < 2 ? 80 : 10) }), 10)).toMatchObject({ level: 0, doubt: false });
  });
  it('also tells when some models see danger where the middle only asks for care', () => {
    expect(rateHour(place({ wind_gusts_10m: (k) => (k < 4 ? 130 : 80) }), 10)).toMatchObject({ level: 2, doubt: true });
  });
  it('does not take missing data for good weather', () => {
    expect(rateHour(place({ precipitation: () => null }), 10).level).toBe(null);
    expect(rateHour(place({ wind_gusts_10m: () => null }), 10).level).toBe(null);
    expect(rateHour(place({ weather_code: () => null }), 10).level).toBe(null);
    expect(rateHour(place({ weather_code: (k) => (k < 2 ? 1 : null) }), 10).level).toBe(null);
    expect(rateHour(place(), -1).level).toBe(null);
  });
});

describe('an hour whose snow amount is missing', () => {
  const at = (code, mm, over = {}) => rateHour(place({ weather_code: () => code, precipitation: () => mm, snowfall: () => null, temperature_2m: () => 2, ...over }), 10);
  it('is read by its sky', () => {
    expect(at(75, 12)).toMatchObject({ level: 3, mm: 0, reasons: [{ id: 'snow', level: 3 }] });
    expect(at(75, 12).cm).toBeCloseTo(8.4);
    expect(at(63, 12)).toMatchObject({ level: 3, mm: 12, cm: 0, reasons: [{ id: 'rain', level: 3 }] });
    expect(at(3, 0)).toMatchObject({ level: 0, mm: 0, cm: 0 });
  });
  it('says rain or snow when the sky does not tell, and calls it danger only when it is one either way', () => {
    const fall = (level) => ({ level, reasons: [{ id: 'fall', level }] });
    // 5 mm is care as rain and danger as snow.
    expect(at(3, 5)).toMatchObject({ ...fall(2), doubt: true, mm: 0, cm: 0, mmMost: 5, cmMost: 3.5 });
    expect(at(3, 12)).toMatchObject(fall(3));
    // Also when a few dry models would make the middle look dry.
    expect(at(3, 5, { precipitation: (k) => (k < 3 ? 0 : 5), snowfall: (k) => (k < 3 ? 0 : null) })).toMatchObject(fall(2));
    expect(at(3, 0.1)).toMatchObject({ level: 0, reasons: [] });
  });
  it('does not hide other dangers', () => {
    expect(ids(at(3, 5, { wind_gusts_10m: () => 105 }))).toEqual(['gusts:3', 'fall:2']);
    expect(ids(at(95, 5, { wind_gusts_10m: () => 105 }))).toEqual(['gusts:3', 'fall:2', 'thunder:3']);
  });
  it('adds up as rain or snow, never as one of them', () => {
    const total = (mm, hours) => {
      const parsed = place({ weather_code: () => 3, precipitation: () => mm, snowfall: () => null, temperature_2m: () => 1 });
      return ids(rateStart([{ name: 'A', parsed, after: 0 }, { name: 'B', parsed, after: hours }], START)).filter((r) => r.endsWith('Total:2') || r.endsWith('Total:3'));
    };
    expect([total(1, 16), total(1, 12), total(4, 16)]).toEqual([['fallTotal:2'], [], ['fallTotal:3']]);
  });
});

describe('rateStart', () => {
  it('judges each stop at the hour it is reached', () => {
    const peak = place({ wind_gusts_10m: (_, i) => (i === 13 ? 95 : 10) });
    const stops = [{ name: 'Hut', parsed: place(), after: 0 }, { name: 'Peak', parsed: peak, after: 3 }, { name: 'Hut again', parsed: place(), after: 6 }];
    // The gust of 13:00 blows from 12:00. Starting at 9 one stands on the peak then.
    expect(rateStart(stops, START + 9 * HOUR)).toMatchObject({ level: 3, reasons: [{ id: 'gusts', stop: 'Peak', time: '2026-06-01T12:00' }] });
    expect(rateStart(stops, START + 6 * HOUR).level).toBe(0);
  });
  it('also judges a stop between two whole hours', () => {
    const peak = place({ wind_gusts_10m: () => 95 });
    const stops = [{ name: 'A', parsed: place(), after: 0 }, { name: 'Peak', parsed: peak, after: 0.5 }, { name: 'B', parsed: place(), after: 1 }];
    expect(rateStart(stops, START + 9 * HOUR).level).toBe(3);
  });
  it('judges two different stops with the same name each for itself, at the time each is reached', () => {
    const peak = place({ wind_gusts_10m: () => 95 });
    const stops = [{ name: 'Ridge', parsed: place(), after: 0 }, { name: 'Ridge', parsed: peak, after: 0.5 }, { name: 'B', parsed: place(), after: 1 }];
    expect(rateStart(stops, START + 9 * HOUR).level).toBe(3);
    // Reached at 11:30, before the calm of noon that the nearest whole hour would show.
    const early = place({ wind_gusts_10m: (_, i) => (i === 12 ? 95 : 10) });
    const late = [{ name: 'A', parsed: place(), after: 0 }, { name: 'Peak', parsed: early, after: 2.5 }, { name: 'B', parsed: place(), after: 5 }];
    expect(rateStart(late, START + 9 * HOUR).level).toBe(3);
  });
  it('counts a danger on the last part of the way that is over at the arrival', () => {
    const ridge = place({ wind_gusts_10m: (_, i) => (i <= 10 ? 95 : 10) });
    const stops = [{ name: 'Hut', parsed: place(), after: 0 }, { name: 'Ridge', parsed: ridge, after: 1 }];
    expect(rateStart(stops, START + 9 * HOUR)).toMatchObject({ level: 3, reasons: [{ id: 'gusts', stop: 'Ridge', time: '2026-06-01T09:00' }] });
    expect(rateStart(stops, START + 10 * HOUR).level).toBe(0);
  });
  it('compares moments, not clocks, when stops lie in different time zones', () => {
    const east = place({ wind_gusts_10m: (_, i) => (i === 13 ? 95 : 10) }, { offset: 3 });
    const r = rateStart([{ name: 'A', parsed: place(), after: 0 }, { name: 'East', parsed: east, after: 2 }], START + 10 * HOUR);
    expect(r.reasons[0]).toMatchObject({ stop: 'East', time: '2026-06-01T15:00' });
  });
});

describe('planTrip', () => {
  const trip = (parsed) => [{ name: 'A', parsed, after: 0 }, { name: 'B', parsed, after: 4 }];
  it('finds the start before the afternoon storm', () => {
    const storm = place({ weather_code: (_, i) => (i % 24 >= 14 && i % 24 <= 18 ? 95 : 1) });
    const [day] = planTrip(trip(storm), START);
    // Thunder stands at 14:00 for the hour from 13:00, so the last hour of the trip must be 12.
    expect(day).toMatchObject({ go: true, window: { from: '2026-06-01T05:00', to: '2026-06-01T08:00' } });
  });
  it('adds up steady rain and snow like the warnings do', () => {
    const first = (over) => planTrip([{ name: 'A', parsed: place(over), after: 0 }, { name: 'B', parsed: place(over), after: 8 }], START)[0];
    expect(first({ precipitation: () => 3.9 }).best).toMatchObject({ level: 2, reasons: [{ id: 'rainTotal', level: 2 }, { id: 'rain', level: 1 }] });
    expect(first({ precipitation: () => 9.9 })).toMatchObject({ go: false });
    expect(first({ precipitation: () => 5, snowfall: () => 3.4 })).toMatchObject({ go: false });
  });
  it('adds up only what falls on the way, also in parts of an hour', () => {
    const wet = place({ precipitation: () => 8 });
    const total = (...after) => rateStart(after.map((a, i) => ({ name: `S${i}`, parsed: wet, after: a })), START + 9 * HOUR).reasons.find((r) => r.id === 'rainTotal');
    expect(total(0, 7)).toMatchObject({ level: 2, value: 56 });
    expect(total(0, 7.5)).toMatchObject({ level: 3, value: 60 });
    expect(total(0, 4.3).value).toBeCloseTo(34.4);
    expect(total(0, 48)).toMatchObject({ value: 192 });
    expect(total(0)).toBeUndefined();
    // Half an hour at a wet place between two dry ones is not a whole hour of its rain.
    const stops = [0, 1, 2].map((after, i) => ({ name: `S${i}`, parsed: i === 1 ? place({ precipitation: () => 40 }) : place(), after }));
    expect(rateStart(stops, START + 9 * HOUR).reasons.find((r) => r.id === 'rainTotal')).toMatchObject({ value: 40 });
  });
  it('takes no stops and a night that passes midnight', () => {
    expect(planTrip([], START)).toEqual([]);
    expect(planTrip(trip(place()), START, { from: 20, to: 4 })[0].starts.map((s) => s.time.slice(11, 13))).toEqual(['00', '01', '02', '03', '04', '20', '21', '22', '23']);
  });
  it('says not to go when every start meets danger', () => {
    const [bad, good] = planTrip(trip(place({ wind_gusts_10m: (_, i) => (i <= 24 ? 95 : 10) })), START);
    expect([bad.go, good.go]).toEqual([false, true]);
  });
  it('gives seven days, leaves out hours that have passed and says how sure it is', () => {
    const days = planTrip(trip(place()), START + 12 * HOUR);
    expect(days).toHaveLength(7);
    expect(days[0].starts[0].time).toBe('2026-06-01T12:00');
    expect(days.map((d) => d.sure)).toEqual(['good', 'good', 'good', 'fair', 'fair', 'rough', 'rough']);
    expect(surenessOf(6)).toBe('rough');
  });
  it('has no answer for a day the forecast does not cover', () => {
    const days = planTrip(trip(place({ temperature_2m: (_, i) => (i >= 48 ? null : 15) })), START);
    expect(days[2]).toMatchObject({ best: null, go: null, window: null });
  });
});

describe('compareRoutes', () => {
  it('puts the safer route first and an unknown one last', () => {
    const route = (name, over) => ({ name, days: planTrip([{ name, parsed: place(over), after: 0 }, { name: 'end', parsed: place(over), after: 3 }], START) });
    const plans = [route('ridge', { wind_gusts_10m: () => 70 }), route('unknown', { temperature_2m: () => null }), route('valley', {})];
    expect(compareRoutes(plans, '2026-06-01').map((r) => r.name)).toEqual(['valley', 'ridge', 'unknown']);
  });
});
