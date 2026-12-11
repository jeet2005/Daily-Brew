require('./local-env'); // Loads local .env without printing its values.
const { MongoClient } = require('mongodb');
const { classifyLookup, getOrders, getTickets, normalizeOrder, normalizeTicket, ticketsFor, suggest, flags } = require('./orders');
let client=null, db=null, state='CSV fallback';
async function connectMongo(){const uri=process.env.MONGODB_URI;if(!uri){console.warn('MONGODB_URI is not configured; using CSV in-memory mode.');return false}client=new MongoClient(uri,{serverSelectionTimeoutMS:10000,connectTimeoutMS:10000,appName:'DailyBrew'});try{await client.connect();db=client.db(process.env.DB_NAME||'daily_brew');await Promise.all([db.collection('orders').createIndex({order_id:1},{unique:true}),db.collection('orders').createIndex({awb:1},{sparse:true}),db.collection('orders').createIndex({customer_phone:1,created_at:-1}),db.collection('tickets').createIndex({ticket_id:1},{unique:true}),db.collection('tickets').createIndex({customer_phone:1,status:1,created_at:-1})]);state='MongoDB';console.log('MongoDB Atlas or server connected; indexed collections are ready.');return true}catch(error){console.warn(`MongoDB unavailable (${error.message}); using CSV in-memory mode.`);await client.close().catch(()=>{});client=null;db=null;return false}}
function getMongoState(){return state}
function getDatabase(){if(!db)throw new Error('MongoDB is not connected');return db}
function collections(){if(!db)throw new Error('MongoDB is not connected');return{orders:db.collection('orders'),tickets:db.collection('tickets')}}
async function searchMongoOrders(query = ''){
  const{orders}=collections(),match=classifyLookup(query);
  if(!match.value)return orders.find({}).sort({created_at:-1}).toArray();
  if(match.field==='text'){
    const escaped=match.value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return orders.find({$or:[
      {order_id:{$regex:escaped,$options:'i'}},
      {customer_phone:{$regex:escaped,$options:'i'}},
      {customer_name:{$regex:escaped,$options:'i'}},
      {awb:{$regex:escaped,$options:'i'}},
      {pincode:{$regex:escaped,$options:'i'}},
      {items:{$regex:escaped,$options:'i'}}
    ]}).sort({created_at:-1}).toArray();
  }
  const order=await orders.findOne({[match.field]:match.value});
  if(!order)return[];
  return orders.find({customer_phone:order.customer_phone}).sort({created_at:-1}).toArray();
}
async function getMongoTickets(){const{tickets}=collections();return tickets.find().sort({created_at:-1}).toArray()}
async function getMongoQueue(){const{orders,tickets}=collections(),open=await tickets.find({status:'open'}).sort({created_at:-1}).toArray();const counts=new Map();for(const t of open)counts.set(t.customer_phone,(counts.get(t.customer_phone)||0)+1);const cases=[];for(const ticket of open){const order=await orders.find({customer_phone:ticket.customer_phone}).sort({created_at:-1}).limit(1).next();cases.push({ticket,latest_order:order,suggested_reply:suggest(order,ticket),flags:order?flags(order,{tickets:open}):['No order found',...(counts.get(ticket.customer_phone)>1?['Multiple open tickets']:[])],open_ticket_count:counts.get(ticket.customer_phone)||0})}return cases}
async function seedMongo(){const {orders,tickets}=collections();const seedOrders=getOrders().map(normalizeOrder),seedTickets=getTickets().map(normalizeTicket);const upsert=async(collection,rows,key)=>{let inserted=0;for(const row of rows){const result=await collection.updateOne({[key]:row[key]},{$setOnInsert:row},{upsert:true});inserted+=result.upsertedCount}return inserted};const [ordersAdded,ticketsAdded]=await Promise.all([upsert(orders,seedOrders,'order_id'),upsert(tickets,seedTickets,'ticket_id')]);return{orders:seedOrders.length,tickets:seedTickets.length,inserted_orders:ordersAdded,inserted_tickets:ticketsAdded}}
async function closeMongo(){if(client)await client.close();client=null;db=null}
module.exports={connectMongo,getMongoState,getDatabase,searchMongoOrders,getMongoTickets,getMongoQueue,seedMongo,closeMongo,collections};
