(function(G){
const ADB=G.ADB,h=ADB.h,R=ADB.rune;const U=ADB.ui.rune={};
let S={rev:-1,turn:-1,skill:null,step:0,p:{}};
U.reset=()=>{S={rev:-1,turn:-1,skill:null,step:0,p:{}};};   // forget a half-chosen skill when a new game starts
U.setup=(r,ed,on)=>h('div',null,
  ed?h('div',{class:'banner'},'はじめての人は、設定を変えずにそのまま「対戦開始」で大丈夫です。'):null,
  ADB.seg('片側の穴の数(多いほど長い試合)',[3,4,5,6,7,8,9,10],r.N,v=>on({N:v}),ed),
  r.N>=9?h('div',{class:'mut'},'この盤面サイズでは、全体の5分制限はありません(それぞれの持ち時間だけで進みます)。'):null,
  ADB.seg('最初に各穴へ入れる石の数',[1,2,3,4,5,6],r.K,v=>on({K:v}),ed),
  ADB.tog('黒石(重石・2点)を入れる',r.black,v=>on({black:v}),ed),ADB.tog('赤石(爆弾・3点)を入れる',r.red,v=>on({red:v}),ed),ADB.tog('青石(複製・1点)を入れる',r.blue,v=>on({blue:v}),ed),
  ADB.tog('固有スキル',r.skills,v=>on({skills:v}),ed),
  ADB.tog('ミラーボーナス(上下の穴の石数がそろうと得点)',r.bonus!==false,v=>on({bonus:v}),ed),
  ADB.tog('捕獲しても石は盤に残し、点数だけ加算する(対面3個以上で最大2点)',r.capkeep!==false,v=>on({capkeep:v}),ed),
  ADB.tog('終局時、残った石を持ち主のゴールへ入れて得点にする(標準はOFF)',r.sweepEnd===true,v=>on({sweepEnd:v}),ed),
  h('div',{class:'gold'},`合計${r.N*2+2}穴 / 初期石${r.N*r.K*2}個(両陣)`));
U.summary=r=>`片側${r.N}穴・初期${r.K}個 / 黒${r.black?'○':'×'}赤${r.red?'○':'×'}青${r.blue?'○':'×'} / スキル${r.skills?'ON':'OFF'} / ミラーボーナス${r.bonus!==false?'ON':'OFF'} / 残り石の回収${r.sweepEnd===true?'ON':'OFF'} / 捕獲${r.capkeep!==false?'は点数のみ(石は残る)':'で石を回収'}`;
U.hud=(s,seat)=>{const b=s.bonus?s.bonus[seat]:0;return{mana:s.rules.skills?s.mana[seat]:null,lines:[`${R.score(s,seat)}点`+(b?`(ボーナス+${b})`:'')]};};
// gems laid out on rings inside the dish so every stone stays visible
const cluster=(str)=>{const n=Math.min(str.length,16),all=str.length;if(!n)return[];
  const pos=[];const ring=(cnt,R,off)=>{for(let i=0;i<cnt;i++){const a=off+i*2*Math.PI/cnt;pos.push([50+R*Math.cos(a),50+R*Math.sin(a)]);}};
  let sz;
  if(n===1){pos.push([50,52]);sz=46;}else if(n<=7){ring(n,n<=3?17:24,-Math.PI/2+0.4);sz=n===2?42:n===3?38:n<=5?33:30;}
  else{const out=Math.min(n,9);ring(out,29,-Math.PI/2+0.2);ring(n-out,12,0.6);sz=n<=12?25:22;}
  return[...str.slice(0,n)].map((t,i)=>{const g=ADB.gem(t);g.style.cssText=`width:${sz}%;left:${pos[i][0]-sz/2}%;top:${pos[i][1]-sz/2+1}%;z-index:${i}`;return g;});};
const SKH={chrono:['進める穴を選択(配布方向が逆になります)'],nox:['対面と丸ごと入れ替える自陣の穴を選択(石は配られず、ゴールにも入りません。手番は終わります)'],gear:['防壁を置く自陣の穴を選択','次に、進める穴を選択'],sion:['進める穴を選択','配布後に1石を取る穴を選択','移し先の自陣穴を選択']};
U.render=function(ctx){
  const s=ctx.s,vs=ctx.vs,A=ctx.act;
  if(S.rev!==s.rev||S.turn!==s.turn){S={rev:s.rev,turn:s.turn,skill:null,step:0,p:{}};}
  const N=s.N,top=1-vs;const el=h('div',{class:'rune'});
  const goal=(seat)=>{const gs=s.goal[seat];const show=[...gs.slice(0,30)];
    return h('div',{class:'goal'+(seat===vs?' my':'')+((ctx.fx&&ctx.fx.pulse&&ctx.fx.pulse.includes(R.goalCell(s,seat)))?' pulse':''),'data-c':R.goalCell(s,seat)},h('span',{class:'glab'},seat===vs?'自分':'相手',h('br'),'ゴール'),
      h('div',{class:'gpile'},show.map(t=>ADB.gem(t))),h('b',null,R.score(s,seat)+'点'),h('span',{class:'mut'},gs.length+'個'),(s.bonus&&s.bonus[seat]>0)?h('span',{class:'bonus-tag'},'ボーナス+'+s.bonus[seat]):null);};
  const sowOwn=(c)=>{ // click on pocket c belonging to seat A
    const sk=S.skill;const pk=s.p[A][c-(A===0?0:N+1)];
    const send=a=>{const err=R.check(s,a);if(err){ADB.snd.play('err');ADB.toast('その操作はできません');return;}ctx.submit(a);};
    if(!sk){send({t:'move',c});return;}
    const k=sk;
    if(k==='chrono'){send({t:'move',c,sk:{k}});}
    else if(k==='nox'){send({t:'move',c,sk:{k,x:c}});}   // one click: this pocket and the facing pocket swap, whole. No sowing, nothing enters a goal, the turn passes.
    else if(k==='gear'){if(S.step===0){S.p.w=c;S.step=1;ctx.refresh();}else send({t:'move',c,sk:{k,w:S.p.w}});}
    else if(k==='sion'){if(S.step===0){S.p.c=c;S.step=1;ctx.refresh();}else if(S.step===1){S.p.from=c;S.step=2;ctx.refresh();}else send({t:'move',c:S.p.c,sk:{k,from:S.p.from,to:c}});}
  };
  const mk=(seat,i)=>{const c=R.cellOf(s,seat,i);const str=s.p[seat][i];
    let ok=false;if(A===seat){if(!S.skill)ok=str.length>0;else{const st=S.step;ok=S.skill==='nox'?(str.length>0||s.p[1-seat][N-1-i].length>0):S.skill==='gear'?(st===0?true:str.length>0):S.skill==='sion'?(st===0?str.length>0:st===1?str.length>0:c!==S.p.from):str.length>0;}}
    const fx=ctx.fx||{};
    const cls='pk'+(ok?' ok':'')+(s.wall&&s.wall.c===c?' wall':'')+(S.p.x===c||S.p.w===c||S.p.c===c||S.p.from===c?' sel':'')
      +(seat===vs?' mine':' theirs')+(fx.pulse&&fx.pulse.includes(c)?' pulse':'')+(fx.flash&&fx.flash.includes(c)?' fl-'+fx.kind:'')+(fx.boom===c?' boom':'');
    const burst=fx.boom===c?h('span',{class:'burst'},[...Array(12)].map((_,k)=>h('i',{style:{'--a':(k*30+(k%3)*7)+'deg','--d':(62+(k*17)%38)+'%'}}))):null;
    const p=h('button',{class:cls,'data-c':c,disabled:!ok,onclick:()=>{ADB.snd.play('click');sowOwn(c);},'aria-label':`穴${i+1} ${str.length}個`},h('span',{class:'cnt'+(str.length?'':' z')},str.length),h('div',{class:'stk'},cluster(str)),burst);
    // hover (mouse): show where the stones will go, numbered in the order they leave (the stone that entered first leaves first)
    const clearPrev=()=>el.querySelectorAll('.prev').forEach(x=>{x.classList.remove('prev');x.removeAttribute('data-n');});
    if(ok&&!S.skill){p.addEventListener('mouseenter',()=>{const r=R.apply(s,{t:'move',c});if(r.err)return;clearPrev();const nums={};
        r.ev.filter(e=>e.e==='drop').forEach((e,k)=>{(nums[e.c]=nums[e.c]||[]).push(k+1);});
        for(const cell in nums){const t=el.querySelector(`[data-c="${cell}"]`);if(t){t.classList.add('prev');t.setAttribute('data-n',nums[cell].join('・'));}}});
      p.addEventListener('mouseleave',clearPrev);}
    return p;};
  const row=(seat,rev)=>{const g=h('div',{class:'prow',style:{gridTemplateColumns:`repeat(${N},1fr)`}});for(let j=0;j<N;j++)g.append(mk(seat,rev?N-1-j:j));return g;};
  // phones with many pockets: turn the board 90 degrees (opponent column left, mine right; sowing runs counter-clockwise)
  const vert=window.innerWidth<761&&N>=8;
  const nm=sd=>String((ctx.players&&ctx.players[sd]&&ctx.players[sd].name)||(sd===vs?'あなた':'相手')).slice(0,10);
  if(vert){el.classList.add('vert');const colO=h('div',{class:'pcol'}),colM=h('div',{class:'pcol'});
    el.style.setProperty('--vk',Math.max(40,Math.min(72,Math.floor((window.innerHeight-270)/N-8)))+'px');   // holes shrink so the whole board fits the screen height
    for(let i=0;i<N;i++)colO.append(mk(top,i));for(let i=N-1;i>=0;i--)colM.append(mk(vs,i));
    el.append(goal(vs),h('div',{class:'rows'},colO,colM),goal(top));}
  else el.append(goal(top),h('div',{class:'rows'},row(top,true),row(vs,false)),goal(vs));
  // controls
  const ctl=h('div',{class:'col',style:{alignItems:'center'}});
  ctl.append(h('div',{class:'rowkey'},h('span',{class:'k theirs'},vert?'左の列 = '+nm(top)+'の穴(下へ進む) ▼':'上の段 = '+nm(top)+'の穴(左へ進む) ◀'),h('span',{class:'k mine'},vert?'▲ 右の列 = '+nm(vs)+'の穴(上へ進む)':'▶ 下の段 = '+nm(vs)+'の穴(右へ進む)')));
  ctl.append(h('div',{class:'lgd'},[['w','白 1点'],['k','黒 2点(重石)'],['r','赤 3点(爆弾)'],['u','青 1点(複製)']].map(([t,l])=>h('span',null,ADB.gem(t),' '+l)),
    h('button',{class:'btn sm',onclick:()=>U.guide()},'ⓘ 石とルールの説明')));
  ctl.append(h('div',{class:'mut center'},vert?'石は反時計回りに1個ずつ進みます(右の列は上へ → 自分のゴール → 左の列は下へ。相手のゴールは飛ばします)':'石は反時計回りに1個ずつ進みます(下の段は右へ → 自分のゴール → 上の段は左へ。相手のゴールは飛ばします)'));
  const ch=s.chars[A>=0?A:s.turn];
  if(A>=0&&s.rules.skills){
    const can=s.mana[A]>=5;const sk=S.skill;const nm=ADB.CHARS[ch].skills.rune;
    ctl.append(h('div',{class:'actions'},
      h('button',{class:'btn'+(sk?' on':''),disabled:!can&&!sk,onclick:()=>{if(sk){S={rev:s.rev,turn:s.turn,skill:null,step:0,p:{}};}else{S.skill=ch;S.step=0;S.p={};ADB.snd.play('skill');}ctx.refresh();}},sk?'スキルをやめる':`スキルを使う:${nm[0]}(マナ${s.mana[A]}/5)`)));
    if(sk)ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1],SKH[ch].map((x,i)=>(i===S.step?'▶ ':'')+x)));
    else ctl.append(ADB.ui.kit.skillNote(nm[0],nm[1]+(can?'':'(マナが5たまると使えます。ゴールに石が入るたびマナ+1)')));
  }
  if(s.wall)ctl.append(h('div',{class:'mut'},'赤枠の穴は防壁:相手の配布が入れません'));
  if(R.bonusOn(s))ctl.append(h('div',{class:'mut center'},'ミラーボーナス:最後の石が自陣の穴に止まり、上下の穴の石数が同じなら加点。空の穴に止まって対面に3個以上あれば捕獲ボーナス(石は残ります。くわしくは ⓘ)'));
  return{el,ctl};
};
// ---- stones + rules guide (opened from the board, also used by the how-to screen text) ----
U.guide=function(){
  const row=(t,name,pts,txt)=>h('div',{class:'gd-row'},h('div',{class:'gd-gem'},ADB.gem(t)),h('div',null,h('b',null,`${name}(${pts}点)`),h('div',{class:'mut'},txt)));
  const m=ADB.modal(h('div',{class:'col guide'},h('div',{class:'row'},h('h3',{class:'grow'},'石とルールの説明'),h('button',{class:'btn sm',onclick:()=>m.remove()},'閉じる')),
    h('h4',null,'石の種類'),
    row('w','白(ふつうの石)',1,'いちばん基本の石。特別な効果はありません。'),
    row('k','黒(重石)',2,'重いので、穴から配るとき、いちばん先に出ます(黒石が何個あっても、白より先)。2点。(黒石だけの穴で、最後の1個が自陣の穴に止まると、その黒石は対面の穴へ送られます)'),
    row('r','赤(爆弾)',3,'最後の1個が赤で、相手の穴に止まると爆発して、その穴の石を全部消します(赤石も消えます)。ゴールに入れば3点。'),
    row('u','青(複製)',1,'ゴールに入るとき、ゴールにある石を1個コピーします(赤→黒→白の順で、あるものを優先)。'),
    h('h4',null,'石の配られ方'),
    h('div',{class:'mut'},'選んだ穴の石を、右隣の穴から反時計回りに1個ずつ配ります。出る順番は、①黒石(重石)がいちばん先、②そのあとは「先に入った石から先に」。いちばん新しい石がいちばん遠くに着きます。自分のゴールには入れ、相手のゴールは飛ばします。'),
    h('div',{class:'mut'},'例:3つ並んだ真ん中の穴に4個あるとき → ①右隣の自分の穴 ②自分のゴール ③相手側の右端の穴 ④その左隣の穴。(PCでは、穴にマウスを重ねると配られる先が数字で出ます)'),
    h('h4',null,'そのほかのルール'),
    h('div',{class:'mut'},'・再行動:最後の1個が自分のゴールに入ると、もう一度動かせます。'),
    h('div',{class:'mut'},'・捕獲ボーナス:最後の1個が、自陣の「空だった穴」に止まり、対面(上下)の穴に3個以上あると、2つの穴の点数の合計が得点に加算されます(1回で最大2点)。石は盤上に残り、マナにはなりません。1回で勝負が決まらないようにしています(設定で、石をゴールへ回収する従来の捕獲にもできます)。'),
    h('div',{class:'mut'},'・ミラーボーナス:最後の1個が自陣の穴に止まり、対面の穴と石数が同じ(4個以上)なら、上下2つの穴の点数の合計が得点に加算されます(1回で最大6点。石は盤上に残り、マナにはなりません)。捕獲とは別の仕組みです。'),
    h('div',{class:'mut'},'・マナ:ゴールに石が入るたびに+1(最大5)。5でスキルが使えます。'),
    h('div',{class:'mut'},'・終局:どちらかの側の穴がすべて空になったら終わりです。盤上に残った石は回収せず、得点にも数えません(ゴールの石とボーナスだけで勝敗が決まります。カスタム設定で、残った石を持ち主のゴールへ入れる形にもできます)。')));
  return m;};
})(window);
