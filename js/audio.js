// ===== ARCANA DUEL BOX audio: every sound is synthesized with WebAudio (no audio files) =====
(function(G){
const ADB=G.ADB;
const mtof=m=>440*Math.pow(2,(m-69)/12);
const SC={ // BGM scenes: tempo, key, chord roots (scale degrees), instruments
 menu:{bpm:78,root:57,scale:[0,2,3,5,7,8,10],prog:[0,5,3,4],pad:.05,bass:[0,8],arp:[0,2,1,2,0,2,1,3],arpV:.06,arpT:'triangle',mel:1,melV:.07,melT:'sine',dens:.45,seed:11,drums:0},
 rune:{bpm:100,root:60,scale:[0,2,4,7,9],prog:[0,3,4,0],pad:.045,bass:[0,6,8,14],arp:[0,1,2,1,3,2,1,2],arpV:.07,arpT:'triangle',mel:1,melV:.085,melT:'triangle',dens:.5,seed:5,drums:1},
 eclipse:{bpm:90,root:50,scale:[0,2,3,5,7,8,10],prog:[0,6,5,6],pad:.05,bass:[0,3,8,11],arp:[0,2,1,3,0,2,4,2],arpV:.06,arpT:'sine',mel:1,melV:.07,melT:'triangle',dens:.4,seed:9,drums:1},
 fallen:{bpm:128,root:52,scale:[0,2,3,5,7,8,10],prog:[0,5,3,6],pad:.035,bass:[0,3,6,8,11,14],arp:[0,1,2,3,2,1,4,3],arpV:.05,arpT:'square',mel:1,melV:.05,melT:'square',dens:.55,seed:3,drums:2,arp16:1},
 astral:{bpm:92,root:62,scale:[0,2,4,6,7,9,11],prog:[0,4,5,3],pad:.045,bass:[0,8],arp:[0,2,4,2,1,3,2,0],arpV:.06,arpT:'triangle',mel:1,melV:.08,melT:'sine',dens:.5,seed:21,drums:1}
};
function degNote(sc,d){const n=sc.scale.length;return sc.root+sc.scale[((d%n)+n)%n]+12*Math.floor(d/n);}
Object.values(SC).forEach(sc=>{let r=sc.seed*9301+49297,deg=2;const rnd=()=>{r=(r*9301+49297)%233280;return r/233280;};sc.motif=[];
  for(let i=0;i<32;i++){if(rnd()<sc.dens){deg=Math.max(-2,Math.min(9,deg+Math.floor(rnd()*5)-2));sc.motif.push(deg);}else sc.motif.push(null);}});
const Aud=ADB.snd={ctx:null,vb:ADB.store.get('vbgm',0.5),vs:ADB.store.get('vse',0.8),muted:ADB.store.get('mute',false),want:null,sceneName:null,timer:null,step:0,next:0,_last:{},
  get vol(){return this.vs;},
  ensure(){try{if(!this.ctx){const C=G.AudioContext||G.webkitAudioContext;if(!C)return false;const c=this.ctx=new C();
      this.master=c.createGain();this.bg=c.createGain();this.se=c.createGain();const comp=c.createDynamicsCompressor();
      this.bg.connect(this.master);this.se.connect(this.master);this.master.connect(comp);comp.connect(c.destination);
      const b=c.createBuffer(1,c.sampleRate,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;this.nbuf=b;this.apply();}
    if(this.ctx.state==='suspended')this.ctx.resume();return true;}catch(e){return false;}},
  apply(){if(!this.ctx)return;const m=this.muted?0:1,t=this.ctx.currentTime;this.bg.gain.setTargetAtTime(this.vb*0.55*m,t,0.05);this.se.gain.setTargetAtTime(this.vs*0.9*m,t,0.05);},
  setVol(k,v){if(k==='bgm'){this.vb=v;ADB.store.set('vbgm',v);}else{this.vs=v;ADB.store.set('vse',v);}this.apply();},
  setMute(m){this.muted=m;ADB.store.set('mute',m);this.apply();if(ADB.voice)ADB.voice.sync();},
  tone(f,d,ty,g,t,o){const c=this.ctx;if(!c)return;o=o||{};const osc=c.createOscillator(),gn=c.createGain();osc.type=ty||'sine';osc.frequency.setValueAtTime(f,t);
    if(o.to)osc.frequency.exponentialRampToValueAtTime(Math.max(20,o.to),t+d);gn.gain.setValueAtTime(0.0001,t);gn.gain.exponentialRampToValueAtTime(Math.max(0.0003,g),t+(o.att||0.006));
    gn.gain.exponentialRampToValueAtTime(0.0001,t+d);osc.connect(gn);gn.connect(o.dest||this.se);osc.start(t);osc.stop(t+d+0.05);},
  noise(d,g,t,f,ty,dest){const c=this.ctx;if(!c)return;const s=c.createBufferSource(),fl=c.createBiquadFilter(),gn=c.createGain();s.buffer=this.nbuf;fl.type=ty||'bandpass';fl.frequency.value=f||2000;
    gn.gain.setValueAtTime(Math.max(0.0003,g),t);gn.gain.exponentialRampToValueAtTime(0.0001,t+d);s.connect(fl);fl.connect(gn);gn.connect(dest||this.se);s.start(t,Math.random()*0.5);s.stop(t+d+0.05);},
  duck(sec){if(!this.ctx)return;const t=this.ctx.currentTime,m=this.muted?0:1;this.bg.gain.setTargetAtTime(this.vb*0.12*m,t,0.04);this.bg.gain.setTargetAtTime(this.vb*0.55*m,t+sec,0.4);},
  play(n,a,d){if(!this.ensure()||this.muted||this.vs<=0)return;const now=performance.now();
    if((n==='click'||n==='fmove'||n==='place'||n==='lock')&&now-(this._last[n]||0)<(n==='click'?70:35))return;this._last[n]=now;
    const f=SE[n]||SE.click;try{f(a,this.ctx.currentTime+(d||0),this);}catch(e){}},
  tick(i,total){this.play('tick',i);},
  // ---- BGM ----
  scene(name){this.want=name;if(!this.ctx||this.ctx.state!=='running')return;this._start(name);},
  unlock(){if(!this.ensure())return;const go=()=>{if(this.want)this._start(this.want);};if(this.ctx.state==='running')go();else this.ctx.resume().then(go,()=>{});},
  _start(name){if(this.sceneName===name&&this.timer)return;this.sceneName=name;this.step=0;this.next=this.ctx.currentTime+0.12;if(!this.timer)this.timer=setInterval(()=>this._tick(),60);},
  _tick(){const c=this.ctx;if(!c||c.state!=='running')return;const sc=SC[this.sceneName];if(!sc)return;const sec=60/sc.bpm/4;
    while(this.next<c.currentTime+0.35){this._step(this.step,this.next,sc,sec);this.next+=sec;this.step++;}},
  _step(st,t,sc,sec){const bar=Math.floor(st/16),s=st%16,B=this.bg;const deg=sc.prog[bar%sc.prog.length];
    const root=degNote(sc,deg),third=degNote(sc,deg+2),fifth=degNote(sc,deg+4);
    if(s===0)[root-12,third-12,fifth-12].forEach(m=>this.tone(mtof(m),sec*15,'sine',sc.pad,t,{att:.6,dest:B}));
    if(sc.bass.includes(s))this.tone(mtof(root-24),sec*2.4,'triangle',.22,t,{dest:B});
    const a=sc.arp[s%sc.arp.length];if(a!=null&&(s%2===0||sc.arp16))this.tone(mtof([root,third,fifth,root+12,third+12][a%5]+12),sec*1.7,sc.arpT,sc.arpV,t,{dest:B});
    if(sc.mel&&bar%4>=1){const d=sc.motif[(bar%2)*16+s];if(d!=null)this.tone(mtof(degNote(sc,d)+12),sec*2.6,sc.melT,sc.melV,t,{dest:B});}
    if(sc.drums){const dr=sc.drums;if(s===0||s===8||(dr>1&&(s===4||s===12)))this.tone(125,.14,'sine',dr>1?.32:.22,t,{to:45,dest:B});
      if(s%2===1||dr>1)this.noise(.03,dr>1?.07:.05,t,7500,'highpass',B);if(dr>1&&(s===4||s===12))this.noise(.12,.12,t,1900,'bandpass',B);}}
};
const T=(f,d,ty,g,t,o)=>Aud.tone(f,d,ty,g,t,o),N=(d,g,t,f,ty)=>Aud.noise(d,g,t,f,ty);
const SE={
 click:(a,t)=>T(720,.05,'triangle',.22,t),
 pick:(a,t)=>{T(420,.07,'triangle',.22,t);T(630,.05,'sine',.1,t+.02);},
 place:(a,t)=>{T(170,.1,'sine',.55,t,{to:105});N(.05,.35,t,2400,'bandpass');T(a&&a.hi?640:430,.06,'triangle',.15,t);},      // stone / symbol set on the board
 drop:(a,t)=>{const i=a|0;T(480+Math.min(i,14)*34,.08,'triangle',.3,t);N(.03,.2,t,3500,'bandpass');},                        // rune gem into a pocket
 goal:(a,t)=>{T(988,.3,'sine',.3,t);T(1318,.4,'sine',.22,t+.07);T(1760,.45,'sine',.14,t+.14);},
 capture:(a,t)=>{N(.25,.3,t,1200,'lowpass');[392,523,659,784].forEach((f,i)=>T(f,.18,'triangle',.22,t+i*.06));},
 heavy:(a,t)=>{T(90,.32,'sine',.8,t,{to:52});N(.1,.3,t,500,'lowpass');},
 boom:(a,t)=>{N(.55,.9,t,900,'lowpass');T(72,.5,'sawtooth',.4,t,{to:30});},
 extra:(a,t)=>{T(660,.1,'square',.16,t);T(880,.16,'square',.16,t+.09);},
 mana:(a,t)=>[523,659,784,1047,1319].forEach((f,i)=>T(f,.28,'sine',.22,t+i*.05)),
 skill:(a,t)=>{T(330,.5,'sawtooth',.14,t,{to:990});T(990,.3,'sine',.24,t+.12);T(1480,.38,'sine',.15,t+.2);},
 flip:(a,t)=>{const i=a|0;T(380+i*48,.09,'square',.12,t);T(760+i*62,.07,'triangle',.13,t+.03);},
 special:(a,t)=>{T(520,.1,'square',.16,t);T(780,.14,'square',.16,t+.07);T(1040,.22,'sine',.18,t+.14);},
 slide:(a,t)=>{N(.14,.24,t,1800,'bandpass');T(260,.12,'triangle',.2,t,{to:380});},
 swap:(a,t)=>{T(500,.13,'triangle',.22,t,{to:820});T(820,.13,'triangle',.22,t+.1,{to:500});},
 phantom:(a,t)=>{T(300,.5,'sine',.22,t,{to:640});N(.4,.15,t,2000,'bandpass');},
 vanish:(a,t)=>T(720,.4,'sine',.2,t,{to:180}),
 trapset:(a,t)=>{T(210,.08,'square',.12,t);T(150,.1,'square',.1,t+.07);},
 trap:(a,t)=>{N(.3,.45,t,2500,'bandpass');T(1200,.3,'sawtooth',.2,t,{to:100});T(90,.35,'square',.3,t+.05);},
 fieldlock:(a,t)=>{T(240,.1,'square',.2,t);T(320,.1,'square',.2,t+.09);N(.08,.3,t+.12,1500,'bandpass');},
 pass:(a,t)=>T(300,.14,'sine',.2,t,{to:220}),
 fmove:(a,t)=>T(310,.03,'square',.1,t),
 rot:(a,t)=>{T(540,.05,'square',.14,t);T(780,.06,'square',.12,t+.04);},
 hard:(a,t)=>{T(145,.15,'sine',.65,t,{to:70});N(.06,.3,t,1500,'lowpass');},
 lock:(a,t)=>{T(250,.07,'square',.22,t);N(.04,.25,t,3000,'highpass');},
 connect:(a,t)=>{const c=Math.max(1,Math.min(a|0,6)),base=392*Math.pow(1.0595,c*2);T(120,.25,'sawtooth',.2,t,{to:900});            // electric zap, then a rising arpeggio (higher with each chain)
   [0,4,7,12,16].forEach((s,i)=>T(base*Math.pow(2,s/12),.12,'square',.14,t+.05+i*.045));N(.2,.12,t,6000,'highpass');},
 clear:(a,t)=>SE.connect(1,t),
 attack:(a,t)=>T(1400,.24,'sawtooth',.16,t,{to:200}),
 garbage:(a,t)=>{T(82,.32,'square',.3,t,{to:50});N(.22,.35,t,300,'lowpass');},
 alarm:(a,t)=>{T(880,.12,'square',.12,t);T(660,.12,'square',.12,t+.14);},
 warn:(a,t)=>T(1000,.06,'square',.12,t),
 tick:(a,t)=>{const i=a|0;T(560+(i%4)*110,.04,'square',.13,t);N(.02,.1,t,4000,'highpass');},
 decide:(a,t,A)=>{T(90,.5,'sine',.75,t,{to:58});[523,659,784,1047].forEach(f=>T(f,.75,'triangle',.22,t));[1568,2093].forEach((f,i)=>T(f,.3,'sine',.13,t+.1+i*.08));A.duck(1.6);},
 win:(a,t,A)=>{[523,659,784,1047,784,1047,1319].forEach((f,i)=>T(f,.3,'triangle',.25,t+i*.11));[262,330,392].forEach(f=>T(f,1.1,'sine',.14,t+.5));A.duck(2.4);},
 lose:(a,t,A)=>{[392,370,349,294].forEach((f,i)=>T(f,.42,'sine',.22,t+i*.2));A.duck(2);},
 err:(a,t)=>{T(150,.15,'sawtooth',.18,t);T(120,.2,'sawtooth',.18,t+.1);},
 cutin:(a,t)=>{N(.4,.55,t,3200,'bandpass');T(200,.45,'sawtooth',.3,t+.14,{to:55});[392,523,659].forEach((f,i)=>T(f,.5,'triangle',.18,t+.2+i*.03));},
 online:(a,t)=>[659,880,1175].forEach((f,i)=>T(f,.22,'triangle',.2,t+i*.08))
};
// browsers only allow audio after a gesture: unlock on the first touch / click / key
// (iOS Safari only unlocks audio on touchend / click, so those are listened to as well)
['pointerdown','keydown','touchstart','touchend','click'].forEach(ev=>G.addEventListener(ev,()=>Aud.unlock(),{capture:true,passive:true}));
G.document.addEventListener('visibilitychange',()=>{const c=Aud.ctx;if(!c)return;if(document.hidden)c.suspend();else c.resume();});
})(window);
