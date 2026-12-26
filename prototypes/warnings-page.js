// A page to try official warnings (src/official.js) with the relay beside it. It is not part of the app and not built.
import { ask } from '../src/ask.js';
import { DELAY, SITE, isFresh } from '../src/official.js';
import { searchPlaces } from '../src/search.js';

const out = document.getElementById('out');
const LEVEL = { 2: 'Yellow', 3: 'Orange', 4: 'Red' };
const when = (ms) => new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
function make(tag, text, name) {
  const el = document.createElement(tag);
  el.textContent = text;
  if (name) el.className = name;
  return el;
}

function credit(answer) {
  const p = make('p', '', 'quiet');
  const link = make('a', 'www.meteoalarm.org');
  link.href = SITE;
  const senders = [...new Set(answer.warnings.map((w) => w.sender).filter(Boolean))].join(', ');
  p.append(`Source: ${senders ? `${senders}, through ` : ''}EUMETNET – MeteoAlarm, `, link, `. Read at ${when(answer.readAt)}. ${DELAY}`);
  return p;
}

// The terms ask for a delay under five minutes on average, so an open page asks again by itself.
let again;
document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  clearTimeout(again);
  again = setTimeout(() => e.target.requestSubmit(), 4 * 60000);
  out.replaceChildren(make('p', 'Asking…'));
  try {
    const [place] = await searchPlaces(document.getElementById('q').value, false);
    if (!place) throw new Error('This place was not found.');
    const around = await ask(`https://photon.komoot.io/reverse?lat=${place.lat}&lon=${place.lon}`).catch(() => null);
    const country = around?.features?.[0]?.properties.countrycode;
    const res = await fetch(`http://localhost:4191/at?lat=${place.lat}&lon=${place.lon}${country ? `&country=${country}` : ''}`);
    const answer = await res.json();
    out.replaceChildren(make('h2', place.name));
    if (!res.ok || (answer.covered && !isFresh(answer.readAt))) throw new Error('The official warnings could not be read just now. That does not mean there are none.');
    if (!answer.covered) return out.append(make('p', 'MeteoAlarm has no warnings for this country.'));
    if (!answer.warnings.length) out.append(make('p', 'No official warnings here now.'));
    for (const w of answer.warnings) {
      const card = make('article', '', `l${w.level}`);
      card.append(make('strong', `${LEVEL[w.level] ?? ''}: ${w.headline}`), make('p', `${when(w.from)} ${w.to === null ? 'on, no end given' : `to ${when(w.to)}`}${w.area ? `, ${w.area}` : ''}`));
      if (w.description) card.append(make('p', w.description));
      if (w.instruction) card.append(make('p', w.instruction));
      card.append(make('p', `Issued ${when(w.sent)} by ${w.sender}`, 'quiet'));
      out.append(card);
    }
    out.append(credit(answer));
  } catch (err) {
    out.append(make('p', err.message));
  }
});
