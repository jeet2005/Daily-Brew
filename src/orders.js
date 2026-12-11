const fs=require('node:fs'), path=require('node:path');
const logic=require('./order-logic');
const dataDir=path.join(__dirname,'..','data');
function getOrders(){return logic.parseCSV(fs.readFileSync(path.join(dataDir,'orders.csv'),'utf8')).map(logic.normalizeOrder)}
function getTickets(){return logic.parseCSV(fs.readFileSync(path.join(dataDir,'tickets.csv'),'utf8')).map(logic.normalizeTicket)}
function searchOrders(query){const lookup=logic.classifyLookup(query);const orders=getOrders();if(!lookup.value)return orders.sort((a,b)=>b.created_at.localeCompare(a.created_at));if(lookup.field==='text')return orders.filter(o=>['order_id','customer_phone','customer_name','awb','pincode','items'].some(k=>String(o[k]||'').toLowerCase().includes(lookup.value))).sort((a,b)=>b.created_at.localeCompare(a.created_at));const match=orders.find(o=>o[lookup.field]===lookup.value);return match?orders.filter(o=>o.customer_phone===match.customer_phone).sort((a,b)=>b.created_at.localeCompare(a.created_at)):[];}
function ticketsFor(phone,tickets=getTickets()){return logic.ticketsFor(phone,tickets)}
function todayInstant(today=process.env.TODAY||new Date().toISOString().slice(0,10)){return new Date(`${today}T23:59:59.999Z`).getTime()}
function isLateShipped(order,{today=process.env.TODAY||new Date().toISOString().slice(0,10)}={}){return String(order.status).toLowerCase()==='shipped'&&todayInstant(today)-new Date(order.created_at).getTime()>7*86400000;}
function flags(order,options={}){return logic.flags(order,{...options,tickets:options.tickets??getTickets(),today:options.today||process.env.TODAY||new Date().toISOString().slice(0,10)})}
module.exports={...logic,getOrders,getTickets,searchOrders,ticketsFor,todayInstant,isLateShipped,flags};
