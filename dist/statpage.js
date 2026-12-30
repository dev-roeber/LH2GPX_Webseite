'use strict'
/* LH2GPX · Statistikseite: Auftakt mit 3D-Jahresring, Kennzahlen mit Monatsverlauf, Jahresziel und Meilensteine,
   Wochenuhr, Fortbewegung, Rekorde und Jahreskurven. Rechnet nur mit days (rhythm.js), lädt nichts nach.
   stats() in insights.js baut die Seite und ruft hier die Abschnitte auf. */
const StatPage=(()=>{
 const zone=()=>cfg.timezone==='local'?'local':'UTC',today=()=>{const t=new Date();return t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')}
 const MON=['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'],WEEK=['Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag','Sonntag'],alt=v=>num(v,0)+' m',round=m=>num(m/(cfg.unit==='mi'?1609.344:1000),m<1e5?1:0)+' '+cfg.unit
 const NAV=[['stTop','Überblick'],['statLab','Verlauf'],['stWeek','Muster'],['stBest','Rekorde'],['tripDays','Reisen'],['stMonths','Monate'],['stYears','Vergleich'],['alles','Alles']]
 let view='stTop',form='',stages=[],draft=null // draft: getipptes Jahresziel, übersteht das Nachladen älterer Jahre
 const openDay=k=>{selectedDay=k;filter={s:k,u:k};page=0;location.hash='tage'}
 const pct=(a,b)=>b>0?(a>=b?'+':'−')+num(Math.abs(a/b-1)*100,0)+' %':''
 const minutes=v=>{const m=Math.floor(v)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+' Uhr'}

 const nav=()=>'<div class="pg-nav" role="navigation" aria-label="Bereiche der Statistik">'+NAV.map(([id,t],i)=>'<button type="button" data-goto="'+id+'"'+(id===view?' aria-current="true"':'')+'>'+t+'</button>').join('')+'</div>'

 /* ---------- Auftakt ---------- */
 function head(c){
  const {ds,whole,year}=c,m=sum(ds,'m'),now=today(),cur=year===now.slice(0,4)
  // Laufendes Jahr nur mit demselben Abschnitt des Vorjahrs vergleichen.
  const y0=String(+year-1),old=whole?[]:days.filter(d=>d.day.startsWith(y0+'-')&&(!cur||d.day.slice(5)<=now.slice(5))),om=sum(old,'m')
  const facts=[['Aufstieg',ds.some(d=>d.ele!==false)?alt(sum(ds,'up')):'–'],['In Bewegung',num(sum(ds,'moving')/3600,0)+' h'],['Tage mit Daten',num(ds.length)],['Pro Tag',dist(m/ds.length)]]
  return '<section class="st-hero" id="stTop"><div class="st-hero-text"><span class="tag">'+(records.length?(whole?'Alle Jahre':'Dein Jahr '+year):'Beispieldaten')+'</span><strong class="st-big">'+round(m)+'</strong>'+
   '<p>'+(om>0?'<b>'+pct(m,om)+'</b> gegenüber '+y0+(cur?' bis zum selben Tag':'')+' ('+round(om)+')':whole&&c.years.length>1?'Aus '+c.years.length+' Jahren, seit '+c.years.at(-1):'Deine aufgezeichnete Strecke')+'</p><dl>'+facts.map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>').join('')+'</dl></div><div class="st-stage" id="stStage"></div>'+(c.years.length>1?'<div class="st-form" role="group" aria-label="3D-Ansicht">'+[['',whole?'Monate':'Jahresring'],['helix','Zeitspirale']].map(([k,t])=>'<button type="button" data-form="'+k+'" aria-pressed="'+(form===k)+'">'+t+'</button>').join('')+'</div>':'')+'<small class="st-tip"></small></section>'
 }
 const tipText=(c,spiral)=>(spiral?'Jeder Umlauf ist ein Jahr, jeder Strahl ein Tag. Das neueste Jahr liegt oben.':c.whole?'Jede Säule ist ein Monat, jede Reihe ein Jahr.':'Jede Säule ist ein Tag, Januar beginnt hinten.')+' Ziehen dreht, Antippen öffnet.'
 // Einzelne Riesentage (Flüge) sollen den Rest nicht plattdrücken: Skala endet am 97. Perzentil, darüber volle Höhe.
 const ceiling=ds=>{const so=ds.map(d=>d.m).sort((p,q)=>p-q);return Math.max(1,so[Math.min(so.length-1,Math.ceil(so.length*.97))]||1)}
 function spiral(c,el){
  const ys=c.years.slice().sort().slice(-10),at=new Map(ys.map((y,i)=>[y,i])),v=ys.map(y=>Array((Date.UTC(+y+1,0,1)-Date.UTC(+y,0,1))/864e5).fill(null)),used=days.filter(d=>at.has(d.day.slice(0,4)))
  for(const d of used)v[at.get(d.day.slice(0,4))][(Rhythm.ms(d.day)-Date.UTC(+d.day.slice(0,4),0,1))/864e5]=d.m
  const day=(k,i)=>Rhythm.iso(Date.UTC(+ys[k],0,1)+i*864e5)
  const s=Stage3D.mount(el,{scene:'helix',yaw:.6,pitch:.36,dist:4.9,y:.66,sway:0,drift:.00009,reach:16,label:'3D-Zeitspirale: Strecke je Tag von '+ys[0]+' bis '+ys.at(-1),onPick:k=>openDay(day(k.row,k.col))})
  s?.update({years:ys.map((y,k)=>({y,v:v[k]})),on:c.whole?-1:at.get(c.year)??-1,max:ceiling(used),marks:MON.map((t,i)=>({t,i:i*30.44+15})),tip:(k,i)=>date(day(k,i))+' · '+dist(v[k][i])});return s
 }
 function heroStage(c){
  const {ds,whole,year,years}=c,el=$('#stStage'),turn=form==='helix'&&years.length>1;el.parentElement.querySelector('.st-tip').textContent=tipText(c,turn)
  if(turn)return spiral(c,el)
  if(whole){
   const ys=years.slice().sort().slice(-12),v=ys.map(y=>MON.map((_,i)=>sum(ds.filter(d=>d.day.startsWith(y+'-'+String(i+1).padStart(2,'0'))),'m')))
   const s=Stage3D.mount(el,{scene:'bars',yaw:.45,pitch:.55,dist:4.7,y:.22,label:'3D-Säulen: Strecke je Monat und Jahr',onPick:k=>c.open(ys[k.row],ys[k.row]+'-'+String(k.col+1).padStart(2,'0'))})
   s?.update({v,cols:MON,rows:ys,tip:(i,j,x)=>MON[j]+' '+ys[i]+' · '+(x?dist(x):'keine Strecke'),deep:Math.min(1.7,.35+ys.length*.2)});return s
  }
  const a=Date.UTC(+year,0,1),n=(Date.UTC(+year+1,0,1)-a)/864e5,v=Array(n).fill(null);for(const d of ds)v[(Rhythm.ms(d.day)-a)/864e5]=d.m
  const max=ceiling(ds)
  const s=Stage3D.mount(el,{scene:'dial',yaw:0,pitch:.74,dist:4.3,y:.08,sway:.12,label:'3D-Jahresring '+year+': Strecke je Tag',onPick:k=>v[k]!=null&&openDay(Rhythm.iso(a+k*864e5))})
  s?.update({v,max,marks:MON.map((t,i)=>({t,i:(Date.UTC(+year,i,1)-a)/864e5+15})),center:year,sub:num(ds.length)+' Tage',tip:k=>date(Rhythm.iso(a+k*864e5))+' · '+(v[k]==null?'keine Daten':dist(v[k]))});return s
 }

 /* ---------- Kennzahlen mit Verlauf ---------- */
 function spark(v){const m=Math.max(...v);if(!(m>0)||v.length<2)return '';const p=v.map((x,i)=>(i/(v.length-1)*100).toFixed(1)+' '+(29-x/m*26).toFixed(1));return '<svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M0 30L'+p.join('L')+'L100 30Z"/><path class="l" d="M'+p.join('L')+'"/></svg>'}
 function kpis(c){
  const {ds,groups,whole,year}=c,s=Rhythm.streaks(ds,today()),ele=ds.some(d=>d.ele!==false),g=f=>groups.map(f),live=whole||year===today().slice(0,4)
  const mid=ds.map(d=>d.m).filter(x=>x>0).sort((a,b)=>a-b),r=[
   ['Strecke',dist(sum(ds,'m')),'üblicher Tag: '+(mid.length?dist(mid[mid.length>>1]):'–'),g(a=>sum(a,'m'))],
   ['Aufstieg',ele?alt(sum(ds,'up')):'–',ele?alt(sum(ds,'down'))+' bergab':'keine Höhendaten',g(a=>sum(a,'up'))],
   ['In Bewegung',hours(sum(ds,'moving')),'erfasst: '+hours(sum(ds,'seconds')),g(a=>sum(a,'moving'))],
   ['Erfasste Tage',num(ds.length),'Aufenthalte: '+num(sum(ds,'visits')),g(a=>a.length)],
   ['Längste Serie',(s.best?.n||0)+(s.best?.n===1?' Tag':' Tage'),live&&s.current?'läuft gerade: '+s.current+(s.current===1?' Tag':' Tage'):s.best?.n>1?date(s.best.from)+' bis '+date(s.best.to):'aufeinanderfolgende Tage',null],
   ['Längste Pause',s.pause?s.pause.n+(s.pause.n===1?' Tag':' Tage'):'keine',s.pause?date(s.pause.from)+' bis '+date(s.pause.to):'ohne Lücke aufgezeichnet',null]]
  return '<section class="st-kpis" aria-label="Kennzahlen">'+r.map(([k,v,t,q],i)=>'<div class="card" style="--i:'+i+'"><small>'+k+'</small><strong>'+v+'</strong><span>'+t+'</span>'+(q?spark(q):'')+'</div>').join('')+'</section>'
 }

 /* ---------- Jahresziel und Meilensteine ---------- */
 const WAYS=[[42195,'ein Marathon'],[260e3,'der Bodensee-Radweg'],[612e3,'Hamburg bis München, Luftlinie'],[876e3,'Deutschland von Nord nach Süd'],[1233e3,'der Rhein von der Quelle bis zur Mündung'],[2857e3,'die Donau von der Quelle bis zur Mündung'],[6650e3,'der Nil in ganzer Länge'],[40075e3,'einmal um den Äquator'],[384400e3,'bis zum Mond']],PEAKS=[[1141,'den Brocken','zum Brocken'],[2962,'die Zugspitze','zur Zugspitze'],[4806,'den Mont Blanc','zum Mont Blanc'],[8849,'den Mount Everest','zum Mount Everest']]
 function ring(p){return '<div class="set-ring st-ring" style="--p:'+Math.min(1,p).toFixed(3)+'"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="36"/><circle class="on" pathLength="100" cx="42" cy="42" r="36"/></svg><b>'+num(p*100,0)+' %</b></div>'}
 function goalHTML(c){
  const y=c.whole?today().slice(0,4):c.year,k=cfg.unit==='mi'?1609.344:1000,t=+cfg.goalYear||0,g=Rhythm.goal(days,y,t,today()),has=days.some(d=>d.day.startsWith(y+'-'))
  const text=!t?'Setz dir eine Strecke für das Jahr. Du siehst dann, ob dein bisheriges Tempo reicht.':g.hit>=0?'Geschafft, am '+date(Rhythm.iso(Date.UTC(+y,0,1)+g.hit*864e5))+'.':g.open?(has?'Machst du so weiter, sind es am Jahresende etwa '+round(g.forecast)+'. ':'')+'Für das Ziel brauchst du ab jetzt '+round(g.need)+' pro Tag.':'Am Ende waren es '+round(g.sum)+'.'
  return '<h2>Jahresziel '+y+'</h2><div class="st-goal-row">'+(t?ring(g.part):'')+'<div><b>'+round(g.sum)+(t?' von '+round(t):' bisher')+'</b><p>'+text+'</p></div></div><form class="st-goal-form"><label>Ziel pro Jahr in '+cfg.unit+'<input type="number" inputmode="numeric" min="0" max="1000000" step="1" value="'+(t?Math.round(t/k):'')+'" placeholder="z. B. 2000"></label><button class="ui-btn ui-btn--secondary">Speichern</button></form>'
 }
 function miles(c){
  const m=sum(days,'m'),up=sum(days.filter(d=>d.ele!==false),'up'),next=WAYS.find(w=>w[0]>m),done=WAYS.filter(w=>w[0]<=m).at(-1),pk=PEAKS.filter(p=>p[0]<=up).at(-1),pn=PEAKS.find(p=>p[0]>up),x=v=>num(v,v<10?1:0)
  const row=(t,s,p)=>'<li><b>'+t+'</b><small>'+s+'</small>'+(p!=null?'<i style="--w:'+Math.min(1,p).toFixed(3)+'"></i>':'')+'</li>'
  return '<h2>Meilensteine</h2><p class="muted">Über alle Jahre: '+round(m)+(up>=1?' und '+alt(up)+' Aufstieg':'')+'</p><ul class="st-miles">'+(done?row(x(m/done[0])+'-mal','so weit wie '+done[1]):'')+(next?row('Noch '+round(next[0]-m),'dann hast du die Strecke: '+next[1],m/next[0]):'')+(pk?row(x(up/pk[0])+'-mal auf '+pk[1],'gemessen an der Gipfelhöhe über dem Meer'):up>=1&&pn?row('Noch '+alt(pn[0]-up),'bis hinauf '+pn[2],up/pn[0]):'')+'</ul>'
 }

 // Münzen: alle Marken im Kreis, mit dem Tag, an dem sie erreicht waren.
 const COIN=['Marathon','Bodensee','Hamburg–München','Deutschland','Rhein','Donau','Nil','Äquator','Mond'],TOP=['Brocken','Zugspitze','Mont Blanc','Mount Everest']
 const medalHTML=()=>'<section class="st-hero st-medal"><div class="st-hero-text"><span class="tag">Deine Münzen</span><strong class="st-big" id="stCoins"></strong><p id="stNext"></p></div><div class="st-stage" id="stMedals"></div><small class="st-tip">Gold für Strecken, Silber für Aufstieg. Ziehen dreht, Antippen öffnet den Tag, an dem du die Marke erreicht hast.</small></section>'
 function medals(){
  const el=$('#stMedals');if(!el)return null
  const list=dated().slice().sort((a,b)=>a.day<b.day?-1:1),reach=(goals,f)=>{const out=[];let s=0,i=0;for(const d of list){s+=f(d)||0;while(i<goals.length&&s>=goals[i][0])out[i++]=d.day}return {out,s}}
  const a=reach(WAYS,d=>d.m),b=reach(PEAKS,d=>d.ele!==false?d.up:0),big=v=>num(v,0),k=cfg.unit==='mi'?1609.344:1000
  const put=(goals,r,names,cold)=>goals.map((g,i)=>({big:cold?num(g[0],0):big(g[0]/k),name:names[i],cold,done:r.out[i]!=null,day:r.out[i],part:Math.min(1,r.s/g[0]),tip:names[i]+' · '+(cold?alt(g[0])+' Aufstieg':round(g[0]))+' · '+(r.out[i]?'geschafft am '+date(r.out[i]):'noch '+(cold?alt(g[0]-r.s):round(g[0]-r.s)))}))
  const items=[...put(WAYS,a,COIN,false),...put(PEAKS,b,TOP,true)],got=items.filter(x=>x.done).length,next=Math.max(0,items.findIndex(x=>!x.done))
  $('#stCoins').textContent=got+' von '+items.length;const goal=items[next];$('#stNext').textContent=got<items.length?'Als Nächstes: '+goal.tip.replace(' · ',', ').replace(' · ',', ')+'.':'Alle Marken erreicht.'
  const s=Stage3D.mount(el,{scene:'medals',yaw:(Math.max(0,next-1)+.25)/items.length*Math.PI*2,pitch:.2,low:.05,dist:3.7,y:.26,fit:1.5,sway:0,drift:.00012,reach:40,label:'3D-Münzen: '+got+' von '+items.length+' Meilensteinen erreicht',onPick:i=>items[i].day&&openDay(items[i].day)})
  s?.update({items});if(!s)el.hidden=true;return s
 }

 /* ---------- Muster ---------- */
 function weekHTML(c){
  const W=c.week=Rhythm.week(c.ds,zone()),t=sum(c.ds,'m'),m=breakdown(c.ds),all=m.reduce((a,b)=>a+b[1].m,0)||1,we=(W.days[5]+W.days[6])/(W.days.reduce((a,b)=>a+b,0)||1),part=[[5,11,'morgens (5 bis 11 Uhr)'],[11,17,'mittags und nachmittags (11 bis 17 Uhr)'],[17,22,'abends (17 bis 22 Uhr)'],[22,29,'nachts (22 bis 5 Uhr)']].map(([a,b,n])=>[n,Array.from({length:b-a},(_,i)=>W.hours[(a+i)%24]).reduce((x,y)=>x+y,0)]).sort((a,b)=>b[1]-a[1])[0],top=Math.max(1,...W.days)
  return '<section class="card st-week" id="stWeek"><h2>Wann du unterwegs bist</h2>'+(W.best?'<p>Am meisten Strecke machst du <b>'+WEEK[W.best.day].toLowerCase()+'s zwischen '+W.best.hour+' und '+(W.best.hour+1)+' Uhr</b>. Über den Tag verteilt liegt der Schwerpunkt '+part[0]+', '+num(we*100,0)+' % entfallen auf das Wochenende.</p><div class="st-clock" id="stClock"></div><div class="st-days">'+WEEK.map((n,i)=>'<div><span>'+n.slice(0,2)+'</span><i style="--w:'+(W.days[i]/top).toFixed(3)+'"></i><b>'+dist(W.days[i])+'</b></div>').join('')+'</div>'+(W.share<.98?'<small>Grundlage sind '+num(W.share*100,0)+' % der Strecke. Der Rest hat keine Uhrzeit.</small>':''):'<p>Diese Wege haben keine Uhrzeiten.</p>')+'</section>'+
   '<section class="card st-modes"><h2>Wie du unterwegs bist</h2>'+(m.length&&t?'<div class="st-tower" id="stTower"></div><div class="md-origins">'+m.slice(0,6).map(([k,v],i)=>'<div class="md-origin" style="--w:'+(v.m/all).toFixed(3)+';--i:'+i+'"><span>'+esc(modeName(k.slice(2)))+'</span><b>'+dist(v.m)+' · '+num(v.m/all*100,0)+' %</b><i></i></div>').join('')+'</div>':'<p>Keine Strecke aufgezeichnet.</p>')+'</section>'
 }

 /* ---------- Rekorde ---------- */
 function bestHTML(c){
  const R=Rhythm.records(c.ds,zone(),today()),by=new Map(c.ds.map(d=>[d.day,d])),L=[['day','Längster Tag',v=>dist(v)],['track','Längster Weg am Stück',v=>dist(v)],['up','Größter Aufstieg',alt],['high','Höchster Punkt',v=>alt(v)],['moving','Längste Zeit in Bewegung',v=>hours(v)],['speed','Höchstes Tempo',v=>cfg.unit==='mi'?num(v/1.609344,0)+' mph':num(v,0)+' km/h'],['away','Am weitesten weg',v=>dist(v)],['early','Frühester Aufbruch',minutes],['late','Späteste Ankunft',minutes],['streak','Längste Serie',v=>v+' Tage']]
  const note={away:'Luftlinie von deiner häufigsten Gegend',speed:'aus GPS-Messungen, kann ausreißen'}
  best=L.filter(([k])=>R[k]).map(([k,t,f])=>{const r=R[k];return {k,t,v:f(r.v),day:r.day,d:by.get(r.day),when:k==='streak'?date(r.from)+' bis '+date(r.to):date(r.day),note:note[k]||''}})
  const on=Math.max(0,best.findIndex(b=>b.k===pick0))
  return '<section class="card" id="stBest"><h2>'+(c.whole?'Deine Rekorde':'Deine Rekorde '+c.year)+'</h2>'+(best.length?'<div class="rk"><div class="rk-show"><div class="rk-text" aria-live="polite"></div><div class="rk-relief"></div></div><div class="st-best" role="group" aria-label="Rekord auswählen">'+best.map((b,i)=>'<button type="button" data-rec="'+i+'" aria-pressed="'+(i===on)+'" style="--i:'+i+'">'+(b.d?dayGlyph(b.d):icon('calendar'))+'<span><small>'+b.t+'</small><b>'+b.v+'</b><small>'+b.when+'</small></span></button>').join('')+'</div></div>':'<p>Keine Strecke aufgezeichnet.</p>')+'</section>'
 }

 /* Vitrine: der gewählte Rekord mit seinem Tag als Relief. Beim Neuzeichnen der Seite bleibt dasselbe Relief stehen. */
 let best=[],pick0='',vit=null
 const drop=()=>{vit?.view?.dispose();vit=null}
 function vitrine(){
  const root=$('#stBest .rk');if(!root||root.closest('.st-off'))return drop()
  const b=best.find(x=>x.k===pick0)||best[0],box=root.querySelector('.rk-relief'),rows=(b.d?.items||[]).filter(r=>r.kind==='track'&&r.pts?.length>1),key=b.k+b.day+rows.length+'|'+sum(rows,'m')
  for(const x of root.querySelectorAll('[data-rec]'))x.setAttribute('aria-pressed',best[x.dataset.rec]===b)
  const text='<small>'+b.t+'</small><strong>'+b.v+'</strong><span>'+b.when+(b.note?' · '+b.note:'')+'</span><div class="row wrap"><button type="button" class="ui-btn ui-btn--primary" data-open="'+b.day+'">'+icon('calendar')+'<span>Tag öffnen</span></button></div>',t=root.querySelector('.rk-text')
  t.innerHTML=text;t.querySelector('[data-open]').onclick=()=>openDay(b.day)
  if(vit?.key===key&&!vit.view?.scene?.gone){if(vit.box!==box)box.replaceWith(vit.box);return}
  drop();box.replaceChildren();if(!rows.length||typeof ReliefView!=='object'){box.innerHTML='<p class="muted">Zu diesem Tag gibt es keinen Weg zum Zeigen.</p>';return}
  const own=ReliefView.join(rows),el=document.createElement('div');box.append(el);vit={key,box,view:ReliefView.mount(el,{...own,title:b.t+' · '+date(b.day),embed:true,others:q=>ReliefView.around(records,rows,q)})}
  if(b.k==='high'){let hi=-1;own.pts.forEach((p,i)=>{if(p[3]!=null&&(hi<0||p[3]>own.pts[hi][3]))hi=i});if(hi>=0)vit.view?.index(hi)}
 }

 /* ---------- Jahre im Vergleich: aufsummierte Strecke ---------- */
 function curves(el,c){
  const ys=c.years.slice(0,8),now=today(),sel=c.whole?ys[0]:c.year;if(ys.length<2){el.innerHTML='<h2>Jahre im Vergleich</h2><p>Du kannst Jahre vergleichen, sobald du Daten aus zwei Jahren hast.</p>';return}
  if(!ys.includes(sel))ys.push(sel);const C=ys.map(y=>({y,v:Rhythm.curve(days,y,now)})),k=cfg.unit==='mi'?1609.344:1000,T=StatLab.ticks(Math.max(...C.map(q=>q.v.at(-1)||0))/k),top=T.at(-1)*k
  el.innerHTML='<h2>Jahre im Vergleich</h2><p class="muted">Aufsummierte Strecke seit dem 1. Januar. Zeige auf einen Tag, um alle Jahre abzulesen.</p><div class="vl-plot st-curves"></div>'
  const box=el.querySelector('.st-curves')
  function draw(){
   const W=Math.max(280,box.clientWidth),H=W<520?250:320,L=52,R=44,B=24,x=i=>L+i/365*(W-L-R),y=v=>H-B-v/top*(H-B-16);const used=[]
   box.innerHTML='<svg class="vl-svg" width="'+W+'" height="'+H+'" viewBox="0 0 '+W+' '+H+'" tabindex="0" role="slider" aria-label="Aufsummierte Strecke nach Jahren, mit Pfeiltasten durch das Jahr" aria-valuemin="1" aria-valuemax="366" aria-valuenow="1"><g class="vl-grid">'+T.map(v=>'<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v*k)+'" y2="'+y(v*k)+'"/><text x="'+(L-7)+'" y="'+(y(v*k)+4)+'" text-anchor="end">'+num(v,0)+'</text>').join('')+'<text x="0" y="10">'+cfg.unit+'</text></g><g>'+MON.map((m,i)=>i%(W<520?3:1)?'':'<text x="'+x(i*30.44+15).toFixed(1)+'" y="'+(H-6)+'" text-anchor="middle">'+m+'</text>').join('')+'</g>'+
    C.slice().sort((a,b)=>(a.y===sel)-(b.y===sel)).map(q=>'<path class="st-line'+(q.y===sel?' on':'')+'" pathLength="1" d="M'+q.v.map((v,i)=>x(i).toFixed(1)+' '+y(v).toFixed(1)).join('L')+'"/>').join('')+
    C.slice().sort((a,b)=>(b.y===sel)-(a.y===sel)).map(q=>{const Y=y(q.v.at(-1)||0)+4;if(used.some(u=>Math.abs(u-Y)<13))return '';used.push(Y);return '<text class="st-end'+(q.y===sel?' on':'')+'" x="'+(x(q.v.length-1)+6).toFixed(1)+'" y="'+Y.toFixed(1)+'">'+q.y+'</text>'}).join('')+'<line class="st-cur" y1="10" y2="'+(H-B)+'" hidden/></svg><div class="vl-tip" hidden></div>'
   const svg=box.querySelector('svg'),tip=box.querySelector('.vl-tip'),cur=box.querySelector('.st-cur');let at=-1
   const go=i=>{at=Math.max(0,Math.min(365,i));const day=new Date(Date.UTC(2024,0,1+at)).toLocaleDateString('de-DE',{day:'numeric',month:'long',timeZone:'UTC'}),rows=C.filter(q=>q.v.length).map(q=>[q.y,q.v[at]]).filter(r=>r[1]!=null).sort((a,b)=>b[1]-a[1]);cur.removeAttribute('hidden');cur.setAttribute('x1',x(at));cur.setAttribute('x2',x(at));tip.hidden=false
    tip.innerHTML='<b>Bis '+day+'</b>'+rows.map(([yy,v])=>'<span class="'+(yy===sel?'on':'')+'">'+yy+' <em>'+round(v)+'</em></span>').join('');svg.setAttribute('aria-valuenow',at+1);svg.setAttribute('aria-valuetext',day+': '+rows.map(r=>r[0]+' '+round(r[1])).join(', '))
    const w=tip.offsetWidth,X=x(at);tip.style.transform='translate('+Math.max(0,Math.min(W-w,X+14+w>W?X-w-14:X+14))+'px,8px)'}
   svg.onpointermove=svg.onpointerdown=e=>{const b=svg.getBoundingClientRect();go(Math.round(((e.clientX-b.left)*W/b.width-L)/(W-L-R)*365))}
   svg.onpointerleave=e=>{if(e.pointerType==='mouse'){tip.hidden=true;cur.setAttribute('hidden','')}}
   svg.onkeydown=e=>{const j={ArrowRight:1,ArrowLeft:-1,ArrowUp:1,ArrowDown:-1,PageUp:30,PageDown:-30}[e.key];if(j){e.preventDefault();go(at<0?0:at+j)}else if(e.key==='Home'||e.key==='End'){e.preventDefault();go(e.key==='Home'?0:365)}}
  }
  // Erst im nächsten Bild zeichnen: Wird ein Bereich eingeblendet, ändert das Zeichnen sonst mitten in der Messung die Größe.
  let w=0;const ro=new ResizeObserver(()=>{if(!box.isConnected)return ro.disconnect();if(box.clientWidth&&box.clientWidth!==w){w=box.clientWidth;requestAnimationFrame(()=>box.isConnected&&draw())}});ro.observe(box)
 }

 /* ---------- Verdrahten ---------- */
 function mount(c){
  for(const s of stages)s?.destroy();stages=[heroStage(c),medals()];const root=$('#statistik')
  for(const b of root.querySelectorAll('[data-form]'))b.onclick=()=>{form=b.dataset.form;for(const x of root.querySelectorAll('[data-form]'))x.setAttribute('aria-pressed',x===b);stages[0]?.destroy();stages[0]=heroStage(c)}
  if(c.week?.best){const s=Stage3D.mount($('#stClock'),{scene:'bars',yaw:.24,pitch:.66,dist:3.15,y:.1,label:'3D-Wochenuhr: Strecke je Wochentag und Stunde'});s?.update({v:c.week.rows,cols:Array.from({length:24},(_,i)=>String(i)),rows:WEEK.map(w=>w.slice(0,2)),step:3,deep:1.1,high:.7,tip:(i,j,v)=>WEEK[i]+', '+j+' bis '+(j+1)+' Uhr · '+(v>=1?dist(v):'keine Strecke')});stages.push(s)}
  const m=breakdown(c.ds).slice(0,6);if($('#stTower')){const s=Stage3D.mount($('#stTower'),{scene:'tower',pitch:.42,dist:4,y:.62,label:'3D-Turm: Anteile der Fortbewegungsarten'});s?.update({items:m.map(([k,v],i)=>({v:v.m,c:i,tip:modeName(k.slice(2))+' · '+dist(v.m)}))});stages.push(s)}
  for(const b of root.querySelectorAll('[data-open]'))b.onclick=()=>openDay(b.dataset.open)
  for(const b of root.querySelectorAll('[data-rec]'))b.onclick=()=>{pick0=best[b.dataset.rec].k;vitrine();if(innerWidth<=840)root.querySelector('.rk').scrollIntoView({block:'start',behavior:Motion.still()?'auto':'smooth'})}
  $('#stGoal').oninput=e=>{draft=e.target.value};if(draft!=null)$('#stGoal input').value=draft
  root.querySelector('.st-goal-form').onsubmit=async e=>{e.preventDefault();const v=+e.target.querySelector('input').value;draft=null;cfg.goalYear=v>0?Math.round(v*(cfg.unit==='mi'?1609.344:1000)):0;const g=$('#stGoal'),f=e.target.onsubmit;g.innerHTML=goalHTML(c);g.querySelector('form').onsubmit=f;await save();say(cfg.goalYear?'Jahresziel gespeichert.':'Jahresziel entfernt.')}
  curves($('#stCurves'),c)
  for(const b of root.querySelectorAll('.pg-nav button'))b.onclick=()=>show(b.dataset.goto,true)
  show(view)
 }

 /* ---------- Bereiche: immer nur einer ist zu sehen, „Alles“ zeigt die ganze Seite. Gedruckt wird immer alles (insights.css). ---------- */
 const AREA=[['statLab','#statLab'],['stWeek','.st-two--wide'],['stBest','#stBest,#stLands'],['tripDays','#tripDays'],['stMonths','#stMonths,#stCal'],['stYears','#stYears,.st-pair,#tripCmp']]
 const areaOf=e=>AREA.find(([,s])=>e.matches(s))?.[0]||'stTop'
 function show(id=view,moved){
  const root=$('#statistik'),bar=root.querySelector('.pg-nav');if(!bar)return
  if(!bar.querySelector('[data-goto="'+id+'"]'))id='stTop'
  view=id;const seen=[];let after=false
  for(const e of root.children){if(e===bar){after=true;continue}if(!after)continue;const off=id!=='alles'&&areaOf(e)!==id;e.classList.toggle('st-off',off);if(!off)seen.push(e)}
  for(const b of bar.children){const on=b.dataset.goto===id;if(!on){b.removeAttribute('aria-current');continue}
   b.setAttribute('aria-current','true');if(bar.scrollWidth>bar.clientWidth)bar.scrollTo({left:b.offsetLeft-bar.clientWidth/2+b.offsetWidth/2,behavior:moved&&!Motion.still()?'smooth':'auto'})}
  vitrine()
  if(!moved)return
  // Klebt die Leiste schon oben, beginnt der neue Bereich direkt darunter statt mitten im Inhalt.
  const top=bar.previousElementSibling.getBoundingClientRect().bottom,stop=parseFloat(getComputedStyle(bar).top)||0;if(top<stop)scrollTo({top:scrollY+top-stop+12,behavior:'instant'})
  // Nie ganz unsichtbar beginnen: Auf überlasteten Geräten kann das erste Bild der Bewegung Sekunden stehen.
  if(!Motion.still())seen.slice(0,5).forEach((e,i)=>e.animate([{opacity:.4,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:380,delay:i*55,easing:'cubic-bezier(.2,.8,.2,1)',fill:'backwards'}))
 }
 // Den Bereich öffnen, in dem das Element liegt, damit man hinscrollen oder es bedienen kann.
 function reveal(e){const top=e?.closest('#statistik>*');if(top?.classList.contains('st-off'))show(areaOf(top));return e}
 const nextMile=()=>{const m=sum(days,'m'),w=WAYS.find(x=>x[0]>m);return w&&{left:w[0]-m,name:w[1],part:m/w[0]}}
 return {ring,round,nextMile,nav,head,kpis,goalHTML,miles,medalHTML,weekHTML,bestHTML,mount,openDay,show,reveal}
})()
