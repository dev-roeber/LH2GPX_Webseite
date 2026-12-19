'use strict'
// Local-only visualization, portable collection backup and export.
const extraBytes=bytes=>{let s='';for(let i=0;i<bytes.length;i+=16384)s+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(s)}
const extraDecode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const extraJSON=(obj,name)=>download(new Blob([JSON.stringify(obj)],{type:'application/json'}),name)
async function backupKey(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey'])
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
async function packBackup(password){
 if(records.some(r=>r.cloud))throw Error('Deine Daten liegen im Webkonto. Nutze dort „Daten herunterladen oder löschen“ für eine vollständige Kopie.')
 const routes=[]
 for(const row of records){const r=await loadRoute(row);routes.push({kind:r.kind,pts:r.pts,name:r.name,source:r.source,start:r.start,end:r.end,m:r.m,mode:r.mode})}
 const photos=[]
 for(const store of ['photos','gallery']){
  const keys=await tx(store,false,o=>o(store).getAllKeys())
  for(const k of keys){const a=await get(k,store),f=store==='photos'?a:a?.file
   const type=f instanceof Blob?f.type:a?.type,bytes=f instanceof Blob?new Uint8Array(await f.arrayBuffer()):a?.data?new Uint8Array(a.data):null
   if(bytes&&/^image\/(jpeg|png|webp)$/.test(type||''))photos.push({day:String(k).split('/')[0],name:a?.name||f?.name||'Foto',type,match:store==='gallery'&&a?.match?a.match:null,data:extraBytes(bytes)})
  }
 }
 const data={format:'lh2gpx-collection',version:1,routes,photos}
 if(!password)return data
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12))
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv},await backupKey(password,salt),new TextEncoder().encode(JSON.stringify(data)))
 return {format:'lh2gpx-encrypted',version:1,salt:extraBytes(salt),iv:extraBytes(iv),data:extraBytes(new Uint8Array(cipher))}
}
async function decodeBackup(file,password){
 if(file.size>268435456)throw Error('Sicherung überschreitet das 256-MiB-Limit.')
 let obj=JSON.parse(await file.text())
 if(obj.format==='lh2gpx-encrypted'){
  if(obj.version!==1||!password)throw Error('Passwort und unterstützte Sicherung erforderlich.')
  const salt=extraDecode(obj.salt),iv=extraDecode(obj.iv)
  if(salt.length!==16||iv.length!==12)throw Error('Ungültiger Sicherungskopf.')
  try{const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},await backupKey(password,salt),extraDecode(obj.data));obj=JSON.parse(new TextDecoder().decode(plain))}
  catch{throw Error('Passwort falsch oder Sicherung beschädigt.')}
 }
 if(obj.format!=='lh2gpx-collection'||obj.version!==1||!Array.isArray(obj.routes)||!Array.isArray(obj.photos))throw Error('Unbekanntes Sicherungsformat.')
 const routes=[],photos=[]
 for(const r of obj.routes){
  if(!['track','visit','activity'].includes(r.kind)||!Array.isArray(r.pts)||!r.pts.length||!r.pts.every(p=>Array.isArray(p)&&p.length===4&&C.valid(p[0],p[1])&&(p[2]===null||C.time(p[2])===p[2])&&(p[3]===null||Number.isFinite(p[3]))))throw Error('Ungültige Trackdaten.')
  if(!['Google','GPX','GPS','Demo'].includes(r.source)||r.start!=null&&C.time(r.start)!==r.start||r.end!=null&&C.time(r.end)!==r.end||!Number.isFinite(r.m)||r.m<0)throw Error('Ungültige Metadaten.')
  const row=Engine.metrics(C.record(r.kind,r.pts,r.name,r.source,r.start,r.end,r.m,r.mode))
  row.id=await C.hash(row);routes.push(row)
 }
 for(const p of obj.photos){
  if(!/^(?:\d{4}-\d{2}-\d{2}|Undatiert)$/.test(p.day)||!['image/jpeg','image/png','image/webp'].includes(p.type)||typeof p.data!=='string'||p.data.length>27000000)throw Error('Ungültige Fotodaten.')
  const raw=extraDecode(p.data)
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32)
  const match=p.match&&typeof p.match==='object'&&typeof p.match.id==='string'&&Number.isFinite(p.match.dist)?{day:String(p.match.day||p.day).slice(0,16),id:p.match.id.slice(0,128),dist:Math.max(0,Math.round(p.match.dist))}:null
  photos.push({key:p.day+'/'+id,match,data:raw.buffer,type:p.type,name:String(p.name).slice(0,200)})
 }
 return {routes,photos}
}
async function restoreBackup(file,password){
 throw Error('Alte Browser-Sicherungen lassen sich nicht mehr einspielen. Bitte importiere die Originaldateien ins Webkonto.')
 if(!navigator.locks)throw Error('Sichere Wiederherstellung benötigt Web Locks.')
 return navigator.locks.request('lh2gpx-import',{ifAvailable:true},async lock=>{
  if(!lock||working||await get('job','journal'))throw Error('Bitte laufenden Import zuerst abschließen.')
  const {routes,photos}=await decodeBackup(file,password)
  if(!confirm(routes.length+' Einträge und '+photos.length+' Fotos hinzufügen? Deine Wege bleiben erhalten.'))return
  await tx(['routes','geometry','gallery'],true,o=>{
   for(const r of routes){const req=o('routes').getKey(r.id);req.onsuccess=()=>{if(req.result==null){const row=summaryRow(r);o('routes').put(row,r.id);if(row.packed)o('geometry').put(r.pts,r.id)}}}
   for(const p of photos){const req=o('gallery').getKey(p.key);req.onsuccess=()=>{if(req.result==null)o('gallery').put({data:p.data,type:p.type,name:p.name,match:p.match},p.key)}}
  })
  await reload();say('Sicherung wiederhergestellt.')
 })
}
function backupDialog(){
 show('Lokale Sicherung','<p>Gesicherte Tracks und Tagesfotos exportieren oder wiederherstellen. Keine laufenden Entwürfe, Importdateien, PIN oder Einstellungen. Die Sicherung enthält genaue Standorte. Mit Passwort wird die Datei per AES-GCM verschlüsselt.</p><label>Passwort (optional, mindestens 12 Zeichen)<input id="backupPass" type="password" autocomplete="new-password"></label><div class="stack"><button class="ui-btn ui-btn--primary" id="backupSave">Sicherung erstellen</button><label>Sicherung laden<input type="file" id="backupFile" accept=".json"></label><button class="ui-btn ui-btn--secondary" id="backupRestore">Zusammenführen</button></div>')
 const saveButton=$('#backupSave'),restoreButton=$('#backupRestore'),pass=$('#backupPass'),file=$('#backupFile')
 async function run(fn){saveButton.disabled=restoreButton.disabled=true;try{await fn()}finally{saveButton.disabled=restoreButton.disabled=false}}
 saveButton.onclick=()=>run(async()=>{
  if(pass.value&&pass.value.length<12)throw Error('Passwort mindestens 12 Zeichen.')
  if(!pass.value&&!confirm('Unverschlüsselte Sicherung mit exakten Standorten speichern?'))return
  const obj=await packBackup(pass.value);extraJSON(obj,'LH2GPX-Sicherung.json');say('Sicherung erstellt.')
 })
 restoreButton.onclick=()=>run(async()=>{if(!file.files[0])throw Error('Sicherung auswählen.');await restoreBackup(file.files[0],pass.value);close()})
}
function csvCell(s){s=String(s??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function statsCSV(ds){
 const rows=[['Tag','Distanz_m','Aufstieg_m','Abstieg_m','Zeit_s','Aufenthalte','Lücken'],...ds.map(d=>[d.day,d.m,d.up,d.down,d.seconds,d.visits,d.gaps])]
 download(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'LH2GPX-Statistik.csv')
}
async function geoExport(kind){
 if(cfg.radius||cfg.zones.length)throw Error('Für geschützte Exporte bitte GPX nutzen; GeoJSON und KML würden genaue Standorte enthalten.')
 if(!confirm('Exakte Koordinaten ohne Privatzonenschutz exportieren?'))return
 const features=[]
 for(const row of records){
  const r=await loadRoute(row);if(r.kind==='activity')continue
  let seg=[],parts=[]
  for(const p of r.pts){if(seg.length&&Engine.gap(seg.at(-1),p)){parts.push(seg);seg=[]}seg.push(p)}if(seg.length)parts.push(seg)
  const coords=p=>[p[1],p[0],...(p[3]==null?[]:[p[3]])]
  for(const part of parts){features.push({type:'Feature',properties:{name:r.name,source:r.source,day:r.day},geometry:part.length===1?{type:'Point',coordinates:coords(part[0])}:{type:'LineString',coordinates:part.map(coords)}})}
 }
 if(kind==='geojson')return extraJSON({type:'FeatureCollection',features},'LH2GPX.geojson')
 const xml=features.map(f=>'<Placemark><name>'+esc(f.properties.name).replace(/[\x00-\x08\x0b-\x1f]/g,'')+'</name>'+(f.geometry.type==='Point'?'<Point><coordinates>'+f.geometry.coordinates.join(',')+'</coordinates></Point>':'<LineString><coordinates>'+f.geometry.coordinates.map(c=>c.join(',')).join(' ')+'</coordinates></LineString>')+'</Placemark>').join('')
 download(new Blob(['<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+xml+'</Document></kml>'],{type:'application/vnd.google-earth.kml+xml'}),'LH2GPX.kml')
}
function extraSettings(){
 if($('#backup'))$('#backup').onclick=()=>MyData.manage();$('#openAtlas').onclick=atlasDialog
 if($('#mdExport'))$('#mdExport').onclick=()=>{
  show('Daten exportieren','<div class="stack"><label>Zeitraum für GPX und CSV<select id="mdPeriod"><option value="all">Gesamte Sammlung</option><option value="map">Karte · '+esc(periodTitle())+'</option></select></label><p>Bei GeoJSON und KML speicherst du alle Wege mit genauen Standorten.</p><button class="ui-btn ui-btn--secondary" id="allGPX">Zeitraum als GPX</button><button class="ui-btn ui-btn--secondary" id="csvExport">Tagesstatistik als CSV</button><button class="ui-btn ui-btn--secondary" id="geoExport">Sammlung als GeoJSON</button><button class="ui-btn ui-btn--secondary" id="kmlExport">Sammlung als KML</button></div>')
  const selection=()=>$('#mdPeriod').value==='map'?period():days
  $('#allGPX').onclick=()=>exportDialog(selection().flatMap(d=>d.items))
  $('#csvExport').onclick=()=>statsCSV(selection())
  $('#geoExport').onclick=()=>geoExport('geojson')
  $('#kmlExport').onclick=()=>geoExport('kml')
 }
 $('#guide').onclick=()=>show('Hilfe · einfach erklärt','<div class="stack"><p><b>1. Importieren:</b> Datei auswählen, kurz prüfen, übernehmen. Fertig.</p><p><b>2. Entdecken:</b> Deine Wege auf der Karte, als Höhenprofil, auf dem 3D-Globus und in der Statistik ansehen.</p><p><b>3. Sichern:</b> Privatzonen festlegen und eine Sicherung erstellen.</p>'+
   '<h3>Kurz erklärt</h3><dl class="glossary">'+[
    ['Google-Zeitachse','Der Standortverlauf, den Google auf deinem Handy aufzeichnet. Du exportierst ihn in der Google-Maps-App oder über Google Takeout.'],
    ['GPX','Ein übliches Dateiformat für Wege. Fast jede Wander-, Rad- oder Sportuhr-App kann es lesen und schreiben.'],
    ['Im Webkonto','Importe liegen in deinem Webkonto auf dem LH2GPX-Server. Nur du siehst sie, auf jedem Gerät, nachdem du dich angemeldet hast.'],
    ['Webkonto','Dein Online-Speicher bei LH2GPX. Nur was du ausdrücklich hochlädst, liegt dort. Dafür ist es auf allen Geräten da.'],
    ['Sicherung','Eine verschlüsselte Datei mit deiner ganzen Sammlung. Bewahre sie gut auf, damit du alles wiederherstellen kannst.'],
    ['Privatzone','Ein Kreis um einen privaten Ort. Wege darin werden beim Teilen und Exportieren ausgeblendet.'],
    ['Tracker','Die LH2GPX-App auf deinem iPhone. Einmal gekoppelt, schickt sie deine Position live in dein Webkonto.']
   ].map(([t,d])=>'<dt>'+t+'</dt><dd>'+d+'</dd>').join('')+'</dl></div>')
}
function visualStats(ds){
 const root=$('#statistik');if(!root||!ds.length)return
 const max=Math.max(1,...ds.map(d=>d.m)),byDate=new Map(ds.map(d=>[d.day,d]))
 const parsed=Number(year),calYear=Number.isFinite(parsed)&&parsed>=1970?parsed:Math.max(...ds.map(d=>Number(d.day.slice(0,4))).filter(v=>Number.isFinite(v)&&v>=1970))
 const start=Date.UTC(calYear,0,1),n=Math.round((Date.UTC(calYear+1,0,1)-start)/86400000),pad=(new Date(start).getUTCDay()+6)%7
 const calendar='<span aria-hidden="true"></span>'.repeat(pad)+Array.from({length:n},(_,i)=>{const day=C.day(start+i*86400000),d=byDate.get(day);return '<button class="calendar-cell" data-vday="'+day+'" '+(!d?'disabled':'')+' style="--level:'+(d?0.18+.82*d.m/max:0)+'" title="'+day+' · '+dist(d?.m||0)+'" aria-label="'+day+' · '+dist(d?.m||0)+'"></button>'}).join('')
 const peak=ds.reduce((a,b)=>a.m>b.m?a:b)
 const speed=ds.flatMap(d=>d.items).map(r=>r.top||0).filter(v=>v>0)
 const totals=breakdown(ds).slice(0,6),sumMode=totals.reduce((a,b)=>a+b[1].m,0)
 const ring=totals.map(([k,v],i)=>{const colors=['#48d5a1','#51a7f9','#f4bd61','#b58cf8','#ef8585','#7c9ca3'];return {name:k.slice(2),value:v.m,color:colors[i]}})
 let at=0;const stops=ring.map(r=>{const a=at;at+=r.value/(sumMode||1)*100;return r.color+' '+a+'% '+at+'%'})
 const daysSub=Number.isFinite(parsed)&&parsed>=1970?'von '+n+' Tagen':'über alle Jahre'
 root.insertAdjacentHTML('beforeend','<section class="card viz-panel"><span class="tag">Movement intelligence</span><h2>'+(Number.isFinite(parsed)&&parsed>=1970?'Dein Bewegungsjahr':'Deine Bewegung insgesamt')+'</h2><div class="viz-kpis"><div><small>Spitzentag</small><strong>'+dist(peak.m)+'</strong><span>'+date(peak.day)+'</span></div><div><small>Max. Trackgeschwindigkeit</small><strong>'+num(speed.reduce((a,b)=>Math.max(a,b),0))+' km/h</strong><span>Gefilterte GPS-Messung</span></div><div><small>Erfasste Tage</small><strong>'+ds.length+'</strong><span>'+daysSub+'</span></div></div><h3>Aktivitätskalender '+(Number.isFinite(parsed)&&parsed>=1970?'':calYear)+'</h3><div class="calendar-viz" role="group" aria-label="Tagesdistanzen">'+calendar+'</div><p><small>Dunkel = mehr Strecke · Tage auswählen für Details</small></p><div class="viz-split"><div class="viz-ring" role="img" aria-label="Distanz nach Aktivität" style="--ring:conic-gradient('+(stops.length?stops.join(',')+', #334a44 '+at+'% 100%':'#334a44 0% 100%')+')"><div><small>Gesamt</small><b>'+dist(sumMode)+'</b></div></div><div>'+ring.map(r=>'<p><span class="legend-dot" style="background:'+r.color+'"></span> '+esc(r.name)+' <b>'+dist(r.value)+'</b></p>').join('')+'</div></div><div class="row wrap"><button class="ui-btn ui-btn--secondary" id="vizAtlas">3D-Globus</button><button class="ui-btn ui-btn--secondary" id="vizCSV">CSV</button><button class="ui-btn ui-btn--secondary" id="vizPrint">Drucken / PDF</button></div></section>')
 all('[data-vday]').forEach(b=>b.onclick=()=>{selectedDay=b.dataset.vday;filter={s:selectedDay,u:selectedDay};page=0;location.hash='tage'})
 $('#vizAtlas').onclick=atlasDialog;$('#vizCSV').onclick=()=>statsCSV(ds);$('#vizPrint').onclick=()=>window.print()
}

function mapFilterDialog(){
 show('Kartenfilter','<div class="stack"><label>Datentyp<select id="mfKind"><option value="all">Alle</option><option value="track">Tracks</option><option value="visit">Aufenthalte</option><option value="activity">Aktivitäten</option></select></label><label>Quelle<select id="mfSource"><option value="all">Alle</option><option>Google</option><option>GPX</option><option>GPS</option><option>Demo</option></select></label><label>Zeitraum<button type="button" id="mfRange" class="field-btn">'+esc(periodTitle())+'</button></label><label>Trackfarbe<input type="color" id="mfColor" value="'+esc(cfg.trackColor||'#4379a3')+'"></label><button class="ui-btn ui-btn--primary" id="mfApply">Anwenden</button></div>')
 $('#mfKind').value=mapFilter.kind;$('#mfSource').value=mapFilter.source;$('#mfRange').onclick=rangeDialog
 $('#mfApply').onclick=async()=>{mapFilter={kind:$('#mfKind').value,source:$('#mfSource').value,};cfg.trackColor=$('#mfColor').value;await save();close();drawMap()}
}
function speedChart(canvas,pts){
 const ctx=canvas.getContext('2d');canvas.width=900;canvas.height=170
 const values=[]
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dt=(b[2]-a[2])/1000
  if(a[2]==null||b[2]==null||dt<=0||Engine.gap(a,b)){values.push(null);continue}
  const v=C.meters(a,b)/dt*3.6;values.push(v<=1200?v:null)
 }
 const max=values.reduce((a,b)=>Math.max(a,b??0),0)
 if(!max){ctx.fillStyle='#809c91';ctx.font='24px sans-serif';ctx.fillText('Keine verwertbaren Geschwindigkeiten',16,85);return}
 const gradient=ctx.createLinearGradient(0,0,0,170);gradient.addColorStop(0,'#52d7ab88');gradient.addColorStop(1,'#52d7ab00')
 let run=[]
 function draw(){if(!run.length)return;ctx.beginPath();ctx.moveTo(run[0][0],150);for(const [x,y] of run)ctx.lineTo(x,y);ctx.lineTo(run.at(-1)[0],150);ctx.fillStyle=gradient;ctx.fill();ctx.beginPath();run.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x,y));ctx.strokeStyle='#37ae85';ctx.lineWidth=3;ctx.stroke();run=[]}
 const step=Math.max(1,Math.floor(values.length/850))
 values.forEach((v,i)=>{if(v==null){draw();return}if(i%step===0||i===values.length-1)run.push([8+i/Math.max(1,values.length-1)*884,150-v/max*125])});draw()
 ctx.fillStyle='#79988a';ctx.font='20px sans-serif';ctx.fillText(num(max,1)+' km/h Spitze',12,22)
}
