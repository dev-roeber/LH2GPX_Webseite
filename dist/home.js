'use strict'
/* LH2GPX · Übersicht (#start): der Stand auf einen Blick. Die letzten 53 Wochen als 3D-Gebirge, letzter Tag, letzte sieben Tage,
   Jahresziel, Rückblick, nächster Meilenstein, letzte Reise und Monatsbericht. Rechnet nur mit days, lädt nichts nach.
   Kommen ältere Jahre dazu, ändern sich nur die betroffenen Karten. */
const Home=(()=>{
 const NODE=typeof module!=='undefined'&&module.exports,R=NODE?require('./rhythm.js'):Rhythm,DAY=864e5,WEEKS=53
 /* Letzte sieben Tage gegen die sieben davor, Tag für Tag. */
 function week(ds,now){
  const by=new Map(ds.map(d=>[d.day,d.m||0])),t=R.ms(now),row=o=>Array.from({length:7},(_,i)=>{const day=R.iso(t-(o+6-i)*DAY);return {day,m:by.get(day)??null}}),add=l=>l.reduce((a,x)=>a+(x.m||0),0)
  const days=row(0),before=row(7);return {days,before,sum:add(days),old:add(before)}
 }
 /* Werte für das Gebirge: beginnt an einem Montag, endet am Sonntag der laufenden Woche. Die Skala endet am 97. Perzentil. */
 function relief(ds,now,key='m'){
  const t=R.ms(now),end=t+(6-(new Date(t).getUTCDay()+6)%7)*DAY,from=end-(WEEKS*7-1)*DAY,v=Array(WEEKS*7).fill(null)
  for(const d of ds){const k=Math.round((R.ms(d.day)-from)/DAY);if(k>=0&&k<v.length&&R.ms(d.day)<=t)v[k]=key==='up'&&d.ele===false?0:d[key]||0}
  const s=v.filter(x=>x>0).sort((a,b)=>a-b);return {v,from,today:Math.round((t-from)/DAY),max:s[Math.min(s.length-1,Math.ceil(s.length*.97))]||1,sum:s.reduce((a,b)=>a+b,0),n:s.length}
 }
 const greeting=h=>h<5?'Gute Nacht':h<11?'Guten Morgen':h<18?'Guten Tag':'Guten Abend'
 if(NODE)return {week,relief,greeting}

 const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'],DOW=['So','Mo','Di','Mi','Do','Fr','Sa'],WORD=['','einem Jahr','zwei Jahren','drei Jahren','vier Jahren','fünf Jahren']
 let hill=null,base=0,html={},metric='m'
 /* Was das Gebirge zeigt: [Knopf, Text zum Tag, Summe der zwölf Monate] */
 const SHOW={m:['Strecke',v=>dist(v),v=>StatPage.round(v)],up:['Aufstieg',v=>num(v,0)+' m Aufstieg',v=>num(v,0)+' m'],moving:['Zeit',v=>hours(v)+' in Bewegung',v=>num(v/3600,0)+' h']}
 const today=()=>{const t=new Date();return cfg.timezone==='local'?t.toLocaleDateString('sv'):t.toISOString().slice(0,10)}
 const btn=(what,sign,t,cls='secondary')=>'<button type="button" class="ui-btn ui-btn--'+cls+'" data-do="'+what+'">'+icon(sign)+'<span>'+t+'</span></button>'
 const weekday=k=>new Date(k+'T12:00Z').toLocaleDateString('de-DE',{weekday:'long',timeZone:'UTC'})
 const tracks=d=>d.items.filter(r=>r.kind==='track'&&r.pts?.length>1).sort((a,b)=>b.m-a.m)

 function frame(el){
  html={};hill=null
  el.innerHTML='<section class="st-hero hm-hero"><div class="st-stage" id="hmStage"></div><div class="st-hero-text" id="hmText"></div><small class="st-tip">Jeder Gipfel ist ein Tag. Ziehen dreht, Antippen öffnet.</small><div class="hm-what" role="group" aria-label="Was das Gebirge zeigt" hidden>'+Object.entries(SHOW).map(([k,[t]])=>'<button type="button" data-show="'+k+'" aria-pressed="'+(k===metric)+'">'+t+'</button>').join('')+'</div></section>'+
   '<div class="hm-do" role="group" aria-label="Schnellzugriff">'+btn('import','plus','Importieren','primary')+btn('karte','map','Karte')+btn('live','live','Live')+btn('suche','search','Suchen')+btn('jahr','spark','Jahr in 3D')+btn('film','play','Lebensfilm')+'</div>'+
   '<div class="hm-grid">'+['last','week','goal','back','mile','trip','month','annual'].map((k,i)=>'<section class="card hm-card hm-'+k+'" data-card="'+k+'" style="--i:'+i+'" hidden></section>').join('')+'</div>'
  hill=typeof Stage3D==='object'?Stage3D.mount(el.querySelector('#hmStage'),{scene:'ridge',yaw:-.3,pitch:.42,dist:3.5,y:.14,sway:.13,fit:1.9,reach:18,label:'3D-Gebirge: Strecke je Tag in den letzten zwölf Monaten',onPick:k=>StatPage.openDay(R.iso(base+k*DAY))}):null
  if(!hill)el.querySelector('.hm-hero').classList.add('flat')
  el.onclick=act
 }
 function act(e){
  const b=e.target.closest('[data-do],[data-day],[data-show]');if(!b)return
  if(b.dataset.show){metric=b.dataset.show;for(const x of b.parentNode.children)x.setAttribute('aria-pressed',x===b);return mount()}
  if(b.dataset.day)return StatPage.openDay(b.dataset.day)
  const d=dated()[0],stat=f=>{addEventListener('hashchange',()=>setTimeout(f,60),{once:true});location.hash='statistik'}
  const run={import:importDialog,karte:()=>{location.hash='karte'},suche:()=>$('#quick').click(),live:()=>{addEventListener('hashchange',()=>requestAnimationFrame(()=>requestAnimationFrame(()=>$('#live').click())),{once:true});location.hash='karte'},
   jahr:()=>stat(()=>$('#year3d')?.click()),film:()=>stat(()=>$('#lifeFilm')?.click()),ziel:()=>stat(()=>{const g=StatPage.reveal($('#stGoal'));g?.scrollIntoView({block:'center'});g?.querySelector('input')?.focus({preventScroll:true})}),
   tag:()=>d&&StatPage.openDay(d.day),zeigen:()=>d&&pick(tracks(d)[0]||d.items[0]),flug:()=>d&&Trips.play(tracks(d)[0],'film')}[b.dataset.do];run?.()
 }
 // Nur neu schreiben, was sich geändert hat: Relief und Balken bleiben beim Nachladen älterer Jahre stehen.
 function put(el,k,h){const c=el.querySelector('[data-card='+k+']');if(html[k]===h)return false;html[k]=h;c.innerHTML=h;c.hidden=!h;return true}

 function mount(){
  const el=$('#start'),all=dated(),now=today();if(!el.querySelector('.hm-hero'))frame(el)
  const w=week(all,now),r=relief(all,now),rise=metric==='m'?r:relief(all,now,metric),last=all[0],name=records.length&&LH2GPX.user?.display_name,than=w.old>0?(Math.abs(w.sum/w.old-1)<.005?'genauso viel wie in den 7 Tagen davor':num(Math.abs(w.sum/w.old-1)*100,0)+' % '+(w.sum>w.old?'mehr':'weniger')+' als in den 7 Tagen davor'):''
  const text='<span class="tag">'+(records.length?'Übersicht':'Beispieldaten')+'</span><h1><span>'+greeting(new Date().getHours())+'</span>'+(name?'<span translate="no">, '+esc(name)+'</span>':'')+'</h1>'+
   (w.sum>0?'<p><b>'+dist(w.sum)+'</b> <span>in den letzten 7 Tagen</span></p>'+(than?'<p class="hm-than">'+than+'</p>':''):last?'<p>Zuletzt unterwegs am '+date(last.day)+'</p>':'<p>Noch keine Wege. Importiere deine Google-Zeitachse oder eine GPX-Datei.</p>')+
   (r.n?'<dl><div><dt>12 Monate</dt><dd>'+SHOW[metric][2](rise.sum)+'</dd></div><div><dt>Tage unterwegs</dt><dd>'+num(r.n,0)+'</dd></div></dl>':'')
  if(html.text!==text){html.text=text;el.querySelector('#hmText').innerHTML=text}
  base=r.from;const sig=now+metric+rise.sum+r.n+cfg.unit,what=el.querySelector('.hm-what')
  what.hidden=!hill||!r.n;for(const k of ['up','moving'])what.querySelector('[data-show='+k+']').hidden=!all.some(d=>d[k]>0&&!(k==='up'&&d.ele===false))
  if(hill&&html.hill!==sig){html.hill=sig;const marks=[];for(let k=0;k<r.v.length;k++){const t=new Date(base+k*DAY);if(t.getUTCDate()===15)marks.push({t:MON[t.getUTCMonth()],i:k})}
   hill.update({v:rise.v,max:rise.max,today:r.today,marks,now:'Heute',tip:k=>date(R.iso(base+k*DAY))+' · '+SHOW[metric][1](rise.v[k]||0)},'3D-Gebirge: '+SHOW[metric][0]+' je Tag in den letzten zwölf Monaten')}

  // Zuletzt unterwegs
  const way=last&&all.find(d=>tracks(d).length)
  put(el,'last',last?'<div class="hm-pic">'+(way===last?'<div class="relief-card"><div class="relief"><canvas data-scene="day" data-day="'+last.day+'" aria-hidden="true"></canvas></div><button type="button" class="rv-open" data-relief-big hidden aria-label="Relief in der Großansicht öffnen" title="Großansicht">'+icon('fit')+'</button><div class="caption"><b></b><span>'+icon('mountain')+'Relief</span></div></div>':'')+'</div><div class="hm-body"><h2>Zuletzt unterwegs</h2><p>'+weekday(last.day)+', '+date(last.day)+'</p><strong>'+dist(last.m)+'</strong><small>'+[last.ele!==false&&last.up>=1?num(last.up,0)+' m Aufstieg':'',last.moving>60?hours(last.moving)+' in Bewegung':''].filter(Boolean).join(' · ')+'</small><div class="row wrap">'+btn('tag','calendar','Tag ansehen','primary')+btn('zeigen','map','Auf der Karte')+(way===last&&!mapOff?btn('flug','play','Kameraflug'):'')+'</div></div>':'')

  // Letzte sieben Tage, dahinter blass die sieben davor
  const top=Math.max(1,...w.days.map(x=>x.m||0),...w.before.map(x=>x.m||0))
  put(el,'week','<h2>Letzte 7 Tage</h2><strong>'+dist(w.sum)+'</strong><small>'+(w.old>0?'davor '+dist(w.old):'davor keine Strecke')+'</small><div class="hm-bars">'+w.days.map((x,i)=>{const o=w.before[i],in0='<i class="old" style="--h:'+((o.m||0)/top).toFixed(3)+'"></i><i style="--h:'+((x.m||0)/top).toFixed(3)+';--i:'+i+'"></i><span>'+DOW[new Date(x.day+'T12:00Z').getUTCDay()]+'</span>',l=date(x.day)+': '+(x.m==null?'keine Daten':dist(x.m));return x.m==null?'<div title="'+l+'">'+in0+'</div>':'<button type="button" data-day="'+x.day+'" aria-label="'+l+'" title="'+l+'">'+in0+'</button>'}).join('')+'</div>')

  // Jahresziel
  const y=now.slice(0,4),target=+cfg.goalYear||0,g=R.goal(all,y,target,now)
  put(el,'goal','<h2>Dein Jahr '+y+'</h2><div class="hm-year">'+(target?StatPage.ring(g.part):'')+'<div><strong>'+StatPage.round(g.sum)+'</strong><small>'+(target?(g.hit>=0?'Ziel erreicht: '+StatPage.round(target):'von '+StatPage.round(target)+(g.open?', noch '+StatPage.round(g.need)+' pro Tag':'')):g.sum>0?'Bei diesem Tempo etwa '+StatPage.round(g.forecast)+' bis Jahresende':'Noch keine Strecke in diesem Jahr')+'</small></div></div><button type="button" class="ui-btn ui-btn--ghost" data-do="ziel">'+(target?'Ziel ändern':'Jahresziel setzen')+'</button>')

  // Rückblick
  const mem=R.memories(all,now).slice(0,3)
  put(el,'back',mem.length?'<h2>'+(mem[0].near?'Um diese Zeit':'An diesem Datum')+'</h2><div class="hm-list">'+mem.map(m=>'<button type="button" data-day="'+m.d.day+'">'+dayGlyph(m.d)+'<span><small>vor '+(WORD[m.ago]||m.ago+' Jahren')+'</small><b>'+dist(m.d.m)+'</b><small>'+date(m.d.day)+'</small></span></button>').join('')+'</div>':'')

  const mile=StatPage.nextMile()
  put(el,'mile',mile?'<h2>Nächster Meilenstein</h2><strong>Noch '+StatPage.round(mile.left)+'</strong><small>dann hast du die Strecke: '+mile.name+'</small><i class="hm-line" style="--w:'+mile.part.toFixed(3)+'"></i>':'')

  const t=Trips.list().slice().sort((a,b)=>b.from.localeCompare(a.from))[0],trip=t&&Journey.trip(all,t.from,t.to)
  put(el,'trip',trip?'<h2>Letzte Reise</h2><a class="hm-tripto" href="#reise='+t.from+'..'+t.to+'"><span class="hm-sketch" aria-hidden="true">'+(Trips.sketch(trip)||'')+'</span><span><b>'+esc(Trips.title(trip))+'</b><small>'+num(trip.n,0)+(trip.n===1?' Tag':' Tage')+' · '+dist(trip.has.reduce((a,d)=>a+(d.m||0),0))+'</small></span></a><a class="hm-all" href="#reisen">Alle Reisen</a>':'')

  if(trip){const box=el.querySelector('.hm-sketch');if(box&&!box.job&&!box.classList.contains('has-relief'))Trips.relief(box,trip)}

  const m=all.length&&Monthly.latest(),md=m?all.filter(d=>d.day.startsWith(m+'-')):[],mm=Math.max(1,...md.map(d=>d.m||0))
  put(el,'month',m?'<h2>Monatsbericht</h2><a class="hm-monthto" href="'+Monthly.link(m)+'"><b>'+Monthly.title(m)+'</b><span class="hm-dots" aria-hidden="true">'+Array.from({length:Monthly.length(m)},(_,i)=>{const d=md.find(x=>+x.day.slice(8)===i+1);return '<i style="--h:'+((d?.m||0)/mm).toFixed(2)+'"></i>'}).join('')+'</span><small>'+dist(md.reduce((a,d)=>a+(d.m||0),0))+' an '+num(md.filter(d=>d.m>0).length,0)+' Tagen</small></a>':'')

  const ry=all.length&&Yearly.latest(),yd=ry?all.filter(d=>d.day.startsWith(ry+'-')):[],ym=Array(12).fill(0);for(const d of yd)ym[+d.day.slice(5,7)-1]+=d.m||0
  put(el,'annual',ry?'<h2>Jahresbericht</h2><a class="hm-monthto" href="'+Yearly.link(ry)+'"><b>'+'Dein Jahr '+ry+'</b><span class="hm-dots" aria-hidden="true">'+ym.map(v=>'<i style="--h:'+(v/Math.max(1,...ym)).toFixed(2)+'"></i>').join('')+'</span><small>'+dist(ym.reduce((a,b)=>a+b,0))+' an '+num(yd.filter(d=>d.m>0).length,0)+' Tagen</small></a>':'')
 }
 return {mount}
})()
if(typeof module==='object')module.exports=Home
