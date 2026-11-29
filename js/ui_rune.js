(function(G){
const ADB=G.ADB,h=ADB.h,R=ADB.rune;const U=ADB.ui.rune={};
let S={rev:-1,turn:-1,skill:null,step:0,p:{}};
U.setup=(r,ed,on)=>h('div',null,
  ADB.seg('片側のポケット数',[3,4,5,6,7,8,9,10],r.N,v=>on({N:v}),ed),
  ADB.seg('初期石数(各ポケット)',[1,2,3,4,5,6],r.K,v=>on({K:v}),ed),
  ADB.tog('黒(重石)',r.black,v=>on({black:v}),ed),ADB.tog('赤(爆弾)',r.red,v=>on({red:v}),ed),ADB.tog('青(複製)',r.blue,v=>on({blue:v}),ed),
  ADB.tog('固有スキル',r.skills,v=>on({skills:v}),ed),
  ADB.tog('ミラーボーナス(上下の穴の石数がそろうと得点)',r.bonus!==false,v=>on({bonus:v}),ed),
  h('div',{class:'gold'},`合計${r.N*2+2}穴 / 初期石${r.N*r.K*2}個(両陣)`));
U.summary=r=>`片側${r.N}穴・初期${r.K}個 / 黒${r.black?'○':'×'}赤${r.red?'○':'×'}青${r.blue?'○':'×'} / スキル${r.skills?'ON':'OFF'} / ミラーボーナス${r.bonus!==false?'ON':'OFF'}`;
U.hud=(s,seat)=>{const b=s.bonus?s.bonus[seat]:0;return{mana:s.rules.skills?s.mana[seat]:null,lines:[`${R.score(s,seat)}点`+(b?`(ボーナス+${b})`:'')]};};
// gems laid out on rings inside the dish so every stone stays visible
const cluster=(str)=>{const n=Math.min(str.length,16),all=str.length;if(!n)return[];
  const pos=[];const ring=(cnt,R,off)=>{for(let i=0;i<cnt;i++){const a=off+i*2*Math.PI/cnt;pos.push([50+R*Math.cos(a),50+R*Math.sin(a)]);}};
  let sz;
  if(n===1){pos.push([50,52]);sz=46;}else if(n<=7){ring(n,n<=3?17:24,-Math.PI/2+0.4);sz=n===2?42:n===3?38:n<=5?33:30;}
  else{const out=Math.min(n,9);ring(out,29,-Math.PI/2+0.2);ring(n-out,12,0.6);sz=n<=12?25:22;}
  return[...str.slice(0,n)].map((t,i)=>{const g=ADB.gem(t);g.style.cssText=`width:${sz}%;left:${pos[i][0]-sz/2}%;top:${pos[i][1]-sz/2+1}%;z-index:${i}`;return g;});};
const SKH={chrono:['進める穴を選択(配布方向が逆になります)'],nox:['対面と交換する自陣の穴を選択','次に、進める穴を選択'],gear:['防壁を置く自陣の穴を選択','次に、進める穴を選択'],sion:['進める穴を選択','配布後に1石を取る穴を選択','移し先の自陣穴を選択']};
U.render=function(ctx){
  const s=ctx.s,vs=ctx.vs,A=ctx.act;
  if(S.rev!==s.rev||S.turn!==s.turn){S={rev:s.rev,turn:s.turn,skill:null,step:0,p:{}};}
  const N=s.N,top=1-vs;const el=h('div',{class:'rune'});
  const goal=(seat)=>{const gs=s.goal[seat];const show=[...gs.slice(0,30)];
    return h('div',{class:'goal'+(seat===vs?' my':''),'data-c':R.goalCell(s,seat)},h('span',{class:'glab'},seat===vs?'自ゴール':'相手ゴール'),
      h('div',{class:'gpile'},show.map(t=>ADB.gem(t))),h('b',null,R.score(s,seat)+'点'),h('span',{class:'mut'},gs.length+'個'),(s.bonus&&s.bonus[seat]>0)?h('span',{class:'bonus-tag'},'ボーナス+'+s.bonus[seat]):null);};
  const sowOwn=(c)=>{ // click on pocket c belonging to seat A
    const sk=S.skill;const pk=s.p[A][c-(A===0?0:N+1)];
    const send=a=>{const err=R.check(s,a);if(err){ADB.snd.play('err');ADB.toast('その操作はできません');return;}ctx.submit(a);};
    if(!sk){send({t:'move',c});return;}
    const k=sk;
    if(k==='chrono'){send({t:'move',c,sk:{k}});}
    else if(k==='nox'){if(S.step===0){S.p.x=c;S.step=1;ctx.refresh();}else send({t:'move',c,sk:{k,x:S.p.x}});}
    else if(k==='gear'){if(S.step===0){S.p.w=c;S.step=1;ctx.refresh();}else send({t:'move',c,sk:{k,w:S.p.w}});}
    else if(k==='sion'){if(S.step===0){S.p.c=c;S.step=1;ctx.refresh();}else if(S.step===1){S.p.from=c;S.step=2;ctx.refresh();}else send({t:'move',c:S.p.c,sk:{k,from:S.p.from,to:c}});}
  };
  const mk=(seat,i)=>{const c=R.cellOf(s,seat,i);const str=s.p[seat][i];
    let ok=false;if(A===seat){if(!S.skill)ok=str.length>0;else{const st=S.step;ok=S.skill==='nox'||S.skill==='gear'?(st===0?true:str.length>0):S.skill==='sion'?(st===0?str.length>0:st===1?str.length>0:true):str.length>0;}}
    const cls='pk'+(ok?' ok':'')+(s.wall&&s.wall.c===c?' wall':'')+(S.p.x===c||S.p.w===c||S.p.c===c||S.p.from===c?' sel':'');
    const p=h('button',{class:cls,'data-c':c,disabled:!ok,onclick:()=>{ADB.snd.play('click');sowOwn(c);},'aria-label':`穴${i+1} ${str.length}個`},h('span',{class:'cnt'+(str.length?'':' z')},str.length),h('div',{class:'stk'},cluster(str)));
    if(ok&&!S.skill){p.addEventListener('mouseenter',()=>{const r=R.apply(s,{t:'move',c});if(r.err)return;el.querySelectorAll('.pk.prev').forEach(x=>x.classList.remove('prev'));r.ev.filter(e=>e.e==='drop').forEach(e=>{const t=el.querySelector(`[data-c="${e.c}"]`);if(t)t.classList.add('prev');});});
      p.addEventListener('mouseleave',()=>el.querySelectorAll('.prev').forEach(x=>x.classList.remove('prev')));}
    return p;};
  const row=(seat,rev)=>{const g=h('div',{class:'prow',style:{gridTemplateColumns:`repeat(${N},1fr)`}});for(let j=0;j<N;j++)g.append(mk(seat,rev?N-1-j:j));return g;};
  // phones with many pockets: turn the board 90 degrees (opponent column left, mine right; sowing runs counter-clockwise)
  const vert=window.innerWidth<761&&N>=8;
  if(vert){el.classList.add('vert');const colO=h('div',{class:'pcol'}),colM=h('div',{class:'pcol'});
    for(let i=0;i<N;i++)colO.append(mk(top,i));for(let i=N-1;i>=0;i--)colM.append(mk(vs,i));
    el.append(goal(vs),h('div',{class:'rows'},colO,colM),goal(top));}
  else el.append(goal(top),h('div',{class:'rows'},row(top,true),row(vs,false)),goal(vs));
  // controls
  const ctl=h('div',{class:'col',style:{alignItems:'center'}});
  ctl.append(h('div',{class:'lgd'},[['w','白 1点'],['k','黒 2点(重石)'],['r','赤 3点(爆弾)'],['u','青 1点(複製)']].map(([t,l])=>h('span',null,ADB.gem(t),' '+l))));
  const ch=s.chars[A>=0?A:s.turn];
  if(A>=0&&s.rules.skills){
    const can=s.mana[A]>=5;const sk=S.skill;const nm=ADB.CHARS[ch].skills.rune;
    ctl.append(h('div',{class:'actions'},
      h('button',{class:'btn'+(sk?' on':''),disabled:!can&&!sk,onclick:()=>{if(sk){S={rev:s.rev,turn:s.turn,skill:null,step:0,p:{}};}else{S.skill=ch;S.step=0;S.p={};ADB.snd.play('skill');}ctx.refresh();}},sk?'スキルをやめる':`スキル:${nm[0]}(マナ${s.mana[A]}/5)`)));
    if(sk)ctl.append(h('div',{class:'banner'},SKH[ch][S.step]));
    else if(can)ctl.append(h('div',{class:'mut'},nm[1]));
  }
  if(s.wall)ctl.append(h('div',{class:'mut'},'赤枠の穴は防壁:相手の配布が入れません'));
  if(R.bonusOn(s))ctl.append(h('div',{class:'mut',style:{textAlign:'center'}},'ミラーボーナス:最後の石が自陣の穴に止まり、対面(上下)の穴と石数が同じ(2個以上)なら、両方の点数の合計が得点に加算されます(マナにはなりません)'));
  return{el,ctl};
};
})(window);
