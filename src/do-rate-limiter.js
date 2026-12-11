/**
 * Cloudflare Durable Object for globally consistent per-IP rate limiting across edge PoPs.
 * Compatible with both Cloudflare `ctx.storage` and lightweight storage doubles in Node tests.
 */
class BrewBuddyRateLimiterDO {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.storage = ctx?.storage;
    this.env = env;
  }

  async checkLimit({ key = 'global', maxRequests = 20, windowMs = 60_000, now = Date.now() } = {}) {
    const bucketKey = `bucket:${String(key || 'global')}`;
    const run = async () => {
      let entry = await this.storage.get(bucketKey);
      if (!entry || now >= entry.resetAt) {
        entry = { count: 0, resetAt: now + windowMs };
      }
      entry.count += 1;
      await this.storage.put(bucketKey, entry);
      const allowed = entry.count <= maxRequests;
      const remaining = Math.max(0, maxRequests - entry.count);
      const retryAfterSeconds = allowed ? 0 : Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      return {
        allowed,
        remaining,
        limit: maxRequests,
        retryAfterSeconds,
        resetAt: entry.resetAt,
        scope: 'durable-object-global'
      };
    };

    if (typeof this.ctx?.blockConcurrencyWhile === 'function') {
      return this.ctx.blockConcurrencyWhile(run);
    }
    return run();
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/check') {
      return new Response(JSON.stringify({ error: 'Method not allowed.' }), {
        status: 405,
        headers: { 'content-type': 'application/json; charset=utf-8' }
      });
    }
    let body = {};
    try {
      body = await request.json();
    } catch {}
    const result = await this.checkLimit({
      key: body.key || 'global',
      maxRequests: Number(body.maxRequests) || 20,
      windowMs: Number(body.windowMs) || 60_000,
      now: Number.isFinite(body.now) ? Number(body.now) : Date.now()
    });
    return new Response(JSON.stringify(result), {
      status: result.allowed ? 200 : 429,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }
}

module.exports = { BrewBuddyRateLimiterDO };
