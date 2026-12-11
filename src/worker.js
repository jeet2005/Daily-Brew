import { MongoClient } from 'mongodb';
import orderLogic from './order-logic.js';
import brewBuddyModule from './brew-buddy.js';
import groq from './groq.js';
import rateLimit from './rate-limit.js';

const { classifyLookup, normalizePhone, flags, suggest } = orderLogic;
const { answer } = brewBuddyModule;
const { callGroq } = groq;
const { createRateLimiter } = rateLimit;
const checkBuddyRate = createRateLimiter({ maxRequests: 20, windowMs: 60_000 });
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

function json(body, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

async function withMongo(env, callback) {
  if (!env.MONGODB_URI) throw new Error('MONGODB_URI is not configured.');
  const client = new MongoClient(env.MONGODB_URI, {
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
    appName: 'DailyBrewWorker'
  });
  try {
    await client.connect();
    const db = client.db(env.DB_NAME || 'daily_brew');
    return await callback(db);
  } finally {
    await client.close().catch(() => {});
  }
}

async function health(env) {
  if (!env.MONGODB_URI) return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB not configured' });
  try {
    await withMongo(env, db => db.command({ ping: 1 }));
    return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB' });
  } catch {
    return json({ ok: true, service: 'Daily Brew demo', storage: 'MongoDB unavailable' });
  }
}

async function listOrders(url, env) {
  try {
    const query = url.searchParams.get('q') || '';
    const found = await withMongo(env, async db => {
      const orders = db.collection('orders');
      const lookup = classifyLookup(query);
      let rows;
      if (!lookup.value) {
        rows = await orders.find({}).sort({ created_at: -1 }).toArray();
      } else if (lookup.field === 'text') {
        const escaped = lookup.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        rows = await orders.find({ $or: [
          { order_id: { $regex: escaped, $options: 'i' } },
          { customer_phone: { $regex: escaped, $options: 'i' } },
          { customer_name: { $regex: escaped, $options: 'i' } },
          { awb: { $regex: escaped, $options: 'i' } },
          { pincode: { $regex: escaped, $options: 'i' } },
          { items: { $regex: escaped, $options: 'i' } }
        ] }).sort({ created_at: -1 }).toArray();
      } else {
        const match = await orders.findOne({ [lookup.field]: lookup.value });
        rows = match ? await orders.find({ customer_phone: normalizePhone(match.customer_phone) }).sort({ created_at: -1 }).toArray() : [];
      }
      const tickets = await db.collection('tickets').find({ status: 'open' }).toArray();
      return rows.map(order => ({ ...order, flags: flags(order, { tickets, today: env.TODAY || new Date().toISOString().slice(0, 10) }) }));
    });
    return json({ orders: found });
  } catch {
    return json({ error: 'Order search is temporarily unavailable.' }, 503);
  }
}

async function listTickets(env) {
  try {
    const result = await withMongo(env, async db => {
      const tickets = await db.collection('tickets').find({}).sort({ created_at: -1 }).toArray();
      const open = tickets.filter(ticket => ticket.status === 'open');
      const counts = new Map();
      for (const ticket of open) {
        const phone = normalizePhone(ticket.customer_phone);
        counts.set(phone, (counts.get(phone) || 0) + 1);
      }
      const cases = await Promise.all(open.map(async ticket => {
        const phone = normalizePhone(ticket.customer_phone);
        const order = await db.collection('orders').find({ customer_phone: phone }).sort({ created_at: -1 }).limit(1).next();
        const customerTickets = open.filter(row => normalizePhone(row.customer_phone) === phone);
        return {
          ticket,
          latest_order: order,
          suggested_reply: suggest(order, ticket),
          flags: order ? flags(order, { tickets: customerTickets, today: env.TODAY || new Date().toISOString().slice(0, 10) }) : ['No order found', ...(counts.get(phone) > 1 ? ['Multiple open tickets'] : [])],
          open_ticket_count: counts.get(phone) || 0
        };
      }));
      return { tickets, cases };
    });
    return json(result);
  } catch {
    return json({ error: 'Support queue is temporarily unavailable.' }, 503);
  }
}

async function handleBrewBuddy(request, env) {
  const clientIp = String(request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'worker-client').split(',')[0].trim();
  const limit = checkBuddyRate(clientIp);
  if (!limit.allowed) {
    return new Response(
      JSON.stringify({ error: `Too many Brew Buddy requests. Retry in ${limit.retryAfterSeconds}s.` }),
      { status: 429, headers: { ...JSON_HEADERS, 'retry-after': String(limit.retryAfterSeconds) } }
    );
  }
  let body;
  try { body = await request.json(); }
  catch { return json({ error: 'Send valid JSON with a question.' }, 400); }
  try {
    const result = await answer(
      body.question || '',
      env.GROQ_API_KEY ? { call: args => callGroq({ ...args, apiKey: env.GROQ_API_KEY }) } : {}
    );
    return json(result);
  } catch {
    return json({ error: 'Brew Buddy could not reach its language model. Check the Cloudflare GROQ_API_KEY secret and retry.' }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/api/health') return health(env);
    if (request.method === 'GET' && url.pathname === '/api/orders') return listOrders(url, env);
    if (request.method === 'GET' && url.pathname === '/api/tickets') return listTickets(env);
    if (request.method === 'POST' && url.pathname === '/api/brew-buddy') return handleBrewBuddy(request, env);
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found.' }, 404);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found.', { status: 404 });
  }
};
