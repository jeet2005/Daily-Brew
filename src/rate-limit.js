/**
 * Lightweight in-memory per-IP fixed-window rate limiter for public /api/brew-buddy endpoints.
 * Bounds map size by pruning expired windows on check.
 */
function createRateLimiter({ maxRequests = 20, windowMs = 60_000, now = () => Date.now() } = {}) {
  const buckets = new Map();

  function prune(current) {
    if (buckets.size < 500) return;
    for (const [key, entry] of buckets) {
      if (current >= entry.resetAt) buckets.delete(key);
    }
  }

  return function check(ip = 'unknown') {
    const current = now();
    prune(current);
    const key = String(ip || 'unknown').trim() || 'unknown';
    let entry = buckets.get(key);
    if (!entry || current >= entry.resetAt) {
      entry = { count: 0, resetAt: current + windowMs };
      buckets.set(key, entry);
    }
    entry.count += 1;
    const allowed = entry.count <= maxRequests;
    const remaining = Math.max(0, maxRequests - entry.count);
    const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((entry.resetAt - current) / 1000));
    return { allowed, remaining, retryAfterSeconds };
  };
}

module.exports = { createRateLimiter };
