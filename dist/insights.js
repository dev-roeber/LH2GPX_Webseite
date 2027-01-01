'use strict'
const hours=s=>num(s/3600,2)+' h'
function facts(rows){return '<div class="facts">'+rows.map(([k,v])=>'<span>'+esc(k)+'<b>'+esc(v)+'</b></span>').join('')+'</div>'}
function breakdown(ds){
 let modes={}
 for(let d of ds)for(let [k,v] of Object.entries(d.modes||{})){
  let a=modes[k]??={m:0,n:0,seconds:0};a.m+=v.m;a.n+=v.n;a.seconds+=v.seconds
 }
 return Object.entries(modes).sort((a,b)=>b[1].m-a[1].m)
}
function details(ds){
 return facts([['Erfasste Zeit',hours(sum(ds,'seconds'))],['In Bewegung',hours(sum(ds,'moving'))],['Abstieg',num(sum(ds,'down'),0)+' m'],['Lücken',sum(ds,'gaps')],['Ohne Zeit',sum(ds,'untimed')],['Unplausibel',sum(ds,'rejected')]])+breakdown(ds).map(([k,v])=>'<div class="line spread"><b>'+esc(modeName(k.slice(2))||k.slice(2))+'</b><small>'+v.n+' × · '+hours(v.seconds)+'</small>'+dist(v.m)+'</div>').join('')+'<small>Bewegung aus Trackpunkten über 0,4 m/s. Sprünge über 1.200 km/h und GPS-Lücken über 5 min zählen nicht zur Trackdistanz. Google-Aktivitäten mit Distanz haben am selben Tag Vorrang.</small>'
}
let month='',compare=''
// Der Lebensfilm wird erst beim Öffnen geladen.
let lifeLoad=null
async function lifeFilm(b,what='open'){
 b?.setAttribute('aria-busy','true')
 try{await(lifeLoad??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='lifefilm.js';s.onload=ok;s.onerror=()=>{s.remove();no(Error('Der Lebensfilm konnte nicht geladen werden.'))};document.head.append(s)}));await LifeFilm[what]()}
 catch(e){lifeLoad=null;say(e.message)}finally{b?.removeAttribute('aria-busy')}
}
// Beim Speichern neu geladen (iPhone bei knappem Speicher)? Dann liegt das Video noch auf dem Gerät.
{let f=null;try{f=localStorage.getItem('lh2gpx-film')}catch{};if(f)setTimeout(()=>LH2GPXKit.toast(f==='done'?'Dein Lebensfilm-Video ist fertig.':'Dein Lebensfilm-Video wurde unterbrochen.',{action:f==='done'?'Öffnen':'Fortsetzen',ms:15000,onAction:()=>lifeFilm(null,'saved')}),2500)}
// Webkonto: extra figures from the server statistics engine (local days, privacy zones applied).
async function serverStats(y){
 if(typeof Cloud==='undefined'||Cloud.state()!=='account')return
 const tz=cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC'
 if($('#statistik')&&!$('#serverStats')&&!$('#statsSkel')){$('#statistik').insertAdjacentHTML('beforeend','<section id="statsSkel" class="card" aria-busy="true"><span class="ui-sr">Auswertung im Webkonto lädt …</span><div class="ui-skeleton ui-skeleton--card"></div></section>');StatPage.show()}
 let s;try{const r=await fetch('/api/v1/stats/'+(y==='Alle Daten'?'0000':y)+'?tz='+encodeURIComponent(tz),{headers:{'X-Web1':'1'},cache:'no-store'});if(!r.ok)return;s=await r.json()}catch{return}finally{$('#statsSkel')?.remove()}
 if(year!==y||!$('#statistik')||$('#serverStats'))return
 const modes=Object.entries(s.modes||{}).slice(0,3).map(([k,v])=>esc(modeName(k)||k.toLowerCase())+' '+dist(v)).join(' · ')||'–'
 const weeks=Object.values(s.weeks||{}),bestWeek=weeks.length?Math.max(...weeks):0
 const rows=[['Aktuelle Serie',s.current_streak+' Tage','Längste: '+s.streak+' Tage'],['Bester Bergtag',s.steepest_day?num(s.steepest_day.climb,0)+' m ↑':'–',s.steepest_day?date(s.steepest_day.day):''],
  ['Stärkste Woche',dist(bestWeek),weeks.length+' aktive Wochen'],['Aktivitäten',modes,s.visits+' Aufenthalte']]
 $('#statistik').insertAdjacentHTML('beforeend','<section id="serverStats" class="card"><h3>Auswertung im Webkonto</h3><div class="grid">'+rows.map(([a,b,c])=>'<div><small>'+esc(a)+'</small><b>'+esc(b)+'</b><small>'+esc(c)+'</small></div>').join('')+'</div></section>')
 $('#serverStats').insertAdjacentHTML('beforebegin',Monthly.landsHTML(s,y));StatPage.show()
 if(s.outliers)$('#serverStats').insertAdjacentHTML('beforeend','<small>'+num(s.outliers,0)+(cfg.hideOutliers===false?' GPS-Ausreißer sind mitgezählt.':' GPS-Ausreißer sind ausgeblendet und zählen nicht mit.')+' Ändern unter <a href="#mehr">Mehr</a>.</small>')
 const places=(s.places||[]).filter(p=>p.visits>1||p.hours>=1).slice(0,8)
 if(places.length)$('#serverStats').insertAdjacentHTML('beforeend','<h3>Lieblingsorte</h3><div class="list">'+places.map(p=>'<div class="line spread"><span>'+esc(p.name||('Ort bei '+num(p.lat,3)+', '+num(p.lon,3)))+'</span><b>'+p.visits+'× · '+num(p.hours,0)+' h</b></div>').join('')+'</div><small>Aufenthalte im Umkreis von etwa 120 m, ohne Privatzonen.</small>')
}
function stats(){
 const years=[...new Set(days.map(d=>d.day.slice(0,4)).filter(x=>/^\d{4}$/.test(x)))].sort().reverse()
 if(!years.length){$('#statistik').innerHTML='<h1>Undatierte Wege</h1>'+numbers(days)+details(days);return}
 const whole=year==='Alle Daten'
 if(!whole&&!years.includes(year))year=years[0]
 if(!years.includes(compare)||compare===year)compare=years.find(y=>y!==year)
 const ds=whole?days.filter(d=>/^\d{4}/.test(d.day)):days.filter(d=>d.day.startsWith(year)),months=whole?years.slice().reverse():Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')),groups=months.map(m=>ds.filter(d=>d.day.startsWith(m)))
 const labels=whole?months:months.map(m=>new Date(m+'-01T12:00Z').toLocaleString('de',{month:'short'}))
 const total=sum(ds,'m'),max=Math.max(...groups.map(a=>sum(a,'m'))),best=ds.reduce((a,b)=>a.m>b.m?a:b)
 if(whole?!groups[months.indexOf(month)]?.length:!month.startsWith(year)||!groups[months.indexOf(month)]?.length)month=whole?months.at(-1):ds[0].day.slice(0,7)
 const options=(y,list=years)=>list.map(x=>'<option '+(x===y?'selected':'')+'>'+x+'</option>').join('')
 const prev=whole?[]:days.filter(d=>compare&&d.day.startsWith(compare)),delta=total-sum(prev,'m')
 let streak=0,run=0,last,week=Array(7).fill(0)
 for(const d of ds){let t=Date.parse(d.day);run=last-t===86400000?run+1:1;streak=Math.max(streak,run);last=t;week[new Date(t).getUTCDay()]++}
 const winner=breakdown(ds)[0],top=groups.findIndex(a=>sum(a,'m')===max)
 const cards=[
  [(whole?'Deine Wege insgesamt':'Deine Wege '+year),dist(total),ds.length+' erfasste Tage · '+dist(total/ds.length)+' pro Tag'],
  ['Dein längster Tag',dist(best.m),date(best.day)+(best.ele!==false?' · '+num(best.up,0)+' m Aufstieg':'')],
  [whole?'Stärkstes Jahr':'Stärkster Monat',whole?labels[top]:labels[top]+' '+year,dist(max)+' · '+groups[top].length+' Tage'],
  ['Deine Serie',streak+' Tage','Häufigster Wochentag · '+['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'][week.indexOf(Math.max(...week))]],
  ['Am weitesten unterwegs',winner?.[0].slice(2)||'Nur Aufenthalte',dist(winner?.[1].m||0)+' · '+hours(sum(ds,'moving'))+' in Bewegung'],
  ['Höhenmeter',ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m ↑':'Keine Höhendaten',num(sum(ds,'down'),0)+' m bergab · '+sum(ds,'visits')+' Aufenthalte']
 ]
 const ctx={ds,whole,year,years,groups,open:(y,m)=>{year=y;month=m;stats();StatPage.reveal($('#stMonths'))?.scrollIntoView()}}
 $('#statistik').innerHTML='<div class="row spread"><h1>Statistik</h1><div class="row st-pick"><a class="pill" href="'+Yearly.link(whole?Yearly.latest():year)+'">'+icon('spark')+'<span>Jahresbericht</span></a><a class="pill" href="'+Monthly.link(Monthly.latest())+'">'+icon('calendar')+'<span>Monatsbericht <i class="st-month">'+new Date(Monthly.latest()+'-01T12:00Z').toLocaleString('de',{month:'long'})+'</i></span></a><select aria-label="Jahr" id="year">'+options(year,['Alle Daten',...years])+'</select></div></div>'+StatPage.nav()+StatPage.head(ctx)+StatPage.kpis(ctx)+
  '<section class="recap"><button type="button" class="rv-open" data-relief-big hidden aria-label="Relief in der Großansicht öffnen" title="Großansicht">'+icon('fit')+'</button><div class="relief"><canvas data-scene="recap" data-year="'+(whole?'':year)+'" aria-hidden="true"></canvas></div><span class="tag">LH2GPX Wrapped · '+(records.length?(whole?'Alle Jahre':'Dein Jahr'):'Beispieldaten')+'</span><div id="story" aria-live="polite"></div><div class="row wrap"><button class="ui-btn ui-btn--secondary" id="prevSlide">←</button><button class="ui-btn ui-btn--secondary" id="slide">Weiter →</button><button class="ui-btn ui-btn--secondary" id="shareStory">Rückblick teilen</button><button class="ui-btn ui-btn--secondary" id="storyImage">PNG</button><button class="ui-btn ui-btn--secondary" id="storyVideo">Video</button><button class="ui-btn ui-btn--primary" id="year3d">Jahr in 3D</button><button class="ui-btn ui-btn--primary" id="lifeFilm">Lebensfilm</button></div></section>'+
  '<div class="st-two"><section class="card" id="stGoal">'+StatPage.goalHTML(ctx)+'</section><section class="card">'+StatPage.miles(ctx)+'</section></div>'+StatPage.medalHTML()+'<section class="card" id="statLab"></section>'+
  '<div class="st-two st-two--wide">'+StatPage.weekHTML(ctx)+'</div>'+StatPage.bestHTML(ctx)+
  '<section class="card" id="stMonths"><h2>'+(whole?'Jahre':'Monate')+'</h2><div class="bars">'+groups.map((a,i)=>'<button data-month="'+i+'" '+(!a.length?'disabled':'')+' aria-pressed="'+(month===months[i])+'">'+(a.length?num(sum(a,'m')/(cfg.unit==='mi'?1609.344:1000),0):'–')+'<i style="height:'+Math.round(sum(a,'m')/(max||1)*106)+'px"></i>'+labels[i]+'</button>').join('')+'</div><div id="month"></div></section><div id="stCal"></div><section class="card" id="stYears"><div id="stCurves"></div></section><div class="st-two st-pair"><section class="card"><h2>Zwei Jahre genau</h2>'+(prev.length?'<select id="compare" aria-label="Vergleichsjahr">'+options(compare)+'</select><h3>'+(delta>0?'+':'')+dist(delta)+' gegenüber '+compare+'</h3>'+numbers(prev)+labels.map((l,i)=>'<div class="line spread">'+l+'<b>'+dist(sum(groups[i],'m'))+'</b>'+dist(sum(prev.filter(d=>d.day.slice(5,7)===months[i].slice(5)),'m'))+'</div>').join(''):(whole?'Wähle ein Jahr, um Jahre zu vergleichen.':'Du kannst Jahre vergleichen, sobald du Daten aus zwei Jahren hast.'))+'</section><section class="card"><h2>'+(whole?'Alle Messwerte':'Alle Messwerte '+year)+'</h2>'+details(ds)+'</section></div><section class="card" id="tripCmp"></section><section class="card" id="tripDays"></section>'
 let n=0
 function slide(){let [a,b,c]=cards[n];$('#story').innerHTML='<p>'+(n+1)+' / '+cards.length+' · '+esc(a)+'</p><h2>'+esc(b)+'</h2><p>'+esc(c)+'</p>'}
 slide();$('#slide').onclick=()=>{n=(n+1)%cards.length;slide()};$('#prevSlide').onclick=()=>{n=(n+cards.length-1)%cards.length;slide()}
 $('#shareStory').onclick=async()=>{
  const text=cards.map(a=>a.join(' · ')).join('\n')
  if(navigator.share)await navigator.share({text}).catch(e=>{if(e.name!=='AbortError')fail(e)})
  else download(new Blob([text]),'LH2GPX-'+year+'.txt')
 }
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1920
 function storyFrame(i,target=canvas){
  const g=target.getContext('2d'),[title,value,sub]=cards[i],gradient=g.createLinearGradient(0,0,1080,1920)
  gradient.addColorStop(0,'#102d2b');gradient.addColorStop(1,'#264e3e');g.fillStyle=gradient;g.fillRect(0,0,1080,1920)
  g.fillStyle='#b9e8d0';g.font='44px DM, sans-serif';g.fillText('LH2GPX WRAPPED · '+year,70,126)
  g.strokeStyle='#4b9d82';g.lineWidth=3
  for(let k=0;k<8;k++){g.beginPath();g.ellipse(850,700,400+k*46,240+k*34,-.6,0,2*Math.PI);g.stroke()}
  function line(text,y,size,color){
   g.font='bold '+size+'px DM, sans-serif';g.fillStyle=color
   let words=Lang.t(String(text)).split(/\s+/),row='',dy=size*1.25
   for(const w of words){if(row&&g.measureText(row+' '+w).width>940){g.fillText(row,70,y);y+=dy;row=w}else row+=(row?' ':'')+w}
   if(row)g.fillText(row,70,y)
   return y+dy
  }
  line(title,420,58,'#b9e8d0')
  let y=line(value,820,108,'#fff')
  line(sub,Math.max(y+110,1150),45,'#d9ece2')
  g.fillStyle='#83d2aa';g.font='38px DM, sans-serif';g.fillText((i+1)+' / '+cards.length+' · '+(records.length?'Webkonto':'Beispieldaten'),70,1810)
 }
 $('#storyImage').onclick=()=>{storyFrame(n);canvas.toBlob(b=>b?download(b,'LH2GPX-Wrapped-'+year+'-'+(n+1)+'.png'):say('PNG konnte nicht erstellt werden.'),'image/png')}
 const video=$('#storyVideo')
 const mime=typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function'&&['video/webm;codecs=vp8','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
 video.disabled=!mime||typeof canvas.captureStream!=='function'
 if(video.disabled)video.title='Dieser Browser unterstützt keine Canvas-Videoaufnahme.'
 video.onclick=async()=>{
  video.disabled=true;const original=video.textContent,recording=document.createElement('canvas');recording.width=canvas.width;recording.height=canvas.height
  const act=typeof LH2GPXKit!=='undefined'&&LH2GPXKit.activity?LH2GPXKit.activity.start('wrapped-video',{
   title:'Wrapped-Video wird erstellt',
   steps:['1. Folien rendern','2. Video abschließen'],
   phase:0,ratio:0,detail:'Starte Aufnahme für '+cards.length+' Folien …',
   meta:[['Folie','1 / '+cards.length],['Auflösung','1080×1920']]
  }):null
  let stream,rec
  try{
   storyFrame(0,recording);stream=recording.captureStream(12);rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1800000})
   const chunks=[],finished=new Promise((ok,no)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>ok(new Blob(chunks,{type:mime}));rec.onerror=e=>no(e.error||Error('Videoaufnahme fehlgeschlagen.'))})
   rec.start(500)
   for(let i=0;i<cards.length;i++){
    if(!video.isConnected||!$('#curtain').hidden)throw Error('Videoaufnahme beendet.')
    video.textContent=(i+1)+' / '+cards.length
    act?.update({phase:0,ratio:(i+0.5)/(cards.length+1),detail:'Zeichne Folie '+(i+1)+' von '+cards.length+': '+cards[i][0],meta:[['Folie',(i+1)+' / '+cards.length],['Titel',cards[i][0]]]})
    storyFrame(i,recording);await sleep(1800)
   }
   if(!video.isConnected||!$('#curtain').hidden)throw Error('Videoaufnahme beendet.')
   act?.update({phase:1,ratio:0.92,detail:'Schließe Videodatei ab …'})
   rec.stop();const b=await finished;if(!b.size)throw Error('Leeres Video.')
   act?.done('Video erstellt und Download gestartet.',[['Größe',num(b.size/1048576,2)+' MiB'],['Folien',cards.length]])
   download(b,'LH2GPX-Wrapped-'+year+(mime.includes('mp4')?'.mp4':'.webm'))
  }catch(e){act?.fail(e.message);fail(e)}finally{if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());video.textContent=original;video.disabled=false}
 }
 if(typeof Year3D==='object')$('#year3d').onclick=()=>Year3D.open(whole?'':year);else $('#year3d').hidden=true
 $('#lifeFilm').onclick=e=>lifeFilm(e.currentTarget)
 $('#year').onchange=e=>{year=e.target.value;stats()}
 serverStats(year)
 if($('#compare')){$('#compare').querySelectorAll('option').forEach(o=>o.disabled=o.value===year);$('#compare').onchange=e=>{compare=e.target.value;stats()}}
 function monthView(i){
  month=months[i];const sub=groups[i]
  all('[data-month]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.month===i))
  $('#month').innerHTML='<h3>'+(whole?labels[i]:labels[i]+' '+year)+'</h3>'+(whole?'':'<p><a class="pill" href="'+Monthly.link(months[i])+'">Ganzen Monatsbericht öffnen</a></p>')+numbers(sub)+details(sub)+'<details class="st-more"><summary>'+num(sub.length)+(sub.length===1?' Tag':' Tage')+' einzeln zeigen</summary>'+sub.map(d=>'<button class="item" data-jump="'+d.day+'">'+date(d.day)+'<b class="end">'+dist(d.m)+'</b></button>').join('')+'</details>'
  all('[data-jump]').forEach(b=>b.onclick=()=>StatPage.openDay(b.dataset.jump))
 }
 all('[data-month]').forEach(b=>b.onclick=()=>monthView(+b.dataset.month));monthView(months.indexOf(month));visualStats(ds);StatPage.mount(ctx)
 if(typeof StatLab==='object')StatLab.mount($('#statLab'),days,ds,year);else $('#statLab').remove()
 if(typeof TripCmp==='object')TripCmp.mount($('#tripCmp'),days);else $('#tripCmp').remove()
 if(typeof Journey==='object')Journey.mount($('#tripDays'),days);else $('#tripDays').remove()
}
function exif(buffer){
 try{
  const v=new DataView(buffer)
  if(v.getUint16(0)!==65535-39)return {}
  let t=2
  while(t+4<=v.byteLength){
   const marker=v.getUint16(t)
   if(marker===0xffda||marker===0xffd9)return {}
   if(marker===0xff01||(marker>=0xffd0&&marker<=0xffd8)){t+=2;continue}
   const segLen=v.getUint16(t+2)
   if(segLen<2||t+2+segLen>v.byteLength)return {}
   if(marker===0xffe1&&t+8<=v.byteLength&&v.getUint32(t+4)===0x45786966)break
   t+=2+segLen
  }
  if(t+10>v.byteLength||v.getUint16(t)!==0xffe1)return {}
  t+=10
  const le=v.getUint16(t)===0x4949,u=i=>v.getUint16(t+i,le),w=i=>v.getUint32(t+i,le)
  function tags(offset){
   let a={}
   if(offset)for(let k=0;k<Math.min(512,u(offset));k++){
    const i=offset+2+k*12
    a[u(i)]=i+8
   }
   return a
  }
  const main=tags(w(4)),extra=tags(main[34665]&&w(main[34665])),gps=tags(main[34853]&&w(main[34853]))
  const str=(i,n)=>i?new TextDecoder().decode(new Uint8Array(buffer,t+i,n)):''
  const stamp=extra[36867]||main[306],dt=stamp?str(w(stamp),19):''
  let day=dt.slice(0,10).replaceAll(':','-'),clockText=dt.slice(11),rawOff=extra[36881]?str(w(extra[36881]),6).trim():'',offset=/^[+-]\d{2}:\d{2}$/.test(rawOff)?rawOff:''
  let time=Date.parse(day+'T'+clockText+(offset||'Z'))
  const rational=(id,k)=>{let i=w(gps[id])+k*8;return w(i)/w(i+4)}
  const coord=id=>(rational(id,0)+rational(id,1)/60+rational(id,2)/3600)*(/[SW]/.test(str(gps[id-1],1))?-1:1)
  if(gps[29]&&gps[7]){const gt=Date.parse(str(w(gps[29]),10).replaceAll(':','-')+'T00:00:00Z')+1000*(rational(7,0)*3600+rational(7,1)*60+rational(7,2));if(Number.isFinite(gt))time=gt}
  const p=gps[2]&&gps[4]?[coord(2),coord(4)]:null
  return {time,p:p&&C.valid(...p)?p:null}
 }catch{return {}}
}
async function matchPhoto(f,d){
 const {p,time}=exif(await f.slice(0,524288).arrayBuffer())
 if(!p)return null
 let best,score=Infinity
 for(const day of Number.isFinite(time)?days.filter(x=>Math.abs(Date.parse(x.day)-time)<129600000):[d]){
  for(const row of day.items){
   const r=await loadRoute(row)
   for(const a of r.pts){
    const m=C.meters(a,p),dt=Number.isFinite(time)&&a[2]!=null?Math.abs(time-a[2])/3600000:0
    if(m<=250&&dt<=12&&m+dt*20<score){score=m+dt*20;best={day:r.day,id:r.id,dist:Math.round(m)}}
   }
  }
 }
 return best
}
let urls=[],dayEpoch=0
function releaseImages(){for(const url of urls)URL.revokeObjectURL(url);urls=[];dayEpoch++}
function imageURL(f){const url=URL.createObjectURL(f);urls.push(url);return url}
async function gallery(d,root,epoch){
 const prefix=d.day+'/',ids=await tx('gallery',false,o=>o('gallery').getAllKeys(IDBKeyRange.bound(prefix,prefix+'￿')))
 if(await get(d.day,'photos'))ids.unshift(null)
 if(epoch!==dayEpoch)return
 const photoBlob=a=>a?.file instanceof Blob?a.file:a?.data?new Blob([a.data],{type:a.type||'image/jpeg'}):null
 const read=async i=>{const a=ids[i]===null?{file:await get(d.day,'photos')}:await get(ids[i],'gallery');return a?{...a,blob:photoBlob(a),name:a.name||a.file?.name||'Foto'}:null}
 async function view(i){
  const photo=await read(i)
  if(!photo?.blob||epoch!==dayEpoch)return
  const r=photo.match?.id?d.items.find(r=>r.id===photo.match.id||r.originalId===photo.match.id):null
  show('Foto '+(i+1)+' / '+ids.length,'<img class="bigPhoto" alt="Tagesfoto" src="'+imageURL(photo.blob)+'"><p>'+esc(photo.name)+(r?' · '+esc(r.title||r.name)+' · '+photo.match.dist+' m Abstand':' · manuell')+'</p><div class="row wrap"><button class="ui-btn ui-btn--secondary" id="left">←</button><button class="ui-btn ui-btn--secondary" id="right">→</button>'+(r?'<button class="ui-btn ui-btn--secondary" id="way">Zum Weg</button>':'')+'<button id="delPhoto" class="ui-btn ui-btn--danger">Entfernen</button></div>')
  $('#left').onclick=()=>view((i+ids.length-1)%ids.length);$('#right').onclick=()=>view((i+1)%ids.length)
  if(r)$('#way').onclick=()=>{close();pick(r)}
  $('#delPhoto').onclick=async()=>{if(!confirm('Dieses Foto aus LH2GPX entfernen?'))return
   let store=ids[i]===null?'photos':'gallery';await tx(store,true,o=>o(store).delete(ids[i]??d.day));close();displayDay(d)}
 }
 root.innerHTML='<h3>Fotos · '+ids.length+'</h3><div class="gallery"></div><button class="ui-btn ui-btn--secondary" id="nextPhotos">Weitere Fotos</button><label class="row"><input id="assign" type="checkbox" checked>JPEG per GPS und Aufnahmezeit zuordnen</label><small>Wir suchen einen passenden Ort im Umkreis von 250 m. Sonst bleibt das Foto beim Tag. Fehlt die Zeitzone, gilt die Weltzeit (UTC). Das Bild bleibt auf diesem Gerät.</small><input type="file" id="pictures" aria-label="Fotos auswählen" multiple accept="image/jpeg,image/webp,image/png">'
 const next=$('#nextPhotos'),grid=root.querySelector('.gallery')
 let start=0
 next.onclick=async()=>{
  next.disabled=true
  for(let end=Math.min(start+12,ids.length);start<end;start++){
   const i=start,photo=await read(i)
   if(epoch!==dayEpoch)return
   if(!photo?.blob)continue
   const b=document.createElement('button');b.innerHTML='<img loading="lazy" alt="Foto '+(i+1)+'" src="'+imageURL(photo.blob)+'">';b.onclick=()=>view(i);grid.append(b)
  }
  next.disabled=false;next.hidden=start>=ids.length
 }
 $('#pictures').onchange=async e=>{
  const list=[...e.target.files],assign=$('#assign').checked
  let linked=0,others=0,saved=0
  e.target.disabled=true
  for(let f of list){
   if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>20e6)continue
   const match=assign?await matchPhoto(f,d):null
   if(epoch!==dayEpoch)return
   if(match){linked++;if(match.day!==d.day)others++}
   const buf=await f.arrayBuffer()
   const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32)
   await put((match?.day||d.day)+'/'+id,{data:buf,type:f.type,name:f.name,match},'gallery');saved++
  }
  say(saved+' Fotos gespeichert · '+linked+' GPS-Treffer · '+others+' an anderen Tagen · '+(list.length-saved)+' übersprungen (max. 20 MB).')
  if(epoch===dayEpoch)displayDay(d)
 }
 await next.onclick()
}
const H={'X-Web1':'1'}
async function shrink(f){
 const bmp=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,1600/Math.max(bmp.width,bmp.height))
 const c=document.createElement('canvas');c.width=Math.round(bmp.width*k);c.height=Math.round(bmp.height*k)
 c.getContext('2d').drawImage(bmp,0,0,c.width,c.height);bmp.close?.()
 return new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Bild')),'image/jpeg',.88))
}
async function sendPhoto(blob,day,name,match){
 const q=new URLSearchParams({day,name:String(name||'Foto').slice(0,200)})
 if(match?.id){q.set('track',String(match.id).slice(0,80));q.set('dist',Math.max(0,Math.min(100000,match.dist|0)))}
 const r=await fetch('/api/v1/photos?'+q,{method:'POST',headers:{...H,'Content-Type':'image/jpeg'},body:await shrink(blob)})
 if(!r.ok)throw Error(r.status===413?'Speicher voll oder Bild zu groß.':'Upload fehlgeschlagen ('+r.status+').')
}
async function cloudGallery(d,root,epoch){
 let list=[]
 try{const r=await fetch('/api/v1/photos?day='+d.day,{headers:H,cache:'no-store'});if(r.ok)list=await r.json()}catch{}
 const prefix=d.day+'/',local=await tx('gallery',false,o=>o('gallery').getAllKeys(IDBKeyRange.bound(prefix,prefix+'￿')))
 if(epoch!==dayEpoch)return
 const blob=async p=>{const r=await fetch('/api/v1/photos/'+p.id,{headers:H});return r.ok?r.blob():null}
 async function view(i){
  const p=list[i],b=await blob(p)
  if(!b||epoch!==dayEpoch)return
  const r=p.track?d.items.find(r=>r.id===p.track||r.originalId===p.track):null
  show('Foto '+(i+1)+' / '+list.length,'<img class="bigPhoto" alt="Tagesfoto" src="'+imageURL(b)+'"><p>'+esc(p.name||'Foto')+(r?' · '+esc(r.title||r.name)+' · '+p.dist+' m Abstand':' · manuell')+'</p><div class="row wrap"><button class="ui-btn ui-btn--secondary" id="left">←</button><button class="ui-btn ui-btn--secondary" id="right">→</button>'+(r?'<button class="ui-btn ui-btn--secondary" id="way">Zum Weg</button>':'')+'<button id="delPhoto" class="ui-btn ui-btn--danger">Entfernen</button></div>')
  $('#left').onclick=()=>view((i+list.length-1)%list.length);$('#right').onclick=()=>view((i+1)%list.length)
  if(r)$('#way').onclick=()=>{close();pick(r)}
  $('#delPhoto').onclick=async()=>{if(!confirm('Dieses Foto aus dem Webkonto entfernen?'))return
   const res=await fetch('/api/v1/photos/'+p.id,{method:'DELETE',headers:H});if(!res.ok)return say('Entfernen fehlgeschlagen.');document.dispatchEvent(new CustomEvent('lh2gpx:photos-changed'));close();displayDay(d)}
 }
 root.innerHTML='<h3>Fotos · '+list.length+'</h3><div class="gallery"></div><button class="ui-btn ui-btn--secondary" id="nextPhotos">Weitere Fotos</button>'+(local.length?'<button id="movePhotos">'+local.length+' Fotos von diesem Gerät ins Webkonto übertragen</button>':'')+'<label class="row"><input id="assign" type="checkbox" checked>JPEG per GPS und Aufnahmezeit zuordnen</label><small>Wir suchen einen passenden Ort im Umkreis von 250 m. Sonst bleibt das Foto beim Tag. Das Bild wird verkleinert (max. 1600 px), ohne Metadaten im Webkonto gespeichert und zählt zum Speicher.</small><input type="file" id="pictures" aria-label="Fotos auswählen" multiple accept="image/jpeg,image/webp,image/png">'
 const next=$('#nextPhotos'),grid=root.querySelector('.gallery')
 let start=0
 next.onclick=async()=>{
  next.disabled=true
  for(let end=Math.min(start+12,list.length);start<end;start++){
   const i=start,b=await blob(list[i])
   if(epoch!==dayEpoch)return
   if(!b)continue
   const el=document.createElement('button');el.innerHTML='<img loading="lazy" alt="Foto '+(i+1)+'" src="'+imageURL(b)+'">';el.onclick=()=>view(i);grid.append(el)
  }
  next.disabled=false;next.hidden=start>=list.length
 }
 const move=$('#movePhotos')
 if(move)move.onclick=async()=>{
  move.disabled=true;let n=0,failed=false
  const act=typeof LH2GPXKit!=='undefined'&&LH2GPXKit.activity?LH2GPXKit.activity.start('photo-migrate',{
   title:'Fotos ins Webkonto übertragen',
   steps:['1. Bild skalieren','2. Hochladen','3. Lokal aufräumen'],
   phase:0,ratio:0,detail:'Bereite '+local.length+' lokale Fotos vor …',
   meta:[['Fotos','0 / '+local.length]]
  }):null
  try{
   for(const [idx,k] of local.entries()){
    const a=await get(k,'gallery')
    if(a?.data){
     act?.update({phase:1,ratio:(idx+0.5)/Math.max(1,local.length),detail:'Übertrage '+(a.name||'Foto')+' ('+(idx+1)+' / '+local.length+') …',meta:[['Foto',(idx+1)+' / '+local.length],['Datei',a.name||'Foto']]})
     await sendPhoto(new Blob([a.data],{type:a.type||'image/jpeg'}),d.day,a.name,a.match);n++
    }
    act?.update({phase:2,ratio:(idx+1)/Math.max(1,local.length),detail:'Entferne lokale Kopie ('+(idx+1)+' / '+local.length+') …'})
    await tx('gallery',true,o=>o('gallery').delete(k))
   }
   act?.done(n+' Fotos erfolgreich ins Webkonto übertragen.',[['Übertragen',n]])
   document.dispatchEvent(new CustomEvent('lh2gpx:photos-changed'))
  }catch(e){failed=true;act?.fail(e.message);if(!act)say(e.message)}
  if(!failed&&!act)say(n+' Fotos ins Webkonto übertragen.')
  if(epoch===dayEpoch)displayDay(d)
 }
 $('#pictures').onchange=async e=>{
  const files=[...e.target.files],assign=$('#assign').checked
  if(!files.length)return
  let saved=0,linked=0,failed=false
  e.target.disabled=true
  const act=typeof LH2GPXKit!=='undefined'&&LH2GPXKit.activity?LH2GPXKit.activity.start('photo-upload',{
   title:'Fotos werden verarbeitet & hochgeladen',
   steps:['1. EXIF & GPS','2. Verkleinern (1600 px)','3. Hochladen'],
   phase:0,ratio:0,detail:'Prüfe '+files.length+' ausgewählte Fotos …',
   meta:[['Fotos','0 / '+files.length],['GPS-Treffer',0]]
  }):null
  try{
   for(const [idx,f] of files.entries()){
    if(!['image/jpeg','image/webp','image/png'].includes(f.type)||f.size>40e6)continue
    act?.update({phase:0,ratio:(idx+0.15)/files.length,detail:'Lese EXIF-Zeit & GPS aus '+f.name+' …',meta:[['Foto',(idx+1)+' / '+files.length],['Datei',f.name],['GPS-Treffer',linked]]})
    const match=assign?await matchPhoto(f,d):null
    if(epoch!==dayEpoch){act?.remove();return}
    if(match)linked++
    act?.update({phase:1,ratio:(idx+0.45)/files.length,detail:'Verkleinere '+f.name+' auf max. 1600 px …',meta:[['Foto',(idx+1)+' / '+files.length],['Datei',f.name],['GPS-Treffer',linked]]})
    const shrunk=await shrink(f)
    if(epoch!==dayEpoch){act?.remove();return}
    act?.update({phase:2,ratio:(idx+0.72)/files.length,detail:'Lade '+f.name+' ins Webkonto hoch …',meta:[['Foto',(idx+1)+' / '+files.length],['Datei',f.name],['GPS-Treffer',linked]]})
    const q=new URLSearchParams({day:match?.day||d.day,name:String(f.name||'Foto').slice(0,200)})
    if(match?.id){q.set('track',String(match.id).slice(0,80));q.set('dist',Math.max(0,Math.min(100000,match.dist|0)))}
    const r=await fetch('/api/v1/photos?'+q,{method:'POST',headers:{...H,'Content-Type':'image/jpeg'},body:shrunk})
    if(!r.ok)throw Error(r.status===413?'Speicher voll oder Bild zu groß.':'Upload fehlgeschlagen ('+r.status+').')
    saved++
    act?.update({phase:2,ratio:(idx+1)/files.length,detail:f.name+' im Webkonto gespeichert.',meta:[['Gespeichert',saved+' / '+files.length],['GPS-Treffer',linked]]})
   }
   if(saved>0){
    act?.done(saved+' Fotos im Webkonto gespeichert.',[['Gespeichert',saved],['GPS-Treffer',linked],...(files.length-saved?[['Übersprungen',files.length-saved]]:[])])
    document.dispatchEvent(new CustomEvent('lh2gpx:photos-changed'))
   }else{
    act?.fail('Keine gültigen Bilder gefunden (JPEG/PNG/WebP bis 40 MB).')
   }
  }catch(err){failed=true;act?.fail(err.message);if(!act)say(err.message)}
  if(!failed&&!act)say(saved+' Fotos im Webkonto gespeichert · '+linked+' GPS-Treffer · '+(files.length-saved)+' übersprungen.')
  if(epoch===dayEpoch)displayDay(d)
 }
 await next.onclick()
}
let playFrom=null
