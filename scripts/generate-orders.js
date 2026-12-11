const fs=require('node:fs');
const out='data/orders.csv';
const names=['Asha R','Rohit K','Meera S','Neil P','Farah A','Kabir T','Nisha D','Tara M','Ishan P','Rhea J'];
const phones=['9876500011','9876500022','9876500033','9876500044','9876500055','9876500066','9876500077','9876500088','9876500099','9876500100'];
const pins=['560034','400050','110017','700091','400001','500081','600028','411001','302001','682001'];
const items=['Cold Brew 6-pack x1','Beans 250g x2','Instant Coffee x3','Hazelnut Cold Brew x1','Cold Brew 6-pack x2'];
const statuses=['packed','shipped','delivered','returned'];
const couriers=['Delhivery','BlueDart','DTDC','Ecom Express'];
const existing=fs.readFileSync(out,'utf8').trimEnd();
const rows=[existing];
for(let i=0;i<1000;i++){const n=i%names.length, status=statuses[(i*7+1)%statuses.length],day=Date.UTC(2026,10,15)-i%90*86400000;const id='DB'+String(10237+i).padStart(5,'0');const awb=status==='packed'?'':`${['DL','BD','DT','EC'][n%4]}${String(884000+i).padStart(6,'0')}`;rows.push([id,phones[n],names[n],new Date(day+(i%24)*3600000).toISOString().slice(0,19),status,couriers[n%4],awb,pins[n],`"${items[i%items.length]}"`,[540,798,747,570,1080][i%5]].join(','));}
fs.writeFileSync(out,rows.join('\n')+'\n');console.log(`Appended ${rows.length-1} generated demo orders to the existing sample rows in ${out}`);
