// A page to try the trip rules (src/trip.js). It is not part of the app and not built.
import { fetchForecast } from '../src/forecast.js';
import { searchPlaces } from '../src/search.js';
import { compareRoutes, planTrip } from '../src/trip.js';

const $ = (id) => document.getElementById(id);
$('a').value = 'Trnovo, Bitola +0\nPelister 2601m +4\nTrnovo, Bitola +7';
$('b').value = 'Ohrid +0\nStruga +2\nOhrid +5';

const VERDICT = ['Good', 'Fine, with something to know', 'Take care', 'Better not'];
const WORDS = {
  gusts: (v) => `gusts of ${Math.round(v)} km/h`, rain: (v) => `rain, ${v.toFixed(1)} mm in an hour`, snow: (v) => `snow, ${v.toFixed(1)} cm in an hour`,
  heat: (v) => `${Math.round(v)}°`, cold: (v) => `${Math.round(v)}°`, feels: (v) => `feels like ${Math.round(v)}°`,
  rainTotal: (v) => `${Math.round(v)} mm of rain in all`, snowTotal: (v) => `${Math.round(v)} cm of snow in all`,
  thunder: (v) => `thunder in ${v}% of the models`, ice: (v) => `freezing rain in ${v}% of the models`, fog: () => 'fog', dark: () => 'dark',
};
const SURE = { good: 'This day is close enough to plan by.', fair: 'Still a few days off: look again the day before.', rough: 'Far ahead: only a first idea.' };
const clock = (t) => t.slice(11, 16);

function make(tag, text, name) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (name) el.className = name;
  return el;
}

// "Pelister 2601m +4"
export function readStop(line) {
  const [, where, height, hours] = /^(.*?)(?:\s+(\d+)\s*m)?(?:\s*\+\s*(\d+(?:[.,]\d+)?)\s*h?)?$/.exec(line.trim());
  const spot = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(where);
  return { name: where, elevation: height ? Number(height) : null, after: hours ? Number(hours.replace(',', '.')) : 0, spot: spot && { lat: Number(spot[1]), lon: Number(spot[2]) } };
}

async function readRoute(text) {
  const stops = [];
  for (const line of text.split('\n').filter((l) => l.trim())) {
    const stop = readStop(line);
    const found = stop.spot ?? (await searchPlaces(stop.name, false))[0];
    if (!found) throw new Error(`"${stop.name}" was not found.`);
    const before = stops.find((s) => s.lat === found.lat && s.lon === found.lon && s.elevation === stop.elevation);
    const parsed = before?.parsed ?? await fetchForecast(found.lat, found.lon, stop.elevation ?? undefined);
    stops.push({ ...stop, lat: found.lat, lon: found.lon, name: found.name ?? stop.name, parsed });
  }
  return stops;
}

function dayItem(day) {
  const li = make('li');
  const date = new Date(`${day.date}T12:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  if (!day.best) {
    li.append(make('div', `${date}: no complete forecast`, 'say'));
    return li;
  }
  const { from, to } = day.window;
  const start = from === to ? `start at ${clock(from)}` : `start between ${clock(from)} and ${clock(to)}`;
  li.append(make('div', `${date}: ${VERDICT[day.best.level]}${day.go ? `, ${start}` : ', at any hour'}`, 'say'));
  if (day.best.reasons.length) li.append(make('div', day.best.reasons.map((r) => `${WORDS[r.id](r.value)} (${r.stop}, ${clock(r.time)})`).join('; ')));
  if (day.best.doubt) li.append(make('div', 'Some models see it worse than this.'));
  li.append(make('div', SURE[day.sure], 'quiet'));
  const strip = make('div', '', 'strip');
  for (const s of day.starts) {
    const cell = make('span', clock(s.time).slice(0, 2), `l${s.level}`);
    cell.title = `Start ${clock(s.time)}: ${VERDICT[s.level]}`;
    strip.append(cell);
  }
  li.append(strip);
  return li;
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('out');
  out.replaceChildren(make('p', 'Reading the forecasts…'));
  try {
    const options = { from: Number($('from').value), to: Number($('to').value) };
    const plans = [];
    for (const id of ['a', 'b']) {
      const stops = await readRoute($(id).value);
      if (!stops.length) continue;
      if (Math.max(...stops.map((s) => s.after)) > 48) throw new Error('A trip can last two days at most.');
      plans.push({ name: `Route ${id === 'a' ? 1 : 2}: ${[...new Set(stops.map((s) => s.name))].join(', ')}`, days: planTrip(stops, Date.now(), options) });
    }
    out.replaceChildren();
    if (plans.length > 1) {
      out.append(make('h2', 'Which route'));
      const list = make('ol');
      for (const { date } of plans[0].days) {
        const [first, second] = compareRoutes(plans, date);
        const same = first.best && second.best && first.best.level === second.best.level && Math.abs(first.best.score - second.best.score) <= 2;
        list.append(make('li', `${date}: ${!first.best ? 'no complete forecast' : same ? 'both alike' : first.best.level === 3 ? 'neither' : first.name}`));
      }
      out.append(list);
    }
    for (const p of plans) {
      const list = make('ol');
      list.append(...p.days.map(dayItem));
      out.append(make('h2', p.name), list);
    }
    out.append(make('p', 'Forecast: ten models through Open-Meteo.', 'quiet'));
  } catch (err) {
    out.replaceChildren(make('p', err.message));
  }
});
