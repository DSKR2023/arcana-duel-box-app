(function(G){
const ADB=G.ADB;const PROTO=1,TTL=10*60*1000;
const b64e=o=>{const j=JSON.stringify(o);const bytes=new TextEncoder().encode(j);let s='';bytes.forEach(b=>s+=String.fromCharCode(b));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const b64d=t=>{t=t.replace(/-/g,'+').replace(/_/g,'/');while(t.length%4)t+='=';const s=atob(t);const b=new Uint8Array(s.length);for(let i=0;i<s.length;i++)b[i]=s.charCodeAt(i);return JSON.parse(new TextDecoder().decode(b));};
function waitIce(pc,ms){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(()=>{pc.removeEventListener('icegatheringstatechange',f);res();},ms);
  const f=()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);pc.removeEventListener('icegatheringstatechange',f);res();}};pc.addEventListener('icegatheringstatechange',f);});}
class Net{
  constructor(h){this.h=h||{};this.pc=null;this.ch=null;this.state='none';this.inviteId=null;this.lastPong=0;this.rtt=0;this.hb=null;this.used=false;}
  setState(s,info){this.state=s;this.h.onstate&&this.h.onstate(s,info);}
  // iceServers is empty by default (LAN only, nothing leaves the machine). With the "internet" option the app passes public STUN servers in h.ice.
  _pc(){const pc=new RTCPeerConnection({iceServers:this.h.ice||[]});this.pc=pc;
    pc.onconnectionstatechange=()=>{const s=pc.connectionState;if(s==='failed'||s==='closed'||s==='disconnected'){if(this.state!=='closed'&&this.state!=='none'){this._lost();}}};return pc;}
  _bind(ch){this.ch=ch;ch.onopen=()=>{this.lastPong=Date.now();this.setState('connected');this.hb=setInterval(()=>{if(ch.readyState==='open'){this.send({t:'ping',at:Date.now()});if(Date.now()-this.lastPong>20000)this._lost();}},4000);this.h.onopen&&this.h.onopen();};
    ch.onclose=()=>this._lost();ch.onerror=()=>{};
    ch.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}if(m.t==='ping'){this.send({t:'pong',at:m.at});return;}if(m.t==='pong'){this.lastPong=Date.now();this.rtt=Date.now()-m.at;return;}this.h.onmessage&&this.h.onmessage(m);};}
  _lost(){if(this.state==='lost'||this.state==='closed'||this.state==='none')return;clearInterval(this.hb);this.setState('lost');this.h.onclose&&this.h.onclose();}
  send(o){try{if(this.ch&&this.ch.readyState==='open'){this.ch.send(JSON.stringify(o));return true;}}catch(e){}return false;}
  close(){this.state='closed';clearInterval(this.hb);try{this.ch&&this.ch.close();}catch(e){}try{this.pc&&this.pc.close();}catch(e){}this.setState('closed');}
  async hostCreate(){
    if(typeof RTCPeerConnection==='undefined')throw new Error('このブラウザはWebRTCに対応していません');
    this.inviteId=ADB.uid();this.used=false;const pc=this._pc();this._bind(pc.createDataChannel('adb',{ordered:true}));
    this.setState('offer_wait');await pc.setLocalDescription(await pc.createOffer());await waitIce(pc,4500);
    return'ADB1.'+b64e({v:PROTO,type:'offer',inviteId:this.inviteId,expiresAt:Date.now()+TTL,sdp:pc.localDescription.sdp});}
  async hostAccept(code){
    const o=Net.parse(code,'answer');if(o.inviteId!==this.inviteId)throw new Error('この応答コードは現在の招待に対応していません');if(this.used)throw new Error('この招待は使用済みです');
    this.used=true;this.setState('connecting');await this.pc.setRemoteDescription({type:'answer',sdp:o.sdp});}
  async guestJoin(code){
    if(typeof RTCPeerConnection==='undefined')throw new Error('このブラウザはWebRTCに対応していません');
    const o=Net.parse(code,'offer');this.inviteId=o.inviteId;const pc=this._pc();pc.ondatachannel=e=>this._bind(e.channel);
    this.setState('connecting');await pc.setRemoteDescription({type:'offer',sdp:o.sdp});await pc.setLocalDescription(await pc.createAnswer());await waitIce(pc,4500);
    this.setState('answer_wait');return'ADB1.'+b64e({v:PROTO,type:'answer',inviteId:o.inviteId,expiresAt:Date.now()+TTL,sdp:pc.localDescription.sdp});}
  static parse(code,type){
    code=String(code||'').trim().replace(/\s+/g,'');if(!code.startsWith('ADB1.'))throw new Error('コードの形式が正しくありません(ADB1.で始まります)');
    let o;try{o=b64d(code.slice(5));}catch(e){throw new Error('コードを読み取れません。コピーの欠けがないか確認してください');}
    if(!o||o.v!==PROTO)throw new Error('バージョンが一致しません');if(o.type!==type)throw new Error(type==='offer'?'これは招待コードではありません':'これは応答コードではありません');
    if(typeof o.sdp!=='string'||o.sdp.length>20000||typeof o.inviteId!=='string')throw new Error('コードの内容が不正です');
    if(Date.now()>o.expiresAt)throw new Error('コードの有効期限(10分)が切れています。再発行してください');return o;}
}
ADB.Net=Net;
})(window);
