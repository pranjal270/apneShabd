// Usage limits for the routes that spend Sarvam credits.
// Counts live in memory: they reset when the app restarts.

export const DEFAULT_LIMITS = {
  perMinute: 30, // one visitor (IP address), each minute
  perDay: 300, // one visitor, each day
  totalPerDay: 1500, // everyone together, each day
};

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Reads LIMIT_* settings; anything that is not a positive whole number falls back to the default. */
export function limitsFromEnv(env) {
  const read = (name, fallback) => {
    const value = Number(env[name]);
    return Number.isInteger(value) && value > 0 ? value : fallback;
  };
  return {
    perMinute: read('LIMIT_PER_MINUTE', DEFAULT_LIMITS.perMinute),
    perDay: read('LIMIT_PER_DAY', DEFAULT_LIMITS.perDay),
    totalPerDay: read('LIMIT_TOTAL_PER_DAY', DEFAULT_LIMITS.totalPerDay),
  };
}

/** Express middleware. A refused request is not counted. */
export function createLimiter(limits = DEFAULT_LIMITS, now = Date.now) {
  const visitors = new Map(); // ip -> { minute, day }
  let total = { count: 0, until: 0 };
  const fresh = (window, length, time) => (window && time < window.until ? window : { count: 0, until: time + length });

  return (req, res, next) => {
    const time = now();
    // Forget visitors whose day has ended, so the map cannot grow for ever.
    if (time >= total.until) {
      for (const [ip, seen] of visitors) if (time >= seen.day.until) visitors.delete(ip);
    }
    total = fresh(total, DAY, time);
    const seen = visitors.get(req.ip);
    const minute = fresh(seen?.minute, MINUTE, time);
    const day = fresh(seen?.day, DAY, time);

    const refused = [
      [total, limits.totalPerDay, 'limit_total'],
      [day, limits.perDay, 'limit_day'],
      [minute, limits.perMinute, 'limit_minute'],
    ].find(([window, max]) => window.count >= max);

    if (refused) {
      const [window, , code] = refused;
      res.set('Retry-After', String(Math.max(1, Math.ceil((window.until - time) / 1000))));
      return res.status(429).json({ error: { code, message: 'Usage limit reached.' } });
    }

    total.count += 1;
    minute.count += 1;
    day.count += 1;
    visitors.set(req.ip, { minute, day });
    return next();
  };
}
