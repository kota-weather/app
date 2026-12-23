// Asks a free service for JSON, with a time limit and an honest answer when it refuses.
const LIMIT_MS = 20 * 1000;
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

// How long the service wants to be left alone. It names the limit that was reached in its answer.
export function pauseAfter(reason, retryAfter, now = Date.now()) {
  // Either a number of seconds or a date.
  const seconds = Number(retryAfter) || Math.ceil((Date.parse(retryAfter) - now) / 1000);
  if (retryAfter && seconds > 0) return { ms: seconds * 1000, limit: seconds <= 120 ? 'minute' : seconds <= 7200 ? 'hour' : 'day' };
  const untilNext = (span) => span - (now % span) + 5000;
  if (/daily|tomorrow/i.test(reason)) return { ms: untilNext(24 * HOUR), limit: 'day' };
  if (/hourly|next hour/i.test(reason)) return { ms: Math.max(MINUTE, untilNext(HOUR)), limit: 'hour' };
  return { ms: MINUTE + 1000, limit: 'minute' };
}

// Rejects with 'slow' after the time limit, and with 'busy' (carrying `pause`) when a request limit is reached.
export async function ask(url, { fetchImpl = fetch, signal, limit = LIMIT_MS } = {}) {
  const stop = new AbortController();
  const cancel = () => stop.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel);
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('slow'));
      cancel();
    }, limit);
  });
  const answer = async () => {
    const res = await fetchImpl(url, { signal: stop.signal });
    if (res.status === 429) {
      const reason = await res.json().then((body) => body?.reason, () => '');
      throw Object.assign(new Error('busy'), { pause: pauseAfter(reason, res.headers?.get('Retry-After')) });
    }
    if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
    return res.json();
  };
  try {
    return await Promise.race([answer(), late]);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
