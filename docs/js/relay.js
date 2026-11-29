// ===== "link join" relay =====
// Two browsers need to hand each other a small piece of connection info (offer / answer) once. Doing it by hand = copy & paste codes.
// This module passes those two messages through a free public message relay (ntfy.sh, no account) under a secret random room id,
// so "open the link" is enough.  Only the connection info goes through the relay (it contains IP addresses); the game itself
// is still sent directly between the two devices.  The relay address can be changed in one place: localStorage 'adb.relay'
// (or edit DEFAULT below).  The manual code exchange in the connection screen does not use any server.
(function(G){
const ADB=G.ADB;const Rl=ADB.relay={};
const DEFAULT='https://ntfy.sh';
Rl.base=()=>String(ADB.store.get('relay',DEFAULT)).replace(/\/+$/,'');
const ALPHA='ABCDEFGHJKMNPQRSTUVWXYZ23456789';           // no 0/O/1/I/L: easy to read aloud
Rl.newRoom=()=>{const a=new Uint8Array(10);G.crypto.getRandomValues(a);return[...a].map(x=>ALPHA[x%ALPHA.length]).join('');};   // 31^10 ~ 8e14
Rl.valid=r=>/^[A-Za-z0-9]{6,16}$/.test(r||'');
const topic=r=>'adbduel-'+String(r).toUpperCase();
const MAX=3800;                                            // ntfy keeps messages up to 4096 bytes
function tmo(ms){const c=new AbortController();setTimeout(()=>c.abort(),ms);return c.signal;}
Rl.post=async function(room,type,payload){
  const body=type+':'+payload;if(body.length>MAX)throw new Error('接続情報が大きすぎます(STUNをOFFにしてみてください)');
  let r;try{r=await fetch(`${Rl.base()}/${topic(room)}`,{method:'POST',body,headers:{'Content-Type':'text/plain'},signal:tmo(12000)});}
  catch(e){throw new Error('中継サービスにつながりません(ネットワークや制限を確認してください)');}
  if(!r.ok)throw new Error('中継サービスがエラーを返しました('+r.status+')');
};
const lines=txt=>txt.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{try{return JSON.parse(l);}catch(e){return null;}}).filter(Boolean);
// A message that was just posted can take 1-2 seconds to show up in the cache (seen on ntfy.sh), so keep asking for up to waitMs.
Rl.latest=async function(room,type,waitMs){
  const until=Date.now()+(waitMs||0);
  for(;;){const v=await latestOnce(room,type);if(v!=null||Date.now()>=until)return v;await new Promise(r=>setTimeout(r,1500));}
};
async function latestOnce(room,type){
  let r;try{r=await fetch(`${Rl.base()}/${topic(room)}/json?poll=1&since=all`,{cache:'no-store',signal:tmo(12000)});}
  catch(e){throw new Error('中継サービスにつながりません(ネットワークや制限を確認してください)');}
  if(!r.ok)throw new Error('中継サービスがエラーを返しました('+r.status+')');
  let best=null;for(const j of lines(await r.text()))if(j.event==='message'&&typeof j.message==='string'&&j.message.startsWith(type+':'))best=j;
  return best?best.message.slice(type.length+1):null;
};
// waits for messages of one type; returns a stop() function. Live stream + a slow poll as a backup.
Rl.watch=function(room,type,cb){
  let es=null,stopped=false,timer=null;const seen=new Set();
  const got=j=>{if(stopped||!j||j.event!=='message'||seen.has(j.id)||typeof j.message!=='string'||!j.message.startsWith(type+':'))return;seen.add(j.id);cb(j.message.slice(type.length+1));};
  try{es=new EventSource(`${Rl.base()}/${topic(room)}/sse?since=all`);es.addEventListener('message',e=>{try{got(JSON.parse(e.data));}catch(x){}});}catch(e){es=null;}
  const poll=async()=>{if(stopped)return;try{const r=await fetch(`${Rl.base()}/${topic(room)}/json?poll=1&since=all`,{cache:'no-store',signal:tmo(10000)});if(r.ok)lines(await r.text()).forEach(got);}catch(e){}if(!stopped)timer=setTimeout(poll,8000);};
  timer=setTimeout(poll,4000);
  return function stop(){stopped=true;clearTimeout(timer);if(es){try{es.close();}catch(e){}}};
};
})(window);
