const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');
const { answer } = require('./src/brew-buddy');
const { searchOrders, getTickets } = require('./src/orders');

const root = path.join(__dirname, 'public');
const types = { '.html':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml' };
function send(res, status, body, type='application/json; charset=utf-8') { res.writeHead(status, {'content-type':type,'cache-control':'no-store'}); res.end(type.startsWith('application/json')?JSON.stringify(body):body); }
const server = http.createServer(async (req,res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'GET' && url.pathname === '/api/health') return send(res,200,{ok:true,service:'Daily Brew demo'});
  if (req.method === 'GET' && url.pathname === '/api/orders') return send(res,200,{orders:searchOrders(url.searchParams.get('q') || '')});
  if (req.method === 'GET' && url.pathname === '/api/tickets') return send(res,200,{tickets:getTickets()});
  if (req.method === 'POST' && url.pathname === '/api/brew-buddy') {
    let raw=''; for await (const chunk of req) raw += chunk;
    try { const body=JSON.parse(raw); return send(res,200,answer(body.question || '')); }
    catch { return send(res,400,{error:'Send valid JSON with a question.'}); }
  }
  if (req.method !== 'GET') return send(res,405,{error:'Method not allowed.'});
  let requested = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const file = path.resolve(root, '.' + requested);
  if (!file.startsWith(root + path.sep) && file !== path.join(root,'index.html')) return send(res,403,{error:'Forbidden'});
  fs.readFile(file,(err,data)=> err ? send(res,404,{error:'Not found'}) : send(res,200,data,types[path.extname(file)] || 'application/octet-stream'));
});
const port=Number(process.env.PORT)||3000;
server.listen(port,()=>console.log(`Daily Brew is ready at http://localhost:${port}`));
