'use strict'
/* LH2GPX · Monatsbericht (#monat=JJJJ-MM): Strecke im Vergleich, Tage, Karte, Rekorde, neue Orte, Reisen und Länder eines Monats.
   Rechnet mit den Tagen im Browser. Nur die Länder kommen aus der Statistik des Webkontos. */
const Monthly=(()=>{
 const NODE=typeof module!=='undefined'&&module.exports,K=NODE?require('./core.js'):Core
 const MONTH=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'],KEY=/^#monat=(\d{4}-(?:0[1-9]|1[0-2]))$/
 const title=m=>MONTH[+m.slice(5)-1]+' '+m.slice(0,4),length=m=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).getUTCDate()
 const shift=(m,n)=>{const t=new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+n,1));return t.toISOString().slice(0,7)}
 const of=(ds,m,until=31)=>ds.filter(d=>d.day.startsWith(m+'-')&&+d.day.slice(8)<=until),metres=ds=>ds.reduce((a,d)=>a+(d.m||0),0)
 /* Vergleich mit Vormonat und Vorjahresmonat. Im laufenden Monat zählt dort nur derselbe Abschnitt. */
 function compare(ds,m,now){
  const live=now?.startsWith(m),until=live?+now.slice(8):31,sum=metres(of(ds,m)),by=new Map();for(const d of ds)if(/^\d{4}-/.test(d.day)){const k=d.day.slice(0,7);by.set(k,(by.get(k)||0)+(d.m||0))}
  const all=[...by].filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])
  return {live,sum,before:metres(of(ds,shift(m,-1),until)),year:metres(of(ds,shift(m,-12),until)),place:sum>0?all.findIndex(x=>x[0]===m)+1:0,months:all.length}
 }
 /* Haltepunkte des Monats, an denen vorher im Umkreis von rund zwei Kilometern nie ein Punkt lag. */
 const cell=(lat,lon)=>[Math.floor(lat*100),Math.floor(lon*100*Math.max(.1,Math.cos(Math.round(lat)*Math.PI/180)))]
 function fresh(ds,m){
  const seen=new Set(),out=[],key=(a,b)=>a*1e5+b,add=p=>{const c=cell(p[0],p[1]);seen.add(key(c[0],c[1]))}
  let old=0;for(const d of ds)if(d.day<m+'-01'&&/^\d{4}-/.test(d.day)){old++;for(const r of d.items)for(const p of r.pts)add(p)}
  if(!old)return []
  for(const d of of(ds,m).sort((a,b)=>a.day.localeCompare(b.day))){
   const stops=d.items.flatMap(r=>r.kind==='visit'?[r.pts[0]]:r.m>200?[r.pts[0],r.pts.at(-1)]:[]).filter(Boolean)
   for(const p of stops){const [a,b]=cell(p[0],p[1]);let hit=false;for(let i=-2;i<=2&&!hit;i++)for(let j=-2;j<=2;j++)if(seen.has(key(a+i,b+j))){hit=true;break}
    if(!hit){out.push({p,day:d.day});add(p)}}
  }
  return out
 }
 /* Nächster Ort aus places.json (höchstens 7 km entfernt), jeder nur einmal. */
 function towns(stops,rows){
  const list=[],out=new Map();for(const r of rows){const c=r.split('|');if(c[5]==='s')list.push([+c[3],+c[4],c[0],c[1]])}
  for(const s of stops){let best=null,near=7000;const w=.07/Math.max(.1,Math.cos(s.p[0]*Math.PI/180));for(const t of list){if(Math.abs(t[0]-s.p[0])>.07||Math.abs(t[1]-s.p[1])>w)continue;const d=K.meters(t,s.p);if(d<near){near=d;best=t}}
   if(best&&!out.has(best[2]+best[3]))out.set(best[2]+best[3],{name:best[2],land:best[3],day:s.day})}
  return [...out.values()]
 }
 if(NODE)return {shift,length,compare,fresh,towns}

 let key='',epoch=0,view=null,places=null,lands=null
 const today=()=>new Date().toLocaleDateString('sv'),plural=(n,a,b)=>num(n,0)+' '+(n===1?a:b),link=m=>'#monat='+m
 const loading=()=>Cloud.state()==='account'&&!Cloud.complete()
 const land=c=>{try{return new Intl.DisplayNames('de',{type:'region'}).of(c)}catch{return c}}
 const known=()=>[...new Set(dated().map(d=>d.day.slice(0,7)))].sort()
 // Letzter abgeschlossener Monat mit Daten, sonst der jüngste.
 const latest=()=>{const all=known();return all.filter(m=>m<today().slice(0,7)).at(-1)||all.at(-1)}
 const than=(a,b,name)=>!(b>0)?'':Math.abs(a/b-1)<.005?'genauso viel wie '+name:num(Math.abs(a/b-1)*100,0)+' % '+(a>b?'mehr':'weniger')+' als '+name
 function sentence(m,c){
  if(!c.sum)return 'In diesem Monat ist keine Strecke aufgezeichnet.'
  const span=c.live?' bis zum selben Tag':'',parts=[than(c.sum,c.before,'im '+MONTH[+shift(m,-1).slice(5)-1]+span),than(c.sum,c.year,'im '+title(shift(m,-12))+span)].filter(Boolean)
  return (parts.length?'Das ist '+parts.join(' und ')+'.':'')+(c.months>2&&c.place?' '+(c.place===1?'Dein stärkster Monat überhaupt.':'Platz '+c.place+' von '+c.months+' Monaten.'):'')
 }
 function records(ds,all,m,end=shift(m,1)){
  const L=[['day','Längster Tag',dist],['track','Längster Weg am Stück',dist],['up','Größter Aufstieg',v=>num(v,0)+' m'],['high','Höchster Punkt',v=>num(v,0)+' m'],['moving','Längste Zeit in Bewegung',hours]],zone=cfg.timezone==='local'?'local':'UTC'
  const R=Rhythm.records(ds,zone,today()),upTo=all.filter(d=>d.day<end),A=upTo.length-ds.length>=30?Rhythm.records(upTo,zone,today()):{}
  return L.filter(([k])=>R[k]).map(([k,t,f],i)=>{const r=R[k],d=ds.find(x=>x.day===r.day),top=A[k]?.day.startsWith(m);return '<button type="button" data-day="'+r.day+'" style="--i:'+i+'">'+dayGlyph(d)+'<span><small>'+t+'</small><b>'+f(r.v)+'</b><small>'+date(r.day)+(top?' · <em>neuer Rekord</em>':'')+'</small></span></button>'}).join('')
 }
 function page(el,m){
  const all=dated(),ds=of(all,m),months=known(),i=months.indexOf(m),prev=months.filter(x=>x<m).at(-1),next=months.find(x=>x>m),c=compare(all,m,today()),my=epoch
  const go=(x,s,label)=>x?'<a class="pill" href="'+link(x)+'" aria-label="'+label+': '+title(x)+'" title="'+title(x)+'">'+s+'</a>':''
  const head='<div class="row spread"><div><h1>Monatsbericht '+title(m)+'</h1>'+(c.live?'<p class="muted">Der Monat läuft noch.</p>':'')+'</div><div class="row">'+go(prev,'‹','Früherer Monat')+go(next,'›','Späterer Monat')+'<a class="pill" href="#statistik">Statistik</a></div></div>'
  if(!ds.length){el.innerHTML=head+(loading()?'<p>Frühere Jahre laden noch …</p>':'<p>Für diesen Monat liegen noch keine Daten vor. Sobald du unterwegs warst, entsteht hier dein Bericht.</p>'+(prev||next?'<p><a class="ui-btn ui-btn--primary" href="'+link(prev||next)+'">Bericht '+title(prev||next)+' ansehen</a></p>':''));return}
  const cellOf=(v,n)=>'<div><strong>'+v+'</strong><small>'+n+'</small></div>',n=length(m),top=Math.max(1,...ds.map(d=>d.m)),by=new Map(ds.map(d=>[+d.day.slice(8),d])),modes=breakdown(ds).filter(x=>x[1].m>0),sumModes=modes.reduce((a,b)=>a+b[1].m,0)||1
  const trips=Trips.list().filter(t=>t.from.slice(0,7)<=m&&t.to.slice(0,7)>=m),routes=ds.filter(d=>d.items.some(r=>r.kind==='track'&&r.pts.length>1))
  el.innerHTML=head+'<section class="st-hero mo-hero"><div class="st-hero-text"><span class="tag">'+plural(ds.filter(d=>d.m>0).length,'Tag','Tage')+' unterwegs</span><strong class="st-big">'+StatPage.round(c.sum)+'</strong><p class="mo-line">'+sentence(m,c)+'</p></div><div class="st-stage" id="moStage"></div><small class="st-tip">Jede Säule ist ein Tag, jede Reihe eine Woche. Ziehen dreht, Antippen öffnet.</small></section><div class="numbers tp-facts">'+cellOf(dist(c.sum),'Strecke')+cellOf(ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m':'–','Aufstieg')+cellOf(hours(sum(ds,'moving')),'In Bewegung')+cellOf(num(ds.filter(d=>d.m>0).length,0)+' von '+n,'Tage unterwegs')+'</div>'+
   '<section class="card"><h2>Tag für Tag</h2><div class="mo-days" style="--n:'+n+';--first:'+((new Date(m+'-01T12:00Z').getUTCDay()+6)%7+1)+'">'+Array.from({length:n},(_,k)=>{const d=by.get(k+1),day=m+'-'+String(k+1).padStart(2,'0');return d?'<button type="button" data-day="'+day+'" aria-label="'+date(day)+': '+dist(d.m)+'" title="'+date(day)+' · '+dist(d.m)+'"><i style="--h:'+(d.m/top).toFixed(3)+'"></i><span>'+(k+1)+'</span></button>':'<div><i></i><span>'+(k+1)+'</span></div>'}).join('')+'</div></section>'+
   (routes.length?'<section class="card tp-map" hidden><h2>Deine Wege</h2><div class="tp-stage" role="region" aria-label="Karte des Monats"></div></section>':'')+
   '<section class="card"><h2>Rekorde des Monats</h2><div class="st-best">'+(records(ds,all,m)||'<p>Keine Strecke aufgezeichnet.</p>')+'</div></section>'+
   '<div class="st-two"><section class="card" id="moNew"><h2>Neue Orte</h2><p class="muted">Wird gesucht …</p></section><section class="card"><h2>Wie du unterwegs warst</h2>'+(modes.length?'<div class="md-origins">'+modes.slice(0,6).map(([k,v],j)=>'<div class="md-origin" style="--w:'+(v.m/sumModes).toFixed(3)+';--i:'+j+'"><span>'+esc(modeName(k.slice(2)))+'</span><b>'+dist(v.m)+' · '+num(v.m/sumModes*100,0)+' %</b><i></i></div>').join('')+'</div>':'<p>Keine Strecke aufgezeichnet.</p>')+'</section></div>'+
   (trips.length?'<section class="card"><h2>Reisen</h2><div class="list">'+trips.map(t=>'<a class="item" href="#reise='+t.from+'..'+t.to+'">'+esc(Trips.title(Journey.trip(all,t.from,t.to)))+'<b class="end">'+date(t.from)+' bis '+date(t.to)+'</b></a>').join('')+'</div></section>':'')+
   '<section class="card" id="moLands" hidden></section><button type="button" class="ui-btn ui-btn--secondary" data-do="share">Bericht teilen</button>'
  el.onclick=e=>{const d=e.target.closest('[data-day]')?.dataset.day;if(d)StatPage.openDay(d);else if(e.target.closest('[data-do=share]'))share(el,m,c,ds)}
  calendar(el,m,n,by);found(el,all,m,my);countries(el,m,my);if(routes.length)stage(el,routes,my)
 }
 // 3D-Kalender: Wochen hintereinander, Montag links. Tage anderer Monate bleiben leer.
 function calendar(el,m,n,by){
  const box=el.querySelector('#moStage'),first=(new Date(m+'-01T12:00Z').getUTCDay()+6)%7,W=Math.ceil((first+n)/7),nr=(i,j)=>i*7+j-first+1,iso=k=>m+'-'+String(k).padStart(2,'0')
  const s=typeof Stage3D==='object'?Stage3D.mount(box,{scene:'bars',yaw:-.42,pitch:.62,dist:4,y:.2,fit:1.4,label:'3D-Kalender '+title(m)+': Strecke je Tag',onPick:k=>{const d=nr(k.row,k.col);if(by.has(d))StatPage.openDay(iso(d))}}):null
  s?.update({v:Array.from({length:W},(_,i)=>Array.from({length:7},(_,j)=>{const d=nr(i,j);return d<1||d>n?null:by.get(d)?.m||0})),cols:['Mo','Di','Mi','Do','Fr','Sa','So'],rows:Array.from({length:W},(_,i)=>Math.max(1,nr(i,0))+'.'),deep:1.75,high:.8,tip:(i,j,v)=>date(iso(nr(i,j)))+' · '+(v?dist(v):by.has(nr(i,j))?'keine Strecke':'keine Daten')})
 }
 async function share(el,m,c,ds){
  const news=[...el.querySelectorAll('#moNew b')].map(b=>b.textContent),text=['Mein '+title(m),dist(c.sum)+' an '+plural(ds.filter(d=>d.m>0).length,'Tag','Tagen'),news.length&&'Zum ersten Mal in: '+news.join(', ')].filter(Boolean).join('\n')
  if(navigator.share)await navigator.share({text}).catch(e=>{if(e.name!=='AbortError')fail(e)});else download(new Blob([text]),'LH2GPX-'+m+'.txt')
 }
 const names=async stops=>towns(stops,await (places??=fetch('places.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(d=>d.places.split('\n')).catch(e=>{places=null;throw e})))
 async function found(el,all,m,my){
  const box=el.querySelector('#moNew'),put=h=>{if(my===epoch)box.innerHTML='<h2>Neue Orte</h2>'+h}
  // Ob ein Ort neu ist, steht erst fest, wenn alle früheren Jahre da sind.
  if(loading())return put('<p class="muted">Frühere Jahre laden noch …</p>')
  const stops=fresh(all,m);if(!stops.length)return put('<p>'+(all.some(d=>d.day<m+'-01')?'In diesem Monat warst du nur in Gegenden, die du schon kanntest.':'Das ist dein erster Monat mit Daten, ab dem nächsten stehen hier neue Orte.')+'</p>')
  try{
   const t=await names(stops)
   put(t.length?'<p>'+'Hier warst du in diesem Monat zum ersten Mal.</p><ul class="mo-new">'+t.slice(0,24).map(x=>'<li><button type="button" data-day="'+x.day+'"><b>'+esc(x.name)+'</b><small>'+(x.land==='DE'?'':esc(land(x.land))+' · ')+date(x.day)+'</small></button></li>').join('')+'</ul>'+(t.length>24?'<small>und '+num(t.length-24,0)+' weitere</small>':''):'<p>'+plural(stops.length,'neue Stelle','neue Stellen')+' abseits von Ortschaften.</p>')
  }catch(e){console.warn(e);put('<p>Die Ortsnamen konnten nicht geladen werden.</p>')}
 }
 /* Länder je Jahr: {Jahr: {Land: Tage je Monat}}. Gemerkt, bis neue Daten kommen. */
 function byCountry(year){
  if(Cloud.state()!=='account')return Promise.resolve(null)
  if(lands?.of!==days)lands={of:days,years:{}}
  const tz=cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC',at=lands.years
  return at[year]??=fetch('/api/v1/stats/'+year+'?tz='+encodeURIComponent(tz),{headers:{'X-Web1':'1'},cache:'no-store'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(s=>s.countries||null).catch(()=>{delete at[year];return null})
 }
 const line=(c,n,max,sub='')=>'<div class="md-origin" style="--w:'+(n/max).toFixed(3)+'"><span>'+esc(land(c))+'</span><b>'+plural(n,'Tag','Tage')+sub+'</b><i></i></div>'
 async function countries(el,m,my){
  const c=(await byCountry(m.slice(0,4)))?.[m.slice(0,4)],box=el.querySelector('#moLands');if(!c||my!==epoch)return
  const k=+m.slice(5)-1,list=Object.entries(c).map(([a,v])=>[a,v[k]]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);if(!list.length)return
  box.hidden=false;box.innerHTML='<h2>Länder</h2><div class="md-origins">'+list.map(([a,n])=>line(a,n,list[0][1])).join('')+'</div>'
 }
 /* Abschnitt „Tage je Land“ der Statistik. s = Antwort von /stats, year = Jahr oder 'Alle Daten'. */
 function landsHTML(s,year){
  const sums=v=>v.reduce((a,b)=>a+b,0),ys=Object.entries(s.countries||{}),all=new Map()
  for(const [y,c] of ys)for(const [a,v] of Object.entries(c)){const x=all.get(a)||{n:0,years:[]};x.n+=sums(v);x.years.push([y,sums(v)]);all.set(a,x)}
  const list=[...all].sort((a,b)=>b[1].n-a[1].n);if(!list.length)return ''
  const whole=year==='Alle Daten',mon=v=>v.map((n,i)=>n?MONTH[i].slice(0,3)+' '+n:'').filter(Boolean).join(', ')
  return '<section class="card" id="stLands"><h2>Tage je Land</h2><p>'+(whole?'Über alle Jahre':'Im Jahr '+esc(year))+' warst du in '+plural(list.length,'Land','Ländern')+'.</p><div class="md-origins">'+list.map(([a,x])=>line(a,x.n,list[0][1].n)).join('')+'</div>'+
   '<details><summary>'+(whole?'Nach Jahren':'Nach Monaten')+'</summary><dl class="mo-lands">'+list.map(([a,x])=>'<div><dt>'+esc(land(a))+'</dt><dd>'+(whole?x.years.map(([y,n])=>y+': '+n).join(', '):mon(s.countries[year][a]))+'</dd></div>').join('')+'</dl></details>'+
   '<small>Ein Tag zählt für jedes Land, in dem du an ihm warst, am Grenztag also für beide. Überflogene Länder und Privatzonen zählen nicht. Grenzen: Natural Earth.</small></section>'
 }
 async function stage(el,ds,my){
  if(!cfg.online||typeof maplibregl!=='object')return
  const card=el.querySelector('.tp-map'),box=card.querySelector('.tp-stage'),at=document.createElement('div');card.hidden=false;at.className='tp-live';box.append(at)
  const routes=ds.map((d,k)=>({color:ShowMap.COLORS[k%ShowMap.COLORS.length],segs:Trips.tracks([d]).map(r=>r.pts)})),segs=routes.flatMap(r=>r.segs)
  try{const {map,ready}=ShowMap.create(at,segs[0][0]);if(!map)throw Error('Karte');view=map;await ready;if(my!==epoch)return;ShowMap.routes(map,routes);ShowMap.fit(map,segs,{duration:0,maxZoom:14});box.classList.add('is-live');map.scrollZoom.disable()}
  catch(e){console.warn(e);if(my===epoch)card.hidden=true}
 }
 function leave(){epoch++;key='';view?.remove();view=null}
 function mount(){
  const el=$('#monat'),m=KEY.exec(location.hash)?.[1]||latest();if(!m){el.innerHTML='<h1>Monatsbericht</h1><p>Noch keine Daten mit Datum.</p>';return}
  const now=m+cfg.unit+Cloud.complete()+dated().map(d=>d.day+d.m).join()
  if(now===key&&el.firstChild)return
  leave();key=now;el.onclick=null;page(el,m);document.title=el.querySelector('h1').textContent+' · LH2GPX'
 }
 return {mount,leave,latest,link,landsHTML,title,length,fresh,names,land,line,byCountry,records}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Monthly
