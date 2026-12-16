'use strict'
const eox='https://tiles.maps.eox.at/wmts/1.0.0/',credits='© <a href="https://cloudless.eox.at">EOxCloudless by EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2016) · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'
function mapBase(){
 base.clearLayers();tileFail=false
 const add=l=>l.on('tileerror',()=>{if(!tileFail){say('Kartendienst nicht erreichbar. Andere Ebene wählen.');tileFail=true}}).addTo(base)
 if(cfg.online){
  if(cfg.layer==='topo')add(L.tileLayer('https://tile.opentopomap.org/{z}/{x}/{y}.png',{maxNativeZoom:17,attribution:'© OpenStreetMap contributors, SRTM · <a href="https://opentopomap.org">OpenTopoMap</a> (CC BY-SA)'}))
  else if(['sat','hybrid'].includes(cfg.layer)){
   add(L.tileLayer(eox+'s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',{maxNativeZoom:13,attribution:credits}))
   if(cfg.layer==='hybrid')add(L.tileLayer(eox+'overlay_bright_3857/default/g/{z}/{y}/{x}.png',{maxNativeZoom:13,zIndex:3,attribution:'Data © OpenStreetMap contributors, Rendering © EOX and MapServer'}))
  }else osm.addTo(base)
 }else if(!records.length&&!draft)L.imageOverlay('sample.webp',[[47.4,11],[47.476,11.133]],{attribution:'Illustration · Beispieldaten'}).addTo(base)
 else{
  const area=cfg.areas.find(a=>a.id===cfg.area)
  if(area?.img)L.imageOverlay(area.img,area.bounds).addTo(base)
 }
 if(cfg.lines)add(DEM.contours())
}
function styles(){
 oldStyles()
 $('#area').insertAdjacentHTML('beforebegin','<button data-base="sat">Satellit · Sentinel-2 (2016)</button><button data-base="hybrid">Hybrid · Satellit und Beschriftung</button><button data-base="topo">Topografie · OpenTopoMap</button>'+check('lines','Automatische Höhenlinien · ab Zoom 7')+selectField('density','Heatmap nach',['Punkten','Dauer','Wegen'])+'<small>Online-Ebenen senden Ausschnitt und IP an den gewählten Dienst (OSM, EOX oder OpenTopoMap). Höhenlinien laden Höhenkacheln von Amazon S3. Intervall je Zoom 250 / 100 / 25 / 10 m. „Nur lokale Spuren“ deaktiviert alle Dienste.</small>')
 for(const el of all('[data-base]'))el.onclick=async()=>{cfg.online=true;cfg.layer=el.dataset.base;await save();close();mapBase()}
 for(const el of all('[data-config]'))el.onchange=async()=>{cfg[el.dataset.config]=el.type==='checkbox'?el.checked:el.value;await save();mapBase();cluster()}
}
$('#style').onclick=styles
let revisionMap=0,origin=0,replay,heatRows=[],visitIndex=null
const nearMap=p=>[p[0],origin+Engine.wrap(p[1]-origin)]
async function drawMap(fit=true){
 const epoch=++revisionMap;map.closePopup()
 stop();map.invalidateSize();layers.clearLayers();grouped.clearLayers();active=chosen();heatRows=[];visitIndex=null
 if(draft&&!records.length)active=[]
 if(!active.includes(selected))selected=active.find(r=>r.kind==='track'&&r.pts.length>1)||active[0]
 origin=selected?.pts[0][1]??0;bounds=L.latLngBounds([]);visits=[];$('#player').hidden=true
 for(const r of active)for(const p of r.pts)bounds.extend(nearMap(p))
 if(selected?.kind==='track'&&selected.pts.length>1){
  const r=await loadRoute(selected);if(epoch!==revisionMap)return
  setupReplay(r)
 }
 if(fit||!map._loaded)fitBounds()
 mapBase();side()
 const budget=device().budget,per=Math.max(2,Math.floor(budget/Math.max(1,active.length)))
 let tick=performance.now()
 for(const r of active){
  const full=r===selected&&!$('#player').hidden?replay:heat||r.packed&&!r.preview?await loadRoute(r):r
  if(epoch!==revisionMap)return
  const picked=r===selected,pts=full.pts,step=Math.max(1,Math.ceil(pts.length/(picked?8000:per)))
  if(heat)heatRows.push({pts:pts.filter((_,i)=>!(i%step)),step})
  if(r.kind==='visit'||pts.length===1){visits.push(r);continue}
  const lines=[]
  const spans=full.packed&&full.preview?full.preview.map(seg=>seg.map(nearMap)):Engine.spans(r.kind==='activity'?pts.map(latlon):pts,origin)
  for(const part of spans){
   if(part.length===1){if(picked)L.circleMarker(part[0],{radius:3}).addTo(layers);continue}
   const simple=part.filter((_,i)=>i%step===0||i===part.length-1)
   lines.push(simple)
  }
  if(lines.length){
   const opts={weight:picked?5:3,color:picked?'#0c6341':cfg.trackColor||'#4379a3',opacity:heat?.2:picked?1:.7,dashArray:r.kind==='activity'?'6 8':null,smoothFactor:picked?.6:1.6}
   if(picked)L.polyline(lines,{...opts,weight:9,color:'#fff',interactive:false}).addTo(layers)
   L.polyline(lines,opts).on('click',()=>pick(r)).addTo(layers)
  }
  if(performance.now()-tick>18){await sleep(5);tick=performance.now()}
 }
 if(epoch===revisionMap){visitIndex=Engine.spatialIndex(visits,r=>nearMap(r.pts[0]));marker?.bringToFront();cluster()}
}
function cluster(){
 grouped.clearLayers();if(!map._loaded)return
 const cells=new Map()
 const b=map.getBounds().pad(.1),nearVisits=visitIndex?visitIndex.query(b.getSouth(),b.getWest(),b.getNorth(),b.getEast()):visits
 for(const r of nearVisits){
  const p=nearMap(r.pts[0]),xy=map.latLngToContainerPoint(p),k=[Math.round(xy.x/45),Math.round(xy.y/45)].join()
  if(!cells.has(k))cells.set(k,[]);cells.get(k).push(r)
 }
 for(const items of cells.values()){
  const x=items[0],p=nearMap(x.pts[0])
  if(!map.getBounds().pad(.1).contains(p))continue
  if(items.length===1)L.circleMarker(p,{radius:7,fillColor:'#f49a39',color:'white',weight:3,fillOpacity:1}).bindTooltip(esc(x.name),{permanent:!records.length,direction:'top'}).on('click',()=>detail(x)).addTo(grouped)
  else L.marker(p,{icon:L.divIcon({className:'pin',html:String(items.length),iconSize:[34,34]})}).on('click',()=>{show('Aufenthalte',items.slice(0,150).map(item).join(''));wire(body)}).addTo(grouped)
 }
 if(heat){
  const weights=new Map(),size=27
  let peak=1
  for(const {pts,step} of heatRows){
   const seen=new Set()
   pts.forEach((v,i)=>{
    const p=nearMap(v),xy=map.latLngToContainerPoint(p),key=[Math.floor(xy.x/size),Math.floor(xy.y/size)].join()
    if(!map.getBounds().contains(p)||cfg.density==='Wegen'&&seen.has(key))return
    seen.add(key)
    const dt=i&&v[2]!=null&&pts[i-1][2]!=null?(v[2]-pts[i-1][2])/1000:0
    const weight=cfg.density==='Dauer'?(dt>0&&dt<=300*step?dt:0):cfg.density==='Wegen'?1:step
    if(!weight)return
    const n=(weights.get(key)?.n||0)+weight
    peak=Math.max(peak,n);weights.set(key,{p,n})
   })
  }
  for(const {p,n} of weights.values()){
   const t=Math.log1p(n)/Math.log1p(peak)
   for(let k=4;k>0;k--)L.circleMarker(p,{radius:9*k,fillColor:'hsl('+Math.round(190*(1-t)+12*k)+',92%,50%)',stroke:false,fillOpacity:(.16+.42*t)/k,interactive:k===1}).bindTooltip('≈ '+num(n)+' '+(cfg.density==='Dauer'?'s':cfg.density==='Wegen'?'Wege':'Punkte')).addTo(grouped)
  }
 }
}
map.on('moveend',cluster)
function profile(cv,pts,line){
 const g=cv.getContext('2d');cv.width=900;cv.height=132
 let lo=Infinity,hi=-Infinity
 for(let p of pts)if(p[3]!=null){lo=Math.min(lo,p[3]);hi=Math.max(hi,p[3])}
 if(lo===Infinity){g.font='28px sans-serif';g.fillStyle='#567566';g.fillText('Keine gemessenen Höhen',14,84);return}
 let split=true,last=-2
 g.beginPath()
 pts.forEach((p,i)=>{
  if(i&&Engine.gap(pts[i-1],p))split=true
  if(p[3]==null){split=true;return}
  const x=900*(line.timed?(p[2]-pts[0][2])/line.duration:i/(pts.length-1))
  if(!split&&x-last<.5)return
  g[split?'moveTo':'lineTo'](x,115-98*(p[3]-lo)/(hi-lo||1));split=false;last=x
 })
 g.strokeStyle='#379960';g.lineWidth=5;g.stroke()
}
function setupReplay(r){
 replay=r;series=Engine.timeline(r.pts)
 $('#player').hidden=false;$('#track').textContent=r.name
 rate=series.timed?Math.max(1,Math.min(4096,2**Math.round(Math.log2(series.duration/35000)))):1
 $('#speed').textContent=rate+'×'
 marker=L.circleMarker(nearMap(r.pts[0]),{radius:8,color:'white',weight:3,fillOpacity:1,fillColor:'#1673f4'}).addTo(layers)
 profile($('#elevation'),r.pts,series);seek(0)
 if(playFrom!=null){seek(playFrom);playFrom=null;$('#play').click()}
}
function seek(f){
 percent=f;const {p,hole,time,m}=series.at(f)
 if(p){marker.setLatLng(nearMap(p));if(!layers.hasLayer(marker))layers.addLayer(marker)}else layers.removeLayer(marker)
 $('#seek').value=Math.round(f*1000)
 $('#elapsed').textContent=dist(m)+' / '+dist(series.d.at(-1))
 $('#alt').textContent=(hole?'GPS-Lücke · ':p?.[3]!=null?num(p[3],0)+' m · ':'')+(series.timed?new Date(time??p[2]).toISOString().slice(11,19)+' UTC':'Simulation')
}
$('#seek').oninput=e=>{stop();seek(e.target.value/1000)}
$('#speed').onclick=e=>{rate=rate>=4096?1:rate*2;e.currentTarget.textContent=num(rate)+'×'}
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 let prev=performance.now();function frame(now){if(!playing)return;seek(Math.min(1,percent+Math.min(now-prev,120)*rate/series.duration));prev=now;if(percent<1)timer=requestAnimationFrame(frame);else stop()}timer=requestAnimationFrame(frame)}
$('#open3').onclick=async()=>{const out=C.exportXML([replay]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='tour.html?track=local#tour'}
