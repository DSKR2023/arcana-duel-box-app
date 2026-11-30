// ===== skill cut-in: a "special move" banner. Own skill comes from the left, the opponent's from the right (mirrored) =====
(function(G){
const ADB=G.ADB,h=ADB.h;
// every character has its own colours; if both players pick the same character the opponent switches to the alternate palette
const PAL={
 chrono:[{a:'#1745d8',b:'#46c8ff',ink:'#04123a'},{a:'#d4173f',b:'#ff86a2',ink:'#3a0412'}],
 nox:[{a:'#6a1bb8',b:'#e468ff',ink:'#1e0638'},{a:'#4f9c12',b:'#cbff62',ink:'#102404'}],
 gear:[{a:'#e2570b',b:'#ffc83a',ink:'#3a1604'},{a:'#0d84d4',b:'#86e4ff',ink:'#04243a'}],
 sion:[{a:'#0d9a68',b:'#62ffc4',ink:'#03281c'},{a:'#c2179a',b:'#ff86e4',ink:'#3a0430'}]};
const Q=[];let busy=false;
ADB.cutin={PAL,
  show(o){if(o&&o.compact){compact(o);return;}Q.push(o);if(!busy)next();},
  palette(char,alt){const p=PAL[char]||PAL.chrono;return p[alt?1:0];}};
// compact:true = a small banner near the bottom of the screen (face + skill name), ~1.2 s, never blocks input or covers the boards
function compact(o){const pal=ADB.cutin.palette(o.char,o.alt),c=ADB.CHARS[o.char];if(!c)return;
  const n=document.querySelectorAll('.cutin-c').length;
  const el=h('div',{class:'cutin-c '+(o.self?'self':'foe'),style:{'--a':pal.a,'--b':pal.b,'--ink':pal.ink,'--n':n},'aria-hidden':'true'},
    h('div',{class:'cc-face'},h('img',{src:ADB.img(o.char,'skill'),alt:''})),
    h('div',{class:'cc-t'},h('div',{class:'cc-s'},`${c.name} ／ SKILL`),h('div',{class:'cc-n'},o.name)));
  document.body.append(el);setTimeout(()=>el.remove(),matchMedia('(prefers-reduced-motion: reduce)').matches?900:1200);}
function next(){const o=Q.shift();if(!o){busy=false;return;}busy=true;
  const pal=ADB.cutin.palette(o.char,o.alt),c=ADB.CHARS[o.char];const side=o.self?'left':'right';
  const el=h('div',{class:'cutin '+side,style:{'--a':pal.a,'--b':pal.b,'--ink':pal.ink},'aria-hidden':'true'},
    h('div',{class:'ci-band'},h('div',{class:'ci-lines'})),
    h('div',{class:'ci-face'},h('img',{src:ADB.img(o.char,'skill'),alt:''})),
    h('div',{class:'ci-text'},h('div',{class:'ci-sub'},`${c.name} ／ SKILL`),h('div',{class:'ci-name'},o.name)));
  document.body.append(el);ADB.snd.play('cutin');
  setTimeout(()=>{el.remove();next();},matchMedia('(prefers-reduced-motion: reduce)').matches?900:1700);}
})(window);
