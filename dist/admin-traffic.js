'use strict'
/* LH2GPX · Admin-Cockpit, Bereich „Datenverkehr“.
   Zeigt nur gemessene Werte aus GET /api/v1/admin/traffic (Summen je Stunde und Art, ohne Personenbezug).
   Tage ohne Messung heißen „keine Daten“ und werden nie als 0 ausgegeben. Alle Tage in deutscher Zeit. */
const AdminTraffic=({api,stage,notify,visible})=>{
 const $=s=>document.querySelector(s)
 const M=['Gesendet','Empfangen','Abrufe'],DAY=864e5
 const KINDS=[['code','Programmcode'],['media','Bilder und Schriften'],['geo','Gelände und Gebäude'],['api','Webkonto und Karten-API'],['page','Seiten'],['other','Sonstiges']]
 const de=(n,d=0)=>n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d})
 const bytes=b=>{b=Math.max(0,b);const i=b<1000?0:b<1000*1024?1:b<1000*1024**2?2:b<1000*1024**3?3:4;return de(b/1024**i,i&&b/1024**i<100?1:0)+' '+['B','KB','MB','GB','TB'][i]}
 const count=n=>de(Math.round(n)),show=v=>metric===2?count(v)+(Math.round(v)===1?' Abruf':' Abrufe'):bytes(v)
 const at=s=>new Date(s+'T12:00:00Z'),str=d=>d.toISOString().slice(0,10),shift=(s,n)=>str(new Date(+at(s)+n*DAY))
 const fmt=(s,o)=>at(s).toLocaleDateString('de-DE',{timeZone:'UTC',...o})
 const long=s=>fmt(s,{weekday:'long',day:'numeric',month:'long',year:'numeric'}),short=s=>fmt(s,{weekday:'short',day:'numeric',month:'numeric'})
 const monthName=m=>fmt(m+'-01',{month:'long',year:'numeric'})
 const addMonth=(m,n)=>str(new Date(Date.UTC(+m.slice(0,4),+m.slice(5)-1+n,1))).slice(0,7)
 const span=(a,b)=>{const r=[];for(let d=a;d<=b;d=shift(d,1))r.push(d);return r}
 let data=null,days=new Map(),hours=new Map(),metric=0,period={type:'today'},month='',timer=0,ticks=0,busy=false,want=0
 const was={}

 const add=(a,b)=>a.map((x,i)=>x+b[i]),zero=()=>[0,0,0]
 const dayTotal=d=>days.has(d)?Object.values(days.get(d)).reduce(add,zero()):null
 function sum(list){
  const got=list.filter(d=>days.has(d)),kinds={};let total=zero()
  for(const d of got)for(const [k,v] of Object.entries(days.get(d))){kinds[k]=add(kinds[k]||zero(),v);total=add(total,v)}
  return {total,kinds,got:got.length,of:list.length}
 }
 // Zeitraum → Tage und Titel
 function range(p){
  const t=data.today,first=data.since?[...days.keys()][0]:t
  if(p.type==='today')return {title:'Heute',sub:long(t),days:[t]}
  if(p.type==='yesterday')return {title:'Gestern',sub:long(shift(t,-1)),days:[shift(t,-1)]}
  if(p.type==='day')return {title:long(p.day),sub:'Einzelner Tag',days:[p.day]}
  if(p.type==='d7')return {title:'7 Tage',sub:short(shift(t,-6))+' bis heute',days:span(shift(t,-6),t)}
  if(p.type==='d30')return {title:'30 Tage',sub:short(shift(t,-29))+' bis heute',days:span(shift(t,-29),t)}
  if(p.type==='month')return {title:monthName(p.month),sub:p.month===t.slice(0,7)?'Laufender Monat':'Ganzer Monat',days:span(p.month+'-01',[shift(addMonth(p.month,1)+'-01',-1),t].sort()[0])}
  return {title:'Seit Messbeginn',sub:'ab '+long(first),days:span(first,t)}
 }
 const same=(a,b)=>a.type===b.type&&a.month===b.month&&a.day===b.day
 function tween(el,key,v,f){if(!el)return;Motion.count(el,was[key]??0,v,f);was[key]=v}

 /* ---------- Live ---------- */
 const loud=b=>b>0?Math.min(1,Math.log10(1+b/200)/4):0
 function renderLive(){
  const l=data.live,m=l.minutes,n=l.observed_minutes,sent=m.reduce((s,x)=>s+x[0],0),got=m.reduce((s,x)=>s+x[1],0),req=m.reduce((s,x)=>s+x[2],0)
  const quiet=l.last?(Date.now()-new Date(l.last))/1000:Infinity
  $('#trHero').dataset.level='ok'
  $('#trState').textContent=!data.since?'Wartet auf den ersten Abruf':quiet<90?'Live':'Gerade ruhig'
  tween($('#trRate'),'rate',l.sent_per_s,v=>bytes(v)+'/s')
  $('#trLiveText').textContent=(n<60?'In den letzten '+n+' Minuten seit dem Serverstart':'In den letzten 60 Minuten')+': '+bytes(sent)+' gesendet, '+bytes(got)+' empfangen, '+count(req)+(req===1?' Abruf.':' Abrufe.')
  $('#trSignals').innerHTML=`<li><span class="adm-signal">${bytes(l.received_per_s)}/s empfangen</span></li><li><span class="adm-signal">${count(l.requests_per_min)} Abrufe pro Minute</span></li>`
  stage('trStage',{scene:'pulse',yaw:.25,pitch:.5,dist:4.35,y:.26,fit:1.45,sway:.3,reach:16},{
   out:loud(l.sent_per_s),in:loud(l.received_per_s),
   items:m.map((x,i)=>({v:x[0],off:i<60-n,tip:(i===59?'Diese Minute':'Vor '+(59-i)+' Min.')+' · '+(i<60-n?'keine Daten':bytes(x[0])+' gesendet')})),
  },'3D-Ring der letzten 60 Minuten, '+bytes(sent)+' gesendet')
 }

 /* ---------- Zeiträume ---------- */
 function renderPeriods(){
  const t=data.today,list=[[{type:'today'},'Heute'],[{type:'yesterday'},'Gestern'],[{type:'d7'},'7 Tage'],[{type:'d30'},'30 Tage'],[{type:'month',month:t.slice(0,7)},fmt(t,{month:'long'})],[{type:'all'},'Gesamt']]
  const box=$('#trPeriods')
  if(!box.children.length){
   box.innerHTML=list.map(([,l],i)=>`<button type="button" class="adm-kpi" data-tr-period="${i}"><span class="adm-kpi-label"></span><span class="adm-kpi-val"></span><span class="adm-kpi-sub"></span></button>`).join('')
  }
  list.forEach(([p,l],i)=>{
   const b=box.children[i],s=sum(range(p).days),v=b.children[1]
   b.onclick=()=>choose(p);b.setAttribute('aria-pressed',String(same(p,period)))
   b.children[0].textContent=l
   if(s.got)tween(v,'p'+i+metric,s.total[metric],metric===2?count:bytes);else{v.textContent='–'}
   b.children[2].textContent=!s.got?'keine Daten':(metric===2?bytes(s.total[0])+' gesendet':count(s.total[2])+(s.total[2]===1?' Abruf':' Abrufe'))+(s.got<s.of&&s.of>1?' · '+s.got+' von '+s.of+' Tagen':'')
  })
 }
 function series(r){
  const now=data.now
  if(r.days.length===1){
   const d=r.days[0],p=shift(d,-1),row=x=>Array.from({length:24},(_,h)=>hours.get(x)?.[h]?.[metric]??0)
   const none=(x,h)=>!days.has(x)||(x===data.today&&h>now)||(x+'T'+String(h).padStart(2,'0'))<data.begin
   return {rows:[short(p),short(d)],cols:Array.from({length:24},(_,i)=>String(i)),v:[row(p),row(d)],tone:'rows',step:3,deep:.7,high:.85,yaw:-.3,pitch:.42,
    tip:(i,j,n)=>[p,d][i]&&short([p,d][i])+' · '+j+' bis '+(j+1)+' Uhr · '+(none([p,d][i],j)?'keine Daten':show(n)),
    flat:row(d).map((v,h)=>[h+' Uhr',none(d,h)?null:v]),legend:[short(d),days.has(p)?short(p):null]}
  }
  if(r.days.length<=7&&r.days.every(d=>hours.has(d)||!days.has(d)))return {rows:r.days.map(d=>fmt(d,{weekday:'short'})),cols:Array.from({length:24},(_,i)=>String(i)),step:3,deep:1.05,high:.6,yaw:-.3,pitch:.56,
   v:r.days.map(d=>Array.from({length:24},(_,h)=>hours.get(d)?.[h]?.[metric]??0)),pick:k=>r.days[k.row],
   tip:(i,j,n)=>short(r.days[i])+' · '+j+' bis '+(j+1)+' Uhr · '+(days.has(r.days[i])?show(n):'keine Daten'),flat:r.days.map(d=>[short(d),dayTotal(d)?.[metric]??null])}
  const months=r.days.length>62,keys=months?[...new Set(r.days.map(d=>d.slice(0,7)))].slice(-24):r.days
  const parts=keys.map(k=>months?sum(r.days.filter(d=>d.startsWith(k))):sum([k])),used=KINDS.filter(([k])=>parts.some(p=>p.kinds[k]?.[metric]))
  if(!used.length)used.push(KINDS[0])
  const name=k=>months?monthName(k):short(k)
  return {rows:used.map(x=>x[1].split(' ')[0]),cols:keys.map(k=>months?fmt(k+'-01',{month:'short'}):String(+k.slice(8))),step:months?1:Math.ceil(keys.length/10),deep:1,high:.75,yaw:-.3,pitch:.5,
   v:used.map(([k])=>parts.map(p=>p.kinds[k]?.[metric]||0)),pick:k=>keys[k.col],
   tip:(i,j,n)=>name(keys[j])+' · '+used[i][1]+' · '+(parts[j].got?show(n):'keine Daten'),flat:keys.map((k,i)=>[name(k),parts[i].got?parts[i].total[metric]:null])}
 }
 let picker=null
 function renderDetail(){
  const r=range(period),s=sum(r.days),one=r.days.length===1?r.days[0]:null,first=[...days.keys()][0]
  $('#trTitle').textContent=r.title;$('#trSub').textContent=r.sub
  const step=$('#trSteps');step.hidden=!one&&period.type!=='month'
  const unit=one?['Vorheriger Tag','Nächster Tag']:['Vorheriger Monat','Nächster Monat'];$('#trPrev').setAttribute('aria-label',unit[0]);$('#trNext').setAttribute('aria-label',unit[1])
  $('#trPrev').disabled=!first||(one?one<=first:period.type==='month'&&period.month<=first.slice(0,7))
  $('#trNext').disabled=one?one>=data.today:period.type==='month'&&period.month>=data.today.slice(0,7)
  const input=$('#trDate');input.max=data.today;if(first)input.min=first;input.value=one||''
  for(const b of document.querySelectorAll('[data-tr-metric]'))b.setAttribute('aria-pressed',String(+b.dataset.trMetric===metric))
  $('#trNone').hidden=s.got>0;$('#trBody').hidden=$('#trKindCard').hidden=!s.got;$('#trKindSub').textContent=r.title
  if(!s.got){$('#trNone').innerHTML=`<span class="ui-empty__title">Keine Daten</span><p>${data.since?'Für diesen Zeitraum liegt keine Messung vor. Gemessen wird seit '+long(first)+'.':'Die Messung hat noch keinen Abruf gesehen.'}</p>`;return}
  const c=series(r);picker=c.pick
  // Zeilenzahl und Blickwinkel hängen am Zeitraum; eine Bühne reicht, sie rechnet die Werte um
  const three=stage('trChart',{scene:'bars',yaw:-.3,pitch:.48,dist:3,y:.12,fit:1.95,onPick:k=>{const d=picker?.(k);if(d)choose(d.length===7?{type:'month',month:d}:{type:'day',day:d})}},c,'3D-Säulen '+M[metric]+', '+r.title+': '+c.flat.filter(x=>x[1]).slice(0,31).map(x=>x[0]+' '+show(x[1])).join('; '))
  $('#trLegend').innerHTML=c.legend?`<span><i></i>${c.legend[0]}</span>`+(c.legend[1]?`<span><i class="b"></i>${c.legend[1]}</span>`:''):picker?'<span>Säule antippen öffnet den '+(r.days.length>62?'Monat':'Tag')+'</span>':''
  const top=Math.max(1,...c.flat.map(x=>x[1]||0)),flat=$('#trFlat');flat.hidden=three
  flat.innerHTML=three?'':c.flat.map(([l,v])=>`<i style="height:${v?Math.max(3,v/top*100):1}%" title="${l}: ${v===null?'keine Daten':show(v)}"></i>`).join('')
  $('#trTable').innerHTML=`<thead><tr><th scope="col">Zeit</th><th scope="col">${M[metric]}</th></tr></thead><tbody>${c.flat.map(([l,v])=>`<tr><th scope="row">${l}</th><td>${v===null?'keine Daten':show(v)}</td></tr>`).join('')}</tbody>`
  const best=c.flat.reduce((a,b)=>(b[1]||0)>(a?.[1]||0)?b:a,null)
  $('#trFacts').innerHTML=[['Gesendet',bytes(s.total[0])],['Empfangen',bytes(s.total[1])],['Abrufe',count(s.total[2])],['Je Abruf',s.total[2]?bytes(s.total[0]/s.total[2]):'–'],
   ...(one?[]:[['Schnitt pro Tag',show(s.total[metric]/s.got)]]),[one?'Stärkste Stunde':c.legend||r.days.length<=62?'Stärkster Tag':'Stärkster Monat',best?.[1]?best[0]:'–']].map(([k,v])=>`<div class="adm-kv-item"><small>${k}</small><strong>${v}</strong></div>`).join('')
  const parts=KINDS.map(([k,l],i)=>({l,c:i,v:s.kinds[k]?.[metric]||0})).filter(x=>x.v>0),all=s.total[metric]||1
  $('#trKindTower').hidden=!parts.length
  if(parts.length)stage('trKindTower',{scene:'tower',yaw:.4,pitch:.28,dist:3.6,y:.58,reach:44},{items:parts.map(x=>({v:x.v,c:x.c,tip:x.l+' · '+show(x.v)}))},'3D-Turm: Aufteilung nach Art')
  $('#trKinds').innerHTML=parts.sort((a,b)=>b.v-a.v).map(x=>`<div class="adm-dist-row"><div class="adm-dist-meta"><b>${x.l}</b><span>${show(x.v)} (${de(x.v/all*100)} %)</span></div><div class="adm-bar"><i style="width:${(x.v/all*100).toFixed(1)}%"></i></div></div>`).join('')||'<p class="show-note">Nichts übertragen.</p>'
 }

 /* ---------- Kalender ---------- */
 function renderCalendar(){
  const first=[...days.keys()][0],list=span(month+'-01',shift(addMonth(month,1)+'-01',-1)),lead=(at(list[0]).getUTCDay()+6)%7
  const max=Math.max(1,...list.map(d=>dayTotal(d)?.[metric]||0)),sel=range(period).days,s=sum(list)
  $('#trCalTitle').textContent=monthName(month)
  $('#trCalPrev').disabled=!first||month<=first.slice(0,7);$('#trCalNext').disabled=month>=data.today.slice(0,7)
  $('#trCalSum').textContent=s.got?show(s.total[metric])+' an '+s.got+(s.got===1?' Tag':' Tagen'):'Keine Daten in diesem Monat'
  $('#trCal').innerHTML=['Mo','Di','Mi','Do','Fr','Sa','So'].map(d=>`<span class="adm-cal-w" aria-hidden="true">${d}</span>`).join('')+'<span></span>'.repeat(lead)+list.map((d,i)=>{
   const t=dayTotal(d),v=t?.[metric]||0,f=t?.08+.92*Math.sqrt(v/max):0
   return `<button type="button" class="adm-cal-d" style="--f:${f.toFixed(3)};--i:${i}" data-tr-day="${d}" ${t?'':'disabled'} aria-pressed="${sel.length===1&&sel[0]===d}" ${d===data.today?'aria-current="date"':''} aria-label="${long(d)}: ${t?show(v):'keine Daten'}"><b>${+d.slice(8)}</b><small>${t?(metric===2?count(v):bytes(v)):'–'}</small></button>`
  }).join('')
 }
 function renderYear(){
  // Landschaft der letzten 26 Wochen, Montag oben; nicht gemessene Tage bleiben flach
  const t=data.today,mon=shift(t,-((at(t).getUTCDay()+6)%7)),start=shift(mon,-25*7),day=(i,j)=>shift(start,j*7+i)
  const v=Array.from({length:7},(_,i)=>Array.from({length:26},(_,j)=>dayTotal(day(i,j))?.[metric]||0))
  const cols=Array.from({length:26},(_,j)=>fmt(day(0,j),{day:'numeric',month:'short'})),got=sum(span(start,t)).got
  stage('trYear',{scene:'bars',yaw:-.38,pitch:.56,dist:2.8,y:.1,fit:2,onPick:k=>{const d=day(k.row,k.col);if(days.has(d))choose({type:'day',day:d})}},{rows:['Mo','Di','Mi','Do','Fr','Sa','So'],cols,v,step:5,deep:.9,high:.55,
   tip:(i,j,n)=>{const d=day(i,j);return short(d)+' · '+(days.has(d)?show(n):d>t?'noch nicht':'keine Daten')}},'3D-Landschaft: '+M[metric]+' je Tag, 26 Wochen')
  $('#trYearNote').textContent=got+(got===1?' gemessener Tag':' gemessene Tage')
  const months=[...new Set([...days.keys()].map(d=>d.slice(0,7)))].reverse().slice(0,12),rows=months.map(m=>[m,sum([...days.keys()].filter(d=>d.startsWith(m)))]),top=Math.max(1,...rows.map(r=>r[1].total[metric]))
  $('#trMonths').innerHTML=rows.map(([m,s])=>`<li><button type="button" class="adm-top-item adm-month" data-tr-month="${m}" style="--w:${(s.total[metric]/top).toFixed(3)}" aria-pressed="${period.type==='month'&&period.month===m}"><strong>${monthName(m)}</strong><span>${show(s.total[metric])}</span></button></li>`).join('')||'<li>Keine Daten</li>'
 }

 function render(){
  $('#trOff').hidden=true;$('#trOn').hidden=false
  renderLive();renderPeriods();renderDetail();renderCalendar();renderYear()
  $('#trSince').textContent=data.since?'Gemessen seit '+new Date(data.since).toLocaleString('de-DE',{timeZone:'Europe/Berlin',dateStyle:'long',timeStyle:'short'})+' Uhr. Frühere Zeiten wurden nicht aufgezeichnet.':'Die Messung läuft, es gibt noch keinen Abruf.'
  tile()
 }
 // Kachel in der Übersicht
 function tile(){
  const el=$('#kpiTraffic');if(!el)return
  const t=data&&dayTotal(data.today),v=el.querySelector('.adm-kpi-val')
  if(t)tween(v,'tile',t[0],bytes);else v.textContent='–'
  el.querySelector('.adm-kpi-sub').textContent=t?bytes(data.live.sent_per_s)+'/s jetzt · '+count(t[2])+(t[2]===1?' Abruf':' Abrufe'):data?'heute noch keine Daten':'Messung nicht aktiv'
 }

 async function load(day){
  const id=++want
  try{
   const d=await api('/api/v1/admin/traffic'+(day?'?day='+day:''))
   if(id!==want)return
   if(!month||data&&month===data.today.slice(0,7))month=d.today.slice(0,7)
   d.now=+new Intl.DateTimeFormat('de-DE',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Berlin'}).formatToParts(new Date()).find(x=>x.type==='hour').value
   d.begin=d.since?new Date(d.since).toLocaleString('sv-SE',{timeZone:'Europe/Berlin'}).replace(' ','T').slice(0,13):''
   data=d;days=new Map(d.days.map(x=>[x.day,x.kinds]))
   for(let i=0;i<7;i++)hours.set(shift(d.day,-i),Array(24).fill(null))
   for(const [x,h,...v] of d.hours)hours.get(x)[h]=v
   render()
  }catch(err){
   if(id!==want)return
   if(err.status===404||err.status===405){data=null;$('#trOff').hidden=false;$('#trOn').hidden=true;tile();return}
   throw err
  }
 }
 // Den angezeigten Einzeltag frisch halten, sonst die letzten 7 Tage bis heute
 const reload=async()=>{const d=period.type==='day'?period.day:'';if(d&&data&&d<data.today)await load();await load(d)}
 async function choose(p){
  if(p.type==='day'&&data){if(p.day===data.today)p={type:'today'};else if(p.day===shift(data.today,-1))p={type:'yesterday'}}
  period=p
  const d=range(p).days;if(d.length===1)month=d[0].slice(0,7);else if(p.type==='month')month=p.month
  const need=d.length===1&&[d[0],shift(d[0],-1)].some(x=>days.has(x)&&!hours.has(x))
  if(need)try{await load(d[0])}catch(err){notify(err.message,true)}
  else render()
 }
 async function tick(){
  if(document.hidden||!visible()||!data||busy)return
  busy=true
  try{if(++ticks%12)Object.assign(data,await api('/api/v1/admin/traffic?live=1')),renderLive(),tile();else await reload()}catch{}finally{busy=false}
 }
 // Alle 5 Sekunden, nur solange der Bereich offen ist
 const live=on=>{clearInterval(timer);timer=on?setInterval(tick,5000):0;if(on)tick()}

 $('#trPrev').onclick=()=>move(-1);$('#trNext').onclick=()=>move(1)
 function move(n){const r=range(period);choose(period.type==='month'?{type:'month',month:addMonth(period.month,n)}:{type:'day',day:shift(r.days[0],n)})}
 $('#trDate').onchange=e=>{const v=e.target.value;if(v&&data&&v<=data.today)choose({type:'day',day:v})}
 $('#trCalPrev').onclick=()=>{month=addMonth(month,-1);renderCalendar()}
 $('#trCalNext').onclick=()=>{month=addMonth(month,1);renderCalendar()}
 $('#trCal').onclick=e=>{const b=e.target.closest('[data-tr-day]');if(b){const d=b.dataset.trDay;choose({type:'day',day:d}).then(()=>$(`[data-tr-day="${d}"]`)?.focus({preventScroll:true}))}}
 $('#trMonths').onclick=e=>{const b=e.target.closest('[data-tr-month]');if(b)choose({type:'month',month:b.dataset.trMonth})}
 for(const b of document.querySelectorAll('[data-tr-metric]'))b.onclick=()=>{metric=+b.dataset.trMetric;if(data)render()}
 function csv(){
  if(!data?.days.length)return notify('Noch keine Messwerte zum Exportieren.',true)
  const rows=['tag;art;gesendet_bytes;empfangen_bytes;abrufe',...data.days.flatMap(d=>Object.entries(d.kinds).map(([k,v])=>[d.day,k,...v].join(';')))]
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv;charset=utf-8'}));a.download='lh2gpx-datenverkehr-'+data.today+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 $('#trCsv').onclick=csv
 return {load:reload,live,tile,csv,choose}
}
