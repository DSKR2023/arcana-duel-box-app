(function(G){
const ADB=G.ADB,h=ADB.h,A_=ADB.astral;const U=ADB.ui.astral=ADB.ui.astral_cross={};
let S={rev:-1,turn:-1,sp:null,mode:null,sel:[],dirFor:null};
U.setup=(r,ed,on)=>h('div',null,ADB.seg('盤面サイズ',[3,4,5,6].map(v=>({v,t:v+'×'+v})),r.n,v=>on({n:v,L:Math.min(r.L,v)}),ed),
  r.n>=5?h('div',{class:'mut'},'この盤面サイズでは、全体の5分制限はありません(それぞれの持ち時間だけで進みます)。'):null,
  ADB.seg('勝利ライン',[3,4,5].filter(v=>v<=r.n),r.L,v=>on({L:v}),ed),ADB.tog('寿命ルール',r.life,v=>on({life:v}),ed),
  ADB.tog('鍵(アンカー)',r.anchor,v=>on({anchor:v}),ed),ADB.tog('矢印(プッシュ)',r.push,v=>on({push:v}),ed),ADB.tog('幻影(ファントム)',r.phantom,v=>on({phantom:v}),ed),ADB.tog('罠(封印)',r.trap,v=>on({trap:v}),ed),ADB.tog('固有スキル',r.skills,v=>on({skills:v}),ed));
U.summary=r=>`${r.n}×${r.n}・${r.L}目 / 寿命${r.life?'ON':'OFF'} / 特殊:${[r.anchor&&'鍵',r.push&&'矢印',r.phantom&&'幻影',r.trap&&'罠'].filter(Boolean).join('')||'なし'} / スキル${r.skills?'ON':'OFF'}`;
U.hud=(s,seat)=>{const sp=s.sp[seat];return{mana:null,lines:[seat===0?'○':'×',`特殊${sp.anchor+sp.push+sp.phantom+sp.trap}${s.rules.skills?' / スキル'+s.sk[seat]:''}`]};};
function winCells(s){const n=s.n,L=s.L,out=new Set();if(!s.over||s.winner<0)return out;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)for(const[dx,dy]of[[1,0],[0,1],[1,1],[1,-1]]){const cs=[];for(let k=0;k<L;k++){const nx=x+dx*k,ny=y+dy*k;if(nx<0||ny<0||nx>=n||ny>=n)break;const c=s.c[ny*n+nx];if(!c||c.o!==s.winner)break;cs.push(ny*n+nx);}
    if(cs.length===L)cs.forEach(i=>out.add(i));}return out;}
U.render=function(ctx){
  const s=ctx.s,A=ctx.act,n=s.n;
  if(S.rev!==s.rev||S.turn!==s.turn)S={rev:s.rev,turn:s.turn,sp:null,mode:null,sel:[],dirFor:null};
  const m=s.moveNo+1;const ch=A>=0?s.chars[A]:null;const win=winCells(s);
  const myTrap=new Set(s.traps.filter(t=>ctx.replay||(A>=0?t.o===A:t.o===ctx.vs)).map(t=>t.pos));
  const g=h('div',{class:'grid',style:{gridTemplateColumns:`repeat(${n},1fr)`,gridTemplateRows:`repeat(${n},1fr)`,position:'relative'}});
  const okCell=i=>{
    if(A<0)return false;const c=s.c[i];
    if(S.mode==='chrono')return false;
    if(S.mode==='nox')return S.sel.length===0?(c&&c.o===A&&c.k!=='a'):(c&&c.o===1-A&&c.k==='n');
    if(S.mode==='gear')return !c&&!A_.sealedNow(s,i)&&!S.sel.includes(i);
    if(S.mode==='sion')return S.sel.length===0?(c&&c.o===A&&c.k!=='a'&&A_.slides(s,A).some(q=>q.from===i)):A_.slides(s,A).some(q=>q.from===S.sel[0]&&q.to===i);
    if(S.sp==='phantom')return !!c&&c.o===1-A&&c.k==='n';
    if(S.sp==='push')return A_.check(s,{t:'place',pos:i,sp:'push',dir:[1,0]})===null||[[1,0],[0,1],[-1,0],[0,-1]].some(d=>A_.check(s,{t:'place',pos:i,sp:'push',dir:d})===null);
    return !c&&!A_.sealedNow(s,i)&&!myTrap.has(i);};
  for(let i=0;i<n*n;i++){
    const c=s.c[i];const ok=okCell(i);const seal=s.seals.find(z=>z.pos===i&&z.to>s.moveNo);
    const b=h('button',{class:'cell'+(ok?' ok':'')+(seal?' seal':'')+(win.has(i)?' win':'')+(S.sel.includes(i)?' sel':''),disabled:!ok,'aria-label':`${i%n+1}列${((i/n)|0)+1}行`,onclick:()=>{ADB.snd.play('click');
      if(S.mode==='nox'){S.sel.push(i);if(S.sel.length===2)ctx.submit({t:'skill',k:'nox',a:S.sel[0],b:S.sel[1]});else ctx.refresh();return;}
      if(S.mode==='gear'){S.sel.push(i);if(S.sel.length===2)ctx.submit({t:'skill',k:'gear',cells:S.sel.slice()});else ctx.refresh();return;}
      if(S.mode==='sion'){S.sel.push(i);if(S.sel.length===2)ctx.submit({t:'slide',from:S.sel[0],to:i});else ctx.refresh();return;}
      if(S.sp==='push'){S.dirFor=i;ctx.refresh();return;}
      ctx.submit({t:'place',pos:i,sp:S.sp||undefined});}});
    if(c){const sch=c.exp>0;b.append(h('span',{class:'sym s'+c.o+(sch?' sch':'')+(c.k==='f'?' ph':'')},c.o===0?'○':'×'));
      if(c.k==='a')b.append(h('span',{class:'tag'},'鍵'));if(c.k==='f')b.append(h('span',{class:'tag'},'幻'));
      if(sch&&s.rules.life)b.append(h('span',{class:'tag b'},'消滅予定'));}
    if(seal)b.append(h('span',{class:'tag b'},'封鎖 '+(seal.to-s.moveNo)));
    if(myTrap.has(i))b.append(h('span',{class:'tag'},'罠'));
    g.append(b);}
  if(S.dirFor!=null){const i=S.dirFor;const ov=h('div',{class:'dirs'});
    const D={1:[0,-1,'↑'],3:[-1,0,'←'],5:[1,0,'→'],7:[0,1,'↓']};
    const x=i%n,y=(i/n)|0;
    // position overlay over the cell approx: use modal-like panel instead
    const bar=h('div',{class:'actions'},h('span',{class:'mut'},'押す方向:'),...Object.values(D).map(([dx,dy,t])=>h('button',{class:'btn sm',disabled:A_.check(s,{t:'place',pos:i,sp:'push',dir:[dx,dy]})!==null,onclick:()=>ctx.submit({t:'place',pos:i,sp:'push',dir:[dx,dy]})},t)),h('button',{class:'btn sm',onclick:()=>{S.dirFor=null;ctx.refresh();}},'戻る'));
    ctx._extra=bar;}
  const ctl=h('div',{class:'col',style:{alignItems:'center'}});
  if(ctx._extra){ctl.append(ctx._extra);ctx._extra=null;}
  if(A>=0&&S.dirFor==null){
    const sp=s.sp[A];const row=h('div',{class:'actions'});
    const mk=(k,t,cnt,en)=>en&&cnt>0&&row.append(h('button',{class:'btn sm'+(S.sp===k?' on':''),onclick:()=>{S.sp=S.sp===k?null:k;S.mode=null;S.sel=[];ctx.refresh();}},t));
    row.append(h('button',{class:'btn sm'+(!S.sp&&!S.mode?' on':''),onclick:()=>{S.sp=null;S.mode=null;S.sel=[];ctx.refresh();}},'通常'));
    mk('anchor','鍵',sp.anchor,s.rules.anchor);mk('push','矢印',sp.push,s.rules.push);mk('phantom','幻影',sp.phantom,s.rules.phantom);mk('trap','罠',sp.trap,s.rules.trap);
    ctl.append(row);
    if(s.rules.skills&&s.sk[A]){const nm=ADB.CHARS[ch].skills.astral;
      ctl.append(h('button',{class:'btn'+(S.mode?' on':''),onclick:()=>{
        if(S.mode){S.mode=null;S.sel=[];ctx.refresh();return;}
        if(ch==='chrono'){if(A_.check(s,{t:'skill',k:ch}))ADB.toast('対象がありません');else{ADB.snd.play('skill');ctx.submit({t:'skill',k:ch});}return;}
        ADB.snd.play('skill');S.mode=ch;S.sp=null;S.sel=[];ctx.refresh();}},S.mode?'スキルをやめる':`スキル:${nm[0]}`));
      if(!S.mode)ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1]));}
    if(S.mode==='nox')ctl.append(ADB.ui.kit.skillNote(ADB.CHARS[ch].skills.astral[0],ADB.CHARS[ch].skills.astral[1],[(S.sel.length?'':'▶ ')+'自分の記号(鍵以外)を選択',(S.sel.length?'▶ ':'')+'入れ替える相手の通常記号を選択']));
    if(S.mode==='gear')ctl.append(ADB.ui.kit.skillNote(ADB.CHARS[ch].skills.astral[0],ADB.CHARS[ch].skills.astral[1],[`▶ ロックする空きマスを選択(${S.sel.length}/2)`]));
    if(S.mode==='sion')ctl.append(ADB.ui.kit.skillNote(ADB.CHARS[ch].skills.astral[0],ADB.CHARS[ch].skills.astral[1],[(S.sel.length?'':'▶ ')+'動かす自分の記号を選択(手番を消費)',(S.sel.length?'▶ ':'')+'移動先の隣接空きマスを選択']));
    if(S.sp==='trap')ctl.append(h('div',{class:'banner'},'罠:相手には見えません。踏まれると相手の手番を消費'));
    if(S.sp==='phantom')ctl.append(h('div',{class:'banner'},'幻影:相手の通常記号を消して置く(2手で消滅)'));
    if(S.sp==='push')ctl.append(h('div',{class:'banner'},'矢印:置いたあと、隣の記号を1マス押します'));
    if(s.rules.life)ctl.append(h('div',{class:'mut'},`寿命:通常記号は各自${s.n}個まで。超えると最古が消滅予定(薄く表示)`));
  }
  return{el:h('div',{style:{width:'100%',display:'flex',justifyContent:'center'}},g),ctl};
};
})(window);
