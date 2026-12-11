require('../src/groq'); // honors TODAY from the local, uncommitted .env
const fs=require('node:fs');
const names=['Asha R','Rohit K','Meera S','Neil P','Farah A','Kabir T','Nisha D','Tara M','Ishan P','Rhea J','Arjun V','Diya C','Omar H','Leena B','Dev P','Sana M','Kunal J','Mira S','Vikram N','Anya D'];
const phones=names.map((_,i)=>`987650${String(1000+i).padStart(4,'0')}`);
const pins=['560034','400050','110017','700091','400001','500081','600028','411001','302001','682001','122001','201301'];
const items=['Cold Brew 6-pack x1','Beans 250g x2','Instant Coffee x3','Hazelnut Cold Brew x1','Cold Brew 6-pack x2'];
const statuses=['packed','shipped','delivered','returned'];const couriers=['Delhivery','BlueDart','DTDC','Ecom Express'];
let seed=20261211;function random(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}function pick(a){return a[Math.floor(random()*a.length)]}function csv(v){const s=String(v??'');return /[",\r\n]/.test(s)?`"${s.replace(/"/g,'""')}"`:s}
const orderFile='data/orders.csv',ticketFile='data/tickets.csv';const original=fs.readFileSync(orderFile,'utf8').trimEnd().split(/\r?\n/).slice(0,5);const rows=[...original];
const today=new Date(`${process.env.TODAY||new Date().toISOString().slice(0,10)}T12:00:00Z`);
for(let i=0;i<996;i++){const customer=i%phones.length,status=statuses[(i*7+Math.floor(random()*4))%statuses.length],daysOld=5+Math.floor(random()*55),date=new Date(today.getTime()-daysOld*86400000-Math.floor(random()*86400000)),courierIndex=i%4,prefix=['DL','BD','DT','EC'][courierIndex];const order=[`DB${String(20000+i).padStart(5,'0')}`,phones[customer],names[customer],date.toISOString().slice(0,19),status,couriers[courierIndex],status==='packed'?'':`${prefix}${String(700000+i).padStart(7,'0')}`,pins[customer%pins.length],pick(items),[540,798,747,570,1080][i%5]];rows.push(order.map(csv).join(','))}
fs.writeFileSync(orderFile,rows.join('\n')+'\n');
const initialTickets=fs.readFileSync(ticketFile,'utf8').trimEnd().split(/\r?\n/).slice(0,4);const tickets=[...initialTickets];
const messages=['Where is my order?','My tracking has not changed.','I never got my coffee, refund please.','One bottle arrived leaking.','Can you check when this will ship?','I would like to ask about a refund.','The courier says delivered but I cannot find it.'];
for(let i=4;i<41;i++){const customer=i===40?20:i%10,open=i===40||i<24||i%4!==0;const phone=customer===20?'9999999900':phones[customer];const date=new Date(today.getTime()-(i%20)*86400000).toISOString().slice(0,19);tickets.push([`T${String(600+i).padStart(3,'0')}`,phone,date,['whatsapp','email','web'][i%3],csv(pick(messages)),open?'open':'closed'].join(','))}
fs.writeFileSync(ticketFile,tickets.join('\n')+'\n');console.log(`Generated ${rows.length-1} orders (kept the original ${original.length-1}) and ${tickets.length-1} tickets (kept the original ${initialTickets.length-1}). Seed: 20261211.`);
