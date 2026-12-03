// ===== ADB.i18n : language switch (日本語 / English) =====
// The game was written in Japanese; every on-screen string is produced by the code in Japanese. English is applied on top, at the DOM level:
//   * js/i18n_en.js holds the dictionary  window.ADB_EN = { "日本語": "English", "勝ち{0}手": "{0} wins", ... }   ({0},{1} = values filled in by the code)
//   * a MutationObserver translates every text node / title / aria-label / alt / placeholder that appears, and remembers the Japanese original,
//     so switching back to Japanese restores it exactly. Canvas text (fillText / strokeText) is translated too.
//   * lookup order: exact string -> string with the surrounding blanks removed -> template (with {n}) -> longest known phrases inside the string.
//   * an element (or an ancestor) with the attribute data-notr is never translated (the language button itself).
// Voices stay Japanese. Nothing here changes game logic: only what is drawn.
(function(G){
const ADB=G.ADB;const I=ADB.i18n={};
const JA=/[぀-ヿ㐀-鿿＀-￯]/;
let lang=ADB.store.get('lang','ja');if(lang!=='en')lang='ja';
I.lang=()=>lang;
I.isEn=()=>lang==='en';
const esc=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
let exact=null,tpl=null,phrRe=null,phrMap=null;const cache=new Map();
const FORCE=new Set(['決着','得点']);   // short words that are safe to replace inside other strings
function build(){
  const D=G.ADB_EN||{};exact=new Map();tpl=[];phrMap=new Map();const phrs=[];
  const ADJ=/(\{\d+\})(?:\{\d+\})+/g;   // "{0}{1}" side by side cannot be split reliably: treat them as one value
  for(const k0 in D){let v=D[k0];if(v==null||v==='')continue;let k=k0;
    if(ADJ.test(k)){ADJ.lastIndex=0;k=k.replace(ADJ,'$1');v=v.replace(ADJ,'$1');}ADJ.lastIndex=0;
    if(/\{\d+\}/.test(k)){
      const parts=k.split(/\{(\d+)\}/);let re='^';const order=[];
      // a template with (almost) no fixed text of its own ("{0}手") may only stand for numbers; otherwise it would swallow any sentence that contains that one character
      const lit=k.replace(/\{\d+\}/g,'').length,cap=lit<3?'(-?[\\d.,]+)':(lit<6?'([\\s\\S]+?)':'([\\s\\S]*?)');
      for(let i=0;i<parts.length;i++){if(i%2===0)re+=esc(parts[i]);else{re+=cap;order.push(+parts[i]);}}
      try{tpl.push({re:new RegExp(re+'$'),order,v,len:k.replace(/\{\d+\}/g,'').length,k});}catch(e){}
    }else{exact.set(k,v);if(JA.test(k)&&(k.length>=3||FORCE.has(k)||(k.length===2&&/^[゠-ヿ]+$/.test(k)))&&!/^[぀-ゟ]+$/.test(k)){phrs.push(k);phrMap.set(k,v);}}}   /* only phrases of 4+ characters are searched inside other strings (short words would corrupt unrelated text) */
  tpl.sort((a,b)=>b.len-a.len);phrs.sort((a,b)=>b.length-a.length);
  try{phrRe=phrs.length?new RegExp(phrs.map(esc).join('|'),'g'):null;}catch(e){phrRe=null;}
  cache.clear();}
// counters after a number ("3手" -> "3 moves"), used when no template matched
const CNT=[['手',' moves'],['点',' pts'],['個',' pcs'],['枚',' cards'],['回',' times'],['秒',' s'],['分',' min'],['本',''],['人',' players'],['戦',' games'],['勝',' W'],['敗',' L'],['段',' rows'],['列',' cols'],['ターン',' turns'],['歳',' yrs']];
const CNT_RE=new RegExp('([0-9])('+CNT.map(c=>c[0]).join('|')+')','g'),CNT_MAP=new Map(CNT);
function tr1(s){
  let r=exact.get(s);if(r!=null)return r;
  const m=/^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if(m[2]&&(m[1]||m[3])&&m[2]!==s){r=tr1(m[2]);if(r!==m[2]&&!JAL.test(r))return m[1]+r+m[3];}   // (only when it is translated completely: a half-translated string must still get its chance with the blanks)
  for(const t of tpl){const x=t.re.exec(s);if(x){let out=t.v;t.order.forEach((idx,i)=>{out=out.split('{'+idx+'}').join(tr(x[i+1]));});return out;}}
  let o=s;if(phrRe){phrRe.lastIndex=0;o=s.replace(phrRe,k=>phrMap.get(k)||k);}
  o=o.replace(/第([0-9]+)手/g,'Move $1').replace(/第([0-9]+)回戦/g,'Round $1').replace(/第([0-9]+)試合/g,'Game $1');
  o=o.replace(CNT_RE,(x,d,c)=>d+CNT_MAP.get(c));
  // Strings the game builds from several parts ("穴8の6個を配布(得点 1-0)") match no whole-sentence entry. If Japanese is still left, try again piece by piece
  // (split at brackets / commas / dashes) and keep that result when it leaves less Japanese behind.
  if(JAL.test(o)){const sg=segmented(s);if(sg!=null&&jaCount(sg)<jaCount(o))o=sg;}
  // list dots written the English way where they now sit between English words: "…bombs• Skill ×0" -> "…bombs · Skill ×0", "・P: …" -> "• P: …"
  o=o.replace(/^(\s*)・\s*/,'$1• ').replace(/([A-Za-z0-9)%])\s*[・•]\s*/g,'$1 · ').replace(/\s*・\s*([A-Za-z0-9(])/g,' · $1');
  return o;}
const JAL=/[ぁ-ゖァ-ヺー㐀-鿿]/,JAG=/[ぁ-ゖァ-ヺー㐀-鿿]/g;
const jaCount=x=>(x.match(JAG)||[]).length;
let segDepth=0;
function fmtSep(p){const t=p.trim();                      // the separators, written the English way
  if(t==='('||t==='（')return' (';if(t===')'||t==='）')return')'+(/^\s/.test(p)?' ':'');
  if(t==='、')return', ';if(t===','||t===';')return t+' ';
  if(t==='：'||t===':')return': ';if(t==='/')return' / ';if(t==='→')return' → ';if(t==='・')return' · ';if(t==='—')return' — ';return p;}
const SEP_START=/\s*→\s*|\s+—\s+|\s+\/\s+|\s*[(（、,;：:・]\s*/g;       // where a new piece of a long, game-built string may begin / end
function lookupFull(c){let r=exact.get(c);if(r!=null)return r;                // whole piece (with its leading / trailing separator) known?
  for(const t of tpl){const x=t.re.exec(c);if(x){let out=t.v;t.order.forEach((idx,i)=>{out=out.split('{'+idx+'}').join(tr(x[i+1]));});return out;}}
  return null;}
const PURE_SEP=/^\s*(?:→|—|\/|[(（、,;：:・])\s*$/;
// The game builds some texts from many parts ("最後の手: 穴5の6個を配布 → ゴールに入り再行動(得点 0-1)"). The dictionary holds the parts (many with their leading " → " /
// "・" or their trailing ": "), not the whole line. Cut the line at the separators and cover it with the LONGEST known pieces, left to right; unknown pieces fall back to
// word-level replacement.
function segmented(s){
  if(segDepth)return null;
  const bs=new Set([0]);let m;SEP_START.lastIndex=0;
  while((m=SEP_START.exec(s))){if(m.index>0)bs.add(m.index);const e=m.index+m[0].length;if(e<s.length)bs.add(e);if(m[0].length===0)SEP_START.lastIndex++;}
  const SP=/\s+(?=[ぁ-ゖァ-ヺ㐀-鿿])/g;while((m=SP.exec(s))){bs.add(m.index);bs.add(m.index+m[0].length);}   // a blank in front of a Japanese word may also start a known piece
  const b=[...bs].sort((x,y)=>x-y);
  if(b.length<2)return null;
  const n=b.length;b.push(s.length);segDepth++;
  try{
    // dynamic programming over the pieces: cover the line with known chunks (a chunk = one or more neighbouring pieces) so that the least Japanese is left over
    const memo=new Array(n+1);
    const solve=i=>{
      if(i>=n)return{cost:0,parts:[]};
      if(memo[i])return memo[i];
      let best=null;const jmax=Math.min(n,i+(n<=40?30:8)),cands=[];    // (a long summary line can be one dictionary entry of a dozen pieces)
      if(jmax<n)cands.push(n);for(let j=jmax;j>i;j--)cands.push(j);
      for(const j of cands){
        const c=s.slice(b[i],b[j]);let cost,txt;
        if(!JAL.test(c)){cost=0;txt=PURE_SEP.test(c)?fmtSep(c):c;}
        else{const r=lookupFull(c);
          if(r!=null&&!JAL.test(r)){cost=0;txt=r;}
          else if(j===i+1){                                  // a single unknown piece: word-level replacement
            const mm=i>0?/^(\s*(?:→|—|\/|[(（、,;：:・])\s*)([\s\S]*)$/.exec(c):null;
            txt=mm?fmtSep(mm[1])+(JAL.test(mm[2])?tr1(mm[2]):mm[2]):(JAL.test(c)?tr1(c):c);cost=jaCount(txt);}
          else continue;}
        const rest=solve(j),total=cost+rest.cost;
        if(best===null||total<best.cost)best={cost:total,parts:[txt].concat(rest.parts)};}
      return memo[i]=best;};
    const res=solve(0);if(!res)return null;
    const out=[];for(let q of res.parts){if(out.length&&/^\s*[(（]/.test(q)&&!/\s$/.test(out[out.length-1]))q=' '+q.trim();if(out.length&&/^\s*•/.test(q))q=' · '+q.replace(/^\s*•\s*/,'');out.push(q);}
    return out.join('');}
  finally{segDepth--;}}
function tr(s){
  if(lang!=='en'||typeof s!=='string'||!JA.test(s))return s;
  if(!exact)build();
  let r=cache.get(s);if(r!==undefined)return r;
  try{r=tr1(s);}catch(e){r=s;}
  if(I.missed&&JAL.test(r))I.missed.add(s);   // (tests only: I.missed = new Set() makes every string that is still Japanese after translation get recorded)
  if(cache.size>6000)cache.clear();cache.set(s,r);return r;}
I.t=tr;ADB.t=tr;
I._seg=s=>{if(!exact)build();return segmented(s);};I._look=c=>{if(!exact)build();return lookupFull(c);};
I.why=s=>{if(!exact)build();if(exact.has(s))return'exact';for(const x of tpl)if(x.re.test(s))return'tpl:'+x.k;return'phrase';};
I.reload=()=>{exact=null;cache.clear();};   // after the dictionary file changed (tests)

// ---------- DOM ----------
const ATTRS=['title','aria-label','placeholder','alt'];
const orig=new WeakMap();      // text node -> {t: original, o: what we wrote}
const origA=new WeakMap();     // element -> {attr: {t,o}}
const noTr=n=>{const e=n.nodeType===1?n:n.parentElement;return !!(e&&e.closest&&e.closest('[data-notr]'));};
function xText(n){
  const v=n.nodeValue,rec=orig.get(n);
  if(lang==='en'){
    if(rec&&rec.o===v)return;
    if(!v||!JA.test(v)||noTr(n))return;
    const t=tr(v);if(t!==v){orig.set(n,{t:v,o:t});n.nodeValue=t;}
  }else if(rec){if(rec.o===v)n.nodeValue=rec.t;orig.delete(n);}}
function xAttr(e,a){
  const v=e.getAttribute(a);let m=origA.get(e);const rec=m&&m[a];
  if(lang==='en'){
    if(rec&&rec.o===v)return;
    if(!v||!JA.test(v)||noTr(e))return;
    const t=tr(v);if(t!==v){if(!m){m={};origA.set(e,m);}m[a]={t:v,o:t};e.setAttribute(a,t);}
  }else if(rec){if(rec.o===v)e.setAttribute(a,rec.t);delete m[a];}}
function walk(root){
  if(!root)return;
  if(root.nodeType===3){xText(root);return;}
  if(root.nodeType!==1&&root.nodeType!==11&&root.nodeType!==9)return;
  if(root.nodeType===1){const tg=root.tagName;if(tg==='SCRIPT'||tg==='STYLE')return;for(const a of ATTRS)if(root.hasAttribute(a))xAttr(root,a);}
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT);let n;
  while((n=tw.nextNode())){
    if(n.nodeType===3){xText(n);}
    else{const tg=n.tagName;if(tg==='SCRIPT'||tg==='STYLE'){continue;}for(const a of ATTRS)if(n.hasAttribute(a))xAttr(n,a);}}}
I.apply=()=>{walk(document.body);try{document.documentElement.lang=lang;}catch(e){}};
let mo=null;
function start(){
  if(mo||!document.body)return;
  mo=new MutationObserver(list=>{
    for(const m of list){
      if(m.type==='childList'){m.addedNodes.forEach(n=>walk(n));}
      else if(m.type==='characterData'){xText(m.target);}
      else if(m.type==='attributes'){xAttr(m.target,m.attributeName);}}});
  mo.observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:ATTRS});}
I.set=function(l){
  l=l==='en'?'en':'ja';if(l===lang)return;
  lang=l;ADB.store.set('lang',l);cache.clear();
  try{document.documentElement.lang=l;}catch(e){}
  walk(document.body);};   // existing nodes are translated / restored right now; new ones are caught by the observer
// ---------- canvas text ----------
try{const P=CanvasRenderingContext2D.prototype;
  for(const f of['fillText','strokeText','measureText']){const o=P[f];if(!o)continue;P[f]=function(t,...a){return o.call(this,lang==='en'&&typeof t==='string'?tr(t):t,...a);};}}catch(e){}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{start();if(lang==='en')I.apply();});else{start();if(lang==='en')I.apply();}
// language button (title screen / settings): text is fixed, never translated
I.button=function(cls){
  const b=ADB.h('button',{type:'button',class:'btn sm langbtn '+(cls||''),'data-notr':'','aria-label':'Language / 言語',onclick:()=>{ADB.snd&&ADB.snd.play('click');I.set(lang==='en'?'ja':'en');if(I.onChange)I.onChange();}},lang==='en'?'🌐 日本語':'🌐 English');
  return b;};
})(window);
