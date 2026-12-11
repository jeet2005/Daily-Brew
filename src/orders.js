const fs=require('node:fs'), path=require('node:path');
function parseCSV(s){
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<s.length;i++){const c=s[i];if(quoted){if(c==='"'&&s[i+1]==='"'){cell+='"';i++}else if(c==='"')quoted=false;else cell+=c}else if(c==='"')quoted=true;else if(c===','){row.push(cell);cell=''}else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}else if(c!=='\r')cell+=c}
 if(cell||row.length){row.push(cell);rows.push(row)}
 const [head,...body]=rows;return body.filter(r=>r.length===head.length).map(r=>Object.fromEntries(head.map((h,i)=>[h,r[i]])));
}
const dataDir=path.join(__dirname,'..','data');
function getOrders(){return parseCSV(fs.readFileSync(path.join(dataDir,'orders.csv'),'utf8'))}
function getTickets(){return parseCSV(fs.readFileSync(path.join(dataDir,'tickets.csv'),'utf8'))}
function searchOrders(query){const q=query.trim().toLowerCase();return getOrders().filter(o=>!q||['order_id','customer_phone','customer_name','awb','pincode','items'].some(k=>(o[k]||'').toLowerCase().includes(q))).sort((a,b)=>b.created_at.localeCompare(a.created_at));}
function ticketFor(order){return getTickets().filter(t=>t.customer_phone===order.customer_phone&&t.status==='open').sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]||null}
function suggest(order){const s=order.status.toLowerCase();if(s==='shipped')return `Your order ${order.order_id} has shipped${order.courier?` with ${order.courier}`:''}${order.awb?` (tracking ${order.awb})`:''}. Delivery typically takes 3–7 business days after dispatch. Please check the courier tracking page for the latest scan.`;if(s==='packed')return `Your order ${order.order_id} is packed and preparing to ship. Orders usually ship in 1–2 business days; tracking will be shared after dispatch.`;if(s==='delivered')return `The courier marked order ${order.order_id} delivered. If you cannot find it, please check with household members or reception, then reply and we’ll ask support to investigate.`;if(s==='returned')return `Order ${order.order_id} is marked returned. I can ask our support team to check the return and refund status.`;return `Order ${order.order_id} is currently ${s}. Please check with support for the next update.`}
function flags(order){const flags=[];if(order.status.toLowerCase()==='shipped'&&Date.now()-new Date(order.created_at).getTime()>7*86400000)flags.push('Shipped over 7 days');if(ticketFor(order))flags.push('Open ticket');return flags}
module.exports={parseCSV,getOrders,getTickets,searchOrders,ticketFor,suggest,flags};
