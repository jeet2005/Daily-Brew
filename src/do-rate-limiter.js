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

  async appendAiLog(entry) {
    const run = async () => {
      const list = (await this.storage.get('ai_logs_v1')) || [];
      list.unshift(entry);
      if (list.length > 100) list.length = 100;
      await this.storage.put('ai_logs_v1', list);
      return entry;
    };
    if (typeof this.ctx?.blockConcurrencyWhile === 'function') {
      return this.ctx.blockConcurrencyWhile(run);
    }
    return run();
  }

  async getAiLogs({ route = '', limit = 50 } = {}) {
    const list = (await this.storage.get('ai_logs_v1')) || [];
    const cleanLimit = Math.max(1, Math.min(Number(limit) || 50, 100));
    const filtered = route
      ? list.filter(item => {
          if (route === 'llm') return (item.input_tokens || 0) > 0 || (item.output_tokens || 0) > 0;
          if (route === 'skip') return (item.input_tokens || 0) === 0 && (item.status || 200) === 200;
          if (route === 'error') return (item.status || 200) >= 400;
          return item.route === route;
        })
      : list;
    return filtered.slice(0, cleanLimit);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === 'POST' && url.pathname === '/log') {
      let body = {};
      try {
        body = await request.json();
      } catch {}
      const entry = await this.appendAiLog(body);
      return new Response(JSON.stringify({ ok: true, entry }), {
        status: 201,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
    if (request.method === 'GET' && url.pathname === '/logs') {
      const route = url.searchParams.get('route') || '';
      const limit = Number(url.searchParams.get('limit')) || 50;
      const logs = await this.getAiLogs({ route, limit });
      return new Response(JSON.stringify({ logs }), {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
      });
    }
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
