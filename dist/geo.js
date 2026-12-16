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
function styles(){
 oldStyles()
 $('#area').insertAdjacentHTML('beforebegin','<button data-base="sat">Satellit · Sentinel-2 (2016)</button><button data-base="hybrid">Hybrid · Satellit und Beschriftung</button><button data-base="topo">Topografie · OpenTopoMap</button>'+check('lines','Automatische Höhenlinien · ab Zoom 7')+selectField('density','Heatmap nach',['Punkten','Dauer','Wegen'])+'<small>Online-Ebenen senden Ausschnitt und IP an den gewählten Dienst (OSM, EOX oder OpenTopoMap). Höhenlinien laden Höhenkacheln von Amazon S3. Intervall je Zoom 250 / 100 / 25 / 10 m. „Nur lokale Spuren“ deaktiviert alle Dienste.</small>')
 for(const el of all('[data-base]'))el.onclick=async()=>{cfg.online=true;cfg.layer=el.dataset.base;await save();close();mapBase()}
 for(const el of all('[data-config]'))el.onchange=async()=>{if(el.dataset.config==='lines'&&el.checked&&!cfg.online){el.checked=false;cfg.lines=false;return say('Höhenlinien benötigen eine Online-Karte.')}cfg[el.dataset.config]=el.type==='checkbox'?el.checked:el.value;await save();mapBase();cluster()}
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
 if(lo===Infinity){g.font='600 '+Math.round(12*dpr)+'px DM,system-ui,sans-serif';g.fillStyle='#7f9a8b';g.textBaseline='middle';g.fillText('Keine Höhendaten',10*dpr,H/2-8*dpr);return}
 let split=true,last=-2
 g.beginPath()
 pts.forEach((p,i)=>{
  if(i&&Engine.gap(pts[i-1],p))split=true
  if(p[3]==null){split=true;return}
  const x=W*(line.timed?(p[2]-pts[0][2])/line.duration:i/(pts.length-1))
  if(!split&&x-last<.5)return
  g[split?'moveTo':'lineTo'](x,H*.87-H*.74*(p[3]-lo)/(hi-lo||1));split=false;last=x
 })
 g.strokeStyle='#379960';g.lineWidth=2*dpr;g.lineJoin='round';g.stroke()
}
function setupReplay(r){
 replay=r;series=Engine.timeline(r.pts)
 $('#player').hidden=false;$('#track').textContent=r.name
 rate=series.timed?Math.max(1,Math.min(4096,2**Math.round(Math.log2(series.duration/35000)))):1
 $('#speed').textContent=rate+'×'
 setMarker(nearMap(r.pts[0]))
 profile($('#elevation'),r.pts,series);seek(0)
 if(playFrom!=null){seek(playFrom);playFrom=null;$('#play').click()}
}
function seek(f){
 percent=f;const {p,hole,time,m}=series.at(f)
 if(p)setMarker(nearMap(p));else clearMarker()
 $('#seek').value=Math.round(f*1000);$('#seek').parentNode.style.setProperty('--p',(f*100).toFixed(2)+'%')
 $('#elapsed').textContent=dist(m)+' / '+dist(series.d.at(-1))
 $('#alt').textContent=(hole?'GPS-Lücke · ':p?.[3]!=null?num(p[3],0)+' m · ':'')+(series.timed?new Date(time??p[2]).toLocaleTimeString('de-DE',{timeZoneName:'short'}):'Simulation')
}
$('#seek').oninput=e=>{stop();seek(e.target.value/1000)}
$('#speed').onclick=e=>{rate=rate>=4096?1:rate*2;e.currentTarget.textContent=num(rate)+'×'}
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 let prev=performance.now();function frame(now){if(!playing)return;seek(Math.min(1,percent+Math.min(now-prev,120)*rate/series.duration));prev=now;if(percent<1)timer=requestAnimationFrame(frame);else stop()}timer=requestAnimationFrame(frame)}
$('#open3').onclick=async()=>{const out=C.exportXML([replay]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='tour.html?track=local#tour'}
