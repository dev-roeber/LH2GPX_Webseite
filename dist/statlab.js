'use strict'
/* LH2GPX · Statistik-Labor: Verlauf mit Zeitraumwahl, Vorjahr, Tabelle und 3D-Kalender.
   Rechnet nur mit den Tageswerten, die auch die übrige Statistik nutzt (days). Es wird nichts abgerufen oder gemessen.
   Ein Zeitraum ohne Aufzeichnung ist „keine Daten“ und kein Nullwert. Zusammengefasst wird nach Kalendertag (UTC-Rechnung
   auf dem bereits in Nutzerzeitzone bestimmten Tag), Wochen beginnen montags.
   Der 3D-Kalender nutzt Parallelprojektion: Gleiche Höhe bedeutet überall gleicher Wert, unabhängig von der Entfernung. */
const StatLab=(()=>{
 const D=864e5,ms=s=>Date.parse(s+'T00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10)
 const METRICS={
  m:{name:'Strecke',get:d=>d.m,fmt:v=>dist(v),unit:()=>cfg.unit,div:()=>cfg.unit==='mi'?1609.344:1000},
  moving:{name:'Zeit in Bewegung',get:d=>d.moving??null,fmt:v=>num(v/3600,1)+' h',unit:()=>'h',div:()=>3600},
  up:{name:'Aufstieg',get:d=>d.ele===false?null:d.up,fmt:v=>num(v,0)+' m',unit:()=>'m',div:()=>1},
  top:{name:'Höchsttempo',max:true,get:d=>{const v=Math.max(0,...(d.items||[]).map(r=>r.top||0));return v||null},fmt:v=>num(v,0)+' km/h',unit:()=>'km/h',div:()=>1},
  visits:{name:'Aufenthalte',get:d=>d.visits,fmt:v=>num(v,0),unit:()=>'',div:()=>1},
  n:{name:'Erfasste Tage',get:()=>1,fmt:v=>num(v,0)+(v===1?' Tag':' Tage'),unit:()=>'Tage',div:()=>1}
 }
 function start(t,step){const d=new Date(t);return step==='day'?t:step==='week'?t-((d.getUTCDay()+6)%7)*D:step==='month'?Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1):Date.UTC(d.getUTCFullYear(),0,1)}
 function next(t,step){const d=new Date(t);return step==='day'?t+D:step==='week'?t+7*D:step==='month'?Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1):Date.UTC(d.getUTCFullYear()+1,0,1)}
 const auto=n=>n<=45?'day':n<=220?'week':n<=1100?'month':'year'
 // Ein Jahr zurück. Wochen um 52 ganze Wochen, damit Montag auf Montag fällt. Der 29. Februar hat kein Vorjahr.
 function back(t,step){if(step==='week')return t-364*D;const d=new Date(t),r=new Date(Date.UTC(d.getUTCFullYear()-1,d.getUTCMonth(),d.getUTCDate()));return r.getUTCMonth()===d.getUTCMonth()?+r:null}
 /* Lückenlose Reihe von from bis to (je einschließlich, Millisekunden UTC). v ist null ohne auswertbare Tage. */
 function bins(days,metric,step,from,to){
  const M=METRICS[metric],out=[],at=new Map()
  for(let t=start(from,step);t<=to;t=next(t,step)){const b={t,from:Math.max(t,from),to:Math.min(next(t,step)-D,to),v:null,n:0};at.set(t,b);out.push(b)}
  for(const d of days){if(!/^\d{4}-/.test(d.day))continue;const t=ms(d.day);if(!(t>=from&&t<=to))continue
   const b=at.get(start(t,step)),v=M.get(d);if(v==null||!Number.isFinite(v))continue
   b.n++;b.v=b.v==null?v:M.max?Math.max(b.v,v):b.v+v}
  return out
 }
 function compare(days,metric,step,list){
  return list.map(b=>{const f=back(b.from,step),t=back(b.to,step);if(f==null||t==null)return null;const r=bins(days,metric,'year',f,t).filter(x=>x.v!=null);if(!r.length)return null;return r.reduce((a,x)=>METRICS[metric].max?Math.max(a,x.v):a+x.v,METRICS[metric].max?0:0)})
 }
 function ticks(max){if(!(max>0))return [0,1];const p=10**Math.floor(Math.log10(max/3)),s=[1,2,2.5,5,10].map(k=>k*p).find(k=>max/k<=4);return Array.from({length:Math.ceil(max/s-1e-9)+1},(_,i)=>+(i*s).toPrecision(12))}
 const day=(t,o)=>new Date(t).toLocaleDateString('de-DE',{timeZone:'UTC',...o})
 const range=(a,b)=>a===start(b,'year')&&b+D===next(b,'year')?day(a,{year:'numeric'}):a===start(b,'month')&&b+D===next(b,'month')?day(a,{month:'long',year:'numeric'}):a===b?day(a,{weekday:'short',day:'numeric',month:'long',year:'numeric'}):day(a,{day:'numeric',month:'short',...(day(a,{year:'numeric'})!==day(b,{year:'numeric'})?{year:'numeric'}:{})})+' bis '+day(b,{day:'numeric',month:'short',year:'numeric'})
 const tick=(b,step)=>step==='year'?day(b.t,{year:'numeric'}):step==='month'?day(b.t,{month:'short'}):day(b.from,{day:'numeric',month:'numeric'})

 let S={metric:'m',step:'auto',cmp:true,view:'bars'},root=null,all=[],ds=[],from=0,to=0,lo=0,hi=0,cur=-1,list=[],ro=null,sky=null
 const $$=s=>root.querySelector(s)
 function mount(el,every,scope,y){
  sky?.destroy();sky=null;ro?.disconnect();root=el;all=every;ds=scope.filter(d=>/^\d{4}-/.test(d.day));if(!root||!ds.length){root?.remove();return}
  const t=ds.map(d=>ms(d.day));let a=t[0],b=t[0];for(const v of t){if(v<a)a=v;if(v>b)b=v}
  // Ein ganzes Jahr zeigen, das laufende aber nur bis heute: Die Zukunft ist keine Lücke.
  if(/^\d{4}$/.test(y)){a=Date.UTC(+y,0,1);b=Math.max(b,Math.min(Date.UTC(+y,11,31),ms(iso(Date.now()))))}
  lo=from=a;hi=to=b;cur=-1
  const seg=(k,o)=>o.map(([v,n])=>'<button type="button" data-'+k+'="'+v+'" aria-pressed="'+(S[k]===v)+'">'+n+'</button>').join('')
  root.innerHTML='<div class="row spread vl-head"><h2>Verlauf</h2><div class="seg" role="group" aria-label="Darstellung">'+seg('view',[['bars','Balken'],['sky','3D-Kalender'],['table','Tabelle']])+'</div></div>'+
   '<div class="vl-tools"><label>Wert<select data-l="metric">'+Object.entries(METRICS).map(([k,m])=>'<option value="'+k+'"'+(S.metric===k?' selected':'')+'>'+m.name+'</option>').join('')+'</select></label><label data-only="bars table">Schritt<select data-l="step">'+[['auto','Automatisch'],['day','Tage'],['week','Wochen'],['month','Monate'],['year','Jahre']].map(([k,n])=>'<option value="'+k+'"'+(S.step===k?' selected':'')+'>'+n+'</option>').join('')+'</select></label><label class="vl-cmp" data-only="bars table"><input type="checkbox" data-l="cmp"'+(S.cmp?' checked':'')+'><span>Vorjahr</span></label></div>'+
   '<div class="vl-sum"><b></b><span></span></div><div class="vl-plot"></div>'+
   '<div class="vl-brush"><svg aria-hidden="true" preserveAspectRatio="none"></svg><i></i><input type="range" aria-label="Zeitraum ab" data-r="a"><input type="range" aria-label="Zeitraum bis" data-r="b"></div>'+
   '<div class="row wrap vl-foot"><span class="vl-legend"></span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-l="full">Ganzer Zeitraum</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-l="days">Tage öffnen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-l="map">Auf der Karte</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-l="csv">CSV</button></div>'
  root.onclick=e=>{const v=e.target.closest('[data-view]');if(v){S.view=v.dataset.view;for(const b of root.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',b===v);cur=-1;draw();return}
   const k=e.target.closest('button[data-l]')?.dataset.l;if(k==='full'){from=lo;to=hi;cur=-1;brush();draw()}else if(k==='days')open(from,to);else if(k==='map'){setRange(iso(from)+'..'+iso(to));location.hash='karte'}else if(k==='csv')csv()}
  root.onchange=e=>{const k=e.target.dataset.l;if(!k)return;S[k]=e.target.type==='checkbox'?e.target.checked:e.target.value;cur=-1;brush();draw()}
  for(const i of root.querySelectorAll('[data-r]')){i.min=0;i.max=Math.round((hi-lo)/D);i.oninput=()=>{const A=$$('[data-r=a]'),B=$$('[data-r=b]');if(+A.value>+B.value){if(i===A)A.value=B.value;else B.value=A.value}from=lo+A.value*D;to=lo+B.value*D;cur=-1;brush();draw()}}
  let w=0;ro=new ResizeObserver(()=>{if(!root.isConnected){ro.disconnect();sky?.destroy();sky=null;return}const n=root.clientWidth;if(n&&n!==w){w=n;requestAnimationFrame(()=>{if(root.isConnected){brush();draw()}})}});ro.observe(root);brush();draw()
 }
 function brush(){
  const n=Math.round((hi-lo)/D)||1,A=Math.round((from-lo)/D),B=Math.round((to-lo)/D);$$('[data-r=a]').value=A;$$('[data-r=b]').value=B
  $$('[data-r=a]').setAttribute('aria-valuetext',day(from,{day:'numeric',month:'long',year:'numeric'}));$$('[data-r=b]').setAttribute('aria-valuetext',day(to,{day:'numeric',month:'long',year:'numeric'}))
  const el=$$('.vl-brush');el.style.setProperty('--a',A/n);el.style.setProperty('--b',B/n)
  const L=bins(ds,S.metric,n>1100?'month':n>200?'week':'day',lo,hi),mx=Math.max(1e-9,...L.map(b=>b.v||0)),w=1000/L.length
  $$('.vl-brush svg').setAttribute('viewBox','0 0 1000 40');$$('.vl-brush svg').innerHTML=L.map((b,i)=>b.v?'<rect x="'+(i*w).toFixed(1)+'" width="'+Math.max(1.5,w*.8).toFixed(1)+'" y="'+(40-38*b.v/mx).toFixed(1)+'" height="'+(38*b.v/mx).toFixed(1)+'"/>':'').join('')
 }
 function draw(){
  const M=METRICS[S.metric],n=Math.round((to-from)/D)+1,step=S.view==='sky'?'day':S.step==='auto'?auto(n):S.step
  list=bins(ds,S.metric,step,from,to);const has=list.filter(b=>b.v!=null),total=has.reduce((a,b)=>M.max?Math.max(a,b.v):a+b.v,0),old=S.cmp&&S.view!=='sky'?compare(all,S.metric,step,list):[]
  for(const e of root.querySelectorAll('[data-only]'))e.hidden=!e.dataset.only.split(' ').includes(S.view)
  $$('.vl-sum b').textContent=has.length?M.fmt(total):'Keine Daten';$$('.vl-sum span').textContent=(M.max?'Höchster Wert, ':'')+range(from,to)
  const plot=$$('.vl-plot'),anyOld=old.some(v=>v!=null);if(S.view!=='sky'){sky?.destroy();sky=null}
  $$('.vl-legend').innerHTML=S.view==='sky'?'<i class="k-low"></i>wenig<i class="k-high"></i>viel<i class="k-none"></i>keine Daten':'<i class="k-now"></i>'+M.name+(anyOld?'<i class="k-old"></i>Ein Jahr davor':'')+(has.length<list.length?'<i class="k-gap"></i>keine Daten':'')
  $$('[data-l=full]').hidden=from===lo&&to===hi
  if(S.view==='table')return table(plot,M,step,old,anyOld)
  if(S.view==='sky')return skyline(plot,M)
  bars(plot,M,step,old)
 }
 function table(plot,M,step,old,anyOld){
  plot.innerHTML='<div class="vl-table" tabindex="0" role="region" aria-label="Werte als Tabelle"><table><thead><tr><th scope="col">Zeitraum</th><th scope="col">'+M.name+'</th>'+(anyOld?'<th scope="col">Ein Jahr davor</th>':'')+'<th scope="col">Tage mit Daten</th></tr></thead><tbody>'+list.map((b,i)=>'<tr><th scope="row">'+range(b.from,b.to)+'</th><td>'+(b.v==null?'keine Daten':M.fmt(b.v))+'</td>'+(anyOld?'<td>'+(old[i]==null?'keine Daten':M.fmt(old[i]))+'</td>':'')+'<td>'+b.n+'</td></tr>').join('')+'</tbody></table></div>'
 }
 function bars(plot,M,step,old){
  const W=Math.max(260,plot.clientWidth),H=W<520?230:280,L=46,B=24,T=16,div=M.div(),max=Math.max(1e-9,...list.map(b=>b.v||0),...old.map(v=>v||0))/div,tk=ticks(max),top=tk.at(-1),y=v=>H-B-(H-B-T)*v/div/top,w=(W-L)/list.length,bw=Math.min(24,Math.max(1,w-(w>5?2:w>2?1:0))),x=i=>L+w*i+(w-bw)/2
  const every=Math.max(1,Math.ceil(46/w)),peak=list.reduce((a,b,i)=>b.v!=null&&(a<0||b.v>list[a].v)?i:a,-1)
  const bar=(i,v)=>{const h=Math.max(v>0?1.5:0,H-B-y(v)),r=Math.min(4,bw/2,h),X=x(i);return 'M'+X.toFixed(1)+' '+(H-B)+'v'+(-(h-r)).toFixed(1)+'q0 '+-r+' '+r+' '+-r+'h'+(bw-2*r).toFixed(1)+'q'+r+' 0 '+r+' '+r+'v'+(h-r).toFixed(1)+'z'}
  plot.innerHTML='<svg class="vl-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" tabindex="0" role="slider" aria-label="'+M.name+' im Verlauf, mit Pfeiltasten durchgehen, Enter öffnet die Tage" aria-valuemin="1" aria-valuemax="'+list.length+'" aria-valuenow="1">'+
   '<g class="vl-grid">'+tk.map(v=>'<line x1="'+L+'" x2="'+W+'" y1="'+y(v*div)+'" y2="'+y(v*div)+'"/><text x="'+(L-7)+'" y="'+(y(v*div)+4)+'" text-anchor="end">'+num(v,top<5?1:0)+'</text>').join('')+'<text x="0" y="10">'+M.unit()+'</text></g>'+
   '<rect class="vl-hit" y="'+T+'" height="'+(H-T-B)+'" width="'+w.toFixed(1)+'" hidden/>'+
   '<g class="vl-gap">'+list.map((b,i)=>b.v==null&&w>6?'<circle cx="'+(x(i)+bw/2).toFixed(1)+'" cy="'+(H-B-4)+'" r="1.5"/>':'').join('')+'</g>'+
   '<g class="vl-bars">'+list.map((b,i)=>b.v==null?'':'<path style="--i:'+(i/list.length).toFixed(3)+'" d="'+bar(i,b.v)+'"/>').join('')+'</g>'+
   '<g class="vl-old">'+old.map((v,i)=>v==null?'':'<line x1="'+(L+w*i+w*.08).toFixed(1)+'" x2="'+(L+w*i+w*.92).toFixed(1)+'" y1="'+y(v).toFixed(1)+'" y2="'+y(v).toFixed(1)+'"/>').join('')+'</g>'+
   '<g class="vl-ax">'+list.map((b,i)=>i%every===0&&(i+every*.6<=list.length||!i)?'<text x="'+(L+w*i+w/2).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle">'+tick(b,step)+'</text>':'').join('')+(peak>=0&&list[peak].v>0?'<text class="vl-peak" x="'+Math.min(W-34,Math.max(L+34,x(peak)+bw/2)).toFixed(1)+'" y="'+Math.max(11,y(list[peak].v)-6).toFixed(1)+'" text-anchor="middle">'+M.fmt(list[peak].v)+'</text>':'')+'</g></svg><div class="vl-tip" hidden></div>'
  const svg=plot.querySelector('svg'),tip=plot.querySelector('.vl-tip'),hit=plot.querySelector('.vl-hit')
  const pick=i=>{cur=i;if(i<0){tip.hidden=true;hit.setAttribute('hidden','');return}
   const b=list[i];hit.removeAttribute('hidden');hit.setAttribute('x',L+w*i);svg.setAttribute('aria-valuenow',i+1);svg.setAttribute('aria-valuetext',range(b.from,b.to)+': '+(b.v==null?'keine Daten':M.fmt(b.v)))
   show(tip,plot,L+w*(i+.5),Math.min(H-90,b.v==null?H-90:y(b.v)),b,old[i],M)}
  const at=e=>{const r=svg.getBoundingClientRect(),i=Math.floor(((e.clientX-r.left)*W/r.width-L)/w);return i>=0&&i<list.length?i:-1}
  let down=-1;svg.onpointermove=e=>pick(at(e));svg.onpointerdown=e=>{down=at(e);pick(down)};svg.onpointerleave=e=>{if(e.pointerType==='mouse')pick(-1)}
  // Maus: Klick öffnet. Finger: erster Tipp zeigt den Wert, „Tage öffnen“ steht dann im Hinweis.
  svg.onclick=e=>{const i=at(e);if(i>=0&&e.pointerType==='mouse'&&list[i].n)open(list[i].from,list[i].to)}
  svg.onkeydown=e=>keys(e,1,list.length,pick,list)
 }
 function keys(e,_,n,pick,L){const k=e.key,i=cur<0?0:cur,j=k==='ArrowRight'||k==='ArrowUp'?i+(cur<0?0:1):k==='ArrowLeft'||k==='ArrowDown'?i-1:k==='PageDown'?i-7:k==='PageUp'?i+7:k==='Home'?0:k==='End'?n-1:null
  if(j!=null){e.preventDefault();pick(Math.max(0,Math.min(n-1,j)))}else if(k==='Enter'&&cur>=0&&L[cur].n){e.preventDefault();open(L[cur].from,L[cur].to)}else if(k==='Escape')pick(-1)}
 function show(tip,plot,x,y,b,old,M){
  tip.innerHTML='<b>'+(b.v==null?'Keine Daten':M.fmt(b.v))+'</b><span>'+range(b.from,b.to)+'</span>'+(old!=null?'<span>Ein Jahr davor: '+M.fmt(old)+'</span>':'')+(b.n?'<button type="button">'+(b.from===b.to?'Tag öffnen':b.n+(b.n===1?' Tag öffnen':' Tage öffnen'))+'</button>':'');tip.hidden=false
  const w=tip.offsetWidth,W=plot.clientWidth,left=x+14+w>W?x-w-14:x+14;tip.style.transform='translate('+Math.max(0,Math.min(W-w,left)).toFixed(0)+'px,'+Math.max(0,y-10).toFixed(0)+'px)'
  const o=tip.querySelector('button');if(o)o.onclick=()=>open(b.from,b.to)
 }
 function open(a,b){selectedDay=iso(b);filter={s:iso(a),u:iso(b)};page=0;location.hash='tage'}
 function csv(){const M=METRICS[S.metric],old=S.cmp&&S.view!=='sky'?compare(all,S.metric,S.step==='auto'?auto(Math.round((to-from)/D)+1):S.step,list):[],q=v=>v==null?'':String(+(v/M.div()).toFixed(3)).replace('.',',')
  const head=['Von','Bis',M.name+(M.unit()?' ('+M.unit()+')':''),'Ein Jahr davor','Tage mit Daten'].map(Lang.t),rows=list.map((b,i)=>[iso(b.from),iso(b.to),q(b.v),q(old[i]),b.n])
  download(new Blob(['\ufeff'+[head,...rows].map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'LH2GPX-Verlauf-'+iso(from)+'-bis-'+iso(to)+'.csv')}

 /* ---------- 3D-Kalender ---------- */
 const wide=(a,b)=>Math.round((start(b,'week')-start(a,'week'))/D/7)+1
 function skyline(plot,M){
  // Höchstens zwei Jahre auf einmal, sonst werden die Säulen zu schmal zum Ablesen.
  const cut=Math.max(from,start(to,'week')-103*7*D);if(cut>from)list=list.filter(b=>b.from>=cut)
  if(!sky){plot.innerHTML='<div class="vl-sky"><canvas tabindex="0" role="slider" aria-valuemin="1" aria-valuenow="1"></canvas><small></small></div><div class="vl-tip" hidden></div>';sky=Skyline(plot.querySelector('canvas'))
   if(!sky){plot.innerHTML='<p class="muted">Dein Browser kann den 3D-Kalender nicht zeigen. Balken und Tabelle enthalten dieselben Werte.</p>';return}}
  const cv=plot.querySelector('canvas'),tip=plot.querySelector('.vl-tip'),mx=Math.max(1e-9,...list.map(b=>b.v||0)),t0=start(list[0].from,'week'),W=wide(list[0].from,to)
  cv.setAttribute('aria-label','3D-Kalender '+M.name+', mit Pfeiltasten durchgehen');cv.setAttribute('aria-valuemax',list.length)
  plot.querySelector('small').textContent=(cut>from?'Letzte zwei Jahre der Auswahl. ':'')+'Jede Säule ist ein Tag, Reihen von Montag bis Sonntag. Höchste Säule: '+M.fmt(Math.max(0,...list.map(b=>b.v||0)))+'. Ziehen dreht.'
  const pick=(i,x,y)=>{cur=i;sky.select(i);if(i<0){tip.hidden=true;return}const b=list[i],p=x==null?sky.point(i):[x,y];cv.setAttribute('aria-valuenow',i+1);cv.setAttribute('aria-valuetext',range(b.from,b.to)+': '+(b.v==null?'keine Daten':M.fmt(b.v)));show(tip,plot,p[0],p[1],b,null,M)}
  sky.set(list.map(b=>({x:Math.round((start(b.from,'week')-t0)/D/7)-(W-1)/2,y:((new Date(b.from).getUTCDay()+6)%7)-3,h:b.v==null?-1:b.v/mx})),W,pick)
  cv.onkeydown=e=>{const j={ArrowUp:-1,ArrowDown:1,ArrowRight:7,ArrowLeft:-7}[e.key];if(j){e.preventDefault();pick(Math.max(0,Math.min(list.length-1,cur<0?0:cur+j)))}else keys(e,1,list.length,pick,list)}
 }
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!cfg.motion
 function Skyline(cv){
  const g=cv.getContext('webgl2',{antialias:true,alpha:true});if(!g)return null
  const V='#version 300 es\nprecision highp float;layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 c;uniform vec4 r;uniform vec2 s;uniform float grow,H,on;out vec4 o;uniform vec3 lo,hi,none,mark;void main(){float h=c.z<0.?.04:.06+c.z*H*grow;vec3 q=vec3(c.x+p.x*.42,c.y+p.y*.42,p.z*h);float X=q.x*r.x-q.y*r.y,Y=q.x*r.y+q.y*r.x;gl_Position=vec4(X*s.x,(-Y*r.z+q.z*r.w)*s.y,(-Y*r.w-q.z*r.z)*.004,1.);float l=.72+.28*max(0.,n.z)+.12*n.x*r.x-.1*n.y;vec3 k=c.z<0.?none:mix(lo,hi,sqrt(c.z));if(abs(c.w-on)<.5)k=mark;o=vec4(k*l,1.);}'
  const F='#version 300 es\nprecision mediump float;in vec4 o;out vec4 c;void main(){c=o;}'
  let P;try{P=g.createProgram();for(const [t,s] of [[g.VERTEX_SHADER,V],[g.FRAGMENT_SHADER,F]]){const h=g.createShader(t);g.shaderSource(h,s);g.compileShader(h);if(!g.getShaderParameter(h,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(h));g.attachShader(P,h)}g.linkProgram(P);if(!g.getProgramParameter(P,g.LINK_STATUS))throw Error(g.getProgramInfoLog(P))}catch(e){console.warn(e);return null}
  const U=Object.fromEntries(['r','s','grow','H','on','lo','hi','none','mark'].map(k=>[k,g.getUniformLocation(P,k)])),box=[]
  for(const [a,b,c,n] of [[[-1,-1,1],[2,0,0],[0,2,0],[0,0,1]],[[-1,1,0],[2,0,0],[0,0,1],[0,1,0]],[[-1,-1,0],[2,0,0],[0,0,1],[0,-1,0]],[[1,-1,0],[0,2,0],[0,0,1],[1,0,0]],[[-1,-1,0],[0,2,0],[0,0,1],[-1,0,0]]])for(const [u,v] of [[0,0],[1,0],[0,1],[1,0],[1,1],[0,1]])box.push(...a.map((q,i)=>q+b[i]*u+c[i]*v),...n)
  const vao=g.createVertexArray(),vb=g.createBuffer(),ib=g.createBuffer();g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,vb);g.bufferData(g.ARRAY_BUFFER,new Float32Array(box),g.STATIC_DRAW)
  g.enableVertexAttribArray(0);g.vertexAttribPointer(0,3,g.FLOAT,false,24,0);g.enableVertexAttribArray(1);g.vertexAttribPointer(1,3,g.FLOAT,false,24,12);g.bindBuffer(g.ARRAY_BUFFER,ib);g.enableVertexAttribArray(2);g.vertexAttribPointer(2,4,g.FLOAT,false,16,0);g.vertexAttribDivisor(2,1)
  let L=[],W=53,yaw=-.3,tilt=.62,on=-1,raf=0,t0=0,grow=1,pick=()=>{},dead=false,sc=[1,1],H=7
  const probe=document.createElement('i'),rgb=v=>{probe.style.color='var('+v+')';cv.parentNode.append(probe);const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d',{willReadFrequently:true});x.fillStyle=getComputedStyle(probe).color;x.fillRect(0,0,1,1);probe.remove();return [...x.getImageData(0,0,1,1).data].slice(0,3).map(q=>q/255)}
  const rot=()=>[Math.cos(yaw),Math.sin(yaw),Math.sin(tilt),Math.cos(tilt)]
  const proj=(x,y,z)=>{const r=rot(),X=x*r[0]-y*r[1],Y=x*r[1]+y*r[0];return [X*sc[0],(-Y*r[2]+z*r[3])*sc[1]]}
  function draw(){
   raf=0;if(dead||!cv.isConnected)return
   const w=cv.clientWidth,h=cv.clientHeight,d=Math.min(devicePixelRatio||1,2);if(!w)return;if(cv.width!==Math.round(w*d)||cv.height!==Math.round(h*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
   if(grow<1){grow=calm()?1:Math.min(1,(performance.now()-t0)/900);if(grow<1)raf=requestAnimationFrame(draw)}
   // Maßstab so, dass die ganze Fläche in jeder Drehung passt. Breite und Höhe haben denselben Maßstab.
   const r=rot(),ex=Math.abs(W/2*r[0])+Math.abs(3.5*r[1])+1,ey=(Math.abs(W/2*r[1])+Math.abs(3.5*r[0]))*r[2]+1;H=Math.max(4,W*.19);const half=Math.max(ex,(ey+H*r[3]*.5)*w/h);sc=[1/half,w/h/half]
   const e=1-(1-grow)**3;g.viewport(0,0,cv.width,cv.height);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT);g.enable(g.DEPTH_TEST);g.useProgram(P);g.bindVertexArray(vao)
   g.uniform4fv(U.r,r);g.uniform2fv(U.s,sc);g.uniform1f(U.grow,e);g.uniform1f(U.H,H);g.uniform1f(U.on,on);for(const [k,v] of [['lo','--lab-lo'],['hi','--accent'],['none','--line'],['mark','--heat']])g.uniform3fv(U[k],rgb(v))
   g.drawArraysInstanced(g.TRIANGLES,0,30,L.length)
  }
  const ask=()=>{if(!raf&&!dead)raf=requestAnimationFrame(draw)}
  // Vorderste Säule unter dem Zeiger: Strahl in Parallelprojektion gegen jede Säule.
  function at(px,py){
   const w=cv.clientWidth,h=cv.clientHeight,a=(px/w*2-1)/sc[0],b=(1-py/h*2)/sc[1],r=rot();let best=-1,near=Infinity
   // Punkt auf dem Strahl für s: Y=s, z=(b+Y*r.z)/r.w
   const ox=a*r[0],oy=-a*r[1],dx=r[1],dy=r[0],oz=b/r[3],dz=r[2]/r[3]
   L.forEach((c,i)=>{const top=c.h<0?.04:.06+c.h*H;let lo=-1e9,hi=1e9;for(const [o,d,m,M] of [[ox,dx,c.x-.5,c.x+.5],[oy,dy,c.y-.5,c.y+.5],[oz,dz,0,top]]){if(Math.abs(d)<1e-9){if(o<m||o>M)return;continue}const p=(m-o)/d,q=(M-o)/d;lo=Math.max(lo,Math.min(p,q));hi=Math.min(hi,Math.max(p,q))}
    if(lo<=hi&&-hi<near){near=-hi;best=i}})
   return best
  }
  let drag=null;const pos=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]}
  cv.onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,yaw,tilt,moved:false};cv.setPointerCapture(e.pointerId)}
  cv.onpointermove=e=>{if(drag){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.hypot(dx,dy)>5)drag.moved=true;if(drag.moved){yaw=Math.max(-1.25,Math.min(1.25,drag.yaw-dx*.006));tilt=Math.max(.3,Math.min(1.35,drag.tilt+dy*.006));if(on>=0)pick(-1);ask()}return}
   if(e.pointerType==='mouse'){const p=pos(e),i=at(...p);if(i!==on)pick(i,...p)}}
  cv.onpointerup=e=>{const d=drag;drag=null;if(d&&!d.moved){const p=pos(e);pick(at(...p),...p)}}
  cv.onpointercancel=()=>{drag=null};cv.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true})
  return {
   set(l,w,p){const first=!L.length;L=l;W=w;pick=p;on=-1;g.bindBuffer(g.ARRAY_BUFFER,ib);g.bufferData(g.ARRAY_BUFFER,new Float32Array(l.flatMap((c,i)=>[c.x,c.y,c.h,i])),g.DYNAMIC_DRAW);if(first){grow=0;t0=performance.now()}ask()},
   select(i){on=i;ask()},point(i){const c=L[i],p=proj(c.x,c.y,Math.max(0,c.h)*H);return [(p[0]+1)/2*cv.clientWidth,(1-p[1])/2*cv.clientHeight]},at,
   destroy(){dead=true;cancelAnimationFrame(raf);g.getExtension('WEBGL_lose_context')?.loseContext()}
  }
 }
 return {mount,bins,compare,ticks,start,back,auto,get state(){return {...S,from,to,cur,list,sky}}}
})()
if(typeof module==='object')module.exports=StatLab
