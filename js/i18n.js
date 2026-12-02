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
      const lit=k.replace(/\{\d+\}/g,'').length,cap=lit<3?'(-?[\\d.,]+)':'([\\s\\S]+?)';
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
  if(m[2]&&(m[1]||m[3])&&m[2]!==s){r=tr1(m[2]);if(r!==m[2])return m[1]+r+m[3];}
  for(const t of tpl){const x=t.re.exec(s);if(x){let out=t.v;t.order.forEach((idx,i)=>{out=out.split('{'+idx+'}').join(tr(x[i+1]));});return out;}}
  let o=s;if(phrRe){phrRe.lastIndex=0;o=s.replace(phrRe,k=>phrMap.get(k)||k);}
  o=o.replace(/第([0-9]+)手/g,'Move $1').replace(/第([0-9]+)回戦/g,'Round $1').replace(/第([0-9]+)試合/g,'Game $1');
  o=o.replace(CNT_RE,(x,d,c)=>d+CNT_MAP.get(c));
  return o;}
function tr(s){
  if(lang!=='en'||typeof s!=='string'||!JA.test(s))return s;
  if(!exact)build();
  let r=cache.get(s);if(r!==undefined)return r;
  try{r=tr1(s);}catch(e){r=s;}
  if(cache.size>6000)cache.clear();cache.set(s,r);return r;}
I.t=tr;ADB.t=tr;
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
