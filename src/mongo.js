require('./local-env'); // Loads local .env without printing its values.
const { MongoClient } = require('mongodb');
const { classifyLookup, getOrders, getTickets, normalizeOrder, normalizeTicket, normalizePhone, suggest, flags } = require('./orders');
const { encodeCursor, mongoCursorCondition } = require('./pagination');

let client = null, db = null, state = 'CSV fallback', lastError = '';

async function connectMongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    lastError = 'MONGODB_URI is not configured';
    state = 'CSV fallback';
    return false;
  }
  if (db) return true;
  if (client) await client.close().catch(() => {});
  client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000, appName: 'DailyBrew' });
  try {
    await client.connect();
    db = client.db(process.env.DB_NAME || 'daily_brew');
    await Promise.all([
      db.collection('orders').createIndex({ order_id: 1 }, { unique: true }),
      db.collection('orders').createIndex({ awb: 1 }, { sparse: true }),
      db.collection('orders').createIndex({ customer_phone: 1, created_at: -1 }),
      db.collection('orders').createIndex({ created_at: -1, order_id: -1 }),
      db.collection('tickets').createIndex({ ticket_id: 1 }, { unique: true }),
      db.collection('tickets').createIndex({ customer_phone: 1, status: 1, created_at: -1 }),
      db.collection('tickets').createIndex({ status: 1, created_at: -1, ticket_id: -1 }),
      db.collection('ai_logs').createIndex({ timestamp: -1 })
    ]);
    state = 'MongoDB';
    lastError = '';
    console.log('MongoDB Atlas or server connected; indexed collections are ready.');
    return true;
  } catch (error) {
    lastError = error.message;
    state = 'CSV fallback';
    console.warn(`MongoDB unavailable (${error.message}); using CSV in-memory mode.`);
    await client.close().catch(() => {});
    client = null;
    db = null;
    return false;
  }
}

async function ensureMongo() {
  if (db) {
    try {
      await db.command({ ping: 1 });
      return true;
    } catch {
      await closeMongo();
    }
  }
  return connectMongo();
}

function getMongoState() { return state; }
function getMongoError() { return lastError; }
function getDatabase() { if (!db) throw new Error('MongoDB is not connected'); return db; }
function collections() { if (!db) throw new Error('MongoDB is not connected'); return { orders: db.collection('orders'), tickets: db.collection('tickets') }; }

function combineAnd(baseFilter, extraFilter) {
  const parts = [baseFilter, extraFilter].filter(f => f && Object.keys(f).length > 0);
  if (parts.length === 0) return {};
  if (parts.length === 1) return parts[0];
  return { $and: parts };
}

async function searchMongoOrders(query = '', { limit = 25, cursor = null, phoneScope = null } = {}) {
  const { orders } = collections();
  const match = classifyLookup(query);
  let baseFilter = {};

  if (phoneScope) {
    baseFilter.customer_phone = normalizePhone(phoneScope);
  }

  if (match.value) {
    if (match.field === 'text') {
      const escaped = match.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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
      const order = await orders.findOne({ [match.field]: match.value });
      if (!order) return { items: [], page: { limit, has_more: false, next_cursor: null, total: 0 } };
      baseFilter = { customer_phone: order.customer_phone };
    } else {
      baseFilter = combineAnd(baseFilter, { [match.field]: match.value });
    }
  }

  const cursorCond = mongoCursorCondition(cursor, 'order_id');
  const fullFilter = combineAnd(baseFilter, cursorCond);
  const [rows, total] = await Promise.all([
    orders.find(fullFilter).sort({ created_at: -1, order_id: -1 }).limit(limit + 1).toArray(),
    orders.countDocuments(baseFilter)
  ]);

  const has_more = rows.length > limit;
  const items = rows.slice(0, limit);
  const last = items[items.length - 1];
  const next_cursor = has_more && last ? encodeCursor({ created_at: last.created_at, id: last.order_id }) : null;
  return { items, page: { limit, has_more, next_cursor, total } };
}

async function getMongoTickets() {
  const { tickets } = collections();
  return tickets.find().sort({ created_at: -1, ticket_id: -1 }).toArray();
}

async function getMongoQueue({ limit = 25, cursor = null } = {}) {
  const { orders, tickets } = collections();
  const baseFilter = { status: 'open' };
  const cursorCond = mongoCursorCondition(cursor, 'ticket_id');
  const [allOpen, rows] = await Promise.all([
    tickets.find(baseFilter).sort({ created_at: -1, ticket_id: -1 }).toArray(),
    tickets.find(combineAnd(baseFilter, cursorCond)).sort({ created_at: -1, ticket_id: -1 }).limit(limit + 1).toArray()
  ]);
  const counts = new Map();
  for (const t of allOpen) counts.set(t.customer_phone, (counts.get(t.customer_phone) || 0) + 1);

  const has_more = rows.length > limit;
  const pageTickets = rows.slice(0, limit);
  const last = pageTickets[pageTickets.length - 1];
  const next_cursor = has_more && last ? encodeCursor({ created_at: last.created_at, id: last.ticket_id }) : null;

  const uniquePhones = [...new Set(pageTickets.map(t => t.customer_phone).filter(Boolean))];
  const matchedOrders = uniquePhones.length
    ? await orders.find({ customer_phone: { $in: uniquePhones } }).sort({ created_at: -1, order_id: -1 }).toArray()
    : [];
  const latestByPhone = new Map();
  for (const ord of matchedOrders) {
    if (!latestByPhone.has(ord.customer_phone)) latestByPhone.set(ord.customer_phone, ord);
  }

  const cases = pageTickets.map(ticket => {
    const order = latestByPhone.get(ticket.customer_phone) || null;
    return {
      ticket,
      latest_order: order,
      suggested_reply: suggest(order, ticket),
      flags: order
        ? flags(order, { tickets: allOpen })
        : ['No order found', ...(counts.get(ticket.customer_phone) > 1 ? ['Multiple open tickets'] : [])],
      open_ticket_count: counts.get(ticket.customer_phone) || 0
    };
  });
  return {
    tickets: allOpen,
    cases,
    open_count: allOpen.length,
    page: { limit, has_more, next_cursor, total: allOpen.length }
  };
}

async function createMongoOrder(order) {
  const { orders } = collections();
  await orders.insertOne(order);
  return order;
}

async function updateMongoTicketStatus(ticketId, status) {
  const { tickets } = collections();
  const id = String(ticketId || '').trim().toUpperCase();
  const res = await tickets.findOneAndUpdate(
    { ticket_id: id },
    { $set: { status: String(status || '').trim().toLowerCase() } },
    { returnDocument: 'after' }
  );
  return res || null;
}

async function seedMongo() {
  const { orders, tickets } = collections();
  const seedOrders = getOrders().map(normalizeOrder);
  const seedTickets = getTickets().map(normalizeTicket);
  const upsert = async (collection, rows, key) => {
    let inserted = 0;
    for (const row of rows) {
      const result = await collection.updateOne({ [key]: row[key] }, { $setOnInsert: row }, { upsert: true });
      inserted += result.upsertedCount;
    }
    return inserted;
  };
  const [ordersAdded, ticketsAdded] = await Promise.all([
    upsert(orders, seedOrders, 'order_id'),
    upsert(tickets, seedTickets, 'ticket_id')
  ]);
  return { orders: seedOrders.length, tickets: seedTickets.length, inserted_orders: ordersAdded, inserted_tickets: ticketsAdded };
}

async function recordMongoAiLog(entry) {
  if (!db) return null;
  await db.collection('ai_logs').insertOne({ ...entry });
  return entry;
}

async function listMongoAiLogs({ route = '', limit = 50 } = {}) {
  if (!db) return [];
  const cleanLimit = Math.max(1, Math.min(Number(limit) || 50, 100));
  const filter = {};
  if (route === 'llm') filter.$or = [{ input_tokens: { $gt: 0 } }, { output_tokens: { $gt: 0 } }];
  else if (route === 'skip') {
    filter.input_tokens = 0;
    filter.status = 200;
  } else if (route === 'error') filter.status = { $gte: 400 };
  else if (route) filter.route = route;
  return db.collection('ai_logs').find(filter, { projection: { _id: 0 } }).sort({ timestamp: -1 }).limit(cleanLimit).toArray();
}

async function closeMongo() {
  if (client) await client.close().catch(() => {});
  client = null;
  db = null;
  state = 'CSV fallback';
}

module.exports = {
  connectMongo,
  ensureMongo,
  getMongoState,
  getMongoError,
  getDatabase,
  searchMongoOrders,
  getMongoTickets,
  getMongoQueue,
  createMongoOrder,
  updateMongoTicketStatus,
  recordMongoAiLog,
  listMongoAiLogs,
  seedMongo,
  closeMongo,
  collections
};
