(function(G){
const ADB=G.ADB;ADB.ui=ADB.ui||{};
const h=ADB.h=function(tag,a,...c){const e=document.createElement(tag);
  for(const k in(a||{})){const v=a[k];if(v==null||v===false)continue;
    if(k==='class')e.className=v;else if(k==='style'){for(const sk in v){if(sk.startsWith('--'))e.style.setProperty(sk,v[sk]);else e.style[sk]=v[sk];}}else if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k==='html')e.innerHTML=v;else e.setAttribute(k,v===true?'':v);}
  const add=x=>{if(x==null||x===false)return;if(Array.isArray(x))return x.forEach(add);e.append(x.nodeType?x:document.createTextNode(String(x)));};c.forEach(add);return e;};
ADB.img=(c,s)=>ADB.IMG[c+'_'+s]||ADB.IMG[c+'_normal'];
ADB.portrait=(c,s,cls)=>h('img',{src:ADB.img(c,s),alt:ADB.CHARS[c].name,class:(cls?cls+' ':'')+'pst pst-'+s,style:{'--glow':ADB.CHARS[c].color},draggable:'false'});
ADB.toast=(m)=>{const t=h('div',{class:'toast',role:'status'},m);document.body.append(t);setTimeout(()=>t.remove(),2600);};
ADB.modal=(content)=>{const m=h('div',{class:'modal'},h('div',{class:'box card'},content));m.addEventListener('mousedown',e=>{if(e.target===m)m.remove();});document.body.append(m);return m;};
// faceted rune gem (flat-colored facets, no gradient ids)
const GEMC={w:['#e6f0ff','#ffffff','#7fb4ff'],k:['#2b2b38','#9a9ab0','#8d6bff'],r:['#d92b3a','#ffb3b3','#ff4d4d'],u:['#3d8bff','#cfe8ff','#4db8ff']};
ADB.gemSvg=function(t){const[b,st,gl]=GEMC[t]||GEMC.w;const hi=t==='k'?.28:.5;
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><polygon points="20,2 32,7 38,20 31,35 20,38 9,35 2,20 8,7" fill="${b}" stroke="${st}" stroke-width="1.6" stroke-linejoin="round"/>`+
  `<polygon points="20,2 32,7 20,15 8,7" fill="#fff" fill-opacity="${hi}"/><polygon points="8,7 20,15 14,26 2,20" fill="#fff" fill-opacity="${hi*.4}"/>`+
  `<polygon points="32,7 38,20 26,26 20,15" fill="#000" fill-opacity=".16"/><polygon points="14,26 26,26 31,35 20,38 9,35" fill="#000" fill-opacity=".26"/>`+
  `<polygon points="20,15 26,26 14,26" fill="#fff" fill-opacity="${hi*.25}"/><ellipse cx="15" cy="9" rx="3.2" ry="1.8" fill="#fff" fill-opacity=".85"/></svg>`;};
ADB.gem=(t,cls)=>h('span',{class:'gem g'+t+(cls?' '+cls:''),html:ADB.gemSvg(t)});
ADB.fmt=ms=>{ms=Math.max(0,ms);const s=Math.ceil(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
// rule-setup widgets
ADB.seg=(label,opts,val,on,ed)=>h('div',{class:'field'},h('label',null,label),h('div',{class:'seg'},opts.map(o=>{const v=o.v!==undefined?o.v:o;const t=o.t!==undefined?o.t:o;
  return h('button',{class:'btn sm'+(v===val?' on':''),disabled:!ed,onclick:()=>on(v)},String(t));})));
ADB.tog=(label,val,on,ed)=>ADB.seg(label,[{v:true,t:'ON'},{v:false,t:'OFF'}],!!val,on,ed);
})(window);
