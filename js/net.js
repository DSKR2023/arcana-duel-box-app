(function(G){
const ADB=G.ADB;const PROTO=1,TTL=10*60*1000;
const RELAY_AFTER=7000,RELAY_WAIT_HOST=40000,RELAY_WAIT_GUEST=4*60*1000;   // the direct link gets 7 s; then the relay link is tried (host gives up 40 s later, a guest waits longer: the host may still be pasting the response code)
const b64e=o=>{const j=JSON.stringify(o);const bytes=new TextEncoder().encode(j);let s='';bytes.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const b64d=t=>{t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';const s=atob(t);const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return JSON.parse(new TextDecoder().decode(b));};
function waitIce(pc,ms){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',f);res();},ms);
  const f=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);pc.removeEventListener('icegatheringstatechange',f);res();}};pc.addEventListener('icegatheringstatechange',f);});}
// Split an SDP into "the SDP without candidates" + the list of candidates.
// WHY: Chrome / Edge / Android browsers skip gathering the public (STUN) address on the ANSWERING side when the offer they set already
// contains candidates (measured: 0 of 5 answers had it; with the candidates removed first it always did). Without the guest's public
// address two devices on different networks cannot connect. So the guest sets the offer without candidates, finishes its own gathering,
// and only then adds the host's candidates (adding them while gathering is still running stops the STUN lookup as well).
function splitCandidates(sdp){
  const lines=String(sdp).split(/\r?\n/);const mids=[];let cur=-1;
  for(const l of lines){if(l.startsWith('m=')){cur++;mids[cur]=null;}else if(cur>=0&&l.startsWith('a=mid:'))mids[cur]=l.slice(6).trim();}
  const keep=[],cands=[];cur=-1;
  for(const l of lines){
    if(l.startsWith('m='))cur++;
    if(l.startsWith('a=candidate:')){cands.push({candidate:l.slice(2),sdpMid:mids[Math.max(cur,0)]||'0',sdpMLineIndex:Math.max(cur,0)});continue;}
    if(l==='a=end-of-candidates')continue;
    keep.push(l);
  }
  return{sdp:keep.join('\r\n'),cands};
}
const countTyp=(sdp,t)=>(String(sdp).match(new RegExp(' typ '+t+' ','g'))||[]).length;
class Net{
  constructor(h){this.h=h||{};this.pc=null;this.ch=null;this.state='none';this.inviteId=null;this.lastPong=0;this.rtt=0;this.hb=null;this.used=false;this.everOpen=false;this.gather=null;this.discT=null;
    this.rl=null;this.rlT=0;this.rlFail=0;this.viaRelay=false;this.relayDead=false;this.rk=null;this.role=-1;}
  // Public STUN servers (two names + one IP literal in case name lookup fails) so two devices on different networks / Wi-Fi can find each other.
  // Optional TURN relay servers (needed behind strict NATs such as mobile data): ADB.TURN in js/core.js or localStorage 'adb.turn' (a JSON array of iceServers).
  static iceServers(on){
    if(!on)return[];
    let turn=[];try{turn=Array.isArray(ADB.TURN)?ADB.TURN:[];const l=ADB.store.get('turn',null);if(Array.isArray(l))turn=l;}catch(e){}
    return[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478','stun:74.125.250.129:19302']},...turn];
  }
  setState(s,info){this.state=s;this.h.onstate&&this.h.onstate(s,info);}
  // h.ice = iceServers (empty = LAN only, nothing leaves the machine)
  _pc(){const pc=new RTCPeerConnection({iceServers:this.h.ice||[]});this.pc=pc;
    pc.onconnectionstatechange=()=>{const s=pc.connectionState;if(this.state==='closed'||this.state==='none'||this.viaRelay)return;
      if(s==='connected'){clearTimeout(this.discT);}
      else if(s==='disconnected'){if(this.everOpen){clearTimeout(this.discT);this.discT=setTimeout(()=>{if(pc.connectionState!=='connected')this._lost();},10000);}}   // a short drop (Wi-Fi hiccup) may recover: wait
      else if(s==='failed'||s==='closed')this._lost();};
    return pc;}
  _bind(ch){this.ch=ch;ch.onopen=()=>{if(this.viaRelay)return;                              // the relay link won the race: leave this one idle
      if(this.rl){try{this.rl.close();}catch(e){}this.rl=null;clearTimeout(this.rlFail);clearTimeout(this.rlT);}   // the direct link came up first: the relay is not needed
      this.everOpen=true;this.lastPong=Date.now();this.setState('connected');this._hb();this.h.onopen&&this.h.onopen();};
    ch.onclose=()=>{if(!this.viaRelay)this._lost();};ch.onerror=()=>{};
    ch.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}this._recv(m);};}
  _recv(m){if(!m||typeof m!=='object')return;if(m.t==='ping'){this.send({t:'pong',at:m.at});return;}if(m.t==='pong'){this.lastPong=Date.now();this.rtt=Date.now()-m.at;return;}this.h.onmessage&&this.h.onmessage(m);}
  _hb(){clearInterval(this.hb);this.hb=setInterval(()=>{if(this.viaRelay||(this.ch&&this.ch.readyState==='open')){this.send({t:'ping',at:Date.now()});if(Date.now()-this.lastPong>(this.viaRelay?30000:20000))this._lost();}},4000);}
  // ---- relay fallback (js/mqttlink.js): used only when the direct link does not come up ----
  _relayOK(){return !!(this.h.relay&&ADB.MqttLink&&ADB.MqttLink.supported()&&ADB.MqttLink.validKey(this.rk));}
  _armRelay(){if(!this._relayOK()||this.rlT||this.rl||this.everOpen)return;this.rlT=setTimeout(()=>{this.rlT=0;this._startRelay();},RELAY_AFTER);}
  _startRelay(){
    if(this.rl||this.everOpen||this.state==='closed'||!this._relayOK())return false;
    this.h.onnote&&this.h.onnote('直接つなげないため、中継サーバー経由でつないでいます…(数秒〜30秒ほどかかります)');
    const rl=this.rl=new ADB.MqttLink({key:this.rk,role:this.role,onmsg:o=>{if(this.rl===rl)this._recv(o);},onup:()=>{if(this.rl===rl)this._relayUp();}});
    rl.start().catch(()=>{});
    this.rlFail=setTimeout(()=>{if(!this.everOpen&&this.state!=='closed'){this.relayDead=true;this._lost();}},this.role===0?RELAY_WAIT_HOST:RELAY_WAIT_GUEST);
    return true;}
  _relayUp(){
    if(this.everOpen||this.state==='closed')return;clearTimeout(this.rlFail);clearTimeout(this.rlT);
    this.viaRelay=true;this.everOpen=true;this.lastPong=Date.now();
    try{if(this.ch){this.ch.onclose=null;this.ch.onopen=null;this.ch.close();}}catch(e){}try{if(this.pc){this.pc.onconnectionstatechange=null;this.pc.close();}}catch(e){}
    this.setState('connected');this._hb();this.h.onnote&&this.h.onnote('中継サーバー経由でつながりました');this.h.onopen&&this.h.onopen();}
  _lost(){if(['lost','failed','closed','none'].includes(this.state))return;
    if(!this.everOpen&&!this.relayDead&&this._relayOK()){this._startRelay();return;}                  // the direct link failed: the relay link decides (or times out) instead
    clearInterval(this.hb);clearTimeout(this.discT);clearTimeout(this.rlT);clearTimeout(this.rlFail);
    if(this.rl){try{this.rl.close();}catch(e){}}
    if(!this.everOpen){if(this.gather)this.gather.relayTried=!!this.rl;this.setState('failed',this.gather);this.h.onfail&&this.h.onfail(this.gather);}      // never got connected: not a "disconnect"
    else{this.setState('lost');this.h.onclose&&this.h.onclose();}}
  send(o){if(this.viaRelay)return this.rl?this.rl.send(o):false;try{if(this.ch&&this.ch.readyState==='open'){this.ch.send(JSON.stringify(o));return true;}}catch(e){}return false;}
  close(){this.state='closed';clearInterval(this.hb);clearTimeout(this.discT);clearTimeout(this.rlT);clearTimeout(this.rlFail);try{this.rl&&this.rl.close();}catch(e){}try{this.ch&&this.ch.close();}catch(e){}try{this.pc&&this.pc.close();}catch(e){}this.setState('closed');}
  // wait for ICE gathering; if public servers are configured but no public/relay address showed up, give it a moment longer
  async _gather(pc){
    // done when ICE says "complete", or a little after the first public address arrived (a TURN server that is down must not stall us for its whole timeout)
    const hasTurn=(this.h.ice||[]).some(s=>[].concat(s.urls||[]).some(u=>/^turns?:/i.test(u)));
    const t0=Date.now();let tS=0;
    while(pc.iceGatheringState!=='complete'&&Date.now()-t0<6000){
      const d=(pc.localDescription&&pc.localDescription.sdp)||'';
      if(countTyp(d,'srflx')||countTyp(d,'relay')){if(!tS)tS=Date.now();if(Date.now()-tS>=300&&(!hasTurn||countTyp(d,'relay')||Date.now()-tS>2200))break;}
      await new Promise(r=>setTimeout(r,60));
    }
    const ice=(this.h.ice||[]).length>0;let sdp=pc.localDescription.sdp;
    if(ice&&!countTyp(sdp,'srflx')&&!countTyp(sdp,'relay')){await new Promise(r=>setTimeout(r,1500));sdp=pc.localDescription.sdp;}
    this.gather={host:countTyp(sdp,'host'),srflx:countTyp(sdp,'srflx'),relay:countTyp(sdp,'relay'),stun:ice};
    return sdp;}
  // how the two devices ended up connected: 'lan' | 'internet' (direct, through the public addresses) | 'relay' (TURN) | null
  async path(){if(this.viaRelay)return'relay';try{const rs=await this.pc.getStats();let sel=null;const cs={};
    rs.forEach(r=>{if(r.type==='candidate-pair'&&(r.nominated||r.selected)&&r.state==='succeeded')sel=r;if(r.type==='local-candidate'||r.type==='remote-candidate')cs[r.id]=r;});
    if(!sel)return null;const a=cs[sel.localCandidateId],b=cs[sel.remoteCandidateId];const ty=[a&&a.candidateType,b&&b.candidateType];
    return ty.includes('relay')?'relay':ty.every(t=>t==='host')?'lan':'internet';}catch(e){return null;}}
  async hostCreate(){
    if(typeof RTCPeerConnection==='undefined')throw new Error('このブラウザはWebRTCに対応していません');
    this.inviteId=ADB.uid();this.used=false;this.role=0;this.rk=ADB.MqttLink&&ADB.MqttLink.supported()?ADB.MqttLink.newKey():null;const pc=this._pc();this._bind(pc.createDataChannel('adb',{ordered:true}));
    this.setState('offer_wait');await pc.setLocalDescription(await pc.createOffer());const sdp=await this._gather(pc);
    return'ADB1.'+b64e({v:PROTO,type:'offer',inviteId:this.inviteId,expiresAt:Date.now()+TTL,sdp,rk:this.rk||undefined});}
  async hostAccept(code){
    const o=Net.parse(code,'answer');if(o.inviteId!==this.inviteId)throw new Error('この応答コードは現在の招待に対応していません');if(this.used)throw new Error('この招待は使用済みです');
    this.used=true;this.setState('connecting');this._armRelay();await this.pc.setRemoteDescription({type:'answer',sdp:o.sdp});}
  async guestJoin(code){
    if(typeof RTCPeerConnection==='undefined')throw new Error('このブラウザはWebRTCに対応していません');
    const o=Net.parse(code,'offer');this.inviteId=o.inviteId;this.role=1;this.rk=ADB.MqttLink&&ADB.MqttLink.validKey(o.rk)?o.rk:null;const pc=this._pc();pc.ondatachannel=e=>this._bind(e.channel);
    this.setState('connecting');
    const sp=splitCandidates(o.sdp);
    await pc.setRemoteDescription({type:'offer',sdp:sp.sdp});await pc.setLocalDescription(await pc.createAnswer());
    const sdp=await this._gather(pc);                                            // finish OUR gathering first ...
    for(const c of sp.cands){try{await pc.addIceCandidate(c);}catch(e){}}        // ... and only then hand over the host's candidates
    this.setState('answer_wait');this._armRelay();return'ADB1.'+b64e({v:PROTO,type:'answer',inviteId:o.inviteId,expiresAt:Date.now()+TTL,sdp});}
  static parse(code,type){
    code=String(code||'').trim().replace(/\s+/g,'');if(!code.startsWith('ADB1.'))throw new Error('コードの形式が正しくありません(ADB1.で始まります)');
    let o;try{o=b64d(code.slice(5));}catch(e){throw new Error('コードを読み取れません。コピーの欠けがないか確認してください');}
    if(!o||o.v!==PROTO)throw new Error('バージョンが一致しません');if(o.type!==type)throw new Error(type==='offer'?'これは招待コードではありません':'これは応答コードではありません');
    if(typeof o.sdp!=='string'||o.sdp.length>20000||typeof o.inviteId!=='string')throw new Error('コードの内容が不正です');
    if(Date.now()>o.expiresAt)throw new Error('コードの有効期限(10分)が切れています。再発行してください');return o;}
}
ADB.Net=Net;
})(window);
