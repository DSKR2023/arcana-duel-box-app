(function(G){
const ADB=G.ADB,h=ADB.h,E=ADB.eclipse;const U=ADB.ui.eclipse={};
let S={rev:-1,turn:-1,sp:null,mode:null,from:null};
let Pv={rev:-1,o:null,diff:null};
function diffOf(s){if(Pv.rev!==s.rev){Pv.diff=(Pv.o&&Pv.o.length===s.o.length&&s.rev>Pv.rev)?s.o.map((v,i)=>Pv.o[i]===v?0:(Pv.o[i]===-1?1:(v===-1||v===2?0:2))):s.o.map(()=>0);Pv.o=s.o.slice();Pv.rev=s.rev;}return Pv.diff;}
U.setup=(r,ed,on)=>h('div',null,ADB.seg('盤面サイズ',[6,7,8,9,10,11,12].map(v=>({v,t:v+'×'+v})),r.n,v=>on({n:v}),ed),
  r.n>=11?h('div',{class:'mut'},'この盤面サイズでは、全体の5分制限はありません(それぞれの持ち時間だけで進みます)。'):null,
  ADB.tog('爆弾',r.bomb,v=>on({bomb:v}),ed),ADB.tog('アンカー',r.anchor,v=>on({anchor:v}),ed),ADB.tog('ゴースト',r.ghost,v=>on({ghost:v}),ed),ADB.tog('固有スキル',r.skills,v=>on({skills:v}),ed));
U.summary=r=>`${r.n}×${r.n} / 爆弾${r.bomb?'○':'×'}アンカー${r.anchor?'○':'×'}ゴースト${r.ghost?'○':'×'} / スキル${r.skills?'ON':'OFF'}`;
U.hud=(s,seat)=>{const c=E.counts(s);const sp=s.sp[seat];return{mana:null,lines:[`${c[seat]}個`,`特殊${sp.b+sp.a+sp.g}${s.rules.skills?' / スキル'+s.sk[seat]:''}`]};};
U.render=function(ctx){
  const s=ctx.s,A=ctx.act,n=s.n;
  if(S.rev!==s.rev||S.turn!==s.turn)S={rev:s.rev,turn:s.turn,sp:null,mode:null,from:null};
  const DF=diffOf(s);const legal=A>=0?E.legalPlain(s,A):[];const ghost=A>=0&&S.sp==='g'?E.ghostCells(s,A):[];
  const legalSet=new Set((S.sp==='g'?ghost:legal).map(m=>m.pos));
  const ch=A>=0?s.chars[A]:null;
  const g=h('div',{class:'grid',style:{gridTemplateColumns:`repeat(${n},1fr)`,gridTemplateRows:`repeat(${n},1fr)`}});
  const slideFrom=S.mode==='sion'&&S.from==null?new Set(s.o.map((o,i)=>o===A&&s.k[i]==='n'&&E.slides(s,A).some(m=>m.from===i)?i:-1)):null;
  const slideTo=S.mode==='sion'&&S.from!=null?new Set(E.slides(s,A).filter(m=>m.from===S.from).map(m=>m.to)):null;
  for(let i=0;i<n*n;i++){
    const o=s.o[i];let ok=false,hint=false;
    if(A>=0){
      if(S.mode==='nox')ok=o===1-A&&s.k[i]==='n';
      else if(S.mode==='sion'){ok=S.from==null?slideFrom.has(i):slideTo.has(i);}
      else{ok=legalSet.has(i);hint=ok;}}
    const c=h('button',{class:'cell'+(ok?' ok':'')+(hint?' hint':'')+(o===2?' wall':'')+(s.last[0]===i||s.last[1]===i?' last':'')+(S.from===i?' sel':''),disabled:!ok,'aria-label':`${i%n+1}列${((i/n)|0)+1}行`,
      onclick:()=>{ADB.snd.play('click');
        if(S.mode==='nox'){ctx.submit({t:'skill',k:'nox',pos:i});return;}
        if(S.mode==='sion'){if(S.from==null){S.from=i;ctx.refresh();}else ctx.submit({t:'skill',k:'sion',from:S.from,to:i});return;}
        ctx.submit({t:'move',pos:i,sp:S.sp||undefined});}});
    if(o===0||o===1){const k=s.k[i];const d=DF[i];c.append(h('div',{class:'stone s'+o+(k==='g'?' ghost':'')+(k==='a'?' anchor':'')+(k==='b'?' bomb':'')+(d===1?' drop':d===2?' flip':'')},k==='a'?'鍵':k==='b'?s.bt[i]:k==='g'?'幻':''));}
    g.append(c);}
  const ctl=h('div',{class:'col',style:{alignItems:'center'}});
  if(A>=0){
    const sp=s.sp[A];const row=h('div',{class:'actions'});
    const mk=(k,t,cnt)=>cnt>0&&row.append(h('button',{class:'btn sm'+(S.sp===k?' on':''),onclick:()=>{S.sp=S.sp===k?null:k;S.mode=null;S.from=null;ctx.refresh();}},`${t}`));
    if(s.rules.bomb)mk('b','爆弾',sp.b);if(s.rules.anchor)mk('a','アンカー',sp.a);if(s.rules.ghost)mk('g','ゴースト',sp.g);
    if(row.children.length)ctl.append(row);
    if(s.rules.skills&&s.sk[A]&&ch!=='gear'){
      const nm=ADB.CHARS[ch].skills.eclipse;
      ctl.append(h('div',{class:'actions'},h('button',{class:'btn'+(S.mode?' on':''),onclick:()=>{
        if(S.mode){S.mode=null;S.from=null;ctx.refresh();return;}
        ADB.snd.play('skill');
        if(ch==='chrono'){if(E.check(s,{t:'skill',k:ch})){ADB.toast('対象がありません');return;}ctx.submit({t:'skill',k:ch});}
        else{S.mode=ch;S.sp=null;S.from=null;ctx.refresh();}},},S.mode?'スキルをやめる':`スキル:${nm[0]}`)));
      if(S.mode==='nox')ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1],['▶ 奪う相手の通常石を選択']));
      if(S.mode==='sion')ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1],[S.from==null?'▶ 動かす自分の石を選択':'動かす自分の石を選択済み','移動先の空きマスを選択'].map((x,i)=>(i===(S.from==null?0:1)&&i===1?'▶ '+x:x))));
      if(!S.mode)ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1]+'(1回/ゲーム)'));
    }
    if(E.legalPlain(s,A).length===0&&!s.over){ctl.append(h('div',{class:'banner'},'置ける場所がありません。スキップしてください'+(E.hasAnyMove(s,A)?'(スキルの「戦術移動」を使うこともできます)':'')),h('button',{class:'btn pri',onclick:()=>ctx.submit({t:'pass'})},'⏭ スキップ(次は相手の番)'));}
    if(S.sp==='g')ctl.append(h('div',{class:'banner'},'相手の通常石に上書きして挟みます(次の自手番に消滅)'));
    if(S.sp==='b')ctl.append(h('div',{class:'banner'},'爆弾:3手後に上下左右の相手石を自色へ'));
    if(S.sp==='a')ctl.append(h('div',{class:'banner'},'アンカー:反転されない石'));
  }
  const wrap=h('div',{style:{width:'100%',display:'flex',justifyContent:'center'}},g);
  return{el:wrap,ctl};
};
})(window);
