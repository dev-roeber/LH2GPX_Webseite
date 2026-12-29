'use strict'
/* LH2GPX · Messen & Höhe (Atlas 2.0, A01, erweitert um F2): Geländehöhe am Punkt, Entfernung und Höhenprofil einer Linie aus bis zu 30 Punkten und
   Vergleich „GPS-Höhe gegen Gelände“ für den gewählten Weg. Gelände- und GPS-Werte bleiben getrennt, Lücken bleiben leer. */
const ReliefTool=(()=>{
 const N=240,MOST=30,$m=n=>num(n,0)+' m'
 let box=null,pts=[],data=null,job=null,dot=null,marks=[],down=null,back=null,mode='pick'
 const host=()=>map.getContainer()
 const metres=(a,b)=>{const r=Math.PI/180,h=Math.sin((b[0]-a[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((b[1]-a[1])*r/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))}
 const say2=t=>{box.querySelector('[data-rt-text]').textContent=t}
 const source=r=>(r.regional?'Amtliches DGM1, LGLN':'Weltweites Modell, mit Bewuchs')+' · Raster ca. '+num(r.res,r.res<10?1:0)+' m'
 /* Abstand Ellipsoid–Meereshöhe (EGM96, 1°-Raster, gemeinfrei, NGA). Erklärt GPS-Höhen, die im Ganzen daneben liegen.
    Es wird nur erklärt, nie korrigiert. */
 let geoid=null
 const undulation=async(lat,lon)=>{geoid||=new Promise((ok,no)=>{const im=new Image();im.onerror=()=>no(Error('Geoid fehlt'));im.onload=()=>{const c=document.createElement('canvas');c.width=361;c.height=181;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0);ok(g.getImageData(0,0,361,181).data)};im.src='geoid.png'}).catch(e=>{geoid=null;throw e})
  const d=await geoid,x=((lon+540)%360),y=Math.max(0,Math.min(180,90-lat)),i=Math.min(359,x|0),j=Math.min(179,y|0),u=x-i,v=y-j,at=(a,b)=>d[(b*361+a)*4]/1.25-110;return (at(i,j)*(1-u)+at(i+1,j)*u)*(1-v)+(at(i,j+1)*(1-u)+at(i+1,j+1)*u)*v}
 const explain=(med,n)=>Math.abs(n)>18&&Math.abs(med-n)<=12?' Das passt zum Abstand zwischen GPS-Ellipsoid und Meereshöhe hier (etwa '+num(n,0)+' m). Dein Gerät hat vermutlich Ellipsoidhöhen aufgezeichnet.':Math.abs(med)<=12?' Dein Gerät rechnet offenbar mit Meereshöhe.':''
 /* Linie durch alle Punkte in n Stützstellen. Jede Ecke ist eine Stützstelle, damit das Profil dort stimmt. */
 function trace(pts,n=N){
  const legs=pts.slice(1).map((b,i)=>metres(pts[i],b)),total=legs.reduce((s,v)=>s+v,0),list=[pts[0]],x=[0];let base=0
  legs.forEach((m,i)=>{const a=pts[i],b=pts[i+1],dl=((b[1]-a[1]+540)%360)-180,k=Math.max(1,Math.round(n*m/(total||1)))
   for(let j=1;j<=k;j++){const f=j/k;list.push([a[0]+(b[0]-a[0])*f,a[1]+dl*f]);x.push(base+m*f)}
   base+=m})
  return {list,x,total}
 }
 // Anstieg und Abstieg. Schwankungen unter 5 m sind Rauschen des Höhenmodells und zählen nicht.
 function climb(h,min=5){let up=0,down=0,ref=null;for(const v of h){if(!Number.isFinite(v))continue;if(ref==null)ref=v;else if(v-ref>=min){up+=v-ref;ref=v}else if(ref-v>=min){down+=ref-v;ref=v}}return {up,down}}
 const pin=(p,cls)=>{const e=document.createElement('i');e.className='rt-pin '+(cls||'');e.setAttribute('aria-hidden','true');return new maplibregl.Marker({element:e}).setLngLat([p[1],p[0]]).addTo(map)}
 function line(list){
  const d={type:'Feature',properties:{},geometry:{type:'LineString',coordinates:list.map(p=>[p[1],p[0]])}}
  if(!map.getSource('relief-cut')){map.addSource('relief-cut',{type:'geojson',data:d})
   map.addLayer({id:'relief-cut',type:'line',source:'relief-cut',layout:{'line-cap':'round'},paint:{'line-color':'#ffb03a','line-width':4,'line-dasharray':[1.4,1.4]}})}
  else map.getSource('relief-cut').setData(d)
 }
 function clear(){job?.abort();job=null;for(const m of marks)m.remove();marks=[];dot?.remove();dot=null;pts=[];data=null;const u=box?.querySelector('[data-rt="undo"]');if(u)u.disabled=true
  if(map.getLayer('relief-cut'))map.removeLayer('relief-cut');if(map.getSource('relief-cut'))map.removeSource('relief-cut')
  if(box){box.querySelector('[data-rt-chart]').hidden=true}}
 async function load(list,head=''){job?.abort();const my=job=new AbortController();say2(head+'Höhen werden geladen …')
  try{const r=await DEM.sample(list,{signal:my.signal});return job===my?r:null}
  catch(e){if(job===my)say2(e.name==='AbortError'?'':head+'Höhendaten sind gerade nicht verfügbar. Die Karte bleibt nutzbar.');return null}}
 async function add(p){
  if(mode==='track'){clear();mode='pick'}
  if(pts.length>=MOST)return say2('Mehr als '+MOST+' Punkte gehen nicht. „Neu“ beginnt von vorn.')
  if(pts.length&&metres(pts.at(-1),p)<1)return
  pts.push(p);marks.push(pin(p));
  await measure()
 }
 async function undo(){if(mode==='track')return;pts.pop();marks.pop()?.remove();if(pts.length)await measure();else{clear();say2('Tippe den ersten Punkt.')}}
 async function measure(){
  const n=pts.length;job?.abort();job=null;data=null;dot?.remove();dot=null;box.querySelector('[data-rt-chart]').hidden=true;box.querySelector('[data-rt="undo"]').disabled=!n
  if(n===1){line([]);if(!cfg.online)return say2('Tippe weitere Punkte an, um die Entfernung zu messen. Höhen gibt es nur mit der Online-Karte.')
   const r=await load([pts[0]]);if(r)say2((Number.isFinite(r.heights[0])?'Gelände: '+num(r.heights[0],r.regional?1:0)+' m':'Keine Höhe vorhanden')+' · '+source(r)+'. Tippe weitere Punkte an, um zu messen.');return}
  const t=trace(pts),head=dist(t.total)+(n>2?' über '+n+' Punkte, letztes Stück '+dist(metres(pts[n-2],pts[n-1])):' Luftlinie');line(t.list)
  if(!cfg.online)return say2(head+'. Höhen gibt es nur mit der Online-Karte.')
  const r=await load(t.list,head+'. ');if(!r)return
  draw({title:head,made:true,list:t.list,x:t.x,ground:[...r.heights],gps:null,breaks:new Set(),r})
 }
 async function track(){
  const src=typeof replay==='object'&&replay?.pts?.length>1?replay.pts:null
  if(!src)return say2('Wähle zuerst einen Weg aus, dann vergleiche ich GPS-Höhe und Gelände.')
  if(!cfg.online)return say2('Dafür brauchst du die Online-Karte.')
  clear();mode='track'
  const step=Math.max(1,Math.ceil(src.length/1200)),idx=[];for(let i=0;i<src.length;i++)if(i%step===0||i===src.length-1||Engine.gap(src[i],src[Math.min(src.length-1,i+1)])||(i&&Engine.gap(src[i-1],src[i])))idx.push(i)
  const list=idx.map(i=>src[i]),r=await load(list);if(!r)return
  const breaks=new Set();idx.forEach((i,k)=>{if(k&&Engine.gap(src[i-1],src[i]))breaks.add(k)})
  // Vierter Wert = Höhe; fünfter Wert = aus Geländemodell ergänzt, also keine GPS-Messung.
  draw({title:'GPS-Höhe und Gelände',list,idx,x:idx.map(i=>series.d[i]),ground:[...r.heights],gps:list.map(p=>p[3]!=null&&!p[4]?p[3]:null),breaks,r})
 }
 const path=(ys,X,Y,breaks)=>{let s='',pen=false;ys.forEach((v,i)=>{if(v==null||!Number.isFinite(v)){pen=false;return}if(breaks.has(i))pen=false;s+=(pen?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1);pen=true});return s}
 function draw(d){
  data=d;const all=[...d.ground,...(d.gps||[])].filter(v=>v!=null&&Number.isFinite(v));if(!all.length)return say2('Für diese Strecke gibt es keine Höhen.')
  let lo=Math.min(...all),hi=Math.max(...all);const real=hi-lo;if(real<10){hi=lo+real/2+5;lo=hi-10}
  const W=600,H=130,total=d.x.at(-1)||1,X=i=>d.x[i]/total*W,Y=v=>H-8-(v-lo)/(hi-lo)*(H-20)
  Object.assign(d,{X,Y,W,H,total})
  const g=path(d.ground,X,Y,d.breaks);let area='',from=0
  const ends=[...d.breaks,d.ground.length];for(const e of ends){if(e-from>1)area+=path(d.ground.slice(from,e),i=>X(i+from),Y,new Set())+'L'+X(e-1).toFixed(1)+' '+H+'L'+X(from).toFixed(1)+' '+H+'Z';from=e}
  const c=box.querySelector('[data-rt-chart]');c.hidden=false
  c.querySelector('svg').innerHTML='<path class="rt-area" d="'+area+'"/><path class="rt-ground" d="'+g+'"/>'+(d.gps?'<path class="rt-gps" d="'+path(d.gps,X,Y,d.breaks)+'"/>':'')+'<line class="rt-cur" y1="0" y2="'+H+'"/>'
  let cmp='',mid=null;if(d.gps){const e=d.gps.map((v,i)=>v==null?null:v-d.ground[i]).filter(v=>v!=null&&Number.isFinite(v)).sort((a,b)=>a-b);mid=e.length?e[e.length>>1]:null;cmp=e.length?' GPS liegt im Mittel '+$m(Math.abs(e[e.length>>1]))+(e[e.length>>1]<0?' unter':' über')+' dem Gelände.':' Dieser Weg enthält keine gemessenen GPS-Höhen.'}
  const ends2=d.ground.filter(Number.isFinite),diff=ends2.at(-1)-ends2[0],c2=d.made&&climb(d.ground)
  if(d.made)say2(d.title+' · Ziel '+(Math.abs(diff)<1?'gleich hoch wie der Start':$m(Math.abs(diff))+(diff>0?' höher':' tiefer')+' als der Start')+' · bergauf '+$m(c2.up)+', bergab '+$m(c2.down)+' · '+source(d.r)+'.')
  else say2(d.title+' · '+dist(d.total)+' · '+$m(Math.min(...d.ground))+' bis '+$m(Math.max(...d.ground))+' · '+source(d.r)+'.'+cmp)
  c.querySelector('.rt-key').hidden=!d.gps
  if(mid!=null){const p=d.list[d.list.length>>1];undulation(p[0],p[1]).then(n=>{if(data===d&&box)box.querySelector('[data-rt-text]').textContent+=explain(mid,n)}).catch(e=>console.warn(e))}
  const s=c.querySelector('input');s.max=d.list.length-1;s.value=0;cursor(0)
 }
 function cursor(i,fromPlayer){
  if(!data)return;i=Math.max(0,Math.min(data.list.length-1,Math.round(i)));const x=data.X(i),l=box.querySelector('.rt-cur');l.setAttribute('x1',x);l.setAttribute('x2',x)
  const s=box.querySelector('input[type=range]'),t=dist(data.x[i])+' · Gelände '+(Number.isFinite(data.ground[i])?$m(data.ground[i]):'unbekannt')+(data.gps?' · GPS '+(data.gps[i]==null?'fehlt':$m(data.gps[i])):'')
  s.value=i;s.setAttribute('aria-valuetext',t);box.querySelector('[data-rt-val]').textContent=t
  const p=data.list[i];dot?dot.setLngLat([p[1],p[0]]):dot=pin(p,'rt-dot')
  if(data.idx&&!fromPlayer&&!playing){const at=replay.pts[data.idx[i]];seek(series.timed?(at[2]-replay.pts[0][2])/series.duration:data.idx[i]/(replay.pts.length-1))}
 }
 const nearest=x=>{let a=0,b=data.x.length-1;while(b-a>1){const m=(a+b)>>1;data.x[m]<x?a=m:b=m}return x-data.x[a]<data.x[b]-x?a:b}
 addEventListener('lh2gpx-seek',e=>{if(box&&data?.idx){const i=e.detail.index;let k=data.idx.findIndex(v=>v>=i);cursor(k<0?data.idx.length-1:k,true)}})
 // Klicks auf die Karte gehören dem Werkzeug, solange es offen ist. Ziehen bleibt Verschieben.
 const onDown=e=>{down=[e.clientX,e.clientY]}
 const onClick=e=>{if(!e.target.closest('.maplibregl-canvas-container')||e.target.closest('.maplibregl-marker'))return
  e.stopPropagation();if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>6)return
  const b=host().getBoundingClientRect(),c=map.unproject([e.clientX-b.left,e.clientY-b.top]);add([c.lat,((c.lng+540)%360)-180])}
 const onKey=e=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))close()}
 function open(){
  if(box)return close()
  back=document.activeElement;box=document.createElement('section');box.className='rt-box';box.setAttribute('aria-label','Messen und Höhe')
  box.innerHTML='<div class="rt-head"><b>Messen &amp; Höhe</b><button type="button" class="ui-btn icon" data-rt="x" aria-label="Schließen">'+icon('close')+'</button></div><p role="status" data-rt-text>Tippe Punkte auf der Karte an: Der erste zeigt die Höhe, ab zwei siehst du Entfernung und Höhenprofil.</p>'+
   '<div data-rt-chart hidden><div class="rt-plot"><svg viewBox="0 0 600 130" preserveAspectRatio="none" aria-hidden="true"></svg><input type="range" min="0" step="1" aria-label="Position im Höhenprofil"></div><div class="rt-foot"><output data-rt-val></output><span class="rt-key"><i class="g"></i>Gelände <i class="s"></i>GPS</span></div></div>'+
   '<div class="rt-actions"><button type="button" class="ui-btn ui-btn--sm" data-rt="mid">Kartenmitte nehmen</button><button type="button" class="ui-btn ui-btn--sm" data-rt="undo" disabled>Punkt zurück</button><button type="button" class="ui-btn ui-btn--sm" data-rt="trk">Gewählter Weg</button><button type="button" class="ui-btn ui-btn--sm" data-rt="new">Neu</button></div>'
  document.querySelector('#geo').append(box);mode='pick'
  box.onclick=e=>{const k=e.target.closest('[data-rt]')?.dataset.rt;if(k==='x')close();else if(k==='mid'){const c=map.getCenter();add([c.lat,c.lng])}else if(k==='undo')undo();else if(k==='trk')track();else if(k==='new'){clear();mode='pick';say2('Tippe den ersten Punkt.')}}
  const s=box.querySelector('input');s.oninput=()=>cursor(+s.value)
  s.onpointermove=e=>{if(!data||e.pointerType!=='mouse')return;const b=s.getBoundingClientRect();cursor(nearest((e.clientX-b.left)/b.width*data.total))}
  s.onpointerdown=e=>{if(!data)return;const b=s.getBoundingClientRect();e.preventDefault();s.focus();cursor(nearest((e.clientX-b.left)/b.width*data.total))}
  host().addEventListener('pointerdown',onDown,true);host().addEventListener('click',onClick,true);addEventListener('keydown',onKey)
  host().classList.add('rt-on');box.querySelector('[data-rt="mid"]').focus({preventScroll:true})
 }
 function close(){if(!box)return;clear();host().removeEventListener('pointerdown',onDown,true);host().removeEventListener('click',onClick,true);removeEventListener('keydown',onKey);host().classList.remove('rt-on');box.remove();box=null;(back?.isConnected&&back.offsetParent?back:document.querySelector('#mapTools'))?.focus({preventScroll:true})}
 addEventListener('hashchange',close)
 return {open,close,add,undo,trace,climb,track,undulation,explain,active:()=>!!box,get data(){return data}}
})()
