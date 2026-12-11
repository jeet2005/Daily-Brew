const fs=require('node:fs'), path=require('node:path');
const logic=require('./order-logic');
const dataDir=path.join(__dirname,'..','data');
const runtimeOrders=[];
const ticketStatusOverrides=new Map();

function getOrders(){
  const base=logic.parseCSV(fs.readFileSync(path.join(dataDir,'orders.csv'),'utf8')).map(logic.normalizeOrder);
  return [...runtimeOrders,...base];
}
function addRuntimeOrder(order){
  const normalized=logic.normalizeOrder(order);
  runtimeOrders.unshift(normalized);
  return normalized;
}
function clearRuntimeOrders(){runtimeOrders.length=0;ticketStatusOverrides.clear();}

function getTickets(){
  return logic.parseCSV(fs.readFileSync(path.join(dataDir,'tickets.csv'),'utf8')).map(row=>{
    const normalized=logic.normalizeTicket(row);
    const override=ticketStatusOverrides.get(normalized.ticket_id);
    return override?{...normalized,status:override}:normalized;
  });
}
function setRuntimeTicketStatus(ticketId,status){
  const id=String(ticketId||'').trim().toUpperCase();
  const next=String(status||'').trim().toLowerCase();
  const found=getTickets().find(t=>t.ticket_id===id);
  if(!found)return null;
  ticketStatusOverrides.set(id,next);
  return {...found,status:next};
}
function searchOrders(query){const lookup=logic.classifyLookup(query);const orders=getOrders();if(!lookup.value)return orders.sort((a,b)=>b.created_at.localeCompare(a.created_at));if(lookup.field==='text')return orders.filter(o=>['order_id','customer_phone','customer_name','awb','pincode','items'].some(k=>String(o[k]||'').toLowerCase().includes(lookup.value))).sort((a,b)=>b.created_at.localeCompare(a.created_at));const match=orders.find(o=>o[lookup.field]===lookup.value);return match?orders.filter(o=>o.customer_phone===match.customer_phone).sort((a,b)=>b.created_at.localeCompare(a.created_at)):[];}
function ticketsFor(phone,tickets=getTickets()){return logic.ticketsFor(phone,tickets)}
function todayInstant(today=process.env.TODAY||new Date().toISOString().slice(0,10)){return new Date(`${today}T23:59:59.999Z`).getTime()}
function isLateShipped(order,{today=process.env.TODAY||new Date().toISOString().slice(0,10)}={}){return String(order.status).toLowerCase()==='shipped'&&todayInstant(today)-new Date(order.created_at).getTime()>7*86400000;}
function flags(order,options={}){return logic.flags(order,{...options,tickets:options.tickets??getTickets(),today:options.today||process.env.TODAY||new Date().toISOString().slice(0,10)})}
module.exports={...logic,getOrders,addRuntimeOrder,clearRuntimeOrders,getTickets,setRuntimeTicketStatus,searchOrders,ticketsFor,todayInstant,isLateShipped,flags};
