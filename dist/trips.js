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
 /* ---------- Echtes Gelände als Bild: Karten zeigen zuerst die Skizze, danach das 3D-Relief der Reise. Jedes Relief wird einmal gezeichnet,
    fotografiert und wieder abgebaut, immer nur eines zur Zeit: So bleibt es bei höchstens einem weiteren WebGL-Kontext. ---------- */
 const shots=new Map(),queue=[];let busy=false,eye=null
 const reliefOn=()=>typeof Scene3D==='object'&&cfg.realTerrain!==false&&cfg.online&&navigator.onLine&&(typeof Tier!=='object'||Tier.level()>0)
 function photo(box,img,now){const c=document.createElement('canvas');c.className='tp-relief';c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);c.setAttribute('aria-hidden','true');box.append(c);box.classList.add('has-relief');if(now)c.style.animation='none'}
 function relief(box,t){
  if(!reliefOn()||!box)return
  const id=t.from+t.to+sum(t.has,'m')+[1,1.5,2][Tier.level()],hit=shots.get(id);if(hit)return photo(box,hit,true)
  eye||=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){eye.unobserve(e.target);queue.push(e.target);work()}},{rootMargin:'120px'})
  box.job={id,t};eye.observe(box)
 }
 async function work(){
  if(busy)return;busy=true
  try{for(let box;box=queue.shift();){
   if(!box.isConnected||!reliefOn())continue
   const {id,t}=box.job,{pts,cuts}=ReliefView.join(away(t));if(pts.length<2)continue
   const hold=document.createElement('span'),c=document.createElement('canvas');hold.className='tp-dark';hold.append(c);box.append(hold);let sc=null
   try{
    const real=await new Promise(ok=>{sc=Scene3D.mount(c,pts,{key:id,cuts,orbit:false,noIntro:true,dem:true});if(sc?.kind!=='webgl')return ok(false);sc.setProgress(1);sc.onReal=()=>ok(true);sc.onFail=()=>ok(false);setTimeout(ok,15000,false)})
    if(real&&box.isConnected){sc.setLight(ReliefView.prefs.light);const img=sc.snapshot();shots.set(id,img);if(shots.size>30)shots.delete(shots.keys().next().value);photo(box,img)}
   }catch(e){console.warn(e)}finally{sc?.dispose();hold.remove()}
   await new Promise(ok=>setTimeout(ok,60))
  }}finally{busy=false}
 }

 /* ---------- Übersicht: Globus mit allen Zielen, darunter die Reisen als Karten ---------- */
 const RAD=Math.PI/180,ORDER={new:['Neueste zuerst',()=>0],far:['Weiteste zuerst',(a,b)=>b.away-a.away],long:['Längste zuerst',(a,b)=>b.t.n-a.t.n],km:['Meiste Kilometer',(a,b)=>(b.f.m||0)-(a.f.m||0)]}
 const pickOf={year:'all',sort:'new'};let globe=null,last=null
 // Ziel einer Reise: der Punkt, der am weitesten vom häufigsten Ort entfernt liegt.
 function goal(t,home){
  let best=null,m=-1
  for(const d of t.has)for(const r of d.items){const p=r.pts||[],step=Math.max(1,p.length>>5);for(let i=0;i<p.length;i+=step){const v=home?Core.meters(p[i],home):0;if(v>m){m=v;best=p[i]}}}
  return best&&{p:best,m:Math.max(0,m)}
 }
 // Kamera so stellen, dass alle Punkte zu sehen sind.
 function aim(ps,now){
  ps=ps.filter(Boolean);if(!globe||!ps.length)return
  const u=ps.map(p=>[Math.cos(p[0]*RAD)*Math.sin(p[1]*RAD),Math.sin(p[0]*RAD),Math.cos(p[0]*RAD)*Math.cos(p[1]*RAD)]),s=[0,1,2].map(i=>u.reduce((a,x)=>a+x[i],0)),l=Math.hypot(...s)
  // Ziele rund um die Welt haben keine sinnvolle Mitte: dann vom häufigsten Ort aus auf die ganze Erde schauen.
  const c=l/u.length>.25?s.map(x=>x/l):u.at(-1),far=Math.acos(Math.max(-1,Math.min(1,Math.min(...u.map(x=>x[0]*c[0]+x[1]*c[1]+x[2]*c[2])))))
  globe.face(Math.atan2(c[0],c[2]),Math.max(-1.1,Math.min(1.1,Math.asin(c[1])-(far<.5?.1*far:0))),Math.min(3.75,Math.max(1.62,1+4.4*far)),now)
 }
 const sphere=(host,at,more)=>typeof Stage3D==='object'?Stage3D.mount(host,{scene:'globe',globe:true,yaw:at[1]*RAD,pitch:at[0]*RAD,low:-1.3,dist:3.75,y:0,sway:0,drift:.00004,fit:1.05,reach:26,label:'Globus',...more}):null
 const facts=x=>'<b>'+esc(x.title)+'</b><small>'+span(x.x)+'</small><span>'+plural(x.t.n,'Tag','Tage')+(x.f.m?' · '+dist(x.f.m):'')+'</span>'
 function overview(el){
  const ds=dated(),found=list().map(x=>{const t=Journey.trip(ds,x.from,x.to),home=homeAt(t),g=goal(t,home);return {x,t,home,f:Journey.facts(t),title:title(t),at:g?.p,away:g?.m||0,short:place(t)||MONTH[+x.from.slice(5,7)-1]+' '+x.from.slice(0,4)}})
  const years=[...new Set(found.map(q=>q.x.from.slice(0,4)))];if(!years.includes(pickOf.year))pickOf.year='all'
  const head='<div class="row spread"><h1>Deine Reisen</h1><a class="pill" href="#tage">Alle Tage</a></div>'
  if(!found.length){el.innerHTML=head+'<section class="card tp-empty"><div class="st-stage"></div><div><h2>Noch keine Reise erkannt</h2><p>Sobald du mindestens eine Nacht weiter als '+dist(30e3)+' von deinem häufigsten Ort verbringst, erscheint sie hier.</p><div class="row wrap"><button type="button" class="ui-btn ui-btn--primary" data-import>'+icon('plus')+'<span>Importieren</span></button><a class="pill" href="#tage">Alle Tage</a></div></div></section>';el.querySelector('[data-import]').onclick=importDialog;globe=sphere(el.querySelector('.st-stage'),[30,10],{});if(!globe)el.querySelector('.st-stage').remove();else globe.update({items:[],home:null},'Globus');return}
  const top=k=>found.reduce((a,b)=>k(b)>k(a)?b:a),far=top(q=>q.away),long=top(q=>q.t.n),km=found.reduce((a,q)=>a+(q.f.m||0),0),cell=(n,v,sub)=>'<div><dt>'+n+'</dt><dd>'+v+(sub?'<small>'+esc(sub)+'</small>':'')+'</dd></div>'
  el.innerHTML=head+
   '<section class="st-hero tp-hero"><div class="st-hero-text"><span class="tag">'+(records.length?'Alle Jahre':'Beispieldaten')+'</span><strong class="st-big">'+plural(found.length,'Reise','Reisen')+'</strong><p>'+plural(found.reduce((a,q)=>a+q.t.n,0),'Tag','Tage')+' unterwegs</p><dl>'+
    cell('Weiteste Reise',dist(Math.round(far.away/1e3)*1e3),far.short)+cell('Längste Reise',plural(long.t.n,'Tag','Tage'),long.short)+cell('Strecke',dist(Math.round(km/1e3)*1e3),'auf allen Reisen')+'</dl></div>'+
    '<div class="tp-globe"><div class="st-stage"></div><div class="tp-now" hidden></div><div class="tp-zoom" role="group" aria-label="Globus">'+(found.filter(q=>q.at).length>1?'<button type="button" data-tour aria-label="Rundflug durch alle Reisen" title="Rundflug durch alle Reisen" aria-pressed="false">'+icon('play')+'</button>':'')+'<button type="button" data-zoom="in" aria-label="Globus vergrößern">'+icon('plus')+'</button><button type="button" data-zoom="out" aria-label="Globus verkleinern">'+icon('minus')+'</button><button type="button" data-zoom="fit" aria-label="Alle Ziele zeigen">'+icon('target')+'</button></div></div>'+
    '<small class="st-tip">Ziehen dreht, Antippen öffnet die Reise. Tag und Nacht wie gerade jetzt. Karte: Natural Earth</small></section>'+
   '<div class="tp-bar">'+(years.length>1?'<div class="pg-chips" role="group" aria-label="Jahr">'+['all',...years].map(y=>'<button type="button" data-year="'+y+'" aria-pressed="'+(pickOf.year===y)+'">'+(y==='all'?'Alle':y)+'</button>').join('')+'</div>':'')+
    '<label>Sortierung<select>'+Object.entries(ORDER).map(([k,[n]])=>'<option value="'+k+'"'+(k===pickOf.sort?' selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'+
   '<div class="tp-grid"></div><p class="muted">Als Reise gilt, wenn du mindestens eine Nacht weiter als '+dist(30e3)+' von deinem häufigsten Ort warst.</p>'
  let shown=[],focus=null
  const fit=now=>{const v=shown.filter(q=>q.at);if(v.length)aim([...v.map(q=>q.at),v[0].home],now)}
  /* Rundflug: vom ältesten zum neuesten Ziel, Bogen für Bogen, die Strecke zählt mit. Anfassen oder erneutes Drücken beendet ihn. */
  const card=el.querySelector('.tp-now'),btn=el.querySelector('[data-tour]');let timer=0,touring=false
  function halt(back=true){if(!touring)return;touring=false;clearTimeout(timer);globe?.fly(null);card.hidden=true;btn.setAttribute('aria-pressed','false');btn.innerHTML=icon('play');if(back)fit()}
  function tour(){
   if(touring)return halt()
   const v=shown.filter(q=>q.at),way=v.map((q,i)=>i).sort((a,b)=>v[a].x.from.localeCompare(v[b].x.from)),pace=Math.max(1700,Math.min(3600,9e4/way.length));if(!globe||!way.length)return
   touring=true;btn.setAttribute('aria-pressed','true');btn.innerHTML=icon('pause');let n=0,km=0
   const next=()=>{if(!el.isConnected||el.hidden||!touring)return halt(false);if(n>=way.length)return halt();const q=v[way[n]];km+=q.f.m||0
    globe.fly(way[n],way.slice(0,n));aim([q.at,q.home])
    card.hidden=false;card.innerHTML='<small>'+(n+1)+' von '+way.length+'</small>'+facts(q)+'<i class="hm-line" style="--w:'+((n+1)/way.length).toFixed(3)+'"></i><small>Auf Reisen bisher '+dist(Math.round(km/1e3)*1e3)+'</small>';n++;timer=setTimeout(next,pace)}
   next()
  }
  const draw=first=>{halt(false)
   const [,order]=ORDER[pickOf.sort];shown=found.filter(q=>pickOf.year==='all'||q.x.from.startsWith(pickOf.year)).sort(order)
   let y='';el.querySelector('.tp-grid').innerHTML=shown.map((q,i)=>{const mark=q.x.from.slice(0,4)!==y;y=q.x.from.slice(0,4);return '<a class="card tp-card" href="'+link(q.x)+'" data-k="'+i+'" style="--i:'+Math.min(i,11)+'"><span class="tp-scene"><span class="tp-plane">'+sketch(q.t)+'</span>'+(mark||pickOf.sort!=='new'?'<em>'+y+'</em>':'')+'</span>'+facts(q)+'</a>'}).join('')
   el.querySelectorAll('.tp-card').forEach((a,i)=>relief(a.querySelector('.tp-scene'),shown[i].t))
   const v=shown.filter(q=>q.at);globe?.update({items:v.map(q=>({lat:q.at[0],lon:q.at[1],name:q.title,short:q.short})),home:v[0]?.home||null},'Globus mit '+plural(v.length,'Reiseziel','Reisezielen'));fit(first)}
  globe=sphere(el.querySelector('.st-stage'),v0(found),{onPick:k=>{const q=shown.filter(q=>q.at)[k];if(q)location.hash=link(q.x)}})
  if(!globe)el.querySelector('.tp-globe').hidden=true
  draw(true)
  el.querySelector('.st-stage').addEventListener('pointerdown',()=>halt(false))
  el.querySelector('select').onchange=e=>{pickOf.sort=e.target.value;draw()}
  // Karte und Globus gehören zusammen: Wer eine Reise ansieht, sieht ihren Bogen.
  const look=e=>{const a=e.target.closest?.('.tp-card'),k=a?shown.filter(q=>q.at).indexOf(shown[a.dataset.k]):-1;if(k===focus)return;focus=k;globe?.mark(k)}
  el.onpointerover=e=>{if(e.pointerType==='mouse')look(e)};el.onfocusin=look
  el.onclick=e=>{const b=e.target.closest('[data-year],[data-zoom],[data-tour],.tp-card');if(!b)return
   if('tour' in b.dataset)return tour()
   if(b.dataset.zoom)halt(false)
   if(b.dataset.year){pickOf.year=b.dataset.year;for(const x of el.querySelectorAll('[data-year]'))x.setAttribute('aria-pressed',x===b);draw()}
   else if(b.dataset.zoom)b.dataset.zoom==='fit'?fit():globe?.zoom(b.dataset.zoom==='in'?.62:1.6)
   else name(b)}
  // Zurück aus einer Reise: Ihr Bild schrumpft wieder in die Karte.
  if(last){const a=el.querySelector('.tp-card[href="'+last+'"]');last=null;if(a)name(a)}
 }
 const v0=found=>found.find(q=>q.at)?.at||[30,10]
 function name(card){for(const x of card.parentNode.querySelectorAll('.tp-scene'))x.style.viewTransitionName='';card.querySelector('.tp-scene').style.viewTransitionName='trip';setTimeout(()=>{if(card.isConnected)card.querySelector('.tp-scene').style.viewTransitionName=''},900)}

 /* ---------- Eigene Seite ---------- */
 function page(el,from,to){
  const t=Journey.trip(dated(),from,to),f=Journey.facts(t),all=list(),i=all.findIndex(x=>same(x,t)),rs=tracks(t.has),my=epoch
  const go=(x,label,s)=>x?'<a class="pill" href="'+link(x)+'" aria-label="'+label+'" title="'+label+'">'+s+'</a>':''
  const cell=(v,n)=>v==null||v===''?'':'<div><strong>'+v+'</strong><small>'+n+'</small></div>'
  if(!t.has.length){el.innerHTML='<div class="row spread"><h1>Reise nicht gefunden</h1><a class="pill" href="#reisen">Alle Reisen</a></div><p>Für '+esc(from===to?date(from):span(t))+' liegen keine Daten vor.</p>';return}
  last=link(t)
  const color=k=>ShowMap.COLORS[k%ShowMap.COLORS.length]
  el.innerHTML='<div class="row spread"><div><h1>'+esc(title(t))+'</h1><p class="muted">'+span(t)+'</p></div><div class="row">'+go(all[i+1],'Frühere Reise','‹')+go(i>0?all[i-1]:null,'Spätere Reise','›')+'<a class="pill" href="#reisen">Alle Reisen</a></div></div>'+
   '<section class="st-hero tp-hero tp-one"><div class="st-hero-text"><div class="tp-facts">'+cell(plural(t.n,'Tag','Tage'),'Dauer')+cell(f.m==null?null:dist(f.m),'Strecke')+cell(f.up==null?null:num(f.up,0)+' m','Aufstieg')+cell(f.far==null?null:dist(f.far),'Am weitesten vom Start')+cell(f.best?dist(f.best.m):null,'Längster Tag')+'</div></div><div class="tp-globe"><div class="st-stage"></div></div></section>'+
   (rs.length?'<section class="card tp-map"><div class="tp-stage" role="region" aria-label="Karte der Reise">'+sketch(t)+'</div><div class="row wrap"><button type="button" class="ui-btn ui-btn--primary" data-do="film">Film ansehen</button><button type="button" class="ui-btn ui-btn--secondary" data-do="video">Video erstellen</button><button type="button" class="ui-btn ui-btn--secondary" data-do="map">Auf der großen Karte</button><button type="button" class="ui-btn ui-btn--secondary" data-do="gpx">GPX</button><button type="button" class="ui-btn ui-btn--secondary" data-do="book">Reisebuch (PDF)</button></div></section>':'')+
   '<section class="card"><h2>Tag für Tag</h2><ol class="tp-days">'+t.list.map((d,k)=>{const day=Rhythm.iso(Rhythm.ms(t.from)+k*DAY),w=WD[new Date(day+'T12:00Z').getUTCDay()]
    return '<li>'+(d?'<button type="button" data-day="'+day+'"><i style="background:'+color(k)+'"></i>':'<div><i></i>')+'<span class="grow"><b>Tag '+(k+1)+' · '+w+', '+date(day)+'</b><small>'+(d?dist(d.m)+(d.ele!==false&&d.up>=1?' · '+num(d.up,0)+' m Aufstieg':'')+(d.visits?' · '+plural(d.visits,'Aufenthalt','Aufenthalte'):''):'Keine Aufzeichnung')+'</small></span><span class="tp-wx" data-wx="'+k+'"></span>'+(d?'</button>':'</div>')+'</li>'}).join('')+'</ol><p class="muted tp-wxnote" hidden>Wetter: Modellwerte von Open-Meteo, Tiefst- und Höchstwert am Ort des Tages.</p></section><section class="card tp-photos" hidden></section>'
  el.onclick=e=>{const d=e.target.closest('[data-day]')?.dataset.day,a=e.target.closest('[data-do]')?.dataset.do
   if(d){selectedDay=d;filter={s:t.from,u:t.to};location.hash='tage'}
   else if(a==='gpx')exportDialog(rs);else if(a==='book')book(t);else if(a)big(t,a)}
  const home=homeAt(t),aimed=goal(t,home)?.p,box=el.querySelector('.tp-globe')
  if(aimed)globe=sphere(box.firstChild,aimed,{drift:0});if(!globe)box.hidden=true
  else{globe.update({items:[{lat:aimed[0],lon:aimed[1],name:title(t),short:place(t)||MONTH[+t.from.slice(5,7)-1]}],home},'Globus: Lage der Reise '+title(t));aim([aimed,home],true)}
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

 function leave(){epoch++;key='';globe?.destroy();globe=null;const el=$('#reisen');el.onpointerover=el.onfocusin=null;view?.remove();view=null;for(const u of urls)URL.revokeObjectURL(u);urls=[]}
 function mount(){
  const el=$('#reisen'),m=KEY.exec(location.hash),ds=dated(),now=(m?m[1]+m[2]+Journey.trip(ds,m[1],m[2]).has.map(d=>d.day+d.m+d.items.length).join():'all'+ds.length+ds[0]?.day+ds.at(-1)?.day)+cfg.unit
  // Nachgeladene ältere Jahre bauen eine offene Reise nicht neu auf.
  if(now===key&&el.firstChild)return
  leave();key=now;el.onclick=null;m?page(el,m[1],m[2]):overview(el);if(m)el.querySelector('.tp-stage')?.style.setProperty('view-transition-name','trip')
  document.title=el.querySelector('h1').textContent+' · LH2GPX'
 }
 return {sketch,relief,mount,leave,play,record,inside,list,title,place,tracks,away,stays,homeAt,pictures,onRoads}
})()
