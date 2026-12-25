// A request sent before anyone waits for its answer: the last spot's forecast, while the opening still plays.
const FRESH_MS = 20 * 1000;

export function createAhead(now = Date.now) {
  let held = null;
  return {
    // `send` gets a signal and returns the promise of an answer.
    start(key, send) {
      const stop = new AbortController();
      const answer = send(stop.signal);
      // Nobody listens yet. Whoever takes it hears of the failure.
      answer.catch(() => {});
      held = { key, answer, stop, at: now() };
    },
    // Hands over the answer when it is for this spot and not old, and calls it off otherwise. From then on
    // `signal` calls it off.
    take(key, signal) {
      const mine = held;
      held = null;
      if (!mine) return null;
      if (mine.key !== key || now() - mine.at > FRESH_MS) {
        mine.stop.abort();
        return null;
      }
      signal?.addEventListener('abort', () => mine.stop.abort());
      return { answer: mine.answer, at: mine.at };
    },
  };
}
