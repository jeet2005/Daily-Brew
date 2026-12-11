/**
 * Deterministic keyset cursor pagination sorted by (created_at DESC, id DESC).
 */
function parseLimit(rawLimit, defaultLimit = 25, maxLimit = 100) {
  if (rawLimit === undefined || rawLimit === null || rawLimit === '') return { ok: true, limit: defaultLimit };
  const n = Number(rawLimit);
  if (!Number.isInteger(n) || n < 1) {
    return { ok: false, status: 400, error: 'Invalid limit parameter; expected a positive integer.' };
  }
  return { ok: true, limit: Math.min(n, maxLimit) };
}

function encodeCursor({ created_at, id }) {
  if (!created_at || !id) return null;
  return Buffer.from(JSON.stringify({ created_at: String(created_at), id: String(id) }), 'utf8').toString('base64url');
}

function decodeCursor(raw) {
  if (raw === undefined || raw === null || raw === '') return { ok: true, cursor: null };
  try {
    const parsed = JSON.parse(Buffer.from(String(raw), 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.created_at !== 'string' || typeof parsed.id !== 'string' || !parsed.created_at || !parsed.id) {
      return { ok: false, status: 400, error: 'Invalid pagination cursor.' };
    }
    return { ok: true, cursor: { created_at: parsed.created_at, id: parsed.id } };
  } catch {
    return { ok: false, status: 400, error: 'Invalid pagination cursor.' };
  }
}

function compareDesc(a, b, idField) {
  const ca = String(a.created_at || '');
  const cb = String(b.created_at || '');
  if (cb !== ca) return cb.localeCompare(ca);
  return String(b[idField] || '').localeCompare(String(a[idField] || ''));
}

function paginateArray(rows, { idField, limit = 25, cursor = null }) {
  const sorted = [...rows].sort((a, b) => compareDesc(a, b, idField));
  const filtered = cursor
    ? sorted.filter(row => {
        const c = String(row.created_at || '');
        const id = String(row[idField] || '');
        return c < cursor.created_at || (c === cursor.created_at && id < cursor.id);
      })
    : sorted;

  const has_more = filtered.length > limit;
  const items = filtered.slice(0, limit);
  const last = items[items.length - 1];
  const next_cursor = has_more && last ? encodeCursor({ created_at: last.created_at, id: last[idField] }) : null;
  return {
    items,
    page: {
      limit,
      has_more,
      next_cursor,
      total: sorted.length
    }
  };
}

function mongoCursorCondition(cursor, idField) {
  if (!cursor) return null;
  return {
    $or: [
      { created_at: { $lt: cursor.created_at } },
      { created_at: cursor.created_at, [idField]: { $lt: cursor.id } }
    ]
  };
}

module.exports = {
  parseLimit,
  encodeCursor,
  decodeCursor,
  compareDesc,
  paginateArray,
  mongoCursorCondition
};
