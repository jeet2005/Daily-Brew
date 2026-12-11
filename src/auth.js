const crypto = require('node:crypto');
const { normalizePhone } = require('./order-logic');

const COOKIE_NAME = 'db_session';
const TOKEN_TTL_SECONDS = 8 * 60 * 60;

const ROLE_PERMISSIONS = {
  admin: new Set(['orders:read', 'orders:read_own', 'orders:write', 'tickets:read', 'tickets:write', 'audit:read']),
  support: new Set(['orders:read', 'orders:read_own', 'tickets:read', 'tickets:write']),
  customer: new Set(['orders:read_own'])
};

// Lazily initialized inside request handlers (never at module top-level scope, which Cloudflare Workers disallows).
let devEphemeralSecret = null;

function getSecret(env = {}) {
  if (env.AUTH_SECRET) return String(env.AUTH_SECRET);
  if (env.NODE_ENV === 'production' || env.AUTH_REQUIRE_CONFIG === 'true') {
    throw new Error('AUTH_SECRET is required in production.');
  }
  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32).toString('hex');
  }
  return devEphemeralSecret;
}

function constantTimeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getConfiguredUsers(env = {}) {
  if (env.AUTH_USERS_JSON) {
    try {
      const parsed = JSON.parse(env.AUTH_USERS_JSON);
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }

  const demoDisabled = env.DISABLE_DEMO_AUTH === 'true' || env.NODE_ENV === 'production';
  const users = [];

  if (env.SUPPORT_PASSWORD || !demoDisabled) {
    users.push({
      username: 'support',
      password: env.SUPPORT_PASSWORD || 'brew-desk-demo',
      role: 'support',
      name: 'Daily Brew Support Agent'
    });
  }
  if (env.ADMIN_PASSWORD || !demoDisabled) {
    users.push({
      username: 'admin',
      password: env.ADMIN_PASSWORD || 'brew-admin-demo',
      role: 'admin',
      name: 'Daily Brew Ops Admin'
    });
  }
  if (env.CUSTOMER_DEMO_PASSWORD || !demoDisabled) {
    users.push({
      username: 'customer',
      password: env.CUSTOMER_DEMO_PASSWORD || 'brew-sip-demo',
      role: 'customer',
      name: 'Asha R',
      phone: '9876500011'
    });
  }
  return users;
}

function encodeBase64Url(input) {
  return Buffer.from(input).toString('base64url');
}

function decodeBase64Url(str) {
  return Buffer.from(str, 'base64url').toString('utf8');
}

function signToken(payload, env = {}, nowMs = Date.now()) {
  const secret = getSecret(env);
  const fullPayload = {
    sub: payload.sub,
    name: payload.name || payload.sub,
    role: payload.role,
    phone: payload.phone ? normalizePhone(payload.phone) : '',
    iat: Math.floor(nowMs / 1000),
    exp: Math.floor(nowMs / 1000) + Number(payload.ttlSeconds || TOKEN_TTL_SECONDS)
  };
  const body = encodeBase64Url(JSON.stringify(fullPayload));
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token, env = {}, nowMs = Date.now()) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  let secret;
  try {
    secret = getSecret(env);
  } catch {
    return null;
  }
  const expectedSig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  if (!constantTimeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(decodeBase64Url(body));
    if (!parsed || !parsed.role || !ROLE_PERMISSIONS[parsed.role]) return null;
    if (typeof parsed.exp !== 'number' || Math.floor(nowMs / 1000) >= parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const map = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      map[key] = decodeURIComponent(val);
    } catch {
      map[key] = val;
    }
  }
  return map;
}

function extractSession(headers, env = {}, nowMs = Date.now()) {
  const getHeader = name => {
    if (!headers) return '';
    if (typeof headers.get === 'function') return headers.get(name) || '';
    return headers[name.toLowerCase()] || headers[name] || '';
  };
  const authHeader = String(getHeader('authorization'));
  if (/^Bearer\s+/i.test(authHeader)) {
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    const session = verifyToken(token, env, nowMs);
    if (session) return session;
  }
  const cookies = parseCookies(getHeader('cookie'));
  if (cookies[COOKIE_NAME]) {
    return verifyToken(cookies[COOKIE_NAME], env, nowMs);
  }
  return null;
}

function hasPermission(session, permission) {
  if (!session || !session.role) return false;
  const perms = ROLE_PERMISSIONS[session.role];
  return Boolean(perms && perms.has(permission));
}

function requirePermission(headers, permission, env = {}, nowMs = Date.now()) {
  const session = extractSession(headers, env, nowMs);
  if (!session) {
    return { ok: false, status: 401, error: 'Authentication required. Please sign in.' };
  }
  if (!hasPermission(session, permission)) {
    return { ok: false, status: 403, error: 'Forbidden: insufficient permissions for this resource.' };
  }
  return { ok: true, session };
}

function authenticateCredentials({ username, password }, env = {}, nowMs = Date.now()) {
  const userKey = String(username || '').trim().toLowerCase();
  const pass = String(password || '');
  if (!userKey || !pass) {
    return { ok: false, status: 400, error: 'Username and password are required.' };
  }
  const users = getConfiguredUsers(env);
  const found = users.find(u => String(u.username || '').toLowerCase() === userKey);
  if (!found || !constantTimeEqual(pass, String(found.password || ''))) {
    return { ok: false, status: 401, error: 'Invalid username or password.' };
  }
  const token = signToken(
    { sub: found.username, name: found.name || found.username, role: found.role, phone: found.phone || '' },
    env,
    nowMs
  );
  return {
    ok: true,
    token,
    user: {
      username: found.username,
      name: found.name || found.username,
      role: found.role,
      phone: found.phone ? normalizePhone(found.phone) : ''
    }
  };
}

function sessionCookieHeader(token, { secure = false, maxAgeSeconds = TOKEN_TTL_SECONDS } = {}) {
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function clearSessionCookieHeader({ secure = false } = {}) {
  return sessionCookieHeader('', { secure, maxAgeSeconds: 0 });
}

module.exports = {
  COOKIE_NAME,
  ROLE_PERMISSIONS,
  signToken,
  verifyToken,
  extractSession,
  hasPermission,
  requirePermission,
  authenticateCredentials,
  sessionCookieHeader,
  clearSessionCookieHeader,
  getConfiguredUsers
};
