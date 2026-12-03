// ===== fallback link: game messages through a free public MQTT broker (WebSocket), end-to-end encrypted =====
// WHY: a direct WebRTC link (P2P) fails on networks such as cafe / free / school / mobile-carrier Wi-Fi (strict NAT, blocked UDP, client isolation),
// and no free public TURN server exists any more. A WebSocket to port 8xxx over TLS goes through almost every network, so when the direct link does
// not come up, both devices talk through a public broker instead. The brokers (HiveMQ / EMQX / Mosquitto public test servers, no account) only ever
// see random topic names and AES-GCM ciphertext: the key (16 random bytes) exists only inside the invitation, never on the broker.
// Reliability layer on top of QoS 0: per-direction sequence numbers, re-send on gaps / reconnect, de-duplication (every message is published to all
// brokers that are reachable, so one blocked or dead broker does not matter).  The brokers can be replaced: localStorage 'adb.brokers' (JSON array of wss:// URLs).
(function(G){
const ADB=G.ADB;const L=ADB.MqttLink=function(o){this.o=o;this.closing=false;this.peer=false;this.mqs=[];this.key=null;this.nkT=0;};
const BROKERS=['wss://broker.hivemq.com:8884/mqtt','wss://broker.emqx.io:8084/mqtt','wss://test.mosquitto.org:8081'];
const enc=new TextEncoder(),dec=new TextDecoder();
const hex=u=>[...u].map(b=>b.toString(16).padStart(2,'0')).join('');
const b64u=u=>{let s='';u.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const unb64u=t=>{t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';const s=atob(t),u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);return u;};
const cat=(...a)=>{let n=0;a.forEach(x=>n+=x.length);const o=new Uint8Array(n);let p=0;a.forEach(x=>{o.set(x,p);p+=x.length;});return o;};
L.supported=()=>!!(G.crypto&&G.crypto.subtle&&G.crypto.getRandomValues&&typeof G.WebSocket!=='undefined');
L.newKey=()=>{const a=new Uint8Array(16);G.crypto.getRandomValues(a);return b64u(a);};
L.validKey=k=>typeof k==='string'&&/^[A-Za-z0-9_-]{20,64}$/.test(k);
L.brokers=()=>{let b=null;try{b=ADB.store.get('brokers',null);}catch(e){}
  return Array.isArray(b)&&b.length&&b.every(u=>typeof u==='string'&&/^wss:\/\//.test(u))?b.slice(0,5):BROKERS;};

// ---- minimal MQTT 3.1.1 client over WebSocket (QoS 0 only) ----
const rlen=n=>{const o=[];do{let d=n%128;n=Math.floor(n/128);if(n>0)d|=128;o.push(d);}while(n>0);return o;};
const ustr=s=>{const b=enc.encode(s);return cat(new Uint8Array([b.length>>8,b.length&255]),b);};
const pkt=(h,body)=>{const l=rlen(body.length);return cat(new Uint8Array([h,...l]),body);};
class Mq{
  constructor(url,cb){this.url=url;this.cb=cb;this.ws=null;this.ok=false;this.buf=new Uint8Array(0);this.subs=new Set();this.dead=false;this.fails=0;this.pt=null;this.rt=null;this.open();}
  open(){if(this.dead)return;let ws;
    try{ws=new WebSocket(this.url,'mqtt');}catch(e){this._down(null);return;}
    ws.binaryType='arraybuffer';this.ws=ws;this.buf=new Uint8Array(0);
    ws.onopen=()=>{try{ws.send(pkt(0x10,cat(ustr('MQTT'),new Uint8Array([4,2,0,45]),ustr('adb'+Math.random().toString(16).slice(2,12)))));}catch(e){}};
    ws.onmessage=e=>{if(this.ws===ws&&e.data instanceof ArrayBuffer)this._feed(new Uint8Array(e.data));};
    ws.onclose=ws.onerror=()=>this._down(ws);}
  _feed(u){this.buf=this.buf.length?cat(this.buf,u):u;
    for(;;){const b=this.buf;if(b.length<2)return;let n=0,m=1,i=1,d;
      do{if(i>=b.length||i>4)return;d=b[i++];n+=(d&127)*m;m*=128;}while(d&128);
      if(b.length<i+n)return;const body=b.subarray(i,i+n),h=b[0];this.buf=b.subarray(i+n);this._pkt(h,body);}}
  _pkt(h,body){const t=h>>4;
    if(t===2){if(body[1]===0){this.ok=true;this.fails=0;clearInterval(this.pt);this.pt=setInterval(()=>this._raw(new Uint8Array([0xC0,0])),20000);
      this.subs.forEach(s=>this._sub(s));this.cb.onopen&&this.cb.onopen(this);}else this.close();return;}
    if(t===3){const q=(h>>1)&3,tl=(body[0]<<8)|body[1],topic=dec.decode(body.subarray(2,2+tl));const off=2+tl+(q?2:0);this.cb.onmsg&&this.cb.onmsg(topic,body.subarray(off),this);}}
  _raw(u){try{if(this.ws&&this.ws.readyState===1){this.ws.send(u);return true;}}catch(e){}return false;}
  _sub(t){this._raw(pkt(0x82,cat(new Uint8Array([0,1]),ustr(t),new Uint8Array([0]))));}
  sub(t){this.subs.add(t);if(this.ok)this._sub(t);}
  pub(t,u){return this.ok&&this._raw(pkt(0x30,cat(ustr(t),u)));}
  _down(ws){if(ws&&this.ws!==ws)return;this.ok=false;clearInterval(this.pt);try{if(this.ws){this.ws.onclose=this.ws.onerror=this.ws.onmessage=null;this.ws.close();}}catch(e){}this.ws=null;
    if(this.dead||this.rt)return;this.fails++;this.rt=setTimeout(()=>{this.rt=null;this.open();},Math.min(8000,1000*Math.pow(2,Math.min(this.fails,4))));}
  close(){this.dead=true;clearInterval(this.pt);clearTimeout(this.rt);try{if(this.ws){this.ws.onclose=this.ws.onerror=this.ws.onmessage=null;this.ws.close();}}catch(e){}this.ws=null;this.ok=false;}
}

// ---- the encrypted, ordered, de-duplicated link between the two players ----
// o: {key (from the invitation), role (0 = host, 1 = guest), onup(), onmsg(obj)}
const P=L.prototype;
P.start=async function(){
  const raw=unb64u(this.o.key),sub=G.crypto.subtle;
  const th=new Uint8Array(await sub.digest('SHA-256',cat(enc.encode('adb-topic|'),raw)));
  const kh=new Uint8Array(await sub.digest('SHA-256',cat(enc.encode('adb-key|'),raw)));
  const key=await sub.importKey('raw',kh,'AES-GCM',false,['encrypt','decrypt']);
  if(this.closing)return;
  const base='adb2/'+hex(th).slice(0,24),r=this.o.role===0;
  this.tOut=base+(r?'/h':'/g');this.tIn=base+(r?'/g':'/h');
  this.sn=0;this.rn=0;this.buf=[];this.pend=new Map();this.key=key;
  for(const url of L.brokers())this.mqs.push(new Mq(url,{
    onopen:m=>{m.sub(this.tIn);if(!this.closing)this._send1(m,{k:'hi',e:this.rn});},
    onmsg:(t,p)=>{if(t===this.tIn)this._rx(p);}}));
  let n=0;this.hiT=setInterval(()=>{if(this.peer||this.closing)return;n++;if(n>30&&n%3)return;this._pub({k:'hi',e:this.rn});},2000);   // keep knocking until the other side answers
};
P.up=function(){return this.peer;};
P.connected=function(){return(this.mqs||[]).some(m=>m.ok);};
async function seal(self,env){const iv=G.crypto.getRandomValues(new Uint8Array(12));
  const ct=new Uint8Array(await G.crypto.subtle.encrypt({name:'AES-GCM',iv},self.key,enc.encode(JSON.stringify(env))));return cat(iv,ct);}
P._send1=async function(m,env){try{const u=await seal(this,env);m.pub(this.tOut,u);}catch(e){}};
P._pub=async function(env){try{const u=await seal(this,env);for(const m of this.mqs)if(m.ok)m.pub(this.tOut,u);}catch(e){}};
P.send=function(obj){if(this.closing||!this.key)return false;
  const s=this.sn++,d=JSON.stringify(obj);this.buf.push({s,d});if(this.buf.length>600)this.buf.shift();
  this._pub({s,a:this.rn,d});return true;};
P._resend=function(from){let n=0;for(const x of this.buf)if(x.s>=from&&n++<120)this._pub({s:x.s,a:this.rn,d:x.d});};
P._seen=function(){if(!this.peer){this.peer=true;clearInterval(this.hiT);this.o.onup&&this.o.onup();}};
P._rx=async function(p){
  if(this.closing||!this.key||p.length<29)return;let env;
  try{const pt=await G.crypto.subtle.decrypt({name:'AES-GCM',iv:p.slice(0,12)},this.key,p.slice(12));env=JSON.parse(dec.decode(pt));}catch(e){return;}   // not ours / tampered: ignore
  if(!env||typeof env!=='object')return;
  if(env.k==='hi'||env.k==='ho'){this._seen();if(env.k==='hi')this._pub({k:'ho',e:this.rn});this._resend(env.e|0);return;}
  if(env.k==='nk'){this._resend(env.e|0);return;}
  if(!Number.isInteger(env.s)||typeof env.d!=='string')return;
  this._seen();
  if(Number.isInteger(env.a)&&env.a>0)this.buf=this.buf.filter(x=>x.s>=env.a);   // acknowledged by the other side
  if(env.s<this.rn)return;                                                         // duplicate (same message via another broker, or a re-send)
  if(env.s>this.rn){this.pend.set(env.s,env.d);if(!this.nkT)this.nkT=setTimeout(()=>{this.nkT=0;if(this.pend.size&&!this.closing)this._pub({k:'nk',e:this.rn});},700);return;}
  let d=env.d;
  for(;;){this.rn++;let o;try{o=JSON.parse(d);}catch(e){o=null;}if(o!==null&&this.o.onmsg){try{this.o.onmsg(o);}catch(e){console.error(e);}}
    if(!this.pend.has(this.rn))break;d=this.pend.get(this.rn);this.pend.delete(this.rn);}
};
// the last message (e.g. "leave") may still be encrypting: close the sockets a moment later
P.close=function(){if(this.closing)return;this.closing=true;clearInterval(this.hiT);clearTimeout(this.nkT);const m=this.mqs||[];setTimeout(()=>m.forEach(x=>x.close()),600);};
})(window);
