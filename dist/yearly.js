'use strict'
/* LH2GPX · Jahresbericht (#jahr=JJJJ): das Jahr als 3D-Gebirge, zwölf Monate gegen das Vorjahr, größter Tag als Relief, Rekorde,
   Reisen, neue Orte, Länder, Tageszeiten und alle Wege auf einer Karte. Rechnet mit den Tagen im Browser wie der Monatsbericht
   (monthly.js), nur die Länder kommen aus der Statistik des Webkontos. */
const Yearly=(()=>{
 const NODE=typeof module!=='undefined'&&module.exports,R=NODE?require('./rhythm.js'):Rhythm,DAY=864e5,KEY=/^#jahr=(\d{4})$/
 /* Gebirge eines Jahres: erste Spalte ist die Woche mit dem 1. Januar. Tage außerhalb des Jahres bleiben leer. */
 function ridge(ds,y,now,key='m'){
  const a=Date.UTC(+y,0,1),from=a-(new Date(a).getUTCDay()+6)%7*DAY,n=(Date.UTC(+y+1,0,1)-a)/DAY,lead=(a-from)/DAY,v=Array(Math.ceil((lead+n)/7)*7).fill(null)
  for(const d of ds)if(d.day.startsWith(y+'-'))v[Math.round((R.ms(d.day)-from)/DAY)]=key==='up'&&d.ele===false?0:d[key]||0
  const s=v.filter(x=>x>0).sort((p,q)=>p-q);return {v,from,max:s[Math.min(s.length-1,Math.ceil(s.length*.97))]||1,sum:s.reduce((p,q)=>p+q,0),n:s.length,today:now?.startsWith(y+'-')?Math.round((R.ms(now)-from)/DAY):null}
 }
 /* Vergleich mit dem Vorjahr und Rang unter allen Jahren. Im laufenden Jahr zählt das Vorjahr nur bis zum selben Tag. */
 function compare(ds,y,now){
  const live=!!now?.startsWith(y+'-'),until=live?now.slice(5):'12-31',by=new Map(),months=[Array(12).fill(0),Array(12).fill(0)],last=String(y-1);let before=0
  for(const d of ds){if(!/^\d{4}-/.test(d.day))continue;const k=d.day.slice(0,4),m=d.m||0;by.set(k,(by.get(k)||0)+m)
   if(k===last&&d.day.slice(5)<=until)before+=m;if(k===y||k===last)months[k===y?0:1][+d.day.slice(5,7)-1]+=m}
  const all=[...by].filter(x=>x[1]>0).sort((p,q)=>q[1]-p[1]),sum=by.get(String(y))||0
  return {live,sum,before,months:months[0],old:months[1],place:sum>0?all.findIndex(x=>x[0]===String(y))+1:0,years:all.length}
 }
 /* Im Dezember das laufende Jahr, sonst das letzte abgeschlossene mit Daten, sonst das jüngste. */
 const pickYear=(years,now)=>{const y=now.slice(0,4),l=[...years].sort();return now.slice(5,7)==='12'&&l.includes(y)?y:l.filter(x=>x<y).at(-1)||l.at(-1)}
 if(NODE)return {ridge,compare,pickYear}

 const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'],WEEK=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag']
 const SHOW={m:['Strecke',v=>dist(v)],up:['Aufstieg',v=>num(v,0)+' m Aufstieg'],moving:['Zeit',v=>hours(v)+' in Bewegung']}
 let key='',epoch=0,hill=null,view=null,metric='m'
 const today=()=>new Date().toLocaleDateString('sv'),link=y=>'#jahr='+y,loading=()=>Cloud.state()==='account'&&!Cloud.complete(),zone=()=>cfg.timezone==='local'?'local':'UTC'
 const known=()=>[...new Set(dated().map(d=>d.day.slice(0,4)))].sort(),latest=()=>pickYear(known(),today())
 const than=(a,b,y)=>!(b>0)?'':Math.abs(a/b-1)<.005?'Genauso viel wie '+y+'.':num(Math.abs(a/b-1)*100,0)+' % '+(a>b?'mehr':'weniger')+' als '+y+'.'
 const sentence=(y,c)=>!c.sum?'In diesem Jahr ist keine Strecke aufgezeichnet.':[than(c.sum,c.before,y-1),c.years>1&&c.place?(c.place===1?'Dein stärkstes Jahr überhaupt.':'Platz '+c.place+' von '+c.years+' Jahren.'):''].filter(Boolean).map(t=>'<span>'+t+'</span>').join(' ')
 const fact=(v,n)=>'<div><strong>'+v+'</strong><small>'+n+'</small></div>'

 function page(el,y){
  const all=dated(),ds=all.filter(d=>d.day.startsWith(y+'-')),years=known(),prev=years.filter(x=>x<y).at(-1),next=years.find(x=>x>y),c=compare(all,y,today()),my=epoch
  const go=(x,s,label)=>x?'<a class="pill" href="'+link(x)+'" aria-label="'+label+': '+x+'" title="'+x+'">'+s+'</a>':''
  const head='<div class="row spread"><div><h1>Jahresbericht '+y+'</h1>'+(c.live?'<p class="muted">Das Jahr läuft noch.</p>':'')+'</div><div class="row">'+go(prev,'‹','Früheres Jahr')+go(next,'›','Späteres Jahr')+'<a class="pill" href="#statistik">Statistik</a></div></div>'
  if(!ds.length){el.innerHTML=head+(loading()?'<p>Frühere Jahre laden noch …</p>':'<p>Für dieses Jahr liegen noch keine Daten vor. Sobald du unterwegs warst, entsteht hier dein Bericht.</p>'+(prev||next?'<p><a class="ui-btn ui-btn--primary" href="'+link(prev||next)+'">Bericht '+(prev||next)+' ansehen</a></p>':''));return}
  const active=ds.filter(d=>d.m>0),top=active.reduce((a,b)=>!a||b.m>a.m?b:a,null),routes=ds.filter(d=>d.items.some(r=>r.kind==='track'&&r.pts.length>1))
  const trips=Trips.list().filter(t=>t.from.slice(0,4)<=y&&t.to.slice(0,4)>=y).sort((a,b)=>a.from.localeCompare(b.from)),streak=R.streaks(active,today()).best,modes=breakdown(ds).filter(x=>x[1].m>0),sumModes=modes.reduce((a,b)=>a+b[1].m,0)||1
  const high=Math.max(1,...c.months,...c.old),W=R.week(ds,zone()),peak=Math.max(1,...W.hours)
  const nights=trips.reduce((a,t)=>a+Math.round((R.ms(t.to)-R.ms(t.from))/DAY),0)
  el.innerHTML=head+'<section class="st-hero hm-hero yr-hero"><div class="st-stage" id="yrStage"></div><div class="st-hero-text"><span class="tag">'+num(active.length,0)+(active.length===1?' Tag':' Tage')+' unterwegs</span><strong class="st-big">'+StatPage.round(c.sum)+'</strong><p class="yr-line">'+sentence(y,c)+'</p></div><small class="st-tip">Jeder Gipfel ist ein Tag. Ziehen dreht, Antippen öffnet.</small><div class="hm-what" role="group" aria-label="Was das Gebirge zeigt" hidden>'+Object.entries(SHOW).map(([k,[t]])=>'<button type="button" data-show="'+k+'" aria-pressed="'+(k===metric)+'">'+t+'</button>').join('')+'</div></section>'+
   '<div class="numbers yr-facts">'+fact(ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m':'–','Aufstieg')+fact(hours(sum(ds,'moving')),'In Bewegung')+fact(streak?num(streak.n,0)+(streak.n===1?' Tag':' Tage'):'–','Längste Serie')+fact(num(trips.length,0),(trips.length===1?'Reise':'Reisen')+(nights?' · '+num(nights,0)+(nights===1?' Nacht':' Nächte'):''))+'</div>'+
   '<div class="row wrap yr-do"><button type="button" class="ui-btn ui-btn--primary" data-do="flug">'+icon('spark')+'<span>Jahr in 3D ansehen</span></button><button type="button" class="ui-btn ui-btn--secondary" data-do="film">'+icon('play')+'<span>Lebensfilm</span></button><button type="button" class="ui-btn ui-btn--secondary" data-do="share">Bericht teilen</button></div>'+
   '<section class="card yr-part"><h2>Monat für Monat</h2>'+(c.old.some(Boolean)?'<p class="yr-key"><i></i>'+y+'<i class="old"></i>'+(y-1)+'</p>':'')+'<div class="yr-months">'+c.months.map((v,i)=>{const o=c.old[i],m=y+'-'+String(i+1).padStart(2,'0'),has=ds.some(d=>d.day.startsWith(m)),bar='<i class="old" style="--h:'+(o/high).toFixed(3)+'"></i><i style="--h:'+(v/high).toFixed(3)+';--i:'+i+'"></i><b>'+(v?num(v/(cfg.unit==='mi'?1609.344:1000),0):'–')+'</b><span>'+MON[i]+'</span>';return has?'<a href="'+Monthly.link(m)+'" aria-label="'+Monthly.title(m)+': '+dist(v)+'">'+bar+'</a>':'<div>'+bar+'</div>'}).join('')+'</div></section>'+
   (top?'<section class="card hm-last yr-part yr-top"><div class="hm-pic">'+(routes.includes(top)?'<div class="relief-card"><div class="relief"><canvas data-scene="day" data-day="'+top.day+'" aria-hidden="true"></canvas></div><button type="button" class="rv-open" data-relief-big hidden aria-label="Relief in der Großansicht öffnen" title="Großansicht">'+icon('fit')+'</button><div class="caption"><b></b><span>'+icon('mountain')+'Relief</span></div></div>':'')+'</div><div class="hm-body"><h2>Dein größter Tag</h2><p>'+date(top.day)+'</p><strong>'+dist(top.m)+'</strong><small>'+(top.ele!==false&&top.up>0?num(top.up,0)+' m Aufstieg · ':'')+hours(top.moving)+' in Bewegung</small><div class="row"><button type="button" class="ui-btn ui-btn--primary" data-day="'+top.day+'">Tag öffnen</button></div></div></section>':'')+
   '<section class="card yr-part"><h2>Rekorde des Jahres</h2><div class="st-best">'+(Monthly.records(ds,all,y,String(+y+1))||'<p>Keine Strecke aufgezeichnet.</p>')+'</div></section>'+
   (trips.length?'<section class="card yr-part"><h2>Deine Reisen</h2><div class="yr-trips">'+trips.map((t,i)=>{const x=Journey.trip(all,t.from,t.to);return '<a href="#reise='+t.from+'..'+t.to+'" style="--i:'+i+'"><span class="hm-sketch" aria-hidden="true">'+(Trips.sketch(x)||'')+'</span><b>'+esc(Trips.title(x))+'</b><small>'+date(t.from)+' bis '+date(t.to)+'</small></a>'}).join('')+'</div></section>':'')+
   '<div class="st-two"><section class="card yr-part" id="yrNew"><h2>Zum ersten Mal dort</h2><p class="muted">Wird gesucht …</p></section><section class="card yr-part"><h2>Wann du unterwegs warst</h2>'+(W.best?'<p>Am meisten Strecke kam <b>'+WEEK[W.best.day].toLowerCase()+'s zwischen '+W.best.hour+' und '+(W.best.hour+1)+' Uhr</b> zusammen.</p><div class="yr-hours" aria-hidden="true">'+W.hours.map((v,h)=>'<i style="--h:'+(v/peak).toFixed(3)+';--i:'+h+'"'+(h===W.best.hour?' class="on"':'')+'></i>').join('')+'</div><div class="yr-axis" aria-hidden="true"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>':'<p>Diese Wege haben keine Uhrzeit.</p>')+'</section></div>'+
   '<div class="st-two"><section class="card yr-part"><h2>Wie du unterwegs warst</h2>'+(modes.length?'<div class="md-origins">'+modes.slice(0,6).map(([k,v],j)=>'<div class="md-origin" style="--w:'+(v.m/sumModes).toFixed(3)+';--i:'+j+'"><span>'+esc(modeName(k.slice(2)))+'</span><b>'+dist(v.m)+' · '+num(v.m/sumModes*100,0)+' %</b><i></i></div>').join('')+'</div>':'<p>Keine Strecke aufgezeichnet.</p>')+'</section><section class="card yr-part" id="yrLands" hidden></section></div>'+
   (routes.length?'<section class="card tp-map yr-part" hidden><h2>Alle Wege des Jahres</h2><div class="tp-stage" role="region" aria-label="Karte des Jahres"></div></section>':'')
  el.onclick=e=>{
   const b=e.target.closest('[data-do],[data-day],[data-show]');if(!b)return
   if(b.dataset.show){metric=b.dataset.show;for(const x of b.parentNode.children)x.setAttribute('aria-pressed',x===b);return raise(all,y)}
   if(b.dataset.day)return StatPage.openDay(b.dataset.day)
   ;({flug:()=>Year3D.open(y),film:()=>lifeFilm(),share:()=>share(el,y,c,active.length,trips)})[b.dataset.do]?.()
  }
  hill=typeof Stage3D==='object'?Stage3D.mount(el.querySelector('#yrStage'),{scene:'ridge',yaw:-.3,pitch:.42,dist:3.5,y:.14,sway:.13,fit:1.9,reach:18,label:'3D-Gebirge: Strecke je Tag im Jahr '+y,onPick:k=>{const d=R.iso(ridge(all,y).from+k*DAY);if(d.startsWith(y))StatPage.openDay(d)}}):null
  if(!hill)el.querySelector('.yr-hero').classList.add('flat');raise(all,y)
  el.querySelector('.hm-what').hidden=!hill
  found(el,all,y,my);countries(el,y,my);if(routes.length)stage(el,routes,my)
 }
 function raise(all,y){
  if(!hill)return;const r=ridge(all,y,today(),metric),marks=MON.map((t,i)=>({t,i:Math.round((Date.UTC(+y,i,15)-r.from)/DAY)}))
  hill.update({v:r.v,max:r.max,today:r.today,marks,now:'Heute',tip:k=>date(R.iso(r.from+k*DAY))+' · '+SHOW[metric][1](r.v[k]||0)},'3D-Gebirge: '+SHOW[metric][0]+' je Tag im Jahr '+y)
 }
 async function found(el,all,y,my){
  const box=el.querySelector('#yrNew'),put=h=>{if(my===epoch)box.innerHTML='<h2>Zum ersten Mal dort</h2>'+h}
  if(loading())return put('<p class="muted">Frühere Jahre laden noch …</p>')
  const stops=Monthly.fresh(all,y);if(!stops.length)return put('<p>'+(all.some(d=>d.day<y)?'In diesem Jahr warst du nur in Gegenden, die du schon kanntest.':'Das ist dein erstes Jahr mit Daten, ab dem nächsten stehen hier neue Orte.')+'</p>')
  try{
   const t=await Monthly.names(stops)
   put(t.length?'<p>Diese Orte kamen '+y+' dazu.</p><ul class="mo-new">'+t.slice(0,18).map(x=>'<li><button type="button" data-day="'+x.day+'"><b>'+esc(x.name)+'</b><small>'+(x.land==='DE'?'':esc(Monthly.land(x.land))+' · ')+date(x.day)+'</small></button></li>').join('')+'</ul>'+(t.length>18?'<small>und '+num(t.length-18,0)+' weitere</small>':''):'<p>'+num(stops.length,0)+(stops.length===1?' neue Stelle':' neue Stellen')+' abseits von Ortschaften.</p>')
  }catch(e){console.warn(e);put('<p>Die Ortsnamen konnten nicht geladen werden.</p>')}
 }
 async function countries(el,y,my){
  const c=(await Monthly.byCountry(y))?.[y],box=el.querySelector('#yrLands');if(!c||my!==epoch)return
  const list=Object.entries(c).map(([a,v])=>[a,v.reduce((p,q)=>p+q,0)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]);if(!list.length)return
  box.hidden=false;box.innerHTML='<h2>Länder</h2><div class="md-origins">'+list.map(([a,n])=>Monthly.line(a,n,list[0][1])).join('')+'</div>'
 }
 async function stage(el,ds,my){
  if(!cfg.online||typeof maplibregl!=='object')return
  const card=el.querySelector('.tp-map'),box=card.querySelector('.tp-stage'),at=document.createElement('div'),color=ShowMap.COLORS[0]
  // Ein ganzes Jahr: je Weg höchstens 400 Punkte, das reicht für die Übersicht und hält die Karte flüssig.
  const segs=Trips.tracks(ds).map(r=>{const s=Math.max(1,Math.ceil(r.pts.length/400));return s===1?r.pts:r.pts.filter((_,i)=>i%s===0||i===r.pts.length-1)})
  const draw=async()=>{
   if(my!==epoch)return;card.hidden=false;at.className='tp-live';box.append(at)
   try{const {map,ready}=ShowMap.create(at,segs[0][0]);if(!map)throw Error('Karte');view=map;await ready;if(my!==epoch)return;ShowMap.routes(map,[{color,segs}]);ShowMap.fit(map,segs,{duration:0,maxZoom:13});box.classList.add('is-live');map.scrollZoom.disable()}
   catch(e){console.warn(e);if(my===epoch)card.hidden=true}}
  // Steht ganz unten: erst aufbauen, wenn die Karte in die Nähe kommt.
  const near=new IntersectionObserver(l=>{if(l.some(x=>x.isIntersecting)){near.disconnect();draw()}},{rootMargin:'600px'});card.hidden=false;near.observe(card)
 }
 async function share(el,y,c,n,trips){
  const news=[...el.querySelectorAll('#yrNew b')].slice(0,5).map(b=>b.textContent),text=['Mein Jahr '+y,dist(c.sum)+' an '+num(n,0)+(n===1?' Tag':' Tagen'),trips.length&&num(trips.length,0)+(trips.length===1?' Reise':' Reisen'),news.length&&'Zum ersten Mal in: '+news.join(', ')].filter(Boolean).join('\n')
  if(navigator.share)await navigator.share({text}).catch(e=>{if(e.name!=='AbortError')fail(e)});else download(new Blob([text]),'LH2GPX-'+y+'.txt')
 }
 function leave(){epoch++;key='';hill=null;view?.remove();view=null}
 function mount(){
  const el=$('#jahr'),y=KEY.exec(location.hash)?.[1]||latest();if(!y){el.innerHTML='<h1>Jahresbericht</h1><p>Noch keine Daten mit Datum.</p>';return}
  const now=y+cfg.unit+Cloud.complete()+dated().map(d=>d.day+d.m).join();if(now===key&&el.firstChild)return
  leave();key=now;page(el,y);document.title=el.querySelector('h1').textContent+' · LH2GPX'
 }
 return {mount,leave,latest,link}
})()
if(typeof module!=='undefined'&&module.exports)module.exports=Yearly
