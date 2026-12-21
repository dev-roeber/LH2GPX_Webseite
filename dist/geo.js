let revisionMap=0,origin=0,replay,heatRows=[],visitIndex=null,mapAbort=null
const nearMap=p=>[p[0],origin+Engine.wrap(p[1]-origin)]
const pinMarkers=[]
function clearPins(){for(const m of pinMarkers)m.remove();pinMarkers.length=0}
const padded=(b,f)=>new maplibregl.LngLatBounds(...Engine.paddedBounds(b.getWest(),b.getSouth(),b.getEast(),b.getNorth(),f))
function clearAccountHeat(){
 if(map.getLayer('account-heat'))map.removeLayer('account-heat')
 if(map.getSource('account-heat'))map.removeSource('account-heat')
}
function clearAccountVectors(){
 if(map.getLayer('account-vectors'))map.removeLayer('account-vectors')
 if(map.getSource('account-vectors'))map.removeSource('account-vectors')
}
async function accountVectors(epoch){
 clearAccountVectors()
 if(heat||scope||mapFilter.kind!=='all'||mapFilter.source!=='all'||
    active.some(r=>!r.cloud)||active.reduce((n,r)=>n+(r.count||0),0)<100000)return false
 const y=cfg.range&&/^\d{4}$/.test(String(cfg.range))?('?year='+encodeURIComponent(cfg.range)):''
 const base=location.origin+'/api/v1/map/vectors/'
 try{
  const probe=await fetch(base+'0/0/0.mvt'+y,{headers:{'X-Web1':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)})
  if(!probe.ok||!probe.headers.get('Content-Type')?.includes('mapbox-vector-tile')||epoch!==revisionMap)return false
  map.addSource('account-vectors',{type:'vector',tiles:[base+'{z}/{x}/{y}.mvt'+y],maxzoom:18})
  map.addLayer({id:'account-vectors',type:'line',source:'account-vectors','source-layer':'tracks',
   layout:{'line-cap':'round','line-join':'round'},
   paint:{'line-color':getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#2f7d50',
    'line-width':['interpolate',['linear'],['zoom'],3,1.2,10,2.2,15,3.2],
    'line-opacity':Number(cfg.trackOpacity??0.72)*0.75}},'tracks-line')
  return true
 }catch{
  if(epoch===revisionMap)clearAccountVectors()
  return false
 }
}
async function accountHeat(epoch){
 clearAccountHeat()
 // Device-only data and source or kind filters need the local renderer.
 if(!heat||scope||cfg.range!=='all'||mapFilter.kind!=='all'||mapFilter.source!=='all'||
    active.some(r=>!r.cloud)||active.reduce((n,r)=>n+(r.count||0),0)<100000)return false
 const base=location.origin+'/api/v1/map/tiles/'
 try{
  const probe=await fetch(base+'0/0/0',{headers:{'X-Web1':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)})
  if(!probe.ok||!probe.headers.get('Content-Type')?.includes('mapbox-vector-tile')||epoch!==revisionMap)return false
  map.addSource('account-heat',{type:'vector',tiles:[base+'{z}/{x}/{y}'],maxzoom:18})
  map.addLayer({id:'account-heat',type:'heatmap',source:'account-heat','source-layer':'heat',
   paint:{'heatmap-weight':['to-number',['get','weight'],1]}},'heat')
  return true
 }catch{
  if(epoch===revisionMap)clearAccountHeat()
  return false
 }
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
 mapAbort?.abort();mapAbort=new AbortController()
 const epoch=++revisionMap,notice=$('#mapNotice')
 const text=notice.querySelector('span'),retry=notice.querySelector('button')
 notice.hidden=retry.hidden=true
 const timer=setTimeout(()=>{
  if(epoch!==revisionMap)return
  text.textContent='Karte wird geladen …'
  notice.hidden=false
 },450)
 try{
  await renderMapData(epoch,fit)
  if(epoch===revisionMap)notice.hidden=true
 }catch(error){
  if(epoch!==revisionMap)return
  clearOverlays()
  clearPins()
  $('#player').hidden=true
  text.textContent=error.message||'Karte konnte nicht geladen werden.'
  notice.hidden=retry.hidden=false
  retry.onclick=()=>{Cloud.clear();reload()}
 }finally{clearTimeout(timer)}
}
async function renderMapData(epoch,fit){
 popup?.remove()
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
 if(fit||!viewSet){fitBounds(flyNext);flyNext=false}
 mapBase();side()
 const tiled=await accountHeat(epoch)
 await accountVectors(epoch)
 if(epoch!==revisionMap)return
 const budget=device().budget,per=Math.max(2,Math.floor(budget/Math.max(1,active.length)))
 let tick=performance.now(),flushed=tick
 const feats=[],singles=[],flush=()=>{setData('tracks',feats.slice());setData('pts',singles.slice());const d=feats.some(f=>f.properties.dash);if(d!==window.lhDash){window.lhDash=d;window.lhLegend?.()}}
 for(const r of active){
  const full=r===selected&&!$('#player').hidden?replay:heat&&!tiled||r.packed&&!r.preview?await loadRoute(r):r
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
// Bidirektionale Verknüpfung: Hover über das Höhenprofil bewegt den Marker live auf der Karte mit.
$('#elevation').parentNode.addEventListener('pointermove',e=>{
 if(playing||!series||$('#player').hidden||$('#timeBody').hidden)return
 const r=e.currentTarget.getBoundingClientRect()
 if(r.width<=0)return
 const f=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))
 seek(f)
})
$('#speed').onclick=e=>{rate=rate>=4096?1:rate*2;e.currentTarget.textContent=num(rate)+'×'}
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 let prev=performance.now();function frame(now){if(!playing)return;seek(Math.min(1,percent+Math.min(now-prev,120)*rate/series.duration));prev=now;if(percent<1)timer=requestAnimationFrame(frame);else stop()}timer=requestAnimationFrame(frame)}
$('#open3').onclick=async()=>{const out=C.exportXML([replay]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='tour.html?track=local#tour'}

function syncLocal(){try{localStorage.setItem('lh2gpx-real-terrain',cfg.realTerrain===false?'0':'1');localStorage.setItem('lh2gpx-weather-3d',cfg.weather3d===false?'0':'1')}catch{}}
