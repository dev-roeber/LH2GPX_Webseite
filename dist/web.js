'use strict'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],C=Core,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',plus:'M4 12h16M12 4v16',heat:'M12 22c-9 0-11-8-5-14l1 5Q15 8 12 2c13 10 9 20 0 20z',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12h0v5M1 12h5m12 0h5',play:'M6 3v18l15-9Z',pause:'M7 4v16m10-16v16',close:'M5 5l14 14M5 19 19 5',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',route:'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h9M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',record:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const modal=$('#modal'),body=$('#body'),close=()=>modal.close()
$('#close').onclick=close
function show(title,html){$('#heading').textContent=title;body.innerHTML=html;if(!$('#curtain').hidden)return;if(!modal.open)modal.showModal();modal.scrollTop=0}
let toastId
function say(msg){const t=$('#toast');t.hidden=false;t.textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>t.hidden=true,5200)}
function fail(e){if(modal.open){let p=document.createElement('p');p.className='error';p.textContent=e.message;body.prepend(p)}else say(e.message)}
window.addEventListener('unhandledrejection',e=>fail(e.reason))
let db,records=[],days=[],cfg={unit:'km',gap:10,mode:'Zu Fuß',zones:[],radius:0,areas:[],motion:true},log=[],selected=null,scope=null,selectedDay=null,year='',filter={},page=0,historyAll=false
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('lh2gpx-web-v1',1)
 r.onupgradeneeded=()=>['routes','prefs','photos','pending','bridge'].forEach(n=>r.result.createObjectStore(n))
 r.onsuccess=()=>{db=r.result;ok()};r.onerror=()=>no(r.error)})}
function tx(names,write,fn){return new Promise((ok,no)=>{const t=db.transaction(names,write?'readwrite':'readonly')
 t.onabort=()=>no(t.error||Error('Speichern abgebrochen.'));let out;try{out=fn(n=>t.objectStore(n))}catch(e){t.abort();no(e);return}t.oncomplete=()=>ok(out?.result)})}
const get=(k,s='prefs')=>tx(s,false,o=>o(s).get(k)),put=(k,v,s='prefs')=>tx(s,true,o=>o(s).put(v,k)),readAll=s=>tx(s,false,o=>o(s).getAll()),save=()=>put('settings',cfg)
const num=(n,d=1)=>n.toLocaleString('de-DE',{maximumFractionDigits:d}),dist=m=>num(m/(cfg.unit==='mi'?1609.344:1000),2)+' '+cfg.unit, date=s=>/^\d{4}-/.test(s)?new Date(s+'T12:00Z').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric'}):s,clock=t=>t?new Date(t).toISOString().slice(11,16)+' UTC':'Ohne Zeit',sum=(list,key)=>list.reduce((v,r)=>v+r[key],0)
const demo=[]
function makeDemo(){
 const path=[[.32,.16],[.27,.23],[.25,.31],[.29,.36],[.23,.4],[.27,.51],[.31,.57],[.28,.6],[.34,.66],[.44,.68],[.48,.75],[.56,.74],[.62,.81],[.71,.78],[.72,.72],[.78,.66],[.7,.58],[.72,.51],[.63,.47],[.65,.39],[.57,.35],[.54,.27],[.46,.26],[.41,.2],[.32,.16]]
 const pts=[]
 for(let i=0;i<=480;i++){
  const j=Math.min(23,Math.floor(i/20)),f=i/20-j
  let [x,y]=path[j].map((v,k)=>v*(1-f)+path[j+1][k]*f+.006*Math.sin(f*12+j+k*4)*Math.sin(f*Math.PI))
  pts.push([47.4+y*.076,11+x*.133,Date.UTC(2026,5,16,7)+i*26000,Math.round(1130+455*Math.sin(i/480*Math.PI)**2+40*Math.sin(i/19))])
 }
 const r=C.record('track',pts,'Grünsee-Runde','Demo',null,null,0,'Wandern');r.id='demo';demo.push(r)
 for(let [i,name] of [[0,'Talstation'],[160,'Grünsee'],[240,'Seekopf']])demo.push({...C.record('visit',[pts[i]],name,'Demo'),id:'demo'+i})
}
makeDemo()
const current=()=>records.length?records:demo
function recompute(){days=C.summary(current());if(!days.some(d=>d.day===selectedDay))selectedDay=days[0]?.day}
async function reload(){records=await readAll('routes');log=await get('history')||[];selected=null;scope=null;page=0;recompute();render()}
const map=L.map('map',{zoomControl:false,preferCanvas:true,attributionControl:true,maxZoom:19,minZoom:2,zoomSnap:.25})
map.attributionControl.setPrefix(false);L.control.zoom({position:'topright',zoomInTitle:'Vergrößern',zoomOutTitle:'Verkleinern'}).addTo(map)
const layers=L.layerGroup().addTo(map),base=L.layerGroup().addTo(map),live=L.layerGroup().addTo(map)
const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'})
let tileFail=false
osm.on('tileerror',()=>{if(!tileFail){tileFail=true;say('Kartenkacheln nicht erreichbar. Deine Spuren bleiben lokal sichtbar.')}})
let heat=false,bounds,active=[],timer=0,marker,percent=0,rate=1,playing=false,series=[],shown,visits=[],visibleCount=30
function latlon(p){return [p[0],p[1]]}
function chosen(){
 let items=scope?days.filter(d=>d.day===scope):days.slice(0,30)
 return items.flatMap(d=>d.items.slice().sort((a,b)=>a.start-b.start))
}
function mapBase(){
 base.clearLayers()
 if(!records.length&&!draft){
  L.imageOverlay('sample.webp',[[47.4,11],[47.476,11.133]],{attribution:'Illustration · Beispieldaten'}).addTo(base)
 }else if(cfg.online)osm.addTo(base)
 else{
  const area=cfg.areas.find(a=>a.id===cfg.area)
  if(area?.img)L.imageOverlay(area.img,area.bounds).addTo(base)
 }
}
function drawMap(fit=true){
 stop();map.invalidateSize();mapBase();layers.clearLayers();active=chosen()
 if(draft&&!records.length)active=[]
 if(!active.includes(selected))selected=active.find(r=>r.kind==='track'&&r.pts.length>1)||active[0]
 bounds=L.latLngBounds([]);visits=[];let budget=Math.max(24,Math.floor(65000/Math.max(1,active.length)))
 for(let r of active){
  const step=Math.max(1,Math.ceil(r.pts.length/(r===selected?6000:budget)))
  const pts=[];for(let i=0;i<r.pts.length;i+=step)pts.push(latlon(r.pts[i]))
  if(r.pts.length>1)pts.push(latlon(r.pts.at(-1)))
  for(const p of pts)bounds.extend(p)
  if(r.kind==='visit'||r.pts.length===1){visits.push(r);continue}
  const picked=r===selected,opts={weight:picked?5:3,color:picked?'#0c6341':'#4379a3',opacity:heat?.24:picked?1:.7,dashArray:r.kind==='activity'?'6 8':null}
  if(picked)L.polyline(pts,{...opts,weight:9,color:'#fff',interactive:false}).addTo(layers)
  L.polyline(pts,opts).on('click',()=>pick(r)).addTo(layers)
 }
 if(selected&&selected.kind==='track'&&selected.pts.length>1)setupReplay(selected);else $('#player').hidden=true
 if(fit)fitBounds()
 cluster();side()
}
const grouped=L.layerGroup().addTo(map)
function cluster(){
 grouped.clearLayers();if(!map.getCenter||!map._loaded)return
 const cells=new Map()
 for(const r of visits){
  const p=latlon(r.pts[0]),xy=map.latLngToContainerPoint(p),k=[Math.round(xy.x/45),Math.round(xy.y/45)].join()
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r)
 }
 for(const items of cells.values()){
  const x=items[0],p=latlon(x.pts[0])
  if(!map.getBounds().pad(.1).contains(p))continue
  if(items.length===1)L.circleMarker(p,{radius:7,fillColor:'#f49a39',color:'white',weight:3,fillOpacity:1}).bindTooltip(esc(x.name),{permanent:!records.length,direction:'top'}).on('click',()=>detail(x)).addTo(grouped)
  else L.marker(p,{icon:L.divIcon({className:'pin',html:String(items.length),iconSize:[34,34]})}).on('click',()=>{show('Aufenthalte',items.slice(0,150).map(item).join(''));wire(body)}).addTo(grouped)
 }
 if(heat){
  let seen=new Map()
  for(let r of active){let cells=new Map();for(let i=0;i<r.pts.length;i+=Math.max(1,Math.ceil(r.pts.length/400))){
   let p=latlon(r.pts[i]),xy=map.latLngToContainerPoint(p),k=Math.floor(xy.x/25)+','+Math.floor(xy.y/25)
   if(map.getBounds().contains(p))cells.set(k,p)
  }for(let [k,p] of cells)seen.set(k,{p,n:(seen.get(k)?.n||0)+1})}
  for(let {p,n} of seen.values())for(let [radius,fillColor] of [[32,'#f8cb23'],[19,'#ff912a'],[9,'#ee4014']])L.circleMarker(p,{radius,fillColor,stroke:false,fillOpacity:Math.min(.8,.19+Math.log(n)*.18),interactive:false}).addTo(grouped)
 }
}
map.on('moveend',cluster)
function fitBounds(){if(bounds?.isValid())map.fitBounds(bounds,{paddingTopLeft:[46,80],paddingBottomRight:[50,$('#player').hidden?60:164],maxZoom:16,animate:false});else map.setView([51,10],5)}
$('#fit').onclick=fitBounds
$('#heat').onclick=e=>{heat=!heat;e.currentTarget.setAttribute('aria-pressed',heat);drawMap(false)}
function pick(r){scope=r.day;selected=r;visibleCount=30;if(location.hash!=='#karte')location.hash='karte';else drawMap();window.scrollTo(0,0)}
function item(r){return '<button class="item '+(r===selected?'selected':'')+'" data-key="'+r.id+'">'+icon(r.kind==='visit'?'target':'route')+'<span class="grow"><b>'+esc(r.name)+'</b><small>'+esc(r.mode||r.source)+' · '+clock(r.start)+'</small></span><span class="end">'+(r.kind==='visit'?'Ort':dist(r.m))+'</span></button>'}
function wire(el){el.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>detail(current().find(r=>r.id===b.dataset.key)))}
function numbers(ds){return '<div class="numbers">'+[[dist(sum(ds,'m')),'Strecke'],[num(sum(ds,'up'),0)+' m','Aufstieg'],[ds.length,ds.length===1?'Tag':'Tage'],[sum(ds,'visits'),'Aufenthalte']].map(([n,k])=>'<div><strong>'+n+'</strong><small>'+k+'</small></div>').join('')+'</div>'}
function side(){
 const ds=scope?days.filter(d=>d.day===scope):days.slice(0,30)
 $('#side').innerHTML=(!records.length?'<div class="hero"><span class="tag">Beispieldaten</span><h2>Deine Wege.</h2><button class="primary" data-action="import">Daten importieren</button></div>':'<div class="tag">Lokale Sammlung</div><h2>'+(scope?date(scope):'Meine Wege')+'</h2><p>'+(scope?'Ausgewählter Tag':'Letzte '+ds.length+' erfasste Tage')+'</p>')+
 (scope?'<button id="unscope" class="full">Alle Tage auf der Karte</button>':'')+numbers(ds)+
 (records.length&&!cfg.online?'<button class="full" id="tiles">Hintergrundkarte wählen</button>':'')+
 '<div class="row spread"><h3>Wege & Orte</h3><button class="mini" id="exportMap">GPX-Export</button></div><div class="list">'+active.slice(0,visibleCount).map(item).join('')+'</div>'+(active.length>visibleCount?'<button id="loadMore">Mehr anzeigen</button>':'')+
 '<div class="row wrap gap"><a href="#tage">Tage öffnen</a><a href="entdecken.html">Entdecken</a></div>'
 wire($('#side'));$('#exportMap').onclick=()=>exportDialog(active)
 if($('#unscope'))$('#unscope').onclick=()=>{scope=null;selected=null;drawMap()}
 if($('#tiles'))$('#tiles').onclick=styles
 if($('#loadMore'))$('#loadMore').onclick=()=>{visibleCount+=50;side()}
}
function stop(){playing=false;cancelAnimationFrame(timer);$('#play').innerHTML=icon('play');$('#play').setAttribute('aria-label','Abspielen')}
function setupReplay(r){
 $('#player').hidden=false;$('#track').textContent=r.name;$('#open3').disabled=r.pts.length<2
 marker=L.circleMarker(latlon(r.pts[0]),{radius:8,color:'white',weight:3,fillOpacity:1,fillColor:'#1673f4'}).addTo(layers)
 series=[0];for(let i=1;i<r.pts.length;i++)series.push(series[i-1]+C.meters(r.pts[i-1],r.pts[i]))
 const cv=$('#elevation'),g=cv.getContext('2d');cv.width=700;cv.height=110
 let low=Infinity,high=-Infinity
 for(const p of r.pts)if(p[3]!=null){low=Math.min(low,p[3]);high=Math.max(high,p[3])}
 g.beginPath();for(let i=0;i<r.pts.length;i+=Math.ceil(r.pts.length/700)){
  let y=r.pts[i][3]==null?57:96-80*(r.pts[i][3]-low)/(high-low||1)
  g.lineTo(i*700/(r.pts.length-1),y)
 }
 g.strokeStyle='#468b59';g.lineWidth=4;g.stroke();g.lineTo(700,110);g.lineTo(0,110);g.fillStyle='#cee7d2';g.fill();seek(0)
}
function seek(f){
 percent=f;const i=Math.round(f*(selected.pts.length-1)),p=selected.pts[i],a=selected.pts[i-1]
 marker.setLatLng(latlon(p));$('#seek').value=Math.round(f*1000)
 $('#elapsed').textContent=dist(series[i])+' / '+dist(selected.m)
 $('#alt').textContent=(a&&p[2]&&a[2]&&(p[2]-a[2]>300000||p[2]<=a[2])?'Zeitlücke · ':'')+(p[3]!=null?num(p[3],0)+' m · ':'')+clock(p[2])
}
$('#seek').oninput=e=>{stop();seek(e.target.value/1000)}
$('#speed').onclick=e=>{rate=rate===4?.5:rate*2;e.currentTarget.textContent=num(rate)+'×'}
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 let prev=performance.now();function frame(now){if(!playing)return;seek(Math.min(1,percent+Math.min(now-prev,120)*rate/25000));prev=now;if(percent<1)timer=requestAnimationFrame(frame);else stop()}timer=requestAnimationFrame(frame)}
$('#open3').onclick=async()=>{const out=C.exportXML([selected]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='entdecken.html?track=local#tour'}
function detail(r){
 const p=r.pts[0]
 show('Details','<div class="tag">'+date(r.day)+' · '+esc(r.source)+'</div><h2>'+esc(r.name)+'</h2><p>'+clock(r.start)+' – '+clock(r.end)+'</p><p>'+dist(r.m)+' · '+num(r.pts.length)+' Punkte · '+num(r.up,0)+' m Aufstieg</p><p>'+p[0].toFixed(5)+', '+p[1].toFixed(5)+'</p>'+(r.kind==='activity'?'<p>Gestrichelte Verbindung aus Aktivitätsdaten. Kein GPS-Track.</p>':'')+'<div class="row wrap"><button id="focus" class="primary">Auf Karte</button><button id="single">GPX prüfen</button>'+(records.length?'<button id="zone">Privatzone hier</button><button id="remove" class="danger">Entfernen</button>':'')+'</div>')
 $('#focus').onclick=()=>{close();pick(r)}
 $('#single').onclick=()=>exportDialog([r])
 if($('#zone'))$('#zone').onclick=()=>zoneForm(p)
 if($('#remove'))$('#remove').onclick=async()=>{if(confirm('Diesen Eintrag lokal löschen?')){await tx('routes',true,o=>o('routes').delete(r.id));close();await reload()}}
}
function download(blob,name){let link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
function exportDialog(items){
 const dates=items.map(r=>r.day).filter(d=>d!=='Undatiert').sort()
 show('GPX prüfen','<div class="grid"><label>Von<input type="date" id="from" value="'+(dates[0]||'')+'"></label><label>Bis<input type="date" id="to" value="'+(dates.at(-1)||'')+'"></label></div><label class="row"><input id="undated" type="checkbox" checked>Undatierte einbeziehen</label><p>Endpunktschutz · '+cfg.radius+' m · '+cfg.zones.length+' Privatzonen</p><div id="preview"></div><div class="row wrap"><button class="primary" id="saveFile">Datei sichern</button><button id="share">Teilen</button><button id="protection">Schutz ändern</button></div>')
 let file
 function preview(){
  const a=$('#from').value,b=$('#to').value
  let out=C.exportXML(items.filter(r=>r.day==='Undatiert'?$('#undated').checked:(!a||r.day>=a)&&(!b||r.day<=b)),cfg.zones,cfg.radius)
  $('#preview').innerHTML='<div class="card"><strong>'+num(out.count)+' Punkte</strong> · '+num(out.dropped)+' ausgelassen<p>'+(out.protect?'Orte, Namen, Zeiten und Höhen entfernt. Übrige Koordinaten bleiben sichtbar.':'Ohne Schutz. Genaue Koordinaten, Namen, Zeiten und Höhen können enthalten sein.')+'</p><small>Reine Aktivitätsverbindungen und einzelne Trackpunkte werden ausgelassen.</small></div><br>'
  file=new File([out.xml],'LH2GPX.gpx',{type:'application/gpx+xml'})
  $('#saveFile').disabled=!out.count;$('#share').hidden=!out.count||!navigator.canShare?.({files:[file]})
 }
 body.querySelectorAll('input').forEach(i=>i.onchange=preview);preview()
 $('#saveFile').onclick=()=>download(file,file.name)
 $('#share').onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')fail(e)})
 $('#protection').onclick=()=>{close();location.hash='mehr'}
}
function parseJSON(file,onProgress){
 return new Promise((ok,no)=>{
 const worker=new Worker('import-worker.js'),items=[]
 cancelParse=()=>{worker.terminate();no(Error('Import abgebrochen.'))}
 worker.onerror=()=>{worker.terminate();no(Error('Importprozess nicht verfügbar.'))}
 worker.onmessage=({data})=>{
 if(data.list)items.push(...data.list)
 if(data.progress)onProgress(data.progress)
 if(data.error){worker.terminate();no(Error(data.error))}
 if(data.complete){worker.terminate();ok({items,ignored:data.ignored})}
 };worker.postMessage(file)
 })
}
let cancelParse=null,working=false
async function importDialog(){
 const pending=await get('pendingInfo')
 show('Daten importieren','<div class="drop" id="drop"><h3>Google-Zeitachse oder GPX</h3><p>JSON, ZIP mit einer JSON-Datei oder GPX. Mehrere Dateien sind möglich.</p><input id="files" type="file" multiple hidden accept=".gpx,.json,.zip"><button id="choose" class="primary">Dateien wählen</button></div><p>Deine Auswahl wird vor dem Speichern lokal geprüft. Die Beispieldaten verschwinden beim ersten Import.</p><div id="progress"></div><a href="entdecken.html#anleitung">Anleitung zum Google-Export</a>')
 $('#choose').onclick=()=>$('#files').click();$('#files').onchange=e=>prepare([...e.target.files])
 const drop=$('#drop')
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag')
 drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');prepare([...e.dataTransfer.files])}
 if(pending)staged(pending)
}
function busy(on){working=on;$('#close').disabled=on;modal.oncancel=e=>{if(working)e.preventDefault()}}
async function prepare(files){
 if(!files.length||working)return
 busy(true);$('#choose').disabled=true
 const out=$('#progress');out.innerHTML='<div id="msg"></div><progress id="fileBar"></progress><progress id="allBar"></progress><button id="abort">Abbrechen</button>'
 let cancelled=false
 $('#abort').onclick=()=>{cancelled=true;cancelParse?.()}
 try{
  let unique=new Map(),ignored=0,duplicates=0,known=new Set(records.map(r=>r.id))
  for(let i=0;i<files.length;i++){
   const f=files[i];$('#msg').textContent=(i+1)+' / '+files.length+' · '+f.name
   if(f.size>536870912)throw Error('Datei größer als 512 MB.')
   $('#fileBar').value=0
   let items
   if(/\.gpx$/i.test(f.name)){
    if(f.size>33554432)throw Error('GPX-Dateien bis 32 MB unterstützt.')
    items=C.gpx(await f.text())
   }else if(/\.(json|zip)$/i.test(f.name)){
    let result=await parseJSON(f,v=>$('#fileBar').value=v*.7);items=result.items;ignored+=result.ignored
   }else throw Error('Bitte GPX, JSON oder ZIP wählen.')
   cancelParse=null
   if(!items.length)throw Error('Keine verwendbaren Daten in '+f.name)
   for(let j=0;j<items.length;j+=100){
    if(cancelled)throw Error('Abgebrochen.')
    await Promise.all(items.slice(j,j+100).map(async r=>{r.id=await C.hash(r);if(unique.has(r.id)||known.has(r.id))duplicates++;if(!unique.has(r.id))unique.set(r.id,r)}))
    $('#fileBar').value=.7+.3*Math.min(1,(j+100)/items.length)
   }
   $('#allBar').value=(i+1)/files.length
  }
  if(cancelled)throw Error('Abgebrochen.')
  const list=[...unique.values()],info={when:Date.now(),files:files.length,count:list.length,fresh:list.filter(r=>!known.has(r.id)).length,duplicates,ignored,dates:new Set(list.map(r=>r.day)).size}
  await tx(['pending','prefs'],true,o=>{o('pending').clear();for(let r of list)o('pending').put(r,r.id);o('prefs').put(info,'pendingInfo')})
  staged(info)
 }catch(e){out.textContent=e.message}finally{busy(false);$('#choose').disabled=false;cancelParse=null}
}
function staged(info){
 $('#progress').innerHTML='<section class="card stack"><h3>Importvorschau</h3><strong>'+num(info.fresh)+' neu · '+num(info.dates)+' Tage</strong><small>'+num(info.count)+' eindeutige Einträge · '+num(info.duplicates)+' Überschneidungen · '+num(info.ignored)+' ohne verwendbare Position</small><button class="primary" id="merge">Zusammenführen</button><button id="replace">Sammlung ersetzen</button><button id="discard">Vorschau verwerfen</button></section>'
 async function commit(mode){
  if(working)return
  if(mode==='replace'&&!confirm('Alle bisherigen Wege und Tagesfotos durch die Vorschau ersetzen?'))return
  busy(true)
  try{
   const pending=await readAll('pending')
   if(!pending.length||(await get('pendingInfo'))?.when!==info.when)throw Error('Die Vorschau hat sich geändert. Bitte neu öffnen.')
   await tx(['pending','routes','prefs','photos'],true,o=>{
    if(mode==='replace'){o('routes').clear();o('photos').clear()}
    if(mode!=='discard'){
     const existing=new Set(records.map(r=>r.id))
     for(let r of pending)if(mode==='replace'||!existing.has(r.id))o('routes').put(r,r.id)
     o('prefs').put([{...info,mode},...log].slice(0,40),'history')
    }
    o('pending').clear();o('prefs').delete('pendingInfo')
   })
   close();await reload();if(mode!=='discard')location.hash='karte';say(mode==='discard'?'Vorschau verworfen.':'Import abgeschlossen.')
  }finally{busy(false)}
 }
 for(let k of ['merge','replace','discard'])$('#'+k).onclick=()=>commit(k)
}
function dayView(){
 $('#tage').innerHTML='<div class="row spread"><h1>Deine Tage</h1><button id="rangeExport" class="primary">GPX-Export</button></div><div class="filters"><label>Ort, Aktivität oder Titel<input type="search" id="query" placeholder="Suchen" value="'+esc(filter.q)+'"></label><label>Von<input id="since" type="date" value="'+esc(filter.s)+'"></label><label>Bis<input type="date" id="until" value="'+esc(filter.u)+'"></label><button id="reset">Zurücksetzen</button></div><div class="grid"><section><div id="results"></div></section><section id="dayDetail" class="card"></section></div>'
 function search(){
  filter={q:$('#query').value,s:$('#since').value,u:$('#until').value}
  const list=days.filter(d=>(!filter.s||d.day>='0'&&d.day!=='Undatiert'&&d.day>=filter.s)&&(!filter.u||d.day<=filter.u)&&(!filter.q||d.items.some(r=>[d.day,r.name,r.mode,r.source].join(' ').toLowerCase().includes(filter.q.toLowerCase()))))
  page=Math.max(0,Math.min(page,Math.ceil(list.length/20)-1))
  const subset=list.slice(page*20,page*20+20)
  if(!subset.some(d=>d.day===selectedDay))selectedDay=subset[0]?.day
  $('#results').innerHTML='<small>'+list.length+' Tage · '+dist(sum(list,'m'))+'</small><div class="list">'+subset.map(d=>'<button class="item '+(selectedDay===d.day?'selected':'')+'" data-day="'+d.day+'">'+icon('calendar')+'<span><b>'+date(d.day)+'</b><small>'+d.items.length+' Einträge</small></span><b class="end">'+dist(d.m)+'</b></button>').join('')+'</div><div class="row"><button id="back" '+(!page?'disabled':'')+'>Zurück</button><button id="next" '+(page*20+20>=list.length?'disabled':'')+'>Weiter</button></div>'
  $('#next').onclick=()=>{page++;search();scrollTo(0,0)};$('#back').onclick=()=>{page--;search();scrollTo(0,0)}
  all('[data-day]').forEach(b=>b.onclick=()=>{selectedDay=b.dataset.day;search();if(innerWidth<841)$('#dayDetail').scrollIntoView({block:'start'})})
  $('#rangeExport').disabled=!list.length;$('#rangeExport').onclick=()=>exportDialog(list.flatMap(d=>d.items))
  displayDay(subset.find(d=>d.day===selectedDay))
 }
 for(let id of ['query','since','until'])$('#'+id).oninput=()=>{page=0;search()}
 $('#reset').onclick=()=>{filter={};page=0;dayView()};search()
}
let photoURL
async function displayDay(d){
 const el=$('#dayDetail')
 if(!d){el.textContent='Kein passender Tag.';return}
 el.innerHTML='<span class="tag">'+(records.length?'Tagesübersicht · UTC':'Beispieldaten')+'</span><h2>'+date(d.day)+'</h2>'+numbers([d])+'<div class="row wrap"><button class="primary" id="dayMap">Auf Karte</button><button id="dayFile">GPX</button><button id="weather">Wetter</button></div><div class="list">'+d.items.slice().sort((a,b)=>a.start-b.start).map(item).join('')+'</div><div id="photo"></div>'
 wire(el);$('#dayMap').onclick=()=>pick(d.items.find(r=>r.kind==='track')||d.items[0]);$('#dayFile').onclick=()=>exportDialog(d.items);$('#weather').onclick=()=>weather(d)
 if(!records.length)return
 const photo=await get(d.day,'photos')
 if(!el.isConnected||d.day!==selectedDay)return
 if(photoURL)URL.revokeObjectURL(photoURL)
 $('#photo').innerHTML='<hr><h3>Tagesfoto</h3><p>Das ausgewählte Bild wird lokal im Browser gespeichert.</p>'+(photo?'<img alt="Tagesfoto" class="thumb" src="'+(photoURL=URL.createObjectURL(photo))+'"><button id="deletePhoto">Foto entfernen</button>':'<input id="addPhoto" aria-label="Foto hinzufügen" type="file" accept="image/jpeg,image/png,image/webp">')
 if(photo)$('#deletePhoto').onclick=async()=>{await tx('photos',true,o=>o('photos').delete(d.day));displayDay(d)}
 else $('#addPhoto').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>12e6||!/^image\/(png|jpeg|webp)$/.test(f.type))return say('JPEG, PNG oder WebP bis 12 MB.');await put(d.day,f,'photos');displayDay(d)}
}
function weather(d){
 if(!records.length)return say('Wetter ist für eigene Daten verfügbar.')
 const p=d.items[0].pts[0]
 show('Wetter am Startort','<p>Für die Anfrage werden die auf zwei Nachkommastellen gerundete Position und das Datum an Open-Meteo gesendet.</p><button id="request" class="primary">Wetter abrufen</button><p id="weatherResult"></p><a href="https://open-meteo.com/" target="_blank" rel="noopener">Wetterdaten von Open-Meteo</a>')
 $('#request').onclick=async()=>{
  const el=$('#weatherResult');el.textContent='Wetter wird geladen …'
  const dt=d.day==='Undatiert'?C.day(Date.now()):d.day
  try{const res=await fetch('https://'+(Date.now()-Date.parse(dt)>6*86400000?'archive-api.open-meteo.com/v1/archive':'api.open-meteo.com/v1/forecast')+'?latitude='+p[0].toFixed(2)+'&longitude='+p[1].toFixed(2)+'&start_date='+dt+'&end_date='+dt+'&daily=temperature_2m_max,temperature_2m_min,precipitation_sum&timezone=auto',{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
   const {daily:q}=await res.json();if(!res.ok||q?.temperature_2m_max?.[0]==null)throw Error()
   el.textContent=date(dt)+' · '+q.temperature_2m_min[0]+' bis '+q.temperature_2m_max[0]+' °C · '+q.precipitation_sum[0]+' mm Niederschlag'
  }catch{el.textContent='Wetter für dieses Datum oder über diese Verbindung nicht verfügbar.'}
 }
}
function stats(){
 const el=$('#statistik'),years=[...new Set(days.map(d=>d.day.slice(0,4)).filter(x=>/^\d{4}$/.test(x)))]
 if(!years.includes(year))year=''
 const ds=days.filter(d=>d.day.startsWith(year)),months=new Map()
 for(const d of ds){let key=d.day.slice(0,7);if(d.day!=='Undatiert')months.set(key,(months.get(key)||0)+d.m)}
 const rows=[...months].slice(0,historyAll?undefined:24).reverse(),max=Math.max(1,...rows.map(a=>a[1])),best=ds.slice().sort((a,b)=>b.m-a.m)[0],prev=days.filter(d=>d.day.startsWith(String(+year-1)))
 const modes=new Map();for(let d of ds)for(let r of d.items)if(r.kind!=='visit'){let k=r.mode||r.source;modes.set(k,(modes.get(k)||0)+1)}
 el.innerHTML='<div class="row spread"><h1>Statistik</h1><select id="year" aria-label="Jahr"><option value="">Alle Jahre</option>'+years.map(y=>'<option '+(year===y?'selected':'')+'>'+y+'</option>').join('')+'</select></div>'+numbers(ds)+
 '<div class="card"><div class="row spread"><h2>Monatsstrecken</h2><button id="allMonths">'+(historyAll?'Letzte 24 Monate':'Alle Monate')+'</button></div><p>Wähle einen Monat für die Tagesansicht.</p><div class="bars">'+rows.map(([k,m])=>'<button data-month="'+k+'" title="'+dist(m)+'"><span>'+num(m/(cfg.unit==='mi'?1609.344:1000),1)+'</span><i style="height:'+Math.max(3,170*m/max)+'px"></i>'+k.slice(5)+'/'+k.slice(2,4)+'</button>').join('')+'</div><small>'+cfg.unit+' · '+sum(ds,'rejected')+' auffällige Einträge über 1.200 km/h ausgenommen. Google-Aktivitäten haben bei Distanzangaben Vorrang vor parallelen Google-Pfaden.</small></div><div class="grid"><div class="recap"><span class="tag">'+(records.length?'Rückblick':'Beispieldaten')+' '+year+'</span><h2>Dein längster Tag</h2><p>'+date(best.day)+' · '+dist(best.m)+'</p><button id="best">Tag ansehen</button><p>'+(prev.length?'Vorjahr gesamt · '+dist(sum(prev,'m')):'')+'</p></div><div class="card"><h2>Aktivitäten</h2>'+[...modes].map(([m,n])=>'<div class="line"><div class="spread"><b>'+esc(m)+'</b><span>'+n+'</span></div><div class="bar"><div style="width:'+100*n/ds.reduce((a,d)=>a+d.items.length,0)+'%"></div></div></div>').join('')+'</div></div>'
 $('#year').onchange=e=>{year=e.target.value;stats()};$('#allMonths').onclick=()=>{historyAll=!historyAll;stats()};$('.bars').scrollLeft=$('.bars').scrollWidth
 $('#best').onclick=()=>{filter={s:best.day,u:best.day};page=0;location.hash='tage'}
 all('[data-month]').forEach(b=>b.onclick=()=>{let m=b.dataset.month;filter={s:m+'-01',u:new Date(Date.UTC(+m.slice(0,4),+m.slice(5),0)).toISOString().slice(0,10)};page=0;location.hash='tage'})
}
function styles(){
 show('Kartenstil','<p>Die lokale Ansicht zeigt eigene Spuren ohne Kartenanbieter. Die Beispielkarte ist eine Illustration. Für eine Straßenkarte sendet der Browser die sichtbaren Kartenausschnitte und deine IP an OpenStreetMap.</p><div class="stack"><button id="offline">Nur lokale Spuren</button><button id="osm">OpenStreetMap aktivieren</button><button id="area">Offline-Gebiet speichern</button>'+cfg.areas.map((a,i)=>'<div class="row"><button class="grow" data-area="'+i+'">'+esc(a.name)+'</button><button data-rm="'+i+'">Entfernen</button></div>').join('')+'</div><p>Offline-Gebiete speichern Ausschnitt und Zoom für lokale Spuren. Optional kannst du ein passendes eigenes Kartenbild hinterlegen. Keine Kartenkacheln werden vorab geladen.</p>')
 async function choose(online,a){cfg.online=online;cfg.area=a?.id;await save();close();mapBase();if(a)map.fitBounds(a.bounds)}
 $('#offline').onclick=()=>choose(false);$('#osm').onclick=()=>{choose(true);if(!records.length&&!draft)say('Die Straßenkarte erscheint bei eigenen Daten.')}
 $('#area').onclick=()=>{let b=map.getBounds();show('Offline-Gebiet','<div class="stack"><label>Name<input id="areaName" value="Gebiet '+(cfg.areas.length+1)+'"></label><label>Optionales Kartenbild für den sichtbaren Bereich<input id="areaImg" type="file" accept="image/png,image/jpeg,image/webp"></label><button id="addArea" class="primary">Ausschnitt sichern</button></div>')
 $('#addArea').onclick=async()=>{let file=$('#areaImg').files[0],img=''
 if(file){if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>4000000)throw Error('PNG, JPEG oder WebP bis 4 MB wählen.');img=await new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(file)})}
 let a={id:Date.now(),name:$('#areaName').value,bounds:[[b.getSouth(),b.getWest()],[b.getNorth(),b.getEast()]],img};cfg.areas.push(a);await choose(false,a)}}
 all('[data-area]').forEach(b=>b.onclick=()=>choose(false,cfg.areas[b.dataset.area]))
 all('[data-rm]').forEach(b=>b.onclick=async()=>{cfg.areas.splice(+b.dataset.rm,1);await save();mapBase();styles()})
}
$('#style').onclick=styles
function zoneForm(p){
 show('Privatzone hinzufügen','<form id="zoneForm" class="stack"><label>Bezeichnung<input id="zoneName" required maxlength="70" value="Privatzone"></label><div class="grid"><label>Breitengrad<input type="number" step="any" min="-90" max="90" id="lat" value="'+p[0]+'" required></label><label>Längengrad<input type="number" step="any" min="-180" max="180" id="lon" value="'+p[1]+'" required></label></div><label>Radius in Metern<input id="rad" type="number" min="1" max="100000" required value="200"></label><button class="primary">Speichern</button></form>')
 $('#zoneForm').onsubmit=async e=>{e.preventDefault();cfg.zones.push({name:$('#zoneName').value,lat:+$('#lat').value,lon:+$('#lon').value,radius:+$('#rad').value});await save();close();if(location.hash==='#mehr')more();say('Privatzone für den Export gespeichert.')}
}
function selectField(k,label,values){return '<label>'+label+'<select data-config="'+k+'">'+values.map(v=>'<option value="'+esc(v)+'" '+(cfg[k]===v?'selected':'')+'>'+esc(v)+(k==='radius'||k==='gap'?' m':'')+'</option>').join('')+'</select></label>'}
function check(k,label){return '<label class="row"><input type="checkbox" data-config="'+k+'" '+(cfg[k]?'checked':'')+'>'+label+'</label>'}
function more(){
 $('#mehr').innerHTML='<h1>Mehr</h1><div class="grid"><section class="card"><h2>Meine Daten</h2><p>'+records.length+' lokale Einträge. Datum und Uhrzeit in UTC. Bei mehrtägigen Tracks zählt der Starttag.</p><div class="stack"><button class="primary" data-action="import">Import & Vorschau</button><button id="allGPX">Zeitraum als GPX</button><button id="persist">Dauerhaften Speicher anfragen</button><button class="danger" id="clear">Sammlung löschen</button></div><p id="quota"></p><h3>Importverlauf</h3>'+log.slice(0,8).map(x=>'<div class="line">'+new Date(x.when).toLocaleString('de-DE')+'<br><small>'+x.files+' Dateien · '+x.count+' Einträge · '+(x.mode==='merge'?'Zusammengeführt':'Ersetzt')+'</small></div>').join('')+'</section><section class="card"><h2>Darstellung & GPS</h2><div class="stack gap">'+selectField('unit','Einheiten',['km','mi'])+selectField('mode','Unterwegs mit',['Zu Fuß','Wandern','Fahrrad','Auto','Bahn','Sonstiges'])+selectField('gap','Punktabstand',[5,10,25])+check('autoPause','Auto-Pause bei Stillstand')+check('motion','Kartenanimationen')+check('haptic','Vibration, wenn verfügbar')+'</div><p>Die Aufnahme benötigt Standortfreigabe. Halte den Tab im Vordergrund. Bei gesperrtem Bildschirm kann der Browser die Aufnahme unterbrechen.</p><a class="pill" href="#karte">Karte öffnen</a></section><section class="card"><h2>Privatsphäre</h2><p>Die Daten bleiben in diesem Browserprofil. Privatzonen wirken beim Export.</p>'+selectField('radius','Endpunktschutz',[0,100,200,500,1000])+cfg.zones.map((z,i)=>'<div class="line spread">'+esc(z.name)+' · '+z.radius+' m<button class="mini" data-zone="'+i+'">Entfernen</button></div>').join('')+'<div class="stack gap"><button id="newZone">Privatzone hinzufügen</button><button id="pin">'+(cfg.pin?'PIN ändern oder entfernen':'Sichtschutz-PIN setzen')+'</button>'+check('autoLock','Beim Tabwechsel ausblenden')+'</div><small>Der Sichtschutz ist keine Verschlüsselung. Beim Löschen der Browserdaten gehen auch deine gespeicherten Wege verloren.</small></section></div><section class="card"><h2>LH2GPX Web</h2><p>Lokale Browseranwendung. Kein Konto, keine Synchronisierung. Die Straßenkarte und Wetterabfragen sind optional. Für Wetter werden gerundete Ortsdaten an Open-Meteo gesendet, für Karten die angeforderten Kacheln an OpenStreetMap. Der Hoster verarbeitet die technischen Aufrufe der Seite.</p><div class="row wrap"><a href="entdecken.html">App entdecken</a><a href="entdecken.html#tour">3D-Touren</a><a href="LEAFLET-LICENSE.txt">Leaflet-Lizenz</a><a href="OFL.txt">DM Sans</a></div></section>'
 all('[data-config]').forEach(el=>el.onchange=async()=>{let k=el.dataset.config;cfg[k]=el.type==='checkbox'?el.checked:typeof cfg[k]==='number'?+el.value:el.value;document.documentElement.classList.toggle('still',!cfg.motion);await save()})
 $('#allGPX').onclick=()=>exportDialog(current())
 $('#newZone').onclick=()=>zoneForm(records.length?(selected||records[0]).pts[0]:[0,0])
 all('[data-zone]').forEach(b=>b.onclick=async()=>{cfg.zones.splice(+b.dataset.zone,1);await save();more()})
 $('#persist').onclick=async()=>say(await navigator.storage?.persist?.()?'Dauerhafter Speicher bestätigt.':'Der Browser hat keine dauerhafte Speicherung zugesagt.')
 navigator.storage?.estimate?.().then(x=>{if($('#quota'))$('#quota').textContent=num(x.usage/1048576)+' MB im Browser belegt.'})
 $('#clear').onclick=async()=>{if(draft)return say('Aufnahme zuerst beenden.');if(!confirm('Alle lokalen Wege, Tagesfotos, Importvorschauen und den Importverlauf löschen? Einstellungen bleiben erhalten.'))return
 await tx(['routes','photos','pending','bridge','prefs'],true,o=>{for(let k of ['routes','photos','pending','bridge'])o(k).clear();for(let k of ['history','pendingInfo'])o('prefs').delete(k)})
 await reload()}
 $('#pin').onclick=()=>{show('Sichtschutz','<form id="pinForm" class="stack">'+(cfg.pin?'<label>Alte PIN<input type="password" id="old" required></label>':'')+'<label>Neue PIN · mindestens vier Ziffern<input inputmode="numeric" pattern="[0-9]{4,}" type="password" id="new"></label><p>Leer lassen zum Entfernen. Es gibt keine PIN-Wiederherstellung.</p><button class="primary">Speichern</button></form>')
 $('#pinForm').onsubmit=async e=>{e.preventDefault();if(cfg.pin&&await pinHash($('#old').value)!==cfg.pin)throw Error('Alte PIN stimmt nicht.');cfg.salt=crypto.randomUUID();cfg.pin=$('#new').value?await pinHash($('#new').value):null;await save();close();more()}}
}
async function pinHash(s){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(s),'PBKDF2',false,['deriveBits'])
 return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(cfg.salt),iterations:200000},key,256))).join('.')
}
function lock(){
 if(modal.open)close();stop()
 $('#curtain').hidden=false;$('#code').hidden=!cfg.pin
 for(let el of all('main,header,#session'))el.inert=true
 $('#code').value='';$('#code').focus()
}
$('#shield').onclick=lock
$('#unlock').onsubmit=async e=>{e.preventDefault();if(cfg.pin&&await pinHash($('#code').value)!==cfg.pin){$('#code').value='';$('#code').placeholder='PIN falsch';return}
 $('#curtain').hidden=true;for(let el of all('main,header,#session'))el.inert=false}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&cfg.autoLock)lock()})
let draft,watch=null,loc=null,auto=false
const gpsOpts={enableHighAccuracy:true,maximumAge:2000,timeout:20000}
function gpsError(e){say(e.code===1?'Standortfreigabe fehlt. Prüfe die Browser-Einstellungen.':'Kein GPS-Signal verfügbar.')}
function locate(p){if(loc)map.removeLayer(loc);loc=L.circleMarker(p,{radius:8,color:'white',fillColor:'#246ee3',fillOpacity:1,weight:3}).addTo(map);map.setView(p,16,{animate:cfg.motion})}
$('#locate').onclick=()=>{if(!navigator.geolocation)return say('Kein Standortzugriff.');navigator.geolocation.getCurrentPosition(p=>locate([p.coords.latitude,p.coords.longitude]),gpsError,gpsOpts)}
function session(){
 const b=$('#session');b.hidden=!draft;document.documentElement.style.setProperty('--session',draft?'60px':'0px');map.invalidateSize();live.clearLayers()
 if(!draft){b.innerHTML='';return}
 let n=0
 for(let seg of draft.segs){n+=seg.length;if(seg.length)L.polyline(seg.map(latlon),{color:'#db492c',weight:5}).addTo(live)}
 b.innerHTML='<b>'+(watch==null?'Pausiert':auto?'Auto-Pause':'GPS')+' · '+n+' Punkte</b><button id="pause">'+(watch==null?'Fortsetzen':'Pause')+'</button><button id="finish">Sichern</button><button id="dropGPS" aria-label="Aufnahme verwerfen">×</button>'
 $('#pause').onclick=()=>watch==null?startWatch():pauseGPS()
 $('#finish').onclick=finish
 $('#dropGPS').onclick=async()=>{if(confirm('Aufnahme verwerfen?')){pauseGPS();draft=null;await put('draft',null);session();render()}}
}
function pauseGPS(){if(watch!=null)navigator.geolocation.clearWatch(watch);watch=null;auto=false;session()}
async function startWatch(){
 if(!navigator.geolocation)return say('Standortzugriff nicht verfügbar.')
 draft??={segs:[],mode:cfg.mode}
 if(draft.segs.at(-1)?.length!==0)draft.segs.push([])
 await put('draft',draft);drawMap(false)
 watch=navigator.geolocation.watchPosition(pos=>{
  if(!draft||watch===null)return
  const p=[pos.coords.latitude,pos.coords.longitude,Math.round(pos.timestamp),pos.coords.altitude]
  if(pos.coords.accuracy>100)return say('GPS-Genauigkeit schlechter als 100 m. Warte auf besseres Signal.')
  let seg=draft.segs.at(-1),prev=seg.at(-1)
  if(prev&&C.meters(prev,p)<cfg.gap){if(cfg.autoPause&&p[2]-prev[2]>60000&&!auto){auto=true;session()}return}
  if(auto||prev&&p[2]-prev[2]>300000){seg=[];draft.segs.push(seg)}
  auto=false;seg.push(p);put('draft',draft).catch(e=>{pauseGPS();fail(e)});session();locate(latlon(p))
 },e=>{gpsError(e);if(e.code===1)pauseGPS()},gpsOpts);session()
}
$('#record').onclick=()=>{if(draft)return say('Die Aufnahme steuerst du in der oberen Leiste.')
 show('GPS-Aufnahme','<p>Der Browser fragt nach deinem Standort. Punkte werden auf diesem Gerät gespeichert. Bleibe im Vordergrund und lasse das Display eingeschaltet. Hintergrundaufnahmen sind nicht garantiert.</p><button id="startGPS" class="primary">Aufnahme starten</button>')
 $('#startGPS').onclick=()=>{close();startWatch()}}
async function finish(){
 pauseGPS()
 const routes=draft.segs.filter(s=>s.length).map(s=>C.record(s.length>1?'track':'visit',s,draft.mode,'GPS',null,null,0,draft.mode))
 if(!routes.length)return say('Noch keine GPS-Punkte.')
 for(let r of routes)r.id=await C.hash(r)
 await tx(['prefs','routes'],true,o=>{for(let r of routes)o('routes').put(r,r.id);o('prefs').delete('draft')})
 draft=null;session();await reload();pick(records.find(r=>r.id===routes[0].id))
}
function render(){
 stop();let name=location.hash.slice(1);if(!['tage','statistik','mehr'].includes(name))name='karte'
 all('main').forEach(el=>el.hidden=el.id!==name)
 all('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+name))
 ;({karte:drawMap,tage:dayView,statistik:stats,mehr:more})[name]()
}
document.addEventListener('click',e=>{if(e.target.closest('[data-action="import"]'))importDialog();if(cfg.haptic&&e.target.closest('button'))navigator.vibrate?.(10)})
window.onhashchange=()=>{scrollTo(0,0);render()}
async function init(){
 try{await openDB();Object.assign(cfg,await get('settings'));draft=await get('draft');document.documentElement.classList.toggle('still',!cfg.motion)
 if(cfg.pin)lock()
 await reload();session()
 if(await get('pendingInfo'))say('Eine Importvorschau wartet unter „Importieren“.')
 }catch(e){if(!days.length){recompute();render()}say('Lokaler Speicher nicht verfügbar. '+e.message)}
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>say('Offline-Start hier nicht unterstützt.'))
}
init()
