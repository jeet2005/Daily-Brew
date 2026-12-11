const test = require('node:test');
const assert = require('node:assert/strict');
const {
  retrieve,
  answer,
  baselinePrompt,
  loadAll,
  detectLanguage,
  languageStyle
} = require('../src/brew-buddy');
const { validateAndBuildOrder } = require('../src/checkout');
const { authenticateCredentials, verifyToken } = require('../src/auth');
const { paginateArray, decodeCursor } = require('../src/pagination');
const { BrewBuddyRateLimiterDO } = require('../src/do-rate-limiter');
const { clearRuntimeOrders } = require('../src/orders');
const { createAppServer } = require('../server');

async function withServer(fn) {
  const server = createAppServer({ maxBuddyRequests: 25 });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    await fn(baseUrl);
  } finally {
    clearRuntimeOrders();
    await new Promise(resolve => server.close(resolve));
  }
}

test('retrieval and language-matching fix English vs Hinglish drift', async () => {
  assert.equal(retrieve('How should I store coffee beans?')[0].id, 'kb-001');
  assert.equal(detectLanguage('Can I return an unopened bottle?'), 'english');
  assert.equal(detectLanguage('cold brew kithne din chalega?'), 'hinglish');
  assert.match(languageStyle('How long does cold brew last after opening?'), /^English ONLY/i);
  assert.match(languageStyle('cold brew kithne din chalega?'), /^Hinglish ONLY/i);
  assert.doesNotMatch(loadAll(), /kitne din chalega/i);

  let seenMessages = null;
  await answer('Can I return an unopened bottle?', {
    call: async ({ messages }) => {
      seenMessages = messages;
      return { answer: 'Yes, within 7 days.', input_tokens: 10, output_tokens: 5 };
    }
  });
  assert.match(seenMessages[0].content, /everyday language/i);
  assert.match(seenMessages[1].content, /Response Language: English ONLY/i);
  assert.match(seenMessages[1].content, /Coffee notes:/i);
  assert.match(baselinePrompt('How much caffeine is in a 200 ml bottle?'), /Response Language: English ONLY/i);
});

test('checkout validates BREW15 server-side, ignores client totals, and blocks reuse', () => {
  const activeNow = new Date('2026-06-15T10:00:00+05:30');
  const expiredNow = new Date('2027-02-01T10:00:00+05:30');

  const ok = validateAndBuildOrder({
    body: {
      customer_name: 'Neha K',
      customer_phone: '+91 9988776655',
      pincode: '560034',
      promo_code: 'brew15',
      total: 1, // ignored tampered total
      items: [{ id: 'classic-cold-brew-6', quantity: 2 }]
    },
    now: activeNow
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.order.subtotal, 1080);
  assert.equal(ok.order.discount_total, 162);
  assert.equal(ok.order.total, 918);
  assert.equal(ok.order.promo_code, 'BREW15');

  const expired = validateAndBuildOrder({
    body: {
      customer_name: 'Neha K',
      customer_phone: '9988776655',
      pincode: '560034',
      promo_code: 'BREW15',
      items: [{ id: 'classic-cold-brew-6', quantity: 1 }]
    },
    now: expiredNow
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.status, 400);

  const reused = validateAndBuildOrder({
    body: {
      customer_name: 'Neha K',
      customer_phone: '9988776655',
      pincode: '560034',
      promo_code: 'BREW15',
      items: [{ id: 'classic-cold-brew-6', quantity: 1 }]
    },
    existingOrders: [ok.order],
    now: activeNow
  });
  assert.equal(reused.ok, false);
  assert.equal(reused.status, 409);
});

test('auth tokens, RBAC, checkout, and cursor pagination work over HTTP', async () => {
  await withServer(async baseUrl => {
    // 1. Unauthenticated access to PII endpoints is rejected (401)
    const unauthOrders = await fetch(`${baseUrl}/api/orders`);
    const unauthTickets = await fetch(`${baseUrl}/api/tickets`);
    assert.equal(unauthOrders.status, 401);
    assert.equal(unauthTickets.status, 401);

    // 2. Customer role can access only own orders, and gets 403 on tickets
    const custLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'customer', password: 'brew-sip-demo' })
    });
    assert.equal(custLogin.status, 200);
    const { token: custToken } = await custLogin.json();

    const custTickets = await fetch(`${baseUrl}/api/tickets`, {
      headers: { authorization: `Bearer ${custToken}` }
    });
    assert.equal(custTickets.status, 403);

    const custOrdersRes = await fetch(`${baseUrl}/api/orders?limit=10`, {
      headers: { authorization: `Bearer ${custToken}` }
    });
    assert.equal(custOrdersRes.status, 200);
    const custOrders = await custOrdersRes.json();
    assert.ok(custOrders.orders.length >= 1);
    assert.ok(custOrders.orders.every(o => o.customer_phone === '9876500011'));

    // 3. Support role gets paginated orders & tickets
    const supLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'support', password: 'brew-desk-demo' })
    });
    assert.equal(supLogin.status, 200);
    const { token: supToken } = await supLogin.json();

    const p1Res = await fetch(`${baseUrl}/api/orders?limit=5`, {
      headers: { authorization: `Bearer ${supToken}` }
    });
    assert.equal(p1Res.status, 200);
    const p1 = await p1Res.json();
    assert.equal(p1.orders.length, 5);
    assert.equal(p1.page.has_more, true);
    assert.ok(p1.page.next_cursor);

    const p2Res = await fetch(`${baseUrl}/api/orders?limit=5&cursor=${encodeURIComponent(p1.page.next_cursor)}`, {
      headers: { authorization: `Bearer ${supToken}` }
    });
    assert.equal(p2Res.status, 200);
    const p2 = await p2Res.json();
    assert.equal(p2.orders.length, 5);
    const p1Ids = new Set(p1.orders.map(o => o.order_id));
    assert.ok(p2.orders.every(o => !p1Ids.has(o.order_id)));

    const badCursor = await fetch(`${baseUrl}/api/orders?cursor=not-valid-base64`, {
      headers: { authorization: `Bearer ${supToken}` }
    });
    assert.equal(badCursor.status, 400);

    // 4. Server-side checkout creates order and enforces BREW15 + blocks reuse
    const checkoutRes = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Vikram S',
        customer_phone: '9876543210',
        pincode: '400001',
        promo_code: 'BREW15',
        items: [{ id: 'classic-cold-brew-6', quantity: 1 }]
      })
    });
    assert.equal(checkoutRes.status, 201);
    const created = await checkoutRes.json();
    assert.equal(created.order.total, 459);
    assert.equal(created.order.discount_total, 81);

    const reuseRes = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        customer_name: 'Vikram S',
        customer_phone: '9876543210',
        pincode: '400001',
        promo_code: 'BREW15',
        items: [{ id: 'hazelnut-cold-brew-6', quantity: 1 }]
      })
    });
    assert.equal(reuseRes.status, 409);
  });
});

test('BrewBuddyRateLimiterDO enforces global limits across Worker PoPs/isolates', async () => {
  const { default: worker } = await import('../src/worker.js');

  // Simulate Cloudflare global Durable Object namespace shared across independent Worker requests
  const backingStores = new Map();
  const namespace = {
    idFromName(name) { return name; },
    get(id) {
      if (!backingStores.has(id)) {
        const mem = new Map();
        const ctx = {
          storage: {
            get: async k => mem.get(k),
            put: async (k, v) => mem.set(k, v)
          },
          blockConcurrencyWhile: async fn => fn()
        };
        backingStores.set(id, new BrewBuddyRateLimiterDO(ctx, {}));
      }
      const instance = backingStores.get(id);
      return { fetch: (req, init) => instance.fetch(req instanceof Request ? req : new Request(req, init)) };
    }
  };

  const env = { BREW_BUDDY_LIMITER: namespace };
  for (let i = 1; i <= 20; i++) {
    const req = new Request('https://dailybrew.example/api/brew-buddy', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
      body: JSON.stringify({ question: 'Where is my order?' })
    });
    const res = await worker.fetch(req, env);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-ratelimit-scope'), 'durable-object-global');
  }

  // 21st request for the same IP across any PoP must hit 429
  const blockedReq = new Request('https://dailybrew.example/api/brew-buddy', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.9' },
    body: JSON.stringify({ question: 'Where is my order?' })
  });
  const blockedRes = await worker.fetch(blockedReq, env);
  assert.equal(blockedRes.status, 429);
  assert.equal(blockedRes.headers.get('x-ratelimit-scope'), 'durable-object-global');
  assert.ok(Number(blockedRes.headers.get('retry-after')) >= 1);
});

test('auth secret tampering and pagination utilities behave safely', () => {
  const auth = authenticateCredentials({ username: 'admin', password: 'brew-admin-demo' });
  assert.equal(auth.ok, true);
  const tampered = `${auth.token.slice(0, -4)}AAAA`;
  assert.equal(verifyToken(tampered), null);
  assert.equal(decodeCursor('bad!').ok, false);

  const sample = [
    { id: 'A1', created_at: '2026-12-01T10:00:00Z' },
    { id: 'A2', created_at: '2026-12-01T10:00:00Z' },
    { id: 'A3', created_at: '2026-12-02T10:00:00Z' }
  ];
  const p1 = paginateArray(sample, { idField: 'id', limit: 2 });
  assert.deepEqual(p1.items.map(x => x.id), ['A3', 'A2']);
  const dec = decodeCursor(p1.page.next_cursor);
  const p2 = paginateArray(sample, { idField: 'id', limit: 2, cursor: dec.cursor });
  assert.deepEqual(p2.items.map(x => x.id), ['A1']);
  assert.equal(p2.page.has_more, false);
});

test('Brew Buddy handles greetings warmly, /support route resolves, and /api/health reports engine state', async () => {
  const { answer } = require('../src/brew-buddy');
  let called = 0;
  const hi = await answer('Hi!', { call: async () => { called++; throw Error('should not be called'); } });
  assert.equal(called, 0);
  assert.equal(hi.route, 'greeting-skip-llm');
  assert.match(hi.answer, /Welcome to Daily Brew/i);

  await withServer(async baseUrl => {
    const [healthRes, supRes, homeRes] = await Promise.all([
      fetch(`${baseUrl}/api/health`),
      fetch(`${baseUrl}/support`),
      fetch(`${baseUrl}/`)
    ]);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.ok('storage' in health && 'ai' in health && 'ai_model' in health);
    assert.equal(supRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.doesNotMatch(homeHtml, /\/support\.html/);

    // Check /ai-logs HTML and live Brew Buddy telemetry capture with phone redaction
    const buddyRes = await fetch(`${baseUrl}/api/brew-buddy`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question: 'Where is my order for phone 9876500011?' })
    });
    assert.equal(buddyRes.status, 200);
    const [logsHtmlRes, logsApiRes] = await Promise.all([
      fetch(`${baseUrl}/ai-logs`),
      fetch(`${baseUrl}/api/ai-logs?limit=10`)
    ]);
    assert.equal(logsHtmlRes.status, 200);
    const logsHtml = await logsHtmlRes.text();
    assert.match(logsHtml, /Live AI Logs — Daily Brew/);
    assert.equal(logsApiRes.status, 200);
    const logsPayload = await logsApiRes.json();
    assert.ok(logsPayload.logs.length >= 1);
    assert.equal(logsPayload.logs[0].route, 'order-skip-llm');
    assert.match(logsPayload.logs[0].question, /\[REDACTED_PHONE\]/);
    assert.doesNotMatch(logsPayload.logs[0].question, /9876500011/);
  });

  // Also verify Worker + DO ai-logs retrieval after Worker requests
  const { default: worker } = await import('../src/worker.js');
  const { BrewBuddyRateLimiterDO } = require('../src/do-rate-limiter');
  const mem = new Map();
  const stubDo = new BrewBuddyRateLimiterDO({
    storage: { get: async k => mem.get(k), put: async (k, v) => mem.set(k, v) },
    blockConcurrencyWhile: async fn => fn()
  }, {});
  const env = {
    BREW_BUDDY_LIMITER: {
      idFromName: name => name,
      get: () => ({ fetch: (req, init) => stubDo.fetch(req instanceof Request ? req : new Request(req, init)) })
    }
  };
  await worker.fetch(new Request('https://dailybrew.example/api/brew-buddy', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '203.0.113.55' },
    body: JSON.stringify({ question: 'Hello!' })
  }), env);
  const workerLogsRes = await worker.fetch(new Request('https://dailybrew.example/api/ai-logs'), env);
  assert.equal(workerLogsRes.status, 200);
  const workerLogs = await workerLogsRes.json();
  assert.equal(workerLogs.logs.length, 1);
  assert.equal(workerLogs.logs[0].route, 'greeting-skip-llm');
  assert.equal(workerLogs.store, 'Cloudflare Durable Object');
});
