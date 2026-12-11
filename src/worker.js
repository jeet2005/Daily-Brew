import { MongoClient } from 'mongodb';
import orderLogic from './order-logic.js';
import brewBuddyModule from './brew-buddy.js';
import aiLogsModule from './ai-logs.js';
import groq from './groq.js';
import rateLimit from './rate-limit.js';
import authModule from './auth.js';
import checkoutModule from './checkout.js';
import paginationModule from './pagination.js';
import doRateLimiterModule from './do-rate-limiter.js';

const { classifyLookup, normalizePhone, flags, suggest } = orderLogic;
const { answer, detectLanguage } = brewBuddyModule;
const { buildAiLogEntry, pushMemoryLog, listMemoryLogs, summarizeAiLogs } = aiLogsModule;
const { callGroq } = groq;
const { createRateLimiter } = rateLimit;
const {
  authenticateCredentials,
  extractSession,
  hasPermission,
  requirePermission,
  signToken,
  sessionCookieHeader,
  clearSessionCookieHeader
} = authModule;
const { validateAndBuildOrder } = checkoutModule;
const { parseLimit, decodeCursor, encodeCursor, mongoCursorCondition } = paginationModule;
export const { BrewBuddyRateLimiterDO } = doRateLimiterModule;

const fallbackBuddyRate = createRateLimiter({ maxRequests: 20, windowMs: 60_000 });
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}

function isHttpsRequest(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch {
    return false;
  }
}

async function withMongo(env, callback) {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is not configured.');
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    const client = new MongoClient(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
      maxPoolSize: 2,
      appName: 'DailyBrewWorker'
    });
    try {
      await client.connect();
      const db = client.db(env.DB_NAME || 'daily_brew');
      return await callback(db);
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise(r => setTimeout(r, 350));
    } finally {
      await client.close().catch(() => {});
    }
  }
  throw lastErr;
}

function combineAnd(baseFilter, extraFilter) {
  const parts = [baseFilter, extraFilter].filter(f => f && Object.keys(f).length > 0);
  if (parts.length === 0) return {};
  if (parts.length === 1) return parts[0];
  return { $and: parts };
}

async function health(env) {
  const groqKey = String(env.GROQ_API_KEY || '').trim();
  const ai = groqKey ? 'Groq AI' : 'Local KB fallback';
  const ai_model = groqKey ? 'openai/gpt-oss-20b' : 'local-fallback';
  if (!env.MONGODB_URI) return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB not configured', ai, ai_model });
  try {
    await withMongo(env, db => db.command({ ping: 1 }));
    return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB', ai, ai_model });
  } catch {
    return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB unavailable', ai, ai_model });
  }
}

async function handleAuthMe(request, env) {
  const session = extractSession(request.headers, env);
  const demoEnabled = env.DISABLE_DEMO_AUTH !== 'true' && env.NODE_ENV !== 'production';
  return json({
    authenticated: Boolean(session),
    user: session ? { username: session.sub, name: session.name, role: session.role, phone: session.phone || '' } : null,
    demo_enabled: demoEnabled
  });
}

async function handleLogin(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send valid JSON credentials.' }, 400);
  }
  const res = authenticateCredentials(body, env);
  if (!res.ok) return json({ error: res.error }, res.status);
  return json(
    { user: res.user, token: res.token },
    200,
    { 'set-cookie': sessionCookieHeader(res.token, { secure: isHttpsRequest(request) }) }
  );
}

async function handleLogout(request) {
  return json(
    { ok: true },
    200,
    { 'set-cookie': clearSessionCookieHeader({ secure: isHttpsRequest(request) }) }
  );
}

async function listOrders(request, url, env) {
  const session = extractSession(request.headers, env);
  if (!session) return json({ error: 'Authentication required. Please sign in.' }, 401);

  const canReadAll = hasPermission(session, 'orders:read');
  const canReadOwn = hasPermission(session, 'orders:read_own');
  if (!canReadAll && !canReadOwn) {
    return json({ error: 'Forbidden: insufficient permissions.' }, 403);
  }

  const limitRes = parseLimit(url.searchParams.get('limit'), 25, 100);
  if (!limitRes.ok) return json({ error: limitRes.error }, limitRes.status);
  const cursorRes = decodeCursor(url.searchParams.get('cursor'));
  if (!cursorRes.ok) return json({ error: cursorRes.error }, cursorRes.status);

  try {
    const query = url.searchParams.get('q') || '';
    const phoneScope = !canReadAll ? normalizePhone(session.phone) : null;

    const payload = await withMongo(env, async db => {
      const orders = db.collection('orders');
      const lookup = classifyLookup(query);
      let baseFilter = phoneScope ? { customer_phone: phoneScope } : {};

      if (lookup.value) {
        if (lookup.field === 'text') {
          const escaped = lookup.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          baseFilter = combineAnd(baseFilter, {
            $or: [
              { order_id: { $regex: escaped, $options: 'i' } },
              { customer_phone: { $regex: escaped, $options: 'i' } },
              { customer_name: { $regex: escaped, $options: 'i' } },
              { awb: { $regex: escaped, $options: 'i' } },
              { pincode: { $regex: escaped, $options: 'i' } },
              { items: { $regex: escaped, $options: 'i' } }
            ]
          });
        } else if (!phoneScope) {
          const match = await orders.findOne({ [lookup.field]: lookup.value });
          if (!match) return { orders: [], page: { limit: limitRes.limit, has_more: false, next_cursor: null, total: 0 } };
          baseFilter = { customer_phone: normalizePhone(match.customer_phone) };
        } else {
          baseFilter = combineAnd(baseFilter, { [lookup.field]: lookup.value });
        }
      }

      const cursorCond = mongoCursorCondition(cursorRes.cursor, 'order_id');
      const [rows, total, openTickets] = await Promise.all([
        orders.find(combineAnd(baseFilter, cursorCond)).sort({ created_at: -1, order_id: -1 }).limit(limitRes.limit + 1).toArray(),
        orders.countDocuments(baseFilter),
        db.collection('tickets').find({ status: 'open' }).toArray()
      ]);

      const has_more = rows.length > limitRes.limit;
      const pageRows = rows.slice(0, limitRes.limit);
      const last = pageRows[pageRows.length - 1];
      const next_cursor = has_more && last ? encodeCursor({ created_at: last.created_at, id: last.order_id }) : null;
      const today = env.TODAY || new Date().toISOString().slice(0, 10);

      return {
        orders: pageRows.map(order => ({ ...order, flags: flags(order, { tickets: openTickets, today }) })),
        page: { limit: limitRes.limit, has_more, next_cursor, total }
      };
    });

    return json(payload);
  } catch {
    return json({ error: 'Order search is temporarily unavailable.' }, 503);
  }
}

async function handleCreateOrder(request, env) {
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send valid JSON checkout details.' }, 400);
  }

  try {
    const phone = normalizePhone(body?.customer_phone || '');
    const result = await withMongo(env, async db => {
      const orders = db.collection('orders');
      const existingOrders = phone ? await orders.find({ customer_phone: phone }).toArray() : [];
      const built = validateAndBuildOrder({
        body,
        existingOrders,
        now: new Date()
      });
      if (!built.ok) return built;
      await orders.insertOne(built.order);
      return built;
    });

    if (!result.ok) return json({ error: result.error }, result.status);
    const customer_token = signToken(
      { sub: result.order.customer_phone, name: result.order.customer_name, role: 'customer', phone: result.order.customer_phone },
      env
    );
    return json({ order: result.order, customer_token }, 201);
  } catch {
    return json({ error: 'Checkout is temporarily unavailable.' }, 503);
  }
}

async function listTickets(request, url, env) {
  const auth = requirePermission(request.headers, 'tickets:read', env);
  if (!auth.ok) return json({ error: auth.error }, auth.status);

  const limitRes = parseLimit(url.searchParams.get('limit'), 25, 100);
  if (!limitRes.ok) return json({ error: limitRes.error }, limitRes.status);
  const cursorRes = decodeCursor(url.searchParams.get('cursor'));
  if (!cursorRes.ok) return json({ error: cursorRes.error }, cursorRes.status);

  try {
    const result = await withMongo(env, async db => {
      const ticketsCol = db.collection('tickets');
      const open = await ticketsCol.find({ status: 'open' }).sort({ created_at: -1, ticket_id: -1 }).toArray();
      const counts = new Map();
      for (const ticket of open) {
        const phone = normalizePhone(ticket.customer_phone);
        counts.set(phone, (counts.get(phone) || 0) + 1);
      }

      const cursorCond = mongoCursorCondition(cursorRes.cursor, 'ticket_id');
      const rows = await ticketsCol
        .find(combineAnd({ status: 'open' }, cursorCond))
        .sort({ created_at: -1, ticket_id: -1 })
        .limit(limitRes.limit + 1)
        .toArray();

      const has_more = rows.length > limitRes.limit;
      const pageTickets = rows.slice(0, limitRes.limit);
      const last = pageTickets[pageTickets.length - 1];
      const next_cursor = has_more && last ? encodeCursor({ created_at: last.created_at, id: last.ticket_id }) : null;
      const today = env.TODAY || new Date().toISOString().slice(0, 10);

      const uniquePhones = [...new Set(pageTickets.map(t => normalizePhone(t.customer_phone)).filter(Boolean))];
      const matchedOrders = uniquePhones.length
        ? await db.collection('orders').find({ customer_phone: { $in: uniquePhones } }).sort({ created_at: -1, order_id: -1 }).toArray()
        : [];
      const latestByPhone = new Map();
      for (const ord of matchedOrders) {
        const ph = normalizePhone(ord.customer_phone);
        if (!latestByPhone.has(ph)) latestByPhone.set(ph, ord);
      }

      const cases = pageTickets.map(ticket => {
        const phone = normalizePhone(ticket.customer_phone);
        const order = latestByPhone.get(phone) || null;
        const customerTickets = open.filter(row => normalizePhone(row.customer_phone) === phone);
        return {
          ticket,
          latest_order: order,
          suggested_reply: suggest(order, ticket),
          flags: order
            ? flags(order, { tickets: customerTickets, today })
            : ['No order found', ...(counts.get(phone) > 1 ? ['Multiple open tickets'] : [])],
          open_ticket_count: counts.get(phone) || 0
        };
      });

      return {
        tickets: open,
        cases,
        open_count: open.length,
        page: { limit: limitRes.limit, has_more, next_cursor, total: open.length }
      };
    });
    return json(result);
  } catch {
    return json({ error: 'Support queue is temporarily unavailable.' }, 503);
  }
}

async function updateTicketStatus(request, ticketId, env) {
  const auth = requirePermission(request.headers, 'tickets:write', env);
  if (!auth.ok) return json({ error: auth.error }, auth.status);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send valid JSON status update.' }, 400);
  }
  const status = String(body?.status || '').trim().toLowerCase();
  if (!['open', 'resolved'].includes(status)) {
    return json({ error: 'Status must be "open" or "resolved".' }, 400);
  }

  try {
    const updated = await withMongo(env, async db => {
      const id = String(ticketId || '').trim().toUpperCase();
      return db.collection('tickets').findOneAndUpdate(
        { ticket_id: id },
        { $set: { status } },
        { returnDocument: 'after' }
      );
    });
    if (!updated) return json({ error: 'Ticket not found.' }, 404);
    return json({ ticket: updated });
  } catch {
    return json({ error: 'Support queue is temporarily unavailable.' }, 503);
  }
}

async function checkGlobalBuddyRateLimit(clientIp, env) {
  if (env.BREW_BUDDY_LIMITER && typeof env.BREW_BUDDY_LIMITER.idFromName === 'function') {
    const id = env.BREW_BUDDY_LIMITER.idFromName(`ip:${clientIp}`);
    const stub = env.BREW_BUDDY_LIMITER.get(id);
    const res = await stub.fetch(new Request('https://rate-limiter/check', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: clientIp, maxRequests: 20, windowMs: 60_000 })
    }));
    return await res.json();
  }
  if (env.BREW_BUDDY_RATE_LIMIT && typeof env.BREW_BUDDY_RATE_LIMIT.limit === 'function') {
    const outcome = await env.BREW_BUDDY_RATE_LIMIT.limit({ key: `ip:${clientIp}` });
    return {
      allowed: Boolean(outcome.success),
      remaining: outcome.success ? 1 : 0,
      retryAfterSeconds: outcome.success ? 0 : 60,
      scope: 'cloudflare-ratelimit-binding'
    };
  }
  return { ...fallbackBuddyRate(clientIp), scope: 'isolate-fallback' };
}

async function persistWorkerAiLog(entry, env) {
  pushMemoryLog(entry);
  if (env.BREW_BUDDY_LIMITER && typeof env.BREW_BUDDY_LIMITER.idFromName === 'function') {
    try {
      const id = env.BREW_BUDDY_LIMITER.idFromName('global:ai-logs');
      const stub = env.BREW_BUDDY_LIMITER.get(id);
      await stub.fetch(new Request('https://ai-logs/log', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(entry)
      }));
    } catch {}
  }
  if (env.MONGODB_URI) {
    try {
      await withMongo(env, db => db.collection('ai_logs').insertOne({ ...entry }));
    } catch {}
  }
}

async function handleGetAiLogs(url, env) {
  const route = url.searchParams.get('route') || '';
  const limit = Number(url.searchParams.get('limit')) || 50;
  if (env.BREW_BUDDY_LIMITER && typeof env.BREW_BUDDY_LIMITER.idFromName === 'function') {
    try {
      const id = env.BREW_BUDDY_LIMITER.idFromName('global:ai-logs');
      const stub = env.BREW_BUDDY_LIMITER.get(id);
      const q = new URLSearchParams();
      if (route) q.set('route', route);
      q.set('limit', String(limit));
      const res = await stub.fetch(new Request(`https://ai-logs/logs?${q.toString()}`, { method: 'GET' }));
      const data = await res.json();
      const logs = Array.isArray(data.logs) ? data.logs : [];
      if (logs.length || !env.MONGODB_URI) {
        return json({ logs, summary: summarizeAiLogs(logs), store: 'Cloudflare Durable Object', runtime: 'cloudflare-worker' });
      }
    } catch {}
  }
  if (env.MONGODB_URI) {
    try {
      const filter = {};
      if (route === 'llm') filter.$or = [{ input_tokens: { $gt: 0 } }, { output_tokens: { $gt: 0 } }];
      else if (route === 'skip') {
        filter.input_tokens = 0;
        filter.status = 200;
      } else if (route === 'error') filter.status = { $gte: 400 };
      else if (route) filter.route = route;
      const logs = await withMongo(env, db =>
        db.collection('ai_logs').find(filter, { projection: { _id: 0 } }).sort({ timestamp: -1 }).limit(Math.max(1, Math.min(limit, 100))).toArray()
      );
      return json({ logs, summary: summarizeAiLogs(logs), store: 'MongoDB (ai_logs)', runtime: 'cloudflare-worker' });
    } catch {}
  }
  const logs = listMemoryLogs({ route, limit });
  return json({ logs, summary: summarizeAiLogs(logs), store: 'Worker isolate memory', runtime: 'cloudflare-worker' });
}

async function handleBrewBuddy(request, env) {
  const clientIp = String(request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'worker-client')
    .split(',')[0]
    .trim();
  const limit = await checkGlobalBuddyRateLimit(clientIp, env);
  const rateHeaders = {
    'x-ratelimit-scope': limit.scope || 'durable-object-global',
    'x-ratelimit-remaining': String(limit.remaining ?? 0)
  };
  if (!limit.allowed) {
    const entry = buildAiLogEntry({ question: '[rate-limited]', status: 429, runtime: 'cloudflare-worker', error: `Rate limit exceeded (${limit.retryAfterSeconds}s)` });
    await persistWorkerAiLog(entry, env);
    return new Response(
      JSON.stringify({ error: `Too many Brew Buddy requests. Retry in ${limit.retryAfterSeconds}s.` }),
      { status: 429, headers: { ...JSON_HEADERS, ...rateHeaders, 'retry-after': String(limit.retryAfterSeconds) } }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Send valid JSON with a question.' }, 400, rateHeaders);
  }
  try {
    const groqKey = String(env.GROQ_API_KEY || '').trim();
    const result = await answer(
      body.question || '',
      groqKey ? { call: args => callGroq({ ...args, apiKey: groqKey }) } : {}
    );
    const entry = buildAiLogEntry({ question: body.question || '', result, status: 200, runtime: 'cloudflare-worker', detectLanguage });
    await persistWorkerAiLog(entry, env);
    return json(result, 200, rateHeaders);
  } catch (err) {
    const entry = buildAiLogEntry({ question: body.question || '', status: 502, runtime: 'cloudflare-worker', detectLanguage, error: err?.message || 'Groq upstream error' });
    await persistWorkerAiLog(entry, env);
    return json({ error: 'Brew Buddy could not reach its language model. Check the Cloudflare GROQ_API_KEY secret and retry.' }, 502, rateHeaders);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') return health(env);
    if (request.method === 'GET' && url.pathname === '/api/ai-logs') return handleGetAiLogs(url, env);
    if (request.method === 'GET' && url.pathname === '/api/auth/me') return handleAuthMe(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/login') return handleLogin(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/logout') return handleLogout(request);
    if (request.method === 'GET' && url.pathname === '/api/orders') return listOrders(request, url, env);
    if (request.method === 'POST' && (url.pathname === '/api/checkout' || url.pathname === '/api/orders')) return handleCreateOrder(request, env);
    if (request.method === 'GET' && url.pathname === '/api/tickets') return listTickets(request, url, env);
    const ticketMatch = url.pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (request.method === 'PATCH' && ticketMatch) return updateTicketStatus(request, decodeURIComponent(ticketMatch[1]), env);
    if (request.method === 'POST' && url.pathname === '/api/brew-buddy') return handleBrewBuddy(request, env);
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found.', { status: 404 });
  }
};
