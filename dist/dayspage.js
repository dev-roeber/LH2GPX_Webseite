'use strict'
/* LH2GPX · Seite „Tage“: Monatskalender, Tagesliste und der einzelne Tag mit Relief, 24-Stunden-Ring, Tagesband,
   Verläufen, Chronik und Fotos. Relief, Ring, Band und Verläufe teilen sich eine Stelle: Wer irgendwo tippt,
   bewegt alle. Werte stammen aus days, die Muster aus rhythm.js. */
const DaysPage=(()=>{
 const QUICK=[['','Alle'],['track','Mit Weg'],['long','Lange Tage'],['up','Mit Höhenmetern'],['visit','Mit Aufenthalten'],['week','Wochenende']]
 const SORT=[['new','Neueste zuerst'],['old','Älteste zuerst'],['m','Längste Strecke'],['up','Größter Aufstieg'],['moving','Längste Zeit in Bewegung']]
 let quick='',sort='new',more=false,month='',shown=[],relief=null,ring=null,bandObserver=null,epoch=0
 const zone=()=>cfg.timezone==='local'?'local':'UTC',real=d=>/^\d{4}-/.test(d.day)
 const long=s=>real({day:s})?new Date(s+'T12:00Z').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):'Ohne Datum'
 const hm=t=>clock(t).replace(/ \S+$/,''),span2=min=>{const m=Math.round(min);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')}
 const alt=v=>num(v,0)+' m'

 function matches(d,mid){
  if(filter.s&&!(real(d)&&d.day>=filter.s)||filter.u&&!(real(d)&&d.day<=filter.u))return false
  if(filter.q&&!d.items.some(r=>[d.day,date(d.day),r.name,r.mode,modeName(r.mode),r.source].join(' ').toLowerCase().includes(filter.q.toLowerCase())))return false
  if(quick==='track')return d.items.some(r=>r.kind==='track');if(quick==='long')return d.m>=mid*2;if(quick==='up')return d.ele!==false&&d.up>=100;if(quick==='visit')return d.visits>0
  if(quick==='week')return real(d)&&[0,6].includes(new Date(d.day+'T12:00Z').getUTCDay());return true
 }
 function median(){const v=days.map(d=>d.m).filter(m=>m>0).sort((a,b)=>a-b);return v.length?v[v.length>>1]:0}

 /* Ältere Jahre kommen nach: Der offene Tag bleibt samt Relief, Einstellungen und Wiedergabe stehen, nur die Umgebung wird neu gebaut. */
 let held=false,kept=null,sig=''
 const mark=d=>d?[d.day,d.m,d.items.map(r=>r.id).join(),cfg.unit,cfg.timezone,cfg.realTerrain,cfg.weather3d].join('|'):''
 const hold=()=>{held=!!$('#dayDetail .dy-head')&&!$('#tage').hidden}
 function view(){
  kept=held?$('#dayDetail'):null;held=false
  const opts=(l,c)=>l.map(([v,t])=>'<option value="'+v+'"'+(v===c?' selected':'')+'>'+t+'</option>').join('')
  $('#tage').innerHTML='<div class="row spread"><h1>Deine Tage</h1><a class="pill" href="#reisen" id="toTrips">Reisen</a><button id="rangeExport" class="ui-btn ui-btn--primary">Export</button></div>'+
   '<div class="filters dy-filters"><div class="dy-find">'+icon('search')+'<input type="search" id="query" aria-label="Ort, Aktivität oder Titel" placeholder="Ort, Aktivität oder Titel" value="'+esc(filter.q)+'"></div><button type="button" class="ui-btn ui-btn--secondary" id="dayMore" aria-controls="dayMoreBox" aria-expanded="'+more+'">'+icon('more')+'<span>Filter</span><b hidden></b></button><button type="button" class="ui-btn ui-btn--ghost" id="reset" hidden>Zurücksetzen</button>'+
   '<div class="dy-more" id="dayMoreBox"'+(more?'':' hidden')+'><label>Von<input id="since" type="date" value="'+esc(filter.s)+'"></label><label>Bis<input type="date" id="until" value="'+esc(filter.u)+'"></label><label>Sortierung<select id="daySort">'+opts(SORT,sort)+'</select></label></div>'+
   '<div class="pg-chips" role="group" aria-label="Schnellauswahl">'+QUICK.map(([v,t])=>'<button type="button" data-quick="'+v+'" aria-pressed="'+(quick===v)+'">'+t+'</button>').join('')+'</div></div>'+
   '<div class="dy-grid"><section id="dayCal" class="card dy-cal" aria-label="Monatskalender"></section><section id="dayDetail" class="card dy-day" aria-live="off"></section><section class="dy-list" aria-label="Tagesliste"><div id="results"></div></section></div>'
  for(const id of ['query','since','until'])$('#'+id).oninput=()=>{page=0;search(true)}
  $('#daySort').onchange=e=>{sort=e.target.value;page=0;search(true)}
  for(const b of all('[data-quick]'))b.onclick=()=>{quick=b.dataset.quick;page=0;for(const x of all('[data-quick]'))x.setAttribute('aria-pressed',x===b);search(true)}
  $('#dayMore').onclick=e=>{more=!more;$('#dayMoreBox').hidden=!more;e.currentTarget.setAttribute('aria-expanded',more)}
  $('#reset').onclick=()=>{filter={};quick='';sort='new';page=0;view()}
  search();kept=null
 }
 function search(fresh){
  filter={q:$('#query').value,s:$('#since').value,u:$('#until').value}
  const n=!!filter.s+!!filter.u+(sort!=='new'),badge=$('#dayMore b');badge.hidden=!n;badge.textContent=n;$('#reset').hidden=!n&&!filter.q&&!quick
  const mid=median(),by={new:(a,b)=>b.day.localeCompare(a.day),old:(a,b)=>a.day.localeCompare(b.day),m:(a,b)=>b.m-a.m,up:(a,b)=>(b.ele===false?0:b.up)-(a.ele===false?0:a.up),moving:(a,b)=>(b.moving||0)-(a.moving||0)}[sort]
  shown=days.filter(d=>matches(d,mid)).sort(by)
  let i=shown.findIndex(d=>d.day===selectedDay);if(i<0||fresh&&page===0&&i>=20){i=0;selectedDay=shown[0]?.day}
  if(i>=0)page=Math.floor(i/20)
  if(real({day:selectedDay||''}))month=selectedDay.slice(0,7)
  $('#rangeExport').disabled=!shown.length;$('#rangeExport').onclick=()=>exportDialog(shown.flatMap(d=>d.items))
  results();calendar();displayDay(shown[i])
 }
 function results(){
  const subset=shown.slice(page*20,page*20+20),top=Math.max(1,...shown.map(d=>d.m))
  $('#results').innerHTML='<div class="row spread"><h2>'+num(shown.length)+(shown.length===1?' Tag':' Tage')+'</h2><small>'+dist(sum(shown,'m'))+'</small></div><div class="list">'+(subset.map(d=>'<button class="item dy-item '+(selectedDay===d.day?'selected':'')+'" data-day="'+d.day+'"'+(selectedDay===d.day?' aria-current="true"':'')+' style="--w:'+(d.m/top).toFixed(3)+'">'+dayGlyph(d)+'<span><b>'+date(d.day)+'</b><small>'+d.items.length+(d.items.length===1?' Eintrag':' Einträge')+(d.ele!==false&&d.up>=1?' · '+alt(d.up)+' ↑':'')+'</small></span><b class="end">'+dist(d.m)+'</b></button>').join('')||'<div class="ui-empty"><strong class="ui-empty__title">Keine passenden Tage</strong><p>Ändere die Suche oder setze die Filter zurück.</p></div>')+'</div>'+
   (shown.length>20?'<div class="row spread dy-pages"><button class="ui-btn ui-btn--secondary" id="back"'+(page?'':' disabled')+'>Zurück</button><small>Seite '+(page+1)+' von '+Math.ceil(shown.length/20)+'</small><button class="ui-btn ui-btn--secondary" id="next"'+(page*20+20<shown.length?'':' disabled')+'>Weiter</button></div>':'')
  if($('#next')){const go=n=>{page+=n;results();$('.dy-list').scrollIntoView({block:'nearest'})};$('#next').onclick=()=>go(1);$('#back').onclick=()=>go(-1)}
  for(const b of all('#results [data-day]'))b.onclick=()=>select(b.dataset.day,true)
 }
 function select(day,jump){
  selectedDay=day;const i=shown.findIndex(d=>d.day===day);if(i>=0)page=Math.floor(i/20)
  if(real({day}))month=day.slice(0,7)
  results();calendar();displayDay(days.find(d=>d.day===day))
  if(jump&&innerWidth<841)$('#dayDetail').scrollIntoView({block:'start',behavior:Motion.still()?'auto':'smooth'})
 }

 /* ---------- Monatskalender ---------- */
 function calendar(focus){
  const el=$('#dayCal'),list=[...new Set(days.filter(real).map(d=>d.day.slice(0,7)))].sort();if(!list.length){el.hidden=true;return}
  if(!list.includes(month))month=list.at(-1)
  const at=list.indexOf(month),[y,m]=month.split('-').map(Number),n=new Date(Date.UTC(y,m,0)).getUTCDate(),pad=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7,by=new Map(days.map(d=>[d.day,d])),hits=new Set(shown.map(d=>d.day)),ds=days.filter(d=>d.day.startsWith(month)),top=Math.max(1,...ds.map(d=>d.m))
  const name=k=>new Date(k+'-01T12:00Z').toLocaleDateString('de-DE',{month:'long',year:'numeric',timeZone:'UTC'}),cur=selectedDay?.startsWith(month)?selectedDay:ds[0]?.day
  el.innerHTML='<div class="dy-cal-head"><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" data-m="-1" aria-label="Voriger Monat mit Daten"'+(at?'':' disabled')+'>‹</button><select id="calMonth" aria-label="Monat">'+list.slice().reverse().map(k=>'<option value="'+k+'"'+(k===month?' selected':'')+'>'+name(k)+'</option>').join('')+'</select><button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" data-m="1" aria-label="Nächster Monat mit Daten"'+(at<list.length-1?'':' disabled')+'>›</button></div>'+
   '<div class="dy-week" aria-hidden="true">'+['Mo','Di','Mi','Do','Fr','Sa','So'].map(t=>'<span>'+t+'</span>').join('')+'</div><div class="dy-month" role="group" aria-label="'+name(month)+'">'+'<span aria-hidden="true"></span>'.repeat(pad)+
   Array.from({length:n},(_,i)=>{const k=month+'-'+String(i+1).padStart(2,'0'),d=by.get(k);return d?'<button type="button" data-cal="'+k+'" tabindex="'+(k===cur?0:-1)+'" class="'+(hits.has(k)?'':'dim')+'"'+(k===selectedDay?' aria-current="date"':'')+' style="--v:'+(.12+.55*Math.sqrt(d.m/top)).toFixed(2)+'" aria-label="'+date(k)+', '+dist(d.m)+'"><i>'+(i+1)+'</i>'+(d.items.some(r=>r.kind==='track')?dayGlyph(d):'')+'</button>':'<span class="none">'+(i+1)+'</span>'}).join('')+'</div>'+
   '<p class="dy-cal-sum">'+ds.length+(ds.length===1?' Tag':' Tage')+' mit Daten · '+dist(sum(ds,'m'))+'</p>'
  $('#calMonth').onchange=e=>{month=e.target.value;calendar()}
  for(const b of el.querySelectorAll('[data-m]'))b.onclick=()=>{month=list[at+ +b.dataset.m];calendar();const same=el.querySelector('[data-m="'+b.dataset.m+'"]');(same.disabled?$('#calMonth'):same).focus({preventScroll:true})}
  const cells=[...el.querySelectorAll('[data-cal]')]
  cells.forEach((b,i)=>{b.onclick=()=>{select(b.dataset.cal,true);$('#dayCal [data-cal="'+selectedDay+'"]')?.focus({preventScroll:true})}
   b.onkeydown=e=>{const j={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:cells.length-1}[e.key]??(e.key==='ArrowDown'||e.key==='ArrowUp'?cells.findIndex(c=>+c.dataset.cal.slice(8)===+b.dataset.cal.slice(8)+(e.key==='ArrowDown'?7:-7)):null);if(j==null)return;e.preventDefault();const c=cells[j];if(c){b.tabIndex=-1;c.tabIndex=0;c.focus()}}})
 }

 /* ---------- Der Tag in Worten ---------- */
 function story(d,R){
  const t=d.items.filter(r=>r.kind!=='visit').length,out=[]
  if(d.m>0)out.push(dist(d.m)+(t>1?' auf '+t+' Wegen':''));if(d.moving>=60)out.push(span2(d.moving/60)+' in Bewegung');if(d.visits)out.push(d.visits+(d.visits===1?' Aufenthalt':' Aufenthalte'))
  return (out.join(', ')||'Keine Strecke aufgezeichnet')+(R.first!=null&&R.last>R.first?'. Aufgezeichnet von '+hm(R.first)+' bis '+hm(R.last)+' Uhr.':'.')
 }
 function badges(d){
  const out=[],r=Rhythm.rank(d,days),bike=days.filter(x=>x.ele!==false&&x.up>0),up=d.ele!==false&&d.up>=50&&bike.length>4?bike.filter(x=>x.up>d.up).length+1:0
  if(r){if(r.place<=10)out.push(['chart',r.place===1?'Dein längster Tag':'Platz '+r.place+' von '+num(r.of)+' nach Strecke']);if(r.ratio>=1.15||r.ratio<=.85)out.push(['spark',(r.ratio>=10?num(r.ratio,0):num(r.ratio,1))+'-mal so weit wie dein üblicher Tag'])}
  if(up&&up<=10)out.push(['mountain',up===1?'Dein Tag mit dem meisten Aufstieg':'Platz '+up+' nach Aufstieg'])
  return out.map(([i,t])=>'<span>'+icon(i)+t+'</span>').join('')
 }
 function band(d,R){
  // Tagesband 0–24 Uhr. Lage in Prozent, damit es in jeder Breite passt.
  const z=zone(),pc=t=>Rhythm.minute(t,z)/14.4,seg=d.items.filter(r=>r.start!=null).map(r=>{
   const a=pc(r.start),w=Math.max(.5,Math.min(100-a,((r.end??r.start)-r.start)/864e3)),kind=r.kind==='visit'?'v':'t'
   // Die farbige Zeitspanne bleibt maßstabsgetreu; nur die transparente Trefferfläche wird vergrößert.
   return '<span class="dy-segment" style="--from:'+a.toFixed(2)+'%;--span:'+w.toFixed(2)+'%"><span class="dy-mark '+kind+'" aria-hidden="true"></span><button type="button" class="'+kind+'" data-key="'+r.id+'" aria-label="'+esc(label(r))+', '+span(r)+'" title="'+esc(label(r))+' · '+span(r)+'"></button></span>'
  }).join('')
  return '<div class="dy-band"><div class="dy-lane">'+seg+'<i hidden></i></div><div class="dy-hours" aria-hidden="true">'+[0,6,12,18,24].map(h=>'<span>'+h+'</span>').join('')+'</div><p class="dy-key"><i class="t"></i>unterwegs<i class="v"></i>Aufenthalt<i></i>keine Aufzeichnung</p></div>'
 }
 // Eng benachbarte Zeitabschnitte erhalten bei Bedarf eigene Zeilen statt verdeckter Trefferflächen.
 function layoutBand(lane){
  if(!lane)return
  let lastWidth=0
  const arrange=()=>{
   const width=lane.clientWidth;if(!width||width===lastWidth)return;lastWidth=width
   const records=[...lane.querySelectorAll('.dy-segment')].map(el=>{
    const from=parseFloat(el.style.getPropertyValue('--from'))*width/100,span=parseFloat(el.style.getPropertyValue('--span'))*width/100,w=Math.max(28,span),left=Math.max(0,Math.min(width-w,from+(span-w)/2))
    return {el,left,right:left+w}
   }).sort((a,b)=>a.left-b.left)
   const ends=[]
   for(const r of records){let row=ends.findIndex(end=>end+2<=r.left);if(row<0)row=ends.length;ends[row]=r.right;r.el.style.setProperty('--row',row)}
   lane.style.setProperty('--rows',Math.max(1,ends.length))
  }
  arrange()
  bandObserver=new ResizeObserver(arrange);bandObserver.observe(lane)
 }
 function chronicle(d){
  const L=d.items.slice().sort((a,b)=>(a.start??1e15)-(b.start??1e15));let end=null,out=''
  for(const r of L){if(end!=null&&r.start!=null&&r.start-end>=30*6e4)out+='<div class="dy-hole">'+dur(r.start-end)+' ohne Aufzeichnung</div>';out+=item(r);const e=r.end??r.start;if(e!=null)end=Math.max(end??e,e)}
  return out
 }

 /* ---------- Verläufe über der Strecke ---------- */
 function chart(el,V,brk,key,title,fmt){
  const v=V[key],ok=v.filter(x=>x!=null);if(ok.length<3){el.innerHTML='<p class="dy-none">'+title+': keine Werte aufgezeichnet.</p>';return null}
  let lo=ok.reduce((a,b)=>Math.min(a,b)),hi=ok.reduce((a,b)=>Math.max(a,b));const mn=lo,mx=hi;if(key==='speed')lo=0;else if(hi-lo<20){const c=(hi+lo)/2;lo=c-10;hi=c+10}
  const T=V.d.at(-1)||1,W=1000,H=120,x=i=>V.d[i]/T*W,y=q=>H-4-(q-lo)/(hi-lo||1)*(H-14);let line='',area='',run=[]
  const flush=()=>{if(run.length>1){const p=run.map(i=>x(i).toFixed(1)+' '+y(v[i]).toFixed(1)).join('L');line+='M'+p;area+='M'+p+'L'+x(run.at(-1)).toFixed(1)+' '+H+'L'+x(run[0]).toFixed(1)+' '+H+'Z'}run=[]}
  v.forEach((q,i)=>{if(q==null||brk.has(i))flush();if(q!=null)run.push(i)});flush()
  el.innerHTML='<div class="row spread"><h4>'+title+'</h4><small>'+fmt(mn)+' bis '+fmt(mx)+'</small></div><div class="dy-plot"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="none" role="img" aria-label="'+title+' über der Strecke, '+fmt(mn)+' bis '+fmt(mx)+'"><path class="a" d="'+area+'"/><path class="l" d="'+line+'"/></svg><i hidden></i><b hidden></b></div>'
  const box=el.querySelector('.dy-plot'),cur=box.querySelector('i'),tag=box.querySelector('b')
  return {box,set(f){const m=f*T;let i=V.d.findIndex(q=>q>=m);if(i<0)i=V.d.length-1;cur.hidden=tag.hidden=false;cur.style.left=f*100+'%';tag.textContent=v[i]==null?'–':fmt(v[i]);tag.style.left=Math.min(88,Math.max(12,f*100))+'%'}}
 }

 const past=d=>real(d)?days.filter(x=>real(x)&&x.day.slice(5)===d.day.slice(5)&&x.day!==d.day):[]
 const pastHTML=d=>{const l=past(d);return l.length?'<h3>An diesem Datum in anderen Jahren</h3><div class="dy-past">'+l.map(x=>'<button type="button" data-go="'+x.day+'">'+dayGlyph(x)+'<span><b>'+x.day.slice(0,4)+'</b><small>'+dist(x.m)+'</small></span></button>').join('')+'</div>':''}
 const go=(x,t,s)=>'<button type="button" class="ui-btn ui-btn--secondary ui-btn--icon icon" '+(x?'data-go="'+x.day+'" title="'+date(x.day)+'"':'disabled')+' aria-label="'+t+'">'+s+'</button>'
 const steps=d=>{const o=days.slice().sort((a,b)=>a.day.localeCompare(b.day)),i=o.findIndex(x=>x.day===d.day);return go(o[i-1],'Voriger Tag','‹')+go(o[i+1],'Nächster Tag','›')}
 const links=el=>{for(const b of el.querySelectorAll('[data-go]'))b.onclick=()=>{const k=b.dataset.go;if(!shown.some(x=>x.day===k)){filter={};quick='';selectedDay=k;view()}else select(k)}}
 async function show(d){
  if(kept&&d&&mark(d)===sig){const el=kept;kept=null;$('#dayDetail').replaceWith(el);el.querySelector('.dy-head .row').innerHTML=steps(d);el.querySelector('.dy-badges').innerHTML=badges(d);el.querySelector('.dy-years').innerHTML=pastHTML(d);links(el);return}
  sig=mark(d)
  bandObserver?.disconnect();bandObserver=null
  const my=++epoch;relief?.dispose();relief=null;ring?.destroy();ring=null;releaseImages()
  const el=$('#dayDetail');if(!d){el.innerHTML='<p>Kein passender Tag.</p>';return}
  const R=Rhythm.day(d,zone()),rows=d.items.filter(r=>r.kind==='track'&&r.pts.length>1).sort((a,b)=>(a.start??0)-(b.start??0))
  el.innerHTML='<div class="dy-head"><div><span class="tag">'+(records.length?cfg.timezone==='local'?'Gerätezeit':'UTC':'Beispieldaten')+'</span><h2>'+long(d.day)+'</h2></div><div class="row">'+steps(d)+'</div></div><p class="dy-story">'+story(d,R)+'</p><div class="dy-badges">'+badges(d)+'</div>'+
   (rows.length?(rows.length>1?'<label class="dy-pick">Im Relief<select id="pathChoice"><option value="all">Ganzer Tag</option>'+rows.map((r,k)=>'<option value="'+k+'">'+esc(label(r))+' · '+span(r)+' · '+dist(r.m)+'</option>').join('')+'</select></label>':'')+'<div id="dayRelief"></div><div id="dayCharts" class="dy-charts"><div></div><div></div></div>':'')+
   numbers([d])+'<div class="row wrap dy-actions"><button class="ui-btn ui-btn--primary" id="dayMap">Auf Karte</button>'+(rows.length?'<button class="ui-btn ui-btn--secondary" id="replayDay">Ab hier abspielen</button>':'')+'<button class="ui-btn ui-btn--secondary" id="dayFile">GPX</button><button class="ui-btn ui-btn--secondary" data-share>Teilen</button><button class="ui-btn ui-btn--secondary" id="weather">Wetter</button></div>'+
   (R.first!=null?'<h3>Dein Tag rund um die Uhr</h3>'+(R.timed?'<div class="dy-ring" id="dayRing"></div>':'')+band(d,R):'')+
   '<h3>Chronik</h3><div class="list dy-chron">'+chronicle(d)+'</div>'+
   '<div class="dy-years">'+pastHTML(d)+'</div>'+
   '<details class="dy-more"><summary>Alle Messwerte</summary>'+details([d])+'</details><div id="photo"></div>'
  const ids=new Set(rows.filter(r=>r.cloud?.track).map(r=>r.cloud.track));if(ids.size===1)el.querySelector('[data-share]').dataset.share=[...ids][0]
  wire(el);links(el);layoutBand(el.querySelector('.dy-lane'))
  $('#dayMap').onclick=()=>pick(rows[0]||d.items[0]);$('#dayFile').onclick=()=>exportDialog(d.items);$('#weather').onclick=()=>weather(d)

  /* Eine gemeinsame Stelle für alles */
  let here=null,plots=[]
  const lane=el.querySelector('.dy-lane i'),stats={v:R.m,band:R.band,max:Math.max(1,...R.m),marks:[[0,'0 Uhr'],[24,'6'],[48,'12 Uhr'],[72,'18']].map(([i,t])=>({i,t})),center:dist(d.m),tip:k=>{const t=k*15,z=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');return z(t)+' Uhr · '+(R.m[k]>0?dist(R.m[k]):['keine Aufzeichnung','unterwegs','Aufenthalt'][R.band[k]])},cursor:null}
  function follow(p){here=p;for(const c of plots)c?.set(p.f);const m=p.t!=null?Rhythm.minute(p.t,zone()):null;if(lane){lane.hidden=m==null;if(m!=null)lane.style.left=m/14.4+'%'}const k=m==null?null:Math.min(95,Math.floor(m/15));if(ring&&stats.cursor!==k){stats.cursor=k;ring.update(stats)}}
  if(R.timed){ring=Stage3D.mount($('#dayRing'),{scene:'dial',yaw:0,pitch:.82,dist:4.5,y:.05,sway:.07,label:'3D-Ring: Strecke je Viertelstunde, Beginn um 0 Uhr hinten',onPick:k=>jump(k)});ring?.update(stats);if(!ring)$('#dayRing').remove()}
  let tracks=rows,joined=null
  function jump(k){ // Viertelstunde antippen: zur nächsten Aufzeichnung ab dieser Zeit
   if(!joined)return;let i=joined.pts.findIndex(p=>p[2]!=null&&Rhythm.minute(p[2],zone())>=k*15);if(i<0)i=joined.pts.length-1;place(i)}
  function place(i){relief?.index(i);const p=joined.pts[i],s=relief?.scene;follow({f:s?.fraction?s.fraction(i):0,t:p[2],src:i})}
  async function load(list){
   tracks=list;joined=ReliefView.join(list);relief?.dispose();const box=$('#dayRelief');box.hidden=false
   relief=ReliefView.mount(box,{...joined,title:list.length>1?long(d.day):label(list[0])+' · '+date(d.day),embed:true,onseek:follow,others:b=>ReliefView.around(records,tracks,b)})
   const draw=pts=>{const P=Scene3D.prepare(pts.pts,pts.cuts);if(!P)return;const [a,b]=$('#dayCharts').children;plots=[chart(a,P.vals,P.breaks,'ele','Höhe',alt),chart(b,P.vals,P.breaks,'speed','Tempo',v=>cfg.unit==='mi'?num(v/1.609344,0)+' mph':num(v,0)+' km/h')]
    for(const c of plots)if(c){const at=e=>{const b=c.box.getBoundingClientRect();relief?.set((e.clientX-b.left)/b.width);const f=Math.min(1,Math.max(0,(e.clientX-b.left)/b.width)),V=P.vals,m=f*V.d.at(-1);let i=V.d.findIndex(q=>q>=m);if(i<0)i=V.d.length-1;follow({f,t:pts.pts[P.src[i]][2]})};c.box.onpointerdown=at;c.box.onpointermove=e=>{if(e.pointerType==='mouse'||e.buttons)at(e)}}
    if(here)for(const c of plots)c?.set(here.f)}
   here=null;draw(joined)
   // Verläufe danach mit allen Originalpunkten verfeinern (Karte und Relief bleiben bei der vereinfachten Linie)
   if(list.length<=12&&list.some(r=>r.cloud?r.count>r.pts.length:r.packed)){try{const full=await Promise.all(list.map(r=>loadRoute(r)));if(my===epoch&&tracks===list)draw(ReliefView.join(full))}catch(e){console.warn(e)}}
  }
  if(rows.length){
   load(rows);if($('#pathChoice'))$('#pathChoice').onchange=e=>load(e.target.value==='all'?rows:[rows[e.target.value]])
   $('#replayDay').onclick=()=>{let r=tracks[0],f=0;const t=here?.f<.999?here?.t:null;if(t!=null){r=tracks.find(x=>x.start<=t&&x.end>=t)||r;f=r.end>r.start?Math.max(0,Math.min(.98,(t-r.start)/(r.end-r.start))):0}playFrom=f;pick(r)}
  }
  const photos=dayEpoch
  if(typeof Cloud!=='undefined'&&Cloud.state()==='account')await cloudGallery(d,$('#photo'),photos)
  else await gallery(d,$('#photo'),photos)
 }
 // Einen bestimmten Tag öffnen, auch wenn Suche oder Schnellauswahl ihn gerade ausblenden.
 function open(day){filter={};quick='';selectedDay=day;if(location.hash==='#tage')view();else location.hash='tage'}
 // Ein Zeitraum aus der Schnellsuche: gefilterte Liste, neuester Tag offen.
 function range(s,u){filter={s,u};quick='';page=0;selectedDay=null;if(location.hash==='#tage')view();else location.hash='tage'}
 return {hold,view,show,open,range}
})()
function dayView(){DaysPage.view()}
function displayDay(d){return DaysPage.show(d)}
