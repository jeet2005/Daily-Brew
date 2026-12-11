require('./src/local-env');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { answer, detectLanguage } = require('./src/brew-buddy');
const { buildAiLogEntry, pushMemoryLog, listMemoryLogs, summarizeAiLogs } = require('./src/ai-logs');
const { createRateLimiter } = require('./src/rate-limit');
const {
  searchOrders,
  getOrders,
  addRuntimeOrder,
  getTickets,
  setRuntimeTicketStatus,
  flags,
  suggest,
  normalizePhone
} = require('./src/orders');
const {
  connectMongo,
  ensureMongo,
  getMongoState,
  searchMongoOrders,
  getMongoTickets,
  getMongoQueue,
  createMongoOrder,
  updateMongoTicketStatus,
  recordMongoAiLog,
  listMongoAiLogs,
  closeMongo
} = require('./src/mongo');
const {
  authenticateCredentials,
  extractSession,
  hasPermission,
  requirePermission,
  signToken,
  sessionCookieHeader,
  clearSessionCookieHeader
} = require('./src/auth');
const { validateAndBuildOrder } = require('./src/checkout');
const { parseLimit, decodeCursor, paginateArray } = require('./src/pagination');

const root = path.join(__dirname, 'public');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp'
};

function send(res, status, body, type = 'application/json; charset=utf-8', extraHeaders = {}) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...extraHeaders });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

async function readJsonBody(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 256_000) throw new Error('Payload too large');
  }
  return JSON.parse(raw);
}

function createRequestHandler({ env = process.env, maxBuddyRequests = 20, buddyWindowMs = 60_000 } = {}) {
  const checkBuddyRate = createRateLimiter({ maxRequests: maxBuddyRequests, windowMs: buddyWindowMs });

  return async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const mongo = getMongoState() === 'MongoDB';

    if (req.method === 'GET' && url.pathname === '/api/health') {
      if (env.MONGODB_URI && getMongoState() !== 'MongoDB') await ensureMongo();
      return send(res, 200, {
        ok: true,
        service: 'Daily Brew demo',
        storage: getMongoState(),
        ai: env.GROQ_API_KEY ? 'Groq AI' : 'Local KB fallback',
        ai_model: env.GROQ_API_KEY ? 'openai/gpt-oss-20b' : 'local-fallback'
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
      const session = extractSession(req.headers, env);
      const demoEnabled = env.DISABLE_DEMO_AUTH !== 'true' && env.NODE_ENV !== 'production';
      return send(res, 200, {
        authenticated: Boolean(session),
        user: session ? { username: session.sub, name: session.name, role: session.role, phone: session.phone || '' } : null,
        demo_enabled: demoEnabled
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return send(res, 400, { error: 'Send valid JSON credentials.' });
      }
      const auth = authenticateCredentials(body, env);
      if (!auth.ok) return send(res, auth.status, { error: auth.error });
      return send(res, 200, { user: auth.user, token: auth.token }, 'application/json; charset=utf-8', {
        'set-cookie': sessionCookieHeader(auth.token, { secure: url.protocol === 'https:' })
      });
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
      return send(res, 200, { ok: true }, 'application/json; charset=utf-8', {
        'set-cookie': clearSessionCookieHeader({ secure: url.protocol === 'https:' })
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/orders') {
      const session = extractSession(req.headers, env);
      if (!session) return send(res, 401, { error: 'Authentication required. Please sign in.' });

      const canReadAll = hasPermission(session, 'orders:read');
      const canReadOwn = hasPermission(session, 'orders:read_own');
      if (!canReadAll && !canReadOwn) return send(res, 403, { error: 'Forbidden: insufficient permissions.' });

      const limitRes = parseLimit(url.searchParams.get('limit'), 25, 100);
      if (!limitRes.ok) return send(res, limitRes.status, { error: limitRes.error });
      const cursorRes = decodeCursor(url.searchParams.get('cursor'));
      if (!cursorRes.ok) return send(res, cursorRes.status, { error: cursorRes.error });

      try {
        const query = url.searchParams.get('q') || '';
        const phoneScope = !canReadAll ? normalizePhone(session.phone) : null;
        if (mongo) {
          const [paged, tickets] = await Promise.all([
            searchMongoOrders(query, { limit: limitRes.limit, cursor: cursorRes.cursor, phoneScope }),
            getMongoTickets()
          ]);
          return send(res, 200, {
            orders: paged.items.map(order => ({ ...order, flags: flags(order, { tickets }) })),
            page: paged.page
          });
        }

        let found = query ? searchOrders(query) : getOrders();
        if (phoneScope) {
          found = found.filter(o => normalizePhone(o.customer_phone) === phoneScope);
        }
        const paged = paginateArray(found, { idField: 'order_id', limit: limitRes.limit, cursor: cursorRes.cursor });
        const tickets = getTickets();
        return send(res, 200, {
          orders: paged.items.map(order => ({ ...order, flags: flags(order, { tickets }) })),
          page: paged.page
        });
      } catch {
        return send(res, 503, { error: 'Order search is temporarily unavailable.' });
      }
    }

    if (req.method === 'POST' && (url.pathname === '/api/checkout' || url.pathname === '/api/orders')) {
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return send(res, 400, { error: 'Send valid JSON checkout details.' });
      }
      try {
        const products = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/products.json'), 'utf8')).products || [];
        const offers = JSON.parse(fs.readFileSync(path.join(__dirname, 'data/offers.json'), 'utf8')).offers || [];
        const existingOrders = mongo ? (await searchMongoOrders(normalizePhone(body?.customer_phone || ''), { limit: 100 })).items : getOrders();

        const built = validateAndBuildOrder({
          body,
          products,
          offers,
          existingOrders,
          now: new Date()
        });
        if (!built.ok) return send(res, built.status, { error: built.error });

        if (mongo) await createMongoOrder(built.order);
        else addRuntimeOrder(built.order);

        const customer_token = signToken(
          { sub: built.order.customer_phone, name: built.order.customer_name, role: 'customer', phone: built.order.customer_phone },
          env
        );
        return send(res, 201, { order: built.order, customer_token });
      } catch {
        return send(res, 503, { error: 'Checkout is temporarily unavailable.' });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/tickets') {
      const auth = requirePermission(req.headers, 'tickets:read', env);
      if (!auth.ok) return send(res, auth.status, { error: auth.error });

      const limitRes = parseLimit(url.searchParams.get('limit'), 25, 100);
      if (!limitRes.ok) return send(res, limitRes.status, { error: limitRes.error });
      const cursorRes = decodeCursor(url.searchParams.get('cursor'));
      if (!cursorRes.ok) return send(res, cursorRes.status, { error: cursorRes.error });

      try {
        if (mongo) {
          return send(res, 200, await getMongoQueue({ limit: limitRes.limit, cursor: cursorRes.cursor }));
        }
        const orders = getOrders();
        const openTickets = getTickets().filter(t => t.status === 'open');
        const counts = new Map();
        for (const t of openTickets) counts.set(t.customer_phone, (counts.get(t.customer_phone) || 0) + 1);
        const paged = paginateArray(openTickets, { idField: 'ticket_id', limit: limitRes.limit, cursor: cursorRes.cursor });
        const cases = paged.items.map(ticket => {
          const latest = orders
            .filter(o => o.customer_phone === ticket.customer_phone)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] || null;
          return {
            ticket,
            latest_order: latest,
            flags: latest
              ? flags(latest, { tickets: openTickets })
              : ['No order found', ...(counts.get(ticket.customer_phone) > 1 ? ['Multiple open tickets'] : [])],
            suggested_reply: suggest(latest, ticket),
            open_ticket_count: counts.get(ticket.customer_phone) || 0
          };
        });
        return send(res, 200, { tickets: openTickets, cases, open_count: openTickets.length, page: paged.page });
      } catch {
        return send(res, 503, { error: 'Support queue is temporarily unavailable.' });
      }
    }

    const ticketMatch = url.pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (req.method === 'PATCH' && ticketMatch) {
      const auth = requirePermission(req.headers, 'tickets:write', env);
      if (!auth.ok) return send(res, auth.status, { error: auth.error });

      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return send(res, 400, { error: 'Send valid JSON status update.' });
      }
      const status = String(body?.status || '').trim().toLowerCase();
      if (!['open', 'resolved'].includes(status)) {
        return send(res, 400, { error: 'Status must be "open" or "resolved".' });
      }
      const ticketId = decodeURIComponent(ticketMatch[1]);
      const updated = mongo ? await updateMongoTicketStatus(ticketId, status) : setRuntimeTicketStatus(ticketId, status);
      if (!updated) return send(res, 404, { error: 'Ticket not found.' });
      return send(res, 200, { ticket: updated });
    }

    if (req.method === 'GET' && ['/data/products.json', '/data/offers.json', '/data/hero.json', '/data/story.json'].includes(url.pathname)) {
      try {
        return send(res, 200, JSON.parse(fs.readFileSync(path.join(__dirname, url.pathname.slice(1)), 'utf8')));
      } catch {
        return send(res, 500, { error: 'Section configuration is unavailable.' });
      }
    }

    if (req.method === 'GET' && url.pathname === '/api/ai-logs') {
      const route = url.searchParams.get('route') || '';
      const limit = Number(url.searchParams.get('limit')) || 50;
      try {
        const logs = mongo ? await listMongoAiLogs({ route, limit }) : listMemoryLogs({ route, limit });
        return send(res, 200, {
          logs,
          summary: summarizeAiLogs(logs),
          store: mongo ? 'MongoDB (ai_logs)' : 'Node memory ring buffer',
          runtime: 'node-server'
        });
      } catch {
        const logs = listMemoryLogs({ route, limit });
        return send(res, 200, {
          logs,
          summary: summarizeAiLogs(logs),
          store: 'Node memory ring buffer',
          runtime: 'node-server'
        });
      }
    }

    if (req.method === 'POST' && url.pathname === '/api/brew-buddy') {
      const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
      const limit = checkBuddyRate(clientIp);
      const rateHeaders = {
        'x-ratelimit-scope': 'local-memory',
        'x-ratelimit-remaining': String(limit.remaining ?? 0)
      };
      if (!limit.allowed) {
        const entry = buildAiLogEntry({ question: '[rate-limited]', status: 429, runtime: 'node-server', error: `Rate limit exceeded (${limit.retryAfterSeconds}s)` });
        pushMemoryLog(entry);
        if (mongo) recordMongoAiLog(entry).catch(() => {});
        return send(
          res,
          429,
          { error: `Too many Brew Buddy requests. Retry in ${limit.retryAfterSeconds}s.` },
          'application/json; charset=utf-8',
          { ...rateHeaders, 'retry-after': String(limit.retryAfterSeconds) }
        );
      }
      let body;
      try {
        body = await readJsonBody(req);
      } catch {
        return send(res, 400, { error: 'Send valid JSON with a question.' }, 'application/json; charset=utf-8', rateHeaders);
      }
      try {
        const result = await answer(body.question || '');
        const entry = buildAiLogEntry({ question: body.question || '', result, status: 200, runtime: 'node-server', detectLanguage });
        pushMemoryLog(entry);
        if (mongo) await recordMongoAiLog(entry).catch(() => {});
        return send(res, 200, result, 'application/json; charset=utf-8', rateHeaders);
      } catch (error) {
        console.error(`Brew Buddy provider error: ${error.message}`);
        const entry = buildAiLogEntry({ question: body.question || '', status: 502, runtime: 'node-server', detectLanguage, error: error.message });
        pushMemoryLog(entry);
        if (mongo) await recordMongoAiLog(entry).catch(() => {});
        return send(
          res,
          502,
          { error: 'Brew Buddy could not reach its language model. Check the local Groq configuration and retry.' },
          'application/json; charset=utf-8',
          rateHeaders
        );
      }
    }

    if (req.method !== 'GET') return send(res, 405, { error: 'Method not allowed.' });
    let requested = decodeURIComponent(
      url.pathname === '/'
        ? '/index.html'
        : url.pathname === '/support'
          ? '/support.html'
          : url.pathname === '/ai-logs'
            ? '/ai-logs.html'
            : url.pathname
    );
    const file = path.resolve(root, '.' + requested);
    if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
      return send(res, 403, { error: 'Forbidden' });
    }
    fs.readFile(file, (err, data) =>
      err ? send(res, 404, { error: 'Not found' }) : send(res, 200, data, types[path.extname(file)] || 'application/octet-stream')
    );
  };
}

function createAppServer(options = {}) {
  return http.createServer(createRequestHandler(options));
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const server = createAppServer();
  server.listen(port, '127.0.0.1', async () => {
    await connectMongo();
    console.log(`Daily Brew is ready at http://localhost:${port} (${getMongoState()})`);
  });
  process.on('SIGINT', async () => {
    await closeMongo();
    server.close(() => process.exit(0));
  });
}

module.exports = { createRequestHandler, createAppServer };
