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
function stats(){
 const years=[...new Set(days.map(d=>d.day.slice(0,4)).filter(x=>/^\d{4}$/.test(x)))].sort().reverse()
 if(!years.length){$('#statistik').innerHTML='<h1>Undatierte Wege</h1>'+numbers(days)+details(days);return}
 if(!years.includes(year))year=years[0]
 if(!years.includes(compare)||compare===year)compare=years.find(y=>y!==year)
 const ds=days.filter(d=>d.day.startsWith(year)),months=Array.from({length:12},(_,i)=>year+'-'+String(i+1).padStart(2,'0')),groups=months.map(m=>ds.filter(d=>d.day.startsWith(m)))
 const labels=months.map(m=>new Date(m+'-01T12:00Z').toLocaleString('de',{month:'short'}))
 const total=sum(ds,'m'),max=Math.max(...groups.map(a=>sum(a,'m'))),best=ds.reduce((a,b)=>a.m>b.m?a:b)
 if(!month.startsWith(year)||!groups[months.indexOf(month)]?.length)month=ds[0].day.slice(0,7)
 const options=y=>years.map(x=>'<option '+(x===y?'selected':'')+'>'+x+'</option>').join('')
 const prev=days.filter(d=>compare&&d.day.startsWith(compare)),delta=total-sum(prev,'m')
 let streak=0,run=0,last,week=Array(7).fill(0)
 for(const d of ds){let t=Date.parse(d.day);run=last-t===86400000?run+1:1;streak=Math.max(streak,run);last=t;week[new Date(t).getUTCDay()]++}
 const winner=breakdown(ds)[0],top=groups.findIndex(a=>sum(a,'m')===max)
 const cards=[
  ['Deine Wege '+year,dist(total),ds.length+' erfasste Tage · '+dist(total/ds.length)+' pro Tag'],
  ['Dein längster Tag',dist(best.m),date(best.day)+(best.ele!==false?' · '+num(best.up,0)+' m Aufstieg':'')],
  ['Stärkster Monat',labels[top]+' '+year,dist(max)+' · '+groups[top].length+' Tage'],
  ['Deine Serie',streak+' Tage','Häufigster Wochentag · '+['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'][week.indexOf(Math.max(...week))]],
  ['Am weitesten unterwegs',winner?.[0].slice(2)||'Nur Aufenthalte',dist(winner?.[1].m||0)+' · '+hours(sum(ds,'moving'))+' in Bewegung'],
  ['Höhenmeter',ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m ↑':'Keine Höhendaten',num(sum(ds,'down'),0)+' m bergab · '+sum(ds,'visits')+' Aufenthalte']
 ]
 $('#statistik').innerHTML='<div class="row spread"><h1>Statistik</h1><select aria-label="Jahr" id="year">'+options(year)+'</select></div><section class="recap"><div class="relief"><canvas data-scene="recap" data-year="'+year+'" aria-hidden="true"></canvas></div><span class="tag">LH2GPX Wrapped · '+(records.length?'Dein Jahr':'Beispieldaten')+'</span><div id="story" aria-live="polite"></div><div class="row wrap"><button id="prevSlide">←</button><button id="slide">Weiter →</button><button id="shareStory">Rückblick teilen</button><button id="storyImage">PNG</button><button id="storyVideo">Video</button></div></section>'+numbers(ds)+'<section class="card"><h2>Monate</h2><div class="bars">'+groups.map((a,i)=>'<button data-month="'+i+'" '+(!a.length?'disabled':'')+' aria-pressed="'+(month===months[i])+'">'+(a.length?num(sum(a,'m')/(cfg.unit==='mi'?1609.344:1000),0):'–')+'<i style="height:'+Math.round(sum(a,'m')/(max||1)*106)+'px"></i>'+labels[i]+'</button>').join('')+'</div><div id="month"></div></section><div class="grid gap"><section class="card"><h2>Jahresprofil '+year+'</h2>'+details(ds)+'</section><section class="card"><h2>Jahresvergleich</h2>'+(prev.length?'<select id="compare" aria-label="Vergleichsjahr">'+options(compare)+'</select><h3>'+(delta>0?'+':'')+dist(delta)+' gegenüber '+compare+'</h3>'+numbers(prev)+labels.map((l,i)=>'<div class="line spread">'+l+'<b>'+dist(sum(groups[i],'m'))+'</b>'+dist(sum(prev.filter(d=>d.day.slice(5,7)===months[i].slice(5)),'m'))+'</div>').join(''):'Du kannst Jahre vergleichen, sobald du Daten aus zwei Jahren hast.')+'</section></div>'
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
   let words=String(text).split(/\s+/),row='',dy=size*1.25
   for(const w of words){if(row&&g.measureText(row+' '+w).width>940){g.fillText(row,70,y);y+=dy;row=w}else row+=(row?' ':'')+w}
   if(row)g.fillText(row,70,y)
   return y+dy
  }
  line(title,420,58,'#b9e8d0')
  let y=line(value,820,108,'#fff')
  line(sub,Math.max(y+110,1150),45,'#d9ece2')
  g.fillStyle='#83d2aa';g.font='38px DM, sans-serif';g.fillText((i+1)+' / '+cards.length+' · '+(records.length?'Lokale Sammlung':'Beispieldaten'),70,1810)
 }
 $('#storyImage').onclick=()=>{storyFrame(n);canvas.toBlob(b=>b?download(b,'LH2GPX-Wrapped-'+year+'-'+(n+1)+'.png'):say('PNG konnte nicht erstellt werden.'),'image/png')}
 const video=$('#storyVideo')
 const mime=typeof MediaRecorder!=='undefined'&&typeof MediaRecorder.isTypeSupported==='function'&&['video/webm;codecs=vp8','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t))
 video.disabled=!mime||typeof canvas.captureStream!=='function'
 if(video.disabled)video.title='Dieser Browser unterstützt keine Canvas-Videoaufnahme.'
 video.onclick=async()=>{
  video.disabled=true;const original=video.textContent,recording=document.createElement('canvas');recording.width=canvas.width;recording.height=canvas.height
  let stream,rec
  try{
   storyFrame(0,recording);stream=recording.captureStream(12);rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:1800000})
   const chunks=[],finished=new Promise((ok,no)=>{rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onstop=()=>ok(new Blob(chunks,{type:mime}));rec.onerror=e=>no(e.error||Error('Videoaufnahme fehlgeschlagen.'))})
   rec.start(500)
   for(let i=0;i<cards.length;i++){if(!video.isConnected||!$('#curtain').hidden)throw Error('Videoaufnahme beendet.');video.textContent=(i+1)+' / '+cards.length;storyFrame(i,recording);await sleep(1800)}
   if(!video.isConnected||!$('#curtain').hidden)throw Error('Videoaufnahme beendet.');rec.stop();const b=await finished;if(!b.size)throw Error('Leeres Video.');download(b,'LH2GPX-Wrapped-'+year+(mime.includes('mp4')?'.mp4':'.webm'))
  }catch(e){fail(e)}finally{if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());video.textContent=original;video.disabled=false}
 }
 $('#year').onchange=e=>{year=e.target.value;stats()}
 if($('#compare')){$('#compare').querySelectorAll('option').forEach(o=>o.disabled=o.value===year);$('#compare').onchange=e=>{compare=e.target.value;stats()}}
 function monthView(i){
  month=months[i];const sub=groups[i]
  all('[data-month]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.month===i))
  $('#month').innerHTML='<h3>'+labels[i]+' '+year+'</h3>'+numbers(sub)+details(sub)+sub.map(d=>'<button class="item" data-jump="'+d.day+'">'+date(d.day)+'<b class="end">'+dist(d.m)+'</b></button>').join('')
  all('[data-jump]').forEach(b=>b.onclick=()=>{selectedDay=b.dataset.jump;filter={s:selectedDay,u:selectedDay};page=0;location.hash='tage'})
 }
 all('[data-month]').forEach(b=>b.onclick=()=>monthView(+b.dataset.month));monthView(months.indexOf(month));visualStats(ds)
}
async function weather(d,onMap=false){
 if(!d)return say('Dafür wird ein datierter Weg benötigt.')
 const r=onMap?selected:d.items.find(r=>r.kind==='track')||d.items[0]
 if(!r||d.day==='Undatiert')return say('Dafür wird ein datierter Weg benötigt.')
 const p=onMap&&replay?.id===r.id?series.at(percent).p:r.pts[0]
 if(!p)return say('In einer GPS-Lücke ist kein Wetterpunkt verfügbar.')
 const day=p[2]==null?d.day:C.day(p[2]),lat=p[0].toFixed(2),lon=p[1].toFixed(2)
 if(!confirm('Wetter für '+day+' abrufen? '+lat+', '+lon+' und deine IP werden an Open-Meteo übermittelt.'))return
 const archive=Date.parse(day)<Date.now()-6*86400000
 const query=new URLSearchParams({latitude:lat,longitude:lon,start_date:day,end_date:day,timezone:'GMT',hourly:'temperature_2m,precipitation,wind_speed_10m,relative_humidity_2m,cloud_cover,weather_code'})
 try{
  say('Wetter wird geladen …')
  const result=await fetch('https://'+(archive?'archive-api.open-meteo.com/v1/archive':'api.open-meteo.com/v1/forecast')+'?'+query,{signal:AbortSignal.timeout(15000)})
  if(!result.ok)throw Error()
  const h=(await result.json()).hourly,temps=h.temperature_2m.filter(Number.isFinite)
  if(!temps.length)throw Error()
  $('#toast').hidden=true
  const label=i=>{const code=h.weather_code[i];return code==null?'–':code>=95?'Gewitter':code>=85?'Schneeschauer':code>=80?'Schauer':code>=71?'Schnee':code>=51?'Regen':code>=45?'Nebel':code>=2?'Bewölkt':'Klar'}
  const unit=(a,i,u)=>a[i]==null?'–':num(a[i])+u
  const at=i=>'<b>'+h.time[i].slice(11,16)+' UTC · '+label(i)+'</b><br>'+unit(h.temperature_2m,i,' °C')+' · '+unit(h.precipitation,i,' mm')+' · '+unit(h.wind_speed_10m,i,' km/h Wind')+'<br>Feuchte '+unit(h.relative_humidity_2m,i,' %')+' · Wolken '+unit(h.cloud_cover,i,' %')
  const credit='<small>'+date(day)+' · <a href="https://open-meteo.com/">Open-Meteo</a> · Modellwerte</small>'
  if(onMap)return showPopup(nearMap(p),at(p[2]?new Date(p[2]).getUTCHours():12)+'<br>'+credit)
  show('Tageswetter',credit+facts([['Minimum',num(Math.min(...temps))+' °C'],['Maximum',num(Math.max(...temps))+' °C'],['Niederschlag',num(h.precipitation.reduce((a,b)=>a+b,0))+' mm'],['Ort',lat+', '+lon]])+h.time.map((t,i)=>'<p>'+at(i)+'</p>').join(''))
 }catch{say('Wetter für diesen Ort und Tag nicht verfügbar.')}
}
$('#style').insertAdjacentHTML('afterend','<button id="sky" class="icon" title="Wetter am Streckenpunkt" aria-label="Wetter am Streckenpunkt">☀</button>')
$('#sky').onclick=()=>{const d=selected&&days.find(x=>x.day===selected.day);d?weather(d,true):say('Wähle zuerst einen Weg.')}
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
  show('Foto '+(i+1)+' / '+ids.length,'<img class="bigPhoto" alt="Tagesfoto" src="'+imageURL(photo.blob)+'"><p>'+esc(photo.name)+(r?' · '+esc(r.name)+' · '+photo.match.dist+' m Abstand':' · manuell')+'</p><div class="row wrap"><button id="left">←</button><button id="right">→</button>'+(r?'<button id="way">Zum Weg</button>':'')+'<button id="delPhoto" class="danger">Entfernen</button></div>')
  $('#left').onclick=()=>view((i+ids.length-1)%ids.length);$('#right').onclick=()=>view((i+1)%ids.length)
  if(r)$('#way').onclick=()=>{close();pick(r)}
  $('#delPhoto').onclick=async()=>{if(!confirm('Dieses Foto aus LH2GPX entfernen?'))return
   let store=ids[i]===null?'photos':'gallery';await tx(store,true,o=>o(store).delete(ids[i]??d.day));close();displayDay(d)}
 }
 root.innerHTML='<h3>Fotos · '+ids.length+'</h3><div class="gallery"></div><button id="nextPhotos">Weitere Fotos</button><label class="row"><input id="assign" type="checkbox" checked>JPEG per GPS und Aufnahmezeit zuordnen</label><small>Wir suchen einen passenden Ort im Umkreis von 250 m. Sonst bleibt das Foto beim Tag. Fehlt die Zeitzone, gilt die Weltzeit (UTC). Das Bild bleibt auf diesem Gerät.</small><input type="file" id="pictures" multiple accept="image/jpeg,image/webp,image/png">'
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
async function dayExtras(d,el){
 releaseImages();const epoch=dayEpoch
 const panel=$('#photo')
 panel.insertAdjacentHTML('beforebegin','<section>'+details([d])+'</section>')
 const rows=d.items.filter(r=>r.kind==='track'&&r.pts.length>1)
 if(rows.length){
  panel.insertAdjacentHTML('beforebegin','<h3>Höhenprofil & Wiedergabe</h3><select id="pathChoice" aria-label="Strecke">'+rows.map((r,i)=>'<option value="'+i+'">'+esc(r.name)+' · '+clock(r.start)+'</option>').join('')+'</select><canvas id="dayProfile"></canvas><h3>Geschwindigkeitsprofil</h3><canvas id="speedChart" role="img" aria-label="Geschwindigkeit nach Punktfolge"></canvas><input id="daySeek" type="range" min="0" max="1000" value="0" aria-label="Zeitpunkt"><p id="sample"></p><button id="replayDay">Auf Karte wiedergeben</button>')
  const select=$('#pathChoice')
  select.onchange=async()=>{
   let row=rows[select.value],r=await loadRoute(row)
   if(epoch!==dayEpoch||row!==rows[select.value])return
   let line=Engine.timeline(r.pts);profile($('#dayProfile'),r.pts,line);speedChart($('#speedChart'),r.pts)
   const slider=$('#daySeek');slider.value=0
   slider.oninput=()=>{let {p,m}=line.at(slider.value/1000);$('#sample').textContent=dist(m)+' · '+(p?clock(p[2])+' · '+(p[3]!=null?num(p[3])+' m':'Ohne Höhe'):'GPS-Lücke')}
   slider.oninput()
   $('#replayDay').onclick=()=>{playFrom=slider.value/1000;pick(row)}
  }
  select.onchange()
 }
 await gallery(d,panel,epoch)
}
let playFrom=null
