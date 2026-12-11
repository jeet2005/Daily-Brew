require('../src/local-env');
const { connectMongo, getDatabase, closeMongo } = require('../src/mongo');

function generated(i) {
  // 50,000 synthetic customers with two orders each gives a useful phone-history lookup.
  const customer = i % 50_000;
  return {
    order_id: `BT${String(i).padStart(7, '0')}`,
    customer_phone: `987${String(customer).padStart(7, '0')}`,
    customer_name: `Demo ${customer}`,
    created_at: new Date(Date.UTC(2026, 0, 1) + i * 600_000).toISOString(),
    status: ['packed', 'shipped', 'delivered', 'returned'][i % 4],
    courier: ['Delhivery', 'BlueDart', 'DTDC', 'Ecom Express'][i % 4],
    awb: `AW${String(i).padStart(8, '0')}`,
    pincode: ['560034', '400050', '110017', '700091', '400001'][customer % 5],
    items: 'Cold Brew 6-pack x1',
    total: 540
  };
}

(async () => {
  if (!await connectMongo()) throw new Error('MongoDB is unavailable; verify your Atlas MONGODB_URI, database user, IP access list, and network connection.');
  const db = getDatabase();
  const name = `bench_orders_${process.pid}`;
  const collection = db.collection(name);
  try {
    let batch = [];
    for (let i = 0; i < 100_000; i++) {
      batch.push(generated(i));
      if (batch.length === 1_000) {
        await collection.insertMany(batch, { ordered: false });
        batch = [];
      }
    }
    await Promise.all([
      collection.createIndex({ order_id: 1 }, { unique: true }),
      collection.createIndex({ awb: 1 }),
      collection.createIndex({ customer_phone: 1, created_at: -1 })
    ]);
    const queries = [
      ['phone', { customer_phone: generated(0).customer_phone }, { created_at: -1 }],
      ['order_id', { order_id: 'BT0009999' }, {}],
      ['awb', { awb: 'AW00009999' }, {}]
    ];
    for (const [label, filter, sort] of queries) {
      const plan = await collection.find(filter).sort(sort).explain('executionStats');
      const stats = plan.executionStats;
      const stage = JSON.stringify(plan.queryPlanner.winningPlan).includes('IXSCAN') ? 'IXSCAN' : 'COLLSCAN';
      console.log(JSON.stringify({ lookup: label, stage, executionTimeMillis: stats.executionTimeMillis,
        totalDocsExamined: stats.totalDocsExamined, totalKeysExamined: stats.totalKeysExamined,
        nReturned: stats.nReturned }));
    }
  } finally {
    await collection.drop().catch(() => {});
    await closeMongo();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
