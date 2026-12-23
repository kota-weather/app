// Keeps the last answers for a short while, so going back to a place does not ask the free service again.
export function createRecent({ ms = 10 * 60 * 1000, max = 20 } = {}) {
  const kept = new Map();
  return {
    get(key, now = Date.now()) {
      const entry = kept.get(key);
      return entry && now - entry.at < ms ? entry : null;
    },
    keep(key, value, now = Date.now()) {
      kept.delete(key);
      kept.set(key, { value, at: now });
      if (kept.size > max) kept.delete(kept.keys().next().value);
    },
  };
}
