// A tiny local stand-in for the ntfy.sh message relay (only the parts the game uses), for testing "link join" without the internet.
//   node tools/mock_relay.js [--port 8130]      then in the browser console of both players:  localStorage.setItem('adb.relay','http://localhost:8130')
// Supported: POST /<topic> (body = message), GET /<topic>/json?poll=1&since=all, GET /<topic>/sse?since=all
const http=require('http');
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>=0&&process.argv[i+1]?process.argv[i+1]:d;};
const port=parseInt(arg('port','8130'),10);
const topics=new Map();                                  // topic -> {msgs:[], subs:Set<res>}
const T=n=>{if(!topics.has(n))topics.set(n,{msgs:[],subs:new Set()});return topics.get(n);};
let seq=0;
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS'};
http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');const parts=u.pathname.split('/').filter(Boolean);
  if(req.method==='OPTIONS'){res.writeHead(204,cors);res.end();return;}
  if(!parts.length){res.writeHead(200,{...cors,'Content-Type':'text/plain'});res.end('mock relay');return;}
  const topic=parts[0],kind=parts[1]||'';
  if(req.method==='POST'&&!kind){
    let body='';req.on('data',c=>{body+=c;if(body.length>8192)req.destroy();});
    req.on('end',()=>{if(body.length>4096){res.writeHead(413,cors);res.end();return;}
      const m={id:'m'+(++seq),time:Math.floor(Date.now()/1000),event:'message',topic,message:body};const t=T(topic);t.msgs.push(m);
      t.subs.forEach(s=>s.write(`event: message\ndata: ${JSON.stringify(m)}\n\n`));
      res.writeHead(200,{...cors,'Content-Type':'application/json'});res.end(JSON.stringify(m));});return;}
  if(req.method==='GET'&&kind==='json'){res.writeHead(200,{...cors,'Content-Type':'application/x-ndjson'});res.end(T(topic).msgs.map(m=>JSON.stringify(m)).join('\n')+'\n');return;}
  if(req.method==='GET'&&kind==='sse'){
    res.writeHead(200,{...cors,'Content-Type':'text/event-stream','Cache-Control':'no-cache',Connection:'keep-alive'});
    res.write(`event: open\ndata: {"event":"open","topic":"${topic}"}\n\n`);
    const t=T(topic);t.msgs.forEach(m=>res.write(`event: message\ndata: ${JSON.stringify(m)}\n\n`));t.subs.add(res);
    const ka=setInterval(()=>res.write('event: keepalive\ndata: {"event":"keepalive"}\n\n'),20000);
    req.on('close',()=>{clearInterval(ka);t.subs.delete(res);});return;}
  res.writeHead(404,cors);res.end();
}).listen(port,()=>console.log('mock relay on http://localhost:'+port));
