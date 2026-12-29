'use strict'
/* LH2GPX · Reisen: erkannte mehrtägige Reisen als Übersicht (#reisen) und mit eigener Seite (#reise=VON..BIS)
   aus Karte, Tagen, Wetter, Fotos und Film. Erkennung und Kennzahlen kommen aus journey.js. */
const Trips=(()=>{
 const DAY=864e5,KEY=/^#reise=(\d{4}-\d\d-\d\d)\.\.(\d{4}-\d\d-\d\d)$/,H={'X-Web1':'1'},WXDAYS=21
 const MONTH=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],WD=['So','Mo','Di','Mi','Do','Fr','Sa']
 let found=null,source=null,key='',view=null,urls=[],epoch=0
 const list=()=>{if(source!==days){source=days;found=Journey.find(days)}return found}
 const plural=(n,a,b)=>num(n,0)+' '+(n===1?a:b),span=t=>date(t.from)+' bis '+date(t.to),link=t=>'#reise='+t.from+'..'+t.to
 // Der häufigste Ort kostet bei großen Konten 50 ms, jede Karte braucht ihn zweimal: einmal je Datenstand rechnen.
 let base=null,baseOf=null
 const homeAt=t=>{if(baseOf!==days){baseOf=days;base=Journey.homes(dated())}return base(t.from)}
 // Name des längsten benannten Aufenthalts unterwegs, sonst der Monat.
 const named=(r,home)=>{const n=r.name;return r.kind==='visit'&&n&&!PLACES[modeKey(n)]&&n!=='Aufenthalt'&&n!==n.toUpperCase()&&!(home&&Core.meters(r.pts[0],home)<3e4)}
 const stays=(d,home)=>[...new Set(d.items.filter(r=>named(r,home)).sort((a,b)=>(a.start??0)-(b.start??0)).map(r=>r.name))]
 function place(t){
  const home=homeAt(t),sum=new Map()
  for(const d of t.has)for(const r of d.items){const n=r.name;if(!named(r,home))continue
   sum.set(n,(sum.get(n)||0)+Math.max(1,(r.end??0)-(r.start??0)))}
  return [...sum].sort((a,b)=>b[1]-a[1])[0]?.[0]||null
 }
 function title(t){const p=place(t),m=MONTH[+t.from.slice(5,7)-1]+' '+t.from.slice(0,4);return p?p+', '+m:'Reise im '+m}
 const tracks=ds=>ds.flatMap(d=>d.items).filter(r=>r.kind==='track'&&r.pts.length>1).sort((a,b)=>(a.start??0)-(b.start??0))
 // Wege abseits des häufigsten Orts, sonst alle: Bei einer Flugreise schrumpft der Urlaubsort sonst zu einem Punkt.
 function away(t){const home=homeAt(t),rs=tracks(t.has),far=home?rs.filter(r=>r.pts.every(p=>Core.meters(p,home)>3e4)):rs;return far.length?far:rs}
 const same=(a,b)=>a.from===b.from&&a.to===b.to

 /* Alle Wege einer Reise als ein Weg, damit Karte, Kameraflug und Video sie am Stück zeigen. Lücken trennt die Engine an Zeit und Abstand. */
 const joined=new WeakMap()
 function record(range){
  const [from,to]=range.split('..'),t=Journey.trip(dated(),from,to),rs=tracks(t.has);if(!rs.length)return null
  const hit=joined.get(t.has[0]);if(hit?.day===range&&hit.of===days)return hit.r
  const all=rs.flatMap(r=>r.pts),step=Math.max(1,Math.ceil(all.length/12000)),pts=all.filter((p,i)=>i%step===0||i===all.length-1||Engine.gap(p,all[i+1])||Engine.gap(all[i-1],p))
  const r={...Engine.metrics({id:'trip:'+range,kind:'track',name:title(t),source:'Reise',mode:'',pts,start:pts[0][2],end:pts.at(-1)[2],day:range}),m:sum(t.has,'m')}
  joined.set(t.has[0],{day:range,of:days,r});return r
 }
 async function onRoads(r){
  const rs=tracks(inside(r.day).filter(d=>d.items));if(cfg.roads===false||rs.length>60||!rs.every(x=>x.cloud))return r
  const all=[];for(let i=0;i<rs.length;i+=8)all.push(...await Promise.all(rs.slice(i,i+8).map(x=>loadRoute(x,true))))
  if(!all.some(x=>x.road))return r
  const pts=all.flatMap(x=>x.pts),step=Math.max(1,Math.ceil(pts.length/12000))
  return {...r,road:Engine.timeline(r.pts).d.at(-1),pts:pts.filter((p,i)=>i%step===0||i===pts.length-1||Engine.gap(p,pts[i+1])||Engine.gap(pts[i-1],p))}
 }
 function inside(range){const [a,b]=range.split('..');return dated().filter(d=>d.day>=a&&d.day<=b)}

 function sketch(t){
  const q=Journey.sketch(t,homeAt(t),500);if(!q)return '<div class="tp-none">Kein aufgezeichneter Weg</div>'
  const W=320,HH=180,k=Math.max(q.w/(W-40),q.h/(HH-40),1),x=v=>(W/2+(v-q.x)/k).toFixed(1),y=v=>(HH/2+(v-q.y)/k).toFixed(1)
  return '<svg viewBox="0 0 '+W+' '+HH+'" aria-hidden="true"><path class="jr-way" pathLength="1" d="'+q.lines.map(l=>'M'+l.map(p=>x(p[0])+' '+y(p[1])).join('L')).join('')+'"/>'+q.nights.map(n=>'<circle class="jr-night" cx="'+x(n[0])+'" cy="'+y(n[1])+'" r="4"/>').join('')+'</svg>'
 }
 function overview(el){
  const all=list(),years=Map.groupBy?Map.groupBy(all,t=>t.from.slice(0,4)):all.reduce((m,t)=>m.set(t.from.slice(0,4),[...(m.get(t.from.slice(0,4))||[]),t]),new Map()),ds=dated()
  el.innerHTML='<div class="row spread"><h1>Deine Reisen</h1><a class="pill" href="#tage">Alle Tage</a></div><p class="muted">'+(all.length?plural(all.length,'Reise','Reisen')+' erkannt. Als Reise gilt, wenn du mindestens eine Nacht weiter als '+dist(30e3)+' von deinem häufigsten Ort warst.':'Noch keine Reise erkannt. Sobald du mindestens eine Nacht weiter als '+dist(30e3)+' von deinem häufigsten Ort verbringst, erscheint sie hier von selbst.')+'</p>'+
   [...years].map(([y,ts])=>'<section><h2>'+y+'</h2><div class="tp-grid">'+ts.map(x=>{const t=Journey.trip(ds,x.from,x.to),f=Journey.facts(t);return '<a class="card tp-card" href="'+link(x)+'">'+sketch(t)+'<b>'+esc(title(t))+'</b><small>'+span(x)+'</small><span>'+plural(t.n,'Tag','Tage')+(f.m?' · '+dist(f.m):'')+'</span></a>'}).join('')+'</div></section>').join('')
 }

 /* ---------- Eigene Seite ---------- */
 function page(el,from,to){
  const t=Journey.trip(dated(),from,to),f=Journey.facts(t),all=list(),i=all.findIndex(x=>same(x,t)),rs=tracks(t.has),my=epoch
  const go=(x,label,s)=>x?'<a class="pill" href="'+link(x)+'" aria-label="'+label+'" title="'+label+'">'+s+'</a>':''
  const cell=(v,n)=>v==null||v===''?'':'<div><strong>'+v+'</strong><small>'+n+'</small></div>'
  if(!t.has.length){el.innerHTML='<div class="row spread"><h1>Reise nicht gefunden</h1><a class="pill" href="#reisen">Alle Reisen</a></div><p>Für '+esc(from===to?date(from):span(t))+' liegen keine Daten vor.</p>';return}
  const color=k=>ShowMap.COLORS[k%ShowMap.COLORS.length]
  el.innerHTML='<div class="row spread"><div><h1>'+esc(title(t))+'</h1><p class="muted">'+span(t)+'</p></div><div class="row">'+go(all[i+1],'Frühere Reise','‹')+go(i>0?all[i-1]:null,'Spätere Reise','›')+'<a class="pill" href="#reisen">Alle Reisen</a></div></div>'+
   '<div class="numbers tp-facts">'+cell(plural(t.n,'Tag','Tage'),'Dauer')+cell(f.m==null?null:dist(f.m),'Strecke')+cell(f.up==null?null:num(f.up,0)+' m','Aufstieg')+cell(f.far==null?null:dist(f.far),'Am weitesten vom Start')+cell(f.best?dist(f.best.m):null,'Längster Tag')+'</div>'+
   (rs.length?'<section class="card tp-map"><div class="tp-stage" role="region" aria-label="Karte der Reise">'+sketch(t)+'</div><div class="row wrap"><button type="button" class="ui-btn ui-btn--primary" data-do="film">Film ansehen</button><button type="button" class="ui-btn ui-btn--secondary" data-do="video">Video erstellen</button><button type="button" class="ui-btn ui-btn--secondary" data-do="map">Auf der großen Karte</button><button type="button" class="ui-btn ui-btn--secondary" data-do="gpx">GPX</button><button type="button" class="ui-btn ui-btn--secondary" data-do="book">Reisebuch (PDF)</button></div></section>':'')+
   '<section class="card"><h2>Tag für Tag</h2><ol class="tp-days">'+t.list.map((d,k)=>{const day=Rhythm.iso(Rhythm.ms(t.from)+k*DAY),w=WD[new Date(day+'T12:00Z').getUTCDay()]
    return '<li>'+(d?'<button type="button" data-day="'+day+'"><i style="background:'+color(k)+'"></i>':'<div><i></i>')+'<span class="grow"><b>Tag '+(k+1)+' · '+w+', '+date(day)+'</b><small>'+(d?dist(d.m)+(d.ele!==false&&d.up>=1?' · '+num(d.up,0)+' m Aufstieg':'')+(d.visits?' · '+plural(d.visits,'Aufenthalt','Aufenthalte'):''):'Keine Aufzeichnung')+'</small></span><span class="tp-wx" data-wx="'+k+'"></span>'+(d?'</button>':'</div>')+'</li>'}).join('')+'</ol><p class="muted tp-wxnote" hidden>Wetter: Modellwerte von Open-Meteo, Tiefst- und Höchstwert am Ort des Tages.</p></section><section class="card tp-photos" hidden></section>'
  el.onclick=e=>{const d=e.target.closest('[data-day]')?.dataset.day,a=e.target.closest('[data-do]')?.dataset.do
   if(d){selectedDay=d;filter={s:t.from,u:t.to};location.hash='tage'}
   else if(a==='gpx')exportDialog(rs);else if(a==='book')book(t);else if(a)big(t,a)}
  weather(el,t,my);photos(el,t,my);if(rs.length)stage(el.querySelector('.tp-stage'),t,color,my)
 }
 // Das Reisebuch wird selten gebraucht: seine Dateien erst beim ersten Öffnen laden.
 let kit=null
 const script=src=>new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();no(Error(src))};document.head.append(s)})
 async function book(t){try{await (kit||=script('pdf.js').then(()=>script('book.js')));Book.open(t)}catch(e){kit=null;console.warn(e);say('Das Reisebuch konnte nicht geladen werden. Bitte noch einmal versuchen.')}}
 const big=(t,what)=>play(record(t.from+'..'+t.to),what)
 // Weg auf die große Karte holen, auf Wunsch mit Kameraflug (film) oder Videofenster (video).
 async function play(r,what){
  if(!r)return
  // Den Weg erst freigeben: Lag er schon auf der Karte, würde der Flug sonst vor dem Neuzeichnen starten und gleich wieder enden.
  heat=false;$('#heat').setAttribute('aria-pressed','false');replay=null;pick(r);if(what==='map'||mapOff)return
  for(let n=0;n<600&&scope===r.day&&replay?.id!==r.id;n++)await new Promise(ok=>setTimeout(ok,100))
  if(location.hash==='#karte'&&scope===r.day&&replay?.id===r.id)what==='video'?Flight.video():Flight.fly()
 }
 async function stage(box,t,color,my){
  if(!cfg.online||typeof maplibregl!=='object')return
  const el=document.createElement('div');el.className='tp-live';box.append(el)
  const routes=t.list.map((d,k)=>({color:color(k),segs:d?tracks([d]).map(r=>r.pts):[]})).filter(r=>r.segs.length),segs=routes.flatMap(r=>r.segs),mid=segs[0][0]
  try{
   const {map,ready}=ShowMap.create(el,mid);if(!map)return el.remove();view=map;await ready
   if(my!==epoch)return
   ShowMap.routes(map,routes);ShowMap.fit(map,segs,{duration:0,maxZoom:14});box.classList.add('is-live');map.scrollZoom.disable()
  }catch(e){console.warn(e);el.remove()}
 }
 async function weather(el,t,my){
  if(typeof Wx!=='object'||!Wx.allowed())return
  const jobs=t.list.map((d,k)=>{const r=d&&(tracks([d])[0]||d.items.find(x=>x.pts?.length)),p=r?.pts[r.pts.length>>1];return p&&{k,p,at:Date.parse(d.day+'T12:00Z')}}).filter(Boolean).slice(0,WXDAYS)
  let some=false
  const run=async()=>{for(let j;(j=jobs.shift())&&my===epoch;)try{
   const h=await Wx.day(j.p[0],j.p[1],j.at),v=(h.temperature_2m||[]).filter(x=>x!=null);if(my!==epoch||!v.length)continue
   const rain=(h.precipitation||[]).reduce((a,b)=>a+(b||0),0),w=Wx.pick(h,j.at)
   el.querySelector('[data-wx="'+j.k+'"]').innerHTML='<b>'+num(Math.min(...v),0)+' bis '+num(Math.max(...v),0)+' °C</b><small>'+esc(rain>=.5?num(rain,1)+' mm Niederschlag':w.label)+'</small>'
   if(!some){some=true;el.querySelector('.tp-wxnote').hidden=false}
  }catch{}}
  await Promise.all([run(),run(),run()])
 }
 // Fotos der Reise aus Webkonto und Gerät, nach Tagen geordnet. Die Bilder selbst lädt erst blob().
 async function pictures(t){
  let all=[]
  if(typeof Cloud!=='undefined'&&Cloud.state()==='account'){const r=await fetch('/api/v1/photos?day='+t.from+'&until='+t.to,{headers:H,cache:'no-store'})
   if(r.ok)all=(await r.json()).filter(p=>p.day>=t.from&&p.day<=t.to).map(p=>({day:p.day,name:p.name,blob:async()=>{const q=await fetch('/api/v1/photos/'+p.id,{headers:H});return q.ok?q.blob():null}}))}
  const keys=await tx('gallery',false,o=>o('gallery').getAllKeys(IDBKeyRange.bound(t.from+'/',t.to+'/￿')))
  for(const k of keys)all.push({day:String(k).slice(0,10),blob:async()=>{const a=await get(k,'gallery');return a?.file instanceof Blob?a.file:a?.data?new Blob([a.data],{type:a.type||'image/jpeg'}):null}})
  return all.sort((a,b)=>a.day.localeCompare(b.day))
 }
 async function photos(el,t,my){
  let all=[];try{all=await pictures(t)}catch(e){console.warn(e)}
  if(my!==epoch||!all.length)return
  const box=el.querySelector('.tp-photos');box.hidden=false;box.innerHTML='<h2>Fotos · '+num(all.length,0)+'</h2><div class="gallery"></div><button type="button" class="ui-btn ui-btn--secondary">Weitere Fotos</button>'
  const grid=box.querySelector('.gallery'),more=box.lastElementChild;let n=0
  const next=async()=>{more.disabled=true
   for(const p of all.slice(n,n+=12)){const b=await p.blob().catch(()=>null);if(my!==epoch)return;if(!b)continue
    const u=URL.createObjectURL(b),k=document.createElement('button');urls.push(u);k.type='button';k.innerHTML='<img loading="lazy" src="'+u+'" alt="Foto vom '+date(p.day)+'">'
    k.onclick=()=>show('Foto vom '+date(p.day),'<img class="bigPhoto" alt="Foto vom '+date(p.day)+'" src="'+u+'">');grid.append(k)}
   more.disabled=false;more.hidden=n>=all.length}
  more.onclick=next;next()
 }

 function leave(){epoch++;key='';view?.remove();view=null;for(const u of urls)URL.revokeObjectURL(u);urls=[]}
 function mount(){
  const el=$('#reisen'),m=KEY.exec(location.hash),ds=dated(),now=(m?m[1]+m[2]+Journey.trip(ds,m[1],m[2]).has.map(d=>d.day+d.m+d.items.length).join():'all'+ds.length+ds[0]?.day+ds.at(-1)?.day)+cfg.unit
  // Nachgeladene ältere Jahre bauen eine offene Reise nicht neu auf.
  if(now===key&&el.firstChild)return
  leave();key=now;el.onclick=null;m?page(el,m[1],m[2]):overview(el)
  document.title=el.querySelector('h1').textContent+' · LH2GPX'
 }
 return {mount,leave,play,record,inside,list,title,place,tracks,away,stays,homeAt,pictures,onRoads}
})()
