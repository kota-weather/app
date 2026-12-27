// The relay for official warnings, for Cloudflare Workers (free plan). It passes MeteoAlarm's public feed of one country on to
// Kota, because browsers may not read those feeds directly. It keeps nothing about who asks and needs no key.
const APP = 'https://kota-weather.github.io';
const FEEDS = {
  AT: 'austria', BE: 'belgium', BA: 'bosnia-herzegovina', BG: 'bulgaria', HR: 'croatia', CY: 'cyprus', CZ: 'czechia', DK: 'denmark', EE: 'estonia', FI: 'finland', FR: 'france',
  DE: 'germany', GR: 'greece', HU: 'hungary', IS: 'iceland', IE: 'ireland', IL: 'israel', IT: 'italy', LV: 'latvia', LT: 'lithuania', LU: 'luxembourg', MT: 'malta', MD: 'moldova',
  ME: 'montenegro', NL: 'netherlands', NO: 'norway', PL: 'poland', PT: 'portugal', MK: 'republic-of-north-macedonia', RO: 'romania', RS: 'serbia', SK: 'slovakia', SI: 'slovenia',
  ES: 'spain', SE: 'sweden', CH: 'switzerland', UA: 'ukraine', GB: 'united-kingdom',
};
// The terms allow a delay under five minutes on average.
const KEEP_S = 120;
// A phone should not load more than this for a warning. The Dutch feed alone can be 41 MB.
const MOST_BYTES = 5e6;

const headers = { 'access-control-allow-origin': APP, 'content-type': 'application/json', vary: 'origin' };
const refuse = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { ...headers, 'cache-control': 'no-store' } });

// The whole feed, or null when it is larger than allowed. The service does not always say the size beforehand.
async function readFeed(feed) {
  if (Number(feed.headers.get('content-length')) > MOST_BYTES) return null;
  const parts = [];
  let size = 0;
  const reader = feed.body.getReader();
  for (let step; !(step = await reader.read()).done; ) {
    size += step.value.byteLength;
    if (size > MOST_BYTES) {
      reader.cancel().catch(() => {});
      return null;
    }
    parts.push(step.value);
  }
  return new Blob(parts);
}

// Whether it looks like a whole feed: how it begins and ends. Reading all of it takes more time than the free plan gives;
// the app looks at every message itself.
async function isFeed(body) {
  const [begin, end] = await Promise.all([body.slice(0, 200).text(), body.slice(-20).text()]);
  return /^\s*\{\s*"warnings"\s*:\s*\[/.test(begin) && /\]\s*\}\s*$/.test(end);
}

export default {
  async fetch(request, env, ctx) {
    if (request.method !== 'GET') return refuse(405, 'only GET');
    // Pages of others cannot use it from a browser. A program can still claim to be Kota, so this does not guard the free allowance.
    if (request.headers.get('origin') !== APP) return refuse(403, 'only for Kota');
    const country = new URL(request.url).pathname.slice(1).toUpperCase();
    if (!Object.hasOwn(FEEDS, country)) return refuse(404, 'no feed for this country');
    const cache = globalThis.caches?.default;
    const key = new Request(`https://relay.invalid/${country}`);
    const kept = await cache?.match(key);
    if (kept) return kept;
    let feed;
    let body;
    try {
      feed = await fetch(`https://feeds.meteoalarm.org/api/v1/warnings/feeds-${FEEDS[country]}`, { signal: AbortSignal.timeout(20000) });
      if (feed.ok) body = await readFeed(feed);
    } catch {
      return refuse(502, 'feed not reachable');
    }
    if (!feed.ok) return refuse(502, `feed answered ${feed.status}`);
    if (!body) return refuse(413, 'feed too large');
    if (!(await isFeed(body))) return refuse(502, 'this is not a feed');
    // `x-read-at` lets the app show the age of the answer and refuse an old one.
    const answer = new Response(body, { headers: { ...headers, 'cache-control': `public, max-age=${KEEP_S}`, 'x-read-at': String(Date.now()), 'access-control-expose-headers': 'x-read-at' } });
    if (cache) ctx.waitUntil(cache.put(key, answer.clone()));
    return answer;
  },
};
