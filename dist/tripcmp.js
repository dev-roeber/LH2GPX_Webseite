'use strict'
/* LH2GPX · Zwei Wege vergleichen (Atlas 2.0, A06). Höhe, Tempo oder Zeit über der zurückgelegten Strecke.
   Rechnet nur mit den gemessenen Punkten. Fehlende Höhen und GPS-Lücken bleiben Lücken in der Linie. */
const TripCmp=(()=>{
 const E=typeof Engine==='object'?Engine:require('./engine.js'),P=typeof Playback==='object'?Playback:require('./playback.js')
 const VALUES={ele:{name:'Höhe',unit:'m',digits:0,get:(c,i)=>c.pts[i][3]??null},v:{name:'Tempo',unit:'km/h',digits:1,get:(c,i)=>c.v[i]},t:{name:'Zeit',unit:'min',digits:0,get:(c,i)=>c.series.timed?(c.pts[i][2]-c.pts[0][2])/6e4:null}}
 // Weg aufbereiten: Strecke je Punkt, Tempo je Punkt, Stellen mit GPS-Lücke.
 function curve(r){const series=E.timeline(r.pts);return {r,pts:r.pts,series,d:series.d,total:series.d.at(-1)||0,v:P.speeds(series,r.pts),cut:new Set(P.cuts(r.pts))}}
 // Letzter Punkt, dessen Strecke m noch nicht überschreitet.
 function index(c,m){let a=0,b=c.d.length-1;while(a<b){const k=Math.ceil((a+b)/2);if(c.d[k]<=m)a=k;else b=k-1}return a}
 function value(c,key,m){
  if(m<0||m>c.total+1e-6)return null;const i=index(c,m),get=VALUES[key].get,a=get(c,i);if(i+1>=c.pts.length||c.d[i]===m||c.cut.has(i+1))return a
  const b=get(c,i+1);return a==null||b==null?null:a+(b-a)*(m-c.d[i])/(c.d[i+1]-c.d[i]||1)}
 // Werte in gleichen Schritten über die Strecke, null = nicht gemessen.
 // Tempo wird über ein Stück von rund 3 % der Strecke gemittelt, sonst überdeckt das Rauschen den Vergleich.
 const samples=(c,key,max,n)=>Array.from({length:n+1},(_,i)=>{const m=max*i/n;if(key!=='v')return value(c,key,m);if(m>c.total+1e-6)return null;let s=0,k=0;for(let j=-4;j<=4;j++){const v=value(c,'v',m+j*max/260);if(v!=null){s+=v;k++}}return k&&value(c,'v',m)!=null?s/k:null})
 // Stelle im Player (0…1) zu einer Strecke.
 function place(c,m){const i=index(c,m);if(!c.series.timed)return i/Math.max(1,c.pts.length-1);const b=c.pts[i+1],q=b&&!c.cut.has(i+1)&&c.d[i+1]>c.d[i]?(m-c.d[i])/(c.d[i+1]-c.d[i]):0;return Math.max(0,Math.min(1,(c.pts[i][2]+(b?(b[2]-c.pts[i][2])*q:0)-c.pts[0][2])/c.series.duration))}
 function facts(c){const r=c.r,h=r.moving?r.moving/3600:null,top=c.v.reduce((a,v)=>v!=null&&v>a?v:a,0);return {m:c.total,moving:r.moving||null,up:r.ele===false||!c.pts.some(p=>p[3]!=null)?null:r.up,mean:h?c.total/1000/h:null,top:top||null}}

 /* ---------- Ansicht ---------- */
 let S={a:null,b:null,key:'ele'},root=null,list=[],A=null,B=null,cur=-1,ro=null
 const N=200,nm=r=>label(r)+' · '+date(r.day)+' · '+dist(r.m)
 function mount(el,every){
  ro?.disconnect();root=el;if(!root)return
  list=every.flatMap(d=>d.items).filter(r=>r.kind==='track'&&r.pts?.length>2&&r.m>200).sort((a,b)=>(b.start||0)-(a.start||0)).slice(0,400)
  if(list.length<2){root.remove();return}
  const has=id=>list.some(r=>r.id===id);if(!has(S.a))S.a=list[0].id;if(!has(S.b)||S.b===S.a)S.b=twin(list.find(r=>r.id===S.a)).id
  const opts=id=>list.map(r=>'<option value="'+esc(r.id)+'"'+(r.id===id?' selected':'')+'>'+esc(nm(r))+'</option>').join('')
  root.innerHTML='<div class="row spread vl-head"><h2>Wege vergleichen</h2><div class="seg" role="group" aria-label="Vergleichswert">'+Object.entries(VALUES).map(([k,v])=>'<button type="button" data-tc="'+k+'" aria-pressed="'+(S.key===k)+'">'+v.name+'</button>').join('')+'</div></div>'+
   '<div class="tc-pick"><label><span><i class="tc-a"></i>Weg A</span><select data-w="a">'+opts(S.a)+'</select></label><label><span><i class="tc-b"></i>Weg B</span><select data-w="b">'+opts(S.b)+'</select></label></div>'+
   '<div class="vl-plot tc-plot"></div><div class="tc-facts"></div><div class="row wrap vl-foot"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-go="a">A auf der Karte abspielen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-go="b">B auf der Karte abspielen</button></div>'
  root.onchange=e=>{const w=e.target.dataset.w;if(!w)return;S[w]=e.target.value;load()}
  root.onclick=e=>{const k=e.target.closest('[data-tc]')?.dataset.tc,g=e.target.closest('[data-go]')?.dataset.go
   if(k){S.key=k;for(const b of root.querySelectorAll('[data-tc]'))b.setAttribute('aria-pressed',b.dataset.tc===k);draw()}else if(g)go(g)}
  let w=0;ro=new ResizeObserver(()=>{if(!root.isConnected)return ro.disconnect();if(root.clientWidth&&root.clientWidth!==w){w=root.clientWidth;requestAnimationFrame(()=>root.isConnected&&draw())}});load();ro.observe(root)
 }
 // Vorschlag für B: ähnlich langer Weg, bevorzugt gleiche Fortbewegung.
 const twin=r=>list.filter(x=>x.id!==r.id).reduce((a,x)=>{const s=Math.abs(Math.log(x.m/r.m))+(x.mode===r.mode?0:1);return !a||s<a.s?{s,x}:a},null).x
 function load(){A=curve(list.find(r=>r.id===S.a));B=curve(list.find(r=>r.id===S.b));cur=-1;draw()}
 const max=()=>Math.max(A.total,B.total,1)
 function go(w){const c=w==='a'?A:B,m=cur<0?0:Math.min(c.total,max()*cur/N);playFrom=place(c,m);pick(c.r)}
 const say2=(v,k)=>v==null?'nicht gemessen':num(v,VALUES[k].digits)+' '+VALUES[k].unit
 function draw(){
  if(!root||!A)return
  const plot=root.querySelector('.tc-plot'),V=VALUES[S.key],a=samples(A,S.key,max(),N),b=samples(B,S.key,max(),N),all=[...a,...b].filter(v=>v!=null),W=Math.max(260,plot.clientWidth),H=W<520?220:260,L=46,R=10,T=16,F=24
  const x=i=>L+(W-L-R)*i/N,fa=facts(A),fb=facts(B)
  const row=(n,p,q,f)=>p==null&&q==null?'':'<tr><th scope="row">'+n+'</th><td>'+(p==null?'–':f(p))+'</td><td>'+(q==null?'–':f(q))+'</td><td>'+(p==null||q==null?'–':(q-p>0?'+':q-p<0?'−':'')+f(Math.abs(q-p)))+'</td></tr>'
  root.querySelector('.tc-facts').innerHTML='<div class="vl-table" tabindex="0" role="region" aria-label="Werte im Vergleich"><table><thead><tr><th scope="col">Wert</th><th scope="col">Weg A</th><th scope="col">Weg B</th><th scope="col">Unterschied</th></tr></thead><tbody>'+
   row('Strecke',fa.m,fb.m,dist)+row('In Bewegung',fa.moving,fb.moving,v=>v<5400?num(v/60,0)+' min':num(v/3600,1)+' h')+row('Aufstieg',fa.up,fb.up,v=>num(v,0)+' m')+row('Schnitt in Bewegung',fa.mean,fb.mean,v=>num(v,1)+' km/h')+row('Höchstes Tempo',fa.top,fb.top,v=>num(v,0)+' km/h')+'</tbody></table></div>'
  if(!all.length){plot.innerHTML='<p class="muted">Für beide Wege liegt hier kein Messwert vor.</p>';return}
  let lo=S.key==='ele'?Math.min(...all):0,hi=Math.max(...all);if(hi-lo<1)hi=lo+1
  const p=10**Math.floor(Math.log10((hi-lo)/3)),step=[1,2,2.5,5,10].map(k=>k*p).find(k=>(hi-lo)/k<=4.5);lo=Math.floor(lo/step)*step;hi=Math.ceil(hi/step)*step
  const y=v=>H-F-(H-F-T)*(v-lo)/(hi-lo),path=v=>{let o='',on=false;v.forEach((q,i)=>{if(q==null){on=false;return}o+=(on?'L':'M')+x(i).toFixed(1)+' '+y(q).toFixed(1);on=true});return o}
  const km=cfg.unit==='mi'?1609.344:1000,kmStep=(q=>{const z=10**Math.floor(Math.log10(q));return [1,2,5,10].map(k=>k*z).find(k=>q/k<=1)||q})(max()/km/(W<520?4:7)),marks=[];for(let k=0;k*km<=max()*1.0001;k=+(k+kmStep).toPrecision(8))marks.push(k)
  const end=v=>{for(let i=v.length-1;i>=0;i--)if(v[i]!=null)return i;return -1},tag=(v,t,c)=>{const i=end(v);return i<0?'':'<text class="'+c+'" x="'+Math.min(W-6,x(i)+2).toFixed(1)+'" y="'+Math.max(12,y(v[i])-8).toFixed(1)+'" text-anchor="end">'+t+'</text>'}
  plot.innerHTML='<svg class="vl-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" tabindex="0" role="slider" aria-label="'+V.name+' beider Wege über der Strecke, mit Pfeiltasten durchgehen" aria-valuemin="0" aria-valuemax="'+N+'" aria-valuenow="0"><g class="vl-grid">'+Array.from({length:Math.round((hi-lo)/step)+1},(_,i)=>lo+i*step).map(v=>'<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v).toFixed(1)+'" y2="'+y(v).toFixed(1)+'"/><text x="'+(L-7)+'" y="'+(y(v)+4).toFixed(1)+'" text-anchor="end">'+num(v,step%1?1:0)+'</text>').join('')+'<text x="0" y="10">'+V.unit+'</text></g><g class="vl-ax">'+marks.map((k,i)=>'<text x="'+(L+(W-L-R)*k*km/max()).toFixed(1)+'" y="'+(H-6)+'" text-anchor="'+(k*km>max()*.96?'end':'middle')+'">'+num(k,kmStep<1?1:0)+(i===marks.length-1?' '+cfg.unit:'')+'</text>').join('')+'</g>'+
   '<path class="tc-line b" d="'+path(b)+'"/><path class="tc-line a" d="'+path(a)+'"/>'+tag(a,'A','tc-ta')+tag(b,'B','tc-tb')+'<g class="tc-cur" hidden><line y1="'+T+'" y2="'+(H-F)+'"/><circle class="a" r="5"/><circle class="b" r="5"/></g></svg><div class="vl-tip" hidden></div>'
  const svg=plot.querySelector('svg'),tip=plot.querySelector('.vl-tip'),g=plot.querySelector('.tc-cur')
  const show=i=>{cur=i;if(i<0){tip.hidden=true;g.setAttribute('hidden','');return}
   g.removeAttribute('hidden');g.querySelector('line').setAttribute('x1',x(i));g.querySelector('line').setAttribute('x2',x(i));for(const [k,v] of [['a',a],['b',b]]){const c=g.querySelector('.'+k);c.toggleAttribute('hidden',v[i]==null);if(v[i]!=null){c.setAttribute('cx',x(i));c.setAttribute('cy',y(v[i]))}}
   const text='nach '+dist(max()*i/N);svg.setAttribute('aria-valuenow',i);svg.setAttribute('aria-valuetext',text+', A '+say2(a[i],S.key)+', B '+say2(b[i],S.key))
   const out=(v,c)=>max()*i/N>c.total+1?'schon am Ziel':say2(v,S.key);tip.innerHTML='<span>'+text+'</span><b class="tc-v"><i class="tc-a"></i>'+out(a[i],A)+'</b><b class="tc-v"><i class="tc-b"></i>'+out(b[i],B)+'</b>';tip.hidden=false
   const w=tip.offsetWidth,l=x(i)+14+w>W?x(i)-w-14:x(i)+14;tip.style.transform='translate('+Math.max(0,l).toFixed(0)+'px,'+T+'px)'}
  const at=e=>{const r=svg.getBoundingClientRect(),i=Math.round(((e.clientX-r.left)*W/r.width-L)/(W-L-R)*N);return i<-3||i>N+3?-1:Math.max(0,Math.min(N,i))}
  svg.onpointermove=svg.onpointerdown=e=>show(at(e));svg.onpointerleave=e=>{if(e.pointerType==='mouse'&&!svg.matches(':focus'))show(-1)}
  svg.onkeydown=e=>{const i=Math.max(0,cur),j={ArrowRight:i+(cur<0?0:1),ArrowLeft:i-1,PageUp:i+20,PageDown:i-20,Home:0,End:N}[e.key];if(j!=null){e.preventDefault();show(Math.max(0,Math.min(N,j)))}else if(e.key==='Escape')show(-1)}
  if(cur>=0)show(cur)
 }
 // Aus dem Player heraus: dieser Weg als A, passender Partner als B.
 function open(id){S.a=id;S.b=null;year='';location.hash='statistik';setTimeout(()=>StatPage.reveal(document.getElementById('tripCmp'))?.scrollIntoView({block:'start'}),350)}
 if(typeof document==='object'){const ref=document.getElementById('open3');if(ref){ref.insertAdjacentHTML('beforebegin','<button class="ui-btn ui-btn--secondary fx-btn" id="cmpBtn" aria-label="Weg vergleichen" title="Diesen Weg mit einem anderen vergleichen">'+icon('chart')+'<span>Vergleich</span></button>');document.getElementById('cmpBtn').onclick=()=>replay&&open(replay.id)
  const b=document.getElementById('cmpBtn'),fit=()=>{b.hidden=!replay||replay.kind!=='track'||days.reduce((n,d)=>n+d.items.filter(r=>r.kind==='track'&&r.pts?.length>2&&r.m>200).length,0)<2};addEventListener('lh2gpx-seek',e=>{if(e.detail.f===0)fit()});fit()}}
 return {mount,open,curve,value,samples,place,facts,get state(){return {...S,A,B,cur}}}
})()
if(typeof module==='object')module.exports=TripCmp
