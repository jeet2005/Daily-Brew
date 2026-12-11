require('./src/local-env');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { answer } = require('./src/brew-buddy');
const { createRateLimiter } = require('./src/rate-limit');
const { searchOrders, getOrders, getTickets, flags } = require('./src/orders');
const { connectMongo, getMongoState, searchMongoOrders, getMongoTickets, getMongoQueue, closeMongo } = require('./src/mongo');

const checkBuddyRate = createRateLimiter({ maxRequests: 20, windowMs: 60_000 });

const root = path.join(__dirname, 'public');
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp' };
function send(res, status, body, type='application/json; charset=utf-8') { res.writeHead(status, {'content-type':type,'cache-control':'no-store'}); res.end(type.startsWith('application/json')?JSON.stringify(body):body); }
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/api/health') return send(res,200,{ok:true,service:'Daily Brew demo',storage:getMongoState()});
  if (req.method === 'GET' && url.pathname === '/api/orders') {
    try { const query=url.searchParams.get('q')||'';const mongo=getMongoState()==='MongoDB';const found=mongo?await searchMongoOrders(query):query?searchOrders(query):getOrders();const tickets=mongo?await getMongoTickets():getTickets();return send(res,200,{orders:found.map(order=>({...order,flags:flags(order,{tickets})}))}); }
    catch(error){return send(res,503,{error:'Order search is temporarily unavailable.'});}
  }
  if (req.method === 'GET' && url.pathname === '/api/tickets') {
    try {
      if(getMongoState()==='MongoDB')return send(res,200,{tickets:await getMongoTickets(),cases:await getMongoQueue()});
      const orders=getOrders(),tickets=getTickets().filter(t=>t.status==='open');
      const cases=tickets.map(ticket=>{const latest=orders.filter(o=>o.customer_phone===ticket.customer_phone).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]||null;return{ticket,latest_order:latest,flags:latest?flags(latest,{tickets}):['No order found'],suggested_reply:latest?require('./src/orders').suggest(latest,ticket):require('./src/orders').suggest(null,ticket)}});
      return send(res,200,{tickets,cases});
    } catch(error){return send(res,503,{error:'Support queue is temporarily unavailable.'});}
  }
  if(req.method==='GET'&&['/data/products.json','/data/offers.json'].includes(url.pathname)){
    try{return send(res,200,JSON.parse(fs.readFileSync(path.join(__dirname,url.pathname.slice(1)),'utf8')))}catch{return send(res,500,{error:'Product configuration is unavailable.'})}
  }
  if (req.method === 'POST' && url.pathname === '/api/brew-buddy') {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'local').split(',')[0].trim();
    const limit = checkBuddyRate(clientIp);
    if (!limit.allowed) {
      res.writeHead(429, { 'content-type': 'application/json; charset=utf-8', 'retry-after': String(limit.retryAfterSeconds), 'cache-control': 'no-store' });
      return res.end(JSON.stringify({ error: `Too many Brew Buddy requests. Retry in ${limit.retryAfterSeconds}s.` }));
    }
    let raw=''; for await (const chunk of req) raw += chunk;
    let body;try{body=JSON.parse(raw)}catch{return send(res,400,{error:'Send valid JSON with a question.'})}
    try{return send(res,200,await answer(body.question||''))}catch(error){console.error(`Brew Buddy provider error: ${error.message}`);return send(res,502,{error:'Brew Buddy could not reach its language model. Check the local Groq configuration and retry.'})}
  }
  if (req.method !== 'GET') return send(res,405,{error:'Method not allowed.'});
  let requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.resolve(root, '.' + requested);
  if (!file.startsWith(root + path.sep) && file !== path.join(root,'index.html')) return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,data)=> err ? send(res,404,{error:'Not found'}) : send(res,200,data,types[path.extname(file)] || 'application/octet-stream'));
});
const port=Number(process.env.PORT)||3000;
server.listen(port,'127.0.0.1',async()=>{
  await connectMongo();
  console.log(`Daily Brew is ready at http://localhost:${port} (${getMongoState()})`);
});
process.on('SIGINT',async()=>{await closeMongo();server.close(()=>process.exit(0));});
