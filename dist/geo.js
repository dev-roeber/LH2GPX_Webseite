'use strict'
const eox='https://tiles.maps.eox.at/wmts/1.0.0/',credits='© <a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless by EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2016) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
function mapBase(){
 ready.then(()=>{
  const st=map.getStyle()
  for(const l of st.layers)if(l.id.startsWith('base-'))map.removeLayer(l.id)
  for(const id of Object.keys(st.sources))if(id.startsWith('base-'))map.removeSource(id)
  tileFail=false
  const raster=(id,url,o)=>{map.addSource('base-'+id,{type:'raster',tiles:[url],tileSize:256,...o});map.addLayer({id:'base-'+id,type:'raster',source:'base-'+id,paint:{'raster-fade-duration':150}},'heat')}
  const image=(id,url,b)=>{map.addSource('base-'+id,{type:'image',url,coordinates:[[b[0][1],b[1][0]],[b[1][1],b[1][0]],[b[1][1],b[0][0]],[b[0][1],b[0][0]]]});map.addLayer({id:'base-'+id,type:'raster',source:'base-'+id,paint:{'raster-fade-duration':0}},'heat')}
  if(cfg.online){
   if(cfg.layer==='topo')raster('topo','https://tile.opentopomap.org/{z}/{x}/{y}.png',{maxzoom:17,attribution:'© OpenStreetMap contributors, SRTM · <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC BY-SA)'})
   else if(['sat','hybrid'].includes(cfg.layer)){
    raster('sat',eox+'s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',{maxzoom:13,attribution:credits})
    if(cfg.layer==='hybrid')raster('overlay',eox+'overlay_bright_3857/default/g/{z}/{y}/{x}.png',{maxzoom:13,attribution:'Data © OpenStreetMap contributors, Rendering © EOX and MapServer'})
   }else raster('osm','https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxzoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'})
  }else if(!records.length&&!draft)image('sample','sample.webp',[[47.4,11],[47.476,11.133]])
  else{const area=cfg.areas.find(a=>a.id===cfg.area);if(area?.img)image('area',area.img,area.bounds)}
  if(cfg.online&&cfg.lines){map.addSource('base-lines',DEM.contours());map.addLayer({id:'base-lines',type:'raster',source:'base-lines'},'heat')}
 })
}
const TRACK='<path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#ff7a3d" stroke-width="3.2" stroke-linecap="round"/><circle cx="8" cy="50" r="3.4" fill="#fff" stroke="#ff7a3d" stroke-width="2"/><circle cx="90" cy="14" r="3.4" fill="#ff7a3d"/>'
const PREVIEW={
 local:'<rect width="96" height="64" fill="#10211a"/><path d="M0 16H96M0 32H96M0 48H96M24 0V64M48 0V64M72 0V64" stroke="#ffffff10"/><path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#6fd08f" stroke-width="7" opacity=".25" stroke-linecap="round"/><path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#8fe0a8" stroke-width="3" stroke-linecap="round"/>',
 osm:'<rect width="96" height="64" fill="#f2efe9"/><path d="M60 0h36v26C80 30 66 20 60 0Z" fill="#cde8b8"/><path d="M0 52c18-6 30 4 46-2v14H0Z" fill="#aad3df"/><path d="M-4 20 100 34M30 -4 44 70" stroke="#fff" stroke-width="5"/><path d="M-4 20 100 34" stroke="#f7d27a" stroke-width="3"/><path d="M70 -4 58 70" stroke="#fff" stroke-width="3"/>'+TRACK,
 sat:'<rect width="96" height="64" fill="#3a4a2c"/><path d="M0 0h40l-8 26H0Z" fill="#556b35"/><path d="M44 0h52v20L56 30Z" fill="#7a7a4a"/><path d="M0 30l34-2 10 36H0Z" fill="#2c3d24"/><path d="M50 36l46-10v38H58Z" fill="#6b5a3a"/><path d="M0 47c20-5 40 7 60 0s28-6 36-4" stroke="#24423f" stroke-width="5" fill="none"/>'+TRACK,
 hybrid:'<rect width="96" height="64" fill="#3a4a2c"/><path d="M0 0h40l-8 26H0Z" fill="#556b35"/><path d="M44 0h52v20L56 30Z" fill="#7a7a4a"/><path d="M50 36l46-10v38H58Z" fill="#6b5a3a"/><path d="M-4 20 100 34M30 -4 44 70" stroke="#ffffffcc" stroke-width="2"/><rect x="58" y="44" width="26" height="5" rx="2" fill="#fff"/><rect x="10" y="6" width="18" height="4" rx="2" fill="#ffffffd0"/>'+TRACK,
 topo:'<rect width="96" height="64" fill="#f4f1e4"/><path d="M48 0h48v40C80 36 60 20 48 0Z" fill="#d6e7c3"/><g fill="none" stroke="#c49a6c" stroke-width="1"><ellipse cx="66" cy="26" rx="34" ry="22"/><ellipse cx="66" cy="26" rx="25" ry="15"/><ellipse cx="66" cy="26" rx="16" ry="9"/><ellipse cx="66" cy="26" rx="7" ry="4"/><path d="M0 40c14-4 24 8 40 4"/></g>'+TRACK
}
const BASES=[['local','Nur lokale Spuren','Ohne Kartenanbieter · offline'],['osm','Straßenkarte','OpenStreetMap'],['sat','Satellit','Sentinel-2 · EOX'],['hybrid','Hybrid','Satellit mit Beschriftung'],['topo','Topografie','OpenTopoMap · Höhenlinien']]
function styles(){
 const cur=cfg.online?(cfg.layer||'osm'):'local'
 const card=([k,t,d])=>'<button class="style-card" role="radio" data-base="'+k+'" aria-checked="'+(cur===k)+'"><svg viewBox="0 0 96 64" aria-hidden="true" preserveAspectRatio="xMidYMid slice">'+PREVIEW[k]+'</svg><span class="style-meta"><b>'+t+'</b><small>'+d+'</small></span><span class="style-tick" aria-hidden="true">'+icon('check')+'</span></button>'
 const dens=['Punkten','Dauer','Wegen']
 show('Kartenstil','<div class="style-grid" role="radiogroup" aria-label="Hintergrundkarte">'+BASES.map(card).join('')+'</div>'+
  '<div class="settings-list"><label class="switch"><span><b>Höhenlinien</b><small>Automatisch ab Zoom 7 · nur mit Online-Karte</small></span><input type="checkbox" role="switch" data-config="lines" '+(cfg.lines?'checked':'')+(cfg.online?'':' disabled')+'></label>'+
  '<label class="switch"><span><b>Wetter in 3D-Ansichten</b><small>Wetter unterwegs. Open-Meteo erhält den Ort auf etwa 1 km gerundet.</small></span><input type="checkbox" role="switch" data-config="weather3d" '+(cfg.weather3d!==false?'checked':'')+'></label>'+'<label class="switch"><span><b>Echtes Gelände in 3D-Ansichten</b><small>Reliefs und Streckenlabor laden Höhenkacheln (Amazon S3)</small></span><input type="checkbox" role="switch" data-config="realTerrain" '+(cfg.realTerrain!==false?'checked':'')+'></label>'+'<div class="setting"><span><b>Heatmap gewichten nach</b></span><div class="seg-group" role="radiogroup">'+dens.map(v=>'<button class="seg" role="radio" data-density="'+v+'" aria-checked="'+((cfg.density||'Punkten')===v)+'">'+v+'</button>').join('')+'</div></div></div>'+
  '<h3 class="sub">Offline-Gebiete</h3><div class="stack">'+cfg.areas.map((a,i)=>'<div class="row"><button class="grow" data-area="'+i+'">'+esc(a.name)+'</button><button data-rm="'+i+'" class="icon" aria-label="Gebiet entfernen">'+icon('close')+'</button></div>').join('')+'<button id="area">'+icon('plus')+'Sichtbaren Ausschnitt sichern</button></div>'+
  '<small class="privacy">'+icon('lock')+'<span>Bei Online-Karten sieht der Anbieter (OSM, EOX oder OpenTopoMap) den Kartenausschnitt und deine IP-Adresse. Für Höhenlinien und 3D lädt die Karte Daten von Amazon S3. „Nur lokale Spuren“ kommt ohne diese Dienste aus.</span></small>')
 const pick=async k=>{if(k==='local'){cfg.online=false;cfg.lines=false}else{cfg.online=true;cfg.layer=k}cfg.area=undefined;await save();for(const b of all('[data-base]'))b.setAttribute('aria-checked',b.dataset.base===k);const ln=$('[data-config="lines"]');if(ln){ln.disabled=!cfg.online;ln.checked=!!cfg.lines}mapBase()}
 for(const el of all('[data-base]'))el.onclick=()=>pick(el.dataset.base)
 for(const el of all('[data-density]'))el.onclick=async()=>{cfg.density=el.dataset.density;for(const b of all('[data-density]'))b.setAttribute('aria-checked',b===el);await save();mapBase();cluster()}
 for(const el of all('[data-config]'))el.onchange=async()=>{const k=el.dataset.config;cfg[k]=el.checked;syncLocal();await save();if(k==='lines')mapBase();else{for(const c of [...Scene3D.live])c.dispose();render()}}
 for(const el of all('[data-area]'))el.onclick=async()=>{const a=cfg.areas[+el.dataset.area];cfg.online=false;cfg.area=a.id;await save();close();mapBase();map.fitBounds([[a.bounds[0][1],a.bounds[0][0]],[a.bounds[1][1],a.bounds[1][0]]])}
 for(const el of all('[data-rm]'))el.onclick=async()=>{cfg.areas.splice(+el.dataset.rm,1);await save();styles()}
 $('#area').onclick=areaForm
}
$('#style').onclick=styles
let revisionMap=0,origin=0,replay,heatRows=[],visitIndex=null
const nearMap=p=>[p[0],origin+Engine.wrap(p[1]-origin)]
const pinMarkers=[]
function clearPins(){for(const m of pinMarkers)m.remove();pinMarkers.length=0}
const padded=(b,f)=>{const dx=(b.getEast()-b.getWest())*f,dy=(b.getNorth()-b.getSouth())*f;return new maplibregl.LngLatBounds([b.getWest()-dx,b.getSouth()-dy],[b.getEast()+dx,b.getNorth()+dy])}
function paintTracks(){
 const sel=['==',['get','sel'],1],col=/^#[0-9a-f]{3,8}$/i.test(cfg.trackColor||'')?cfg.trackColor:'#4379a3'
 for(const id of ['trk','trk-dash']){
  map.setPaintProperty(id,'line-color',['case',sel,'#0c6341',col])
  map.setPaintProperty(id,'line-width',['case',sel,5,3])
  map.setPaintProperty(id,'line-opacity',heat?.2:['case',sel,1,.7])
 }
 map.setPaintProperty('trk-halo','line-opacity',heat?.2:1)
}
function heatData(){
 const raw=[];let peak=1
 for(const {pts,step} of heatRows){
  const seen=new Set()
  pts.forEach((v,i)=>{
   const dt=i&&v[2]!=null&&pts[i-1][2]!=null?(v[2]-pts[i-1][2])/1000:0
   const w=cfg.density==='Dauer'?(dt>0&&dt<=300*step?dt:0):cfg.density==='Wegen'?1:step
   if(!w)return
   if(cfg.density==='Wegen'){const k=Math.round(v[0]*4000)+','+Math.round(v[1]*4000);if(seen.has(k))return;seen.add(k)}
   peak=Math.max(peak,w);raw.push([nearMap(v),w])
  })
 }
 return raw.map(([p,w])=>({type:'Feature',properties:{w:w/peak},geometry:{type:'Point',coordinates:ll(p)}}))
}
async function drawMap(fit=true){
 const epoch=++revisionMap;popup?.remove()
 stop();map.resize();await ready;if(epoch!==revisionMap)return
 clearOverlays();clearPins();active=chosen();heatRows=[];visitIndex=null;trackIndex.clear()
 if(draft&&!records.length)active=[]
 if(!active.includes(selected))selected=active.find(r=>r.kind==='track'&&r.pts.length>1)||active[0]
 origin=selected?.pts[0][1]??0;bounds=new maplibregl.LngLatBounds();visits=[];$('#player').hidden=true
 for(const r of active)for(const p of r.pts)bounds.extend(ll(nearMap(p)))
 if(selected?.kind==='track'&&selected.pts.length>1){
  const r=await loadRoute(selected);if(epoch!==revisionMap)return
  setupReplay(r)
 }
 if(fit||!viewSet)fitBounds()
 mapBase();side()
 const budget=device().budget,per=Math.max(2,Math.floor(budget/Math.max(1,active.length)))
 let tick=performance.now(),flushed=tick
 const feats=[],singles=[],flush=()=>{setData('tracks',feats.slice());setData('pts',singles.slice())}
 for(const r of active){
  const full=r===selected&&!$('#player').hidden?replay:heat||r.packed&&!r.preview?await loadRoute(r):r
  if(epoch!==revisionMap)return
  const picked=r===selected,pts=full.pts,step=Math.max(1,Math.ceil(pts.length/(picked?8000:per)))
  if(heat)heatRows.push({pts:pts.filter((_,i)=>!(i%step)),step})
  if(r.kind==='visit'||pts.length===1){visits.push(r);continue}
  const lines=[]
  const spans=full.packed&&full.preview?full.preview.map(seg=>seg.map(nearMap)):Engine.spans(r.kind==='activity'?pts.map(latlon):pts,origin)
  for(const part of spans){
   if(part.length===1){if(picked)singles.push(pointFeature(part[0]));continue}
   lines.push(part.filter((_,i)=>i%step===0||i===part.length-1))
  }
  if(lines.length){trackIndex.set(r.id,r);feats.push({type:'Feature',properties:{id:r.id,sel:picked?1:0,dash:r.kind==='activity'?1:0},geometry:{type:'MultiLineString',coordinates:lines.map(l=>l.map(ll))}})}
  if(performance.now()-tick>18){if(performance.now()-flushed>300){flush();flushed=performance.now()}await sleep(5);if(epoch!==revisionMap)return;tick=performance.now()}
 }
 if(epoch!==revisionMap)return
 flush();paintTracks()
 if(heat)setData('heat',heatData())
 visitIndex=Engine.spatialIndex(visits,r=>nearMap(r.pts[0]));cluster()
}
function cluster(){
 clearPins()
 if(!viewSet)return
 const cells=new Map(),b=padded(map.getBounds(),.1)
 let near=visits
 if(visitIndex){
  const seen=new Set()
  for(const shift of [-360,0,360])for(const r of visitIndex.query(b.getSouth(),b.getWest()+shift,b.getNorth(),b.getEast()+shift))seen.add(r)
  near=[...seen]
 }
 for(const r of near){
  const xy=map.project(ll(nearMap(r.pts[0]))),k=Math.round(xy.x/45)+','+Math.round(xy.y/45)
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r)
 }
 for(const items of cells.values()){
  const x=items[0],p=nearMap(x.pts[0])
  if(![-360,0,360].some(shift=>b.contains([p[1]+shift,p[0]])))continue
  const el=document.createElement('div')
  const activate=items.length===1?()=>detail(x):()=>{show('Aufenthalte',items.slice(0,150).map(item).join(''));wire(body)}
  el.tabIndex=0;el.setAttribute('role','button')
  if(items.length===1){
   el.className='visit';el.title=x.name;el.setAttribute('aria-label',x.name)
   if(!records.length){const s=document.createElement('span');s.textContent=x.name;el.append(s)}
  }else{
   el.className='pin';el.textContent=String(items.length);el.setAttribute('aria-label',items.length+' Aufenthalte')
  }
  el.onclick=activate
  el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();activate()}}
  pinMarkers.push(new maplibregl.Marker({element:el}).setLngLat(ll(p)).addTo(map))
 }
}
map.on('moveend',cluster)
function profile(cv,pts,line){
 // Match the canvas to its CSS box: a fixed 900×132 bitmap was squeezed
 // non-uniformly on phones (text ~7 px, line ~1 px).
 const box=cv.getBoundingClientRect(),dpr=Math.min(3,devicePixelRatio||1),W=Math.round((box.width||300)*dpr),H=Math.round((box.height||59)*dpr)
 const g=cv.getContext('2d');cv.width=W;cv.height=H
 let lo=Infinity,hi=-Infinity
 for(let p of pts)if(p[3]!=null){lo=Math.min(lo,p[3]);hi=Math.max(hi,p[3])}
 if(lo===Infinity){
  // Each bar represents distance travelled in that time bin. Gaps stay empty.
  const bins=new Float64Array(Math.max(1,Math.floor(W/(4*dpr))))
  let peak=0
  for(let i=1;i<pts.length;i++){
   if(Engine.gap(pts[i-1],pts[i]))continue
   const x=line.timed?(pts[i][2]-pts[0][2])/line.duration:i/(pts.length-1)
   const bin=Math.max(0,Math.min(bins.length-1,Math.floor(x*bins.length)))
   bins[bin]+=line.d[i]-line.d[i-1];peak=Math.max(peak,bins[bin])
  }
  g.fillStyle=getComputedStyle(cv).getPropertyValue('--accent').trim()||'#379960'
  bins.forEach((v,i)=>{
   const h=v?Math.max(3*dpr,H*.8*Math.sqrt(v/(peak||1))):dpr
   g.fillRect(i*W/bins.length,(H-h)/2,2*dpr,h)
  })
  cv.title='Distanz je Zeitabschnitt'
  return
 }
 cv.title='Höhenprofil'
 let split=true,last=-2
 g.beginPath()
 pts.forEach((p,i)=>{
  if(i&&Engine.gap(pts[i-1],p))split=true
  if(p[3]==null){split=true;return}
  const x=W*(line.timed?(p[2]-pts[0][2])/line.duration:i/(pts.length-1))
  if(!split&&x-last<.5)return
  g[split?'moveTo':'lineTo'](x,H*.87-H*.74*(p[3]-lo)/(hi-lo||1));split=false;last=x
 })
 if(pts.some(p=>p[4]))g.setLineDash([5*dpr,3*dpr]);g.strokeStyle='#379960';g.lineWidth=2*dpr;g.lineJoin='round';g.stroke()
}
const followTime=$('#followTime'),foldTime=$('#foldTime')
function followPosition(p){
 if(!p||followTime.getAttribute('aria-pressed')!=='true')return
 const pad=overlayPadding()
 map.easeTo({center:ll(nearMap(p)),offset:[(pad.left-pad.right)/2,(pad.top-pad.bottom)/2],duration:0})
}
followTime.onclick=()=>{
 const enabled=followTime.getAttribute('aria-pressed')!=='true'
 followTime.setAttribute('aria-pressed',String(enabled))
 if(enabled)followPosition(series.at(percent).p)
 else fitBounds(true)
}
map.on('dragstart',()=>followTime.setAttribute('aria-pressed','false'))
foldTime.onclick=()=>{
 const collapsed=!$('#timeBody').hidden
 $('#timeBody').hidden=collapsed
 foldTime.setAttribute('aria-expanded',String(!collapsed))
 foldTime.setAttribute('aria-label',collapsed?'Zeitachse ausklappen':'Zeitachse einklappen')
 if(collapsed)stop()
}
new ResizeObserver(()=>{
 if(replay&&!$('#player').hidden&&!$('#timeBody').hidden)profile($('#elevation'),replay.pts,series)
}).observe($('#elevation'))
function setupReplay(r){
 if($('#timeBody').hidden)foldTime.click()
 followTime.setAttribute('aria-pressed','false')
 replay=r;series=Engine.timeline(r.pts)
 $('#player').hidden=false;$('#track').textContent=label(r)+(r.start!=null?' · '+span(r).replace(/ \S+$/,''):'')
 rate=series.timed?Math.max(1,Math.min(4096,2**Math.round(Math.log2(series.duration/35000)))):1
 $('#speed').textContent=rate+'×'
 setMarker(nearMap(r.pts[0]))
 profile($('#elevation'),r.pts,series);seek(0)
 if(playFrom!=null){seek(playFrom);playFrom=null;$('#play').click()}
}
function seek(f){
 percent=f;const {p,hole,time,m,index}=series.at(f)
 if(p){setMarker(nearMap(p));followPosition(p)}else clearMarker()
 $('#seek').value=Math.round(f*1000);$('#seek').parentNode.style.setProperty('--p',String(f))
 $('#elapsed').textContent=dist(m)+' / '+dist(series.d.at(-1))
 $('#alt').textContent=(hole?'GPS-Lücke · ':p?.[3]!=null?(replay.pts[index]?.[4]?'≈ ':'')+num(p[3],0)+' m · ':'')+(series.timed?new Date(time??p[2]).toLocaleTimeString('de-DE',{timeZoneName:'short'}):'Simulation')
 $('#seek').setAttribute('aria-valuetext',$('#alt').textContent+' · '+$('#elapsed').textContent)
}
$('#seek').oninput=e=>{stop();seek(e.target.value/1000)}
$('#speed').onclick=e=>{rate=rate>=4096?1:rate*2;e.currentTarget.textContent=num(rate)+'×'}
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 let prev=performance.now();function frame(now){if(!playing)return;seek(Math.min(1,percent+Math.min(now-prev,120)*rate/series.duration));prev=now;if(percent<1)timer=requestAnimationFrame(frame);else stop()}timer=requestAnimationFrame(frame)}
$('#open3').onclick=async()=>{const out=C.exportXML([replay]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='tour.html?track=local#tour'}

function syncLocal(){try{localStorage.setItem('lh2gpx-real-terrain',cfg.realTerrain===false?'0':'1');localStorage.setItem('lh2gpx-weather-3d',cfg.weather3d===false?'0':'1')}catch{}}
