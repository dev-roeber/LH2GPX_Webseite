let revisionMap=0,origin=0,replay,replayGrades=[],heatRows=[],visitIndex=null,mapAbort=null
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
 if(map.getLayer('account-vectors-casing'))map.removeLayer('account-vectors-casing')
 if(map.getSource('account-vectors'))map.removeSource('account-vectors')
}
// Fortbewegung eines Wegs, gleich wie auf dem Server (Migration 033): eigene Angabe, sonst die Aktivität zur selben Zeit, sonst das Tempo.
const modeCat=m=>{m=String(m||'').toLowerCase();return /walk|foot|run|hik|zu_fu/.test(m)?'walk':/cycl|bik/.test(m)?'bike':/car|driv|vehic|taxi|motor/.test(m)?'car':/train|bus|sub|tram|rail|ferry/.test(m)?'transit':/fly|air/.test(m)?'air':''}
function wayCat(r,moves=[]){
 const own=modeCat(r.mode);if(own||r.kind==='activity')return own||'other'
 const mid=(r.start+r.end)/2;if(!(mid>0))return 'other'
 let a=0,b=moves.length;while(a<b){const m=a+b>>1;if(moves[m].start<=mid)a=m+1;else b=m}
 for(let i=a-1;i>=0&&moves[i].start>mid-864e5;i--)if(moves[i].end>mid){const c=modeCat(moves[i].mode);if(c)return c;break}
 const kmh=r.m/((r.end-r.start)/1000)*3.6
 return !(kmh>0&&kmh<1/0)?'other':kmh<7?'walk':kmh<25?'bike':kmh<200?'car':'air'
}
// Der Stand der Daten steckt in der Kacheladresse: Nach einem Import zeigt der Browser nie alte Kacheln aus seinem Speicher.
const dataTag=(r,sep)=>{const v=(r.headers.get('ETag')||'').match(/-v(\d+)-/)?.[1];return v?sep+'v='+v:''}
// Während einer Aufzeichnung schickt der Server die Wege erst ohne die neuesten Punkte („-p“ in der Kennung).
// Diese Kacheln kommen kurz darauf noch einmal, bei Bedarf in wachsenden Abständen.
{let pause=5e3,clock=0;const early=new Map()
 map.on('sourcedata',e=>{
  const tag=e.tile?.etag;if(!/^W\/"s4-/.test(tag||''))return
  if(!/-p[0-9a-f]{16}"/.test(tag)){if(!clock)pause=5e3;return}
  const c=e.tile.tileID.canonical;early.set([e.sourceId,c.z,c.x,c.y].join('/'),[e.sourceId,c])
  clock||=setTimeout(()=>{
   const list=[...early.values()];early.clear();clock=0;pause=Math.min(pause*2,6e4)
   for(const id of new Set(list.map(t=>t[0])))if(map.getSource(id))map.refreshTiles(id,list.filter(t=>t[0]===id).map(t=>t[1]))
  },pause)
 })}
/* Kacheln der eigenen Wege, nur im Arbeitsspeicher dieser Seite. Gleicher Datenstand (v): sofort von hier. Neuer Stand oder
   älter als eine Minute: Der Server wird gefragt und schickt nur, was sich wirklich geändert hat. */
const WayTiles=(()=>{
 const pool=new Map(),MAX=32e6;let size=0,ready=false,early=0
 const drop=k=>{const t=pool.get(k);if(t){size-=t.data.byteLength;pool.delete(k)}}
 const put=(k,t)=>{drop(k);pool.set(k,t);size+=t.data.byteLength;while(size>MAX)drop(pool.keys().next().value)}
 async function load(p,ac){
  const url=location.origin+p.url.slice(7),v=url.match(/[?&]v=(\d+)/)?.[1]||'',k=url.replace(/[?&]v=\d+/,''),old=pool.get(k)
  if(old&&old.v===v&&Date.now()-old.at<6e4){put(k,old);return {data:old.data.slice(0),etag:old.etag}}
  const r=await fetch(url,{headers:{'X-Web1':'1',...(old?{'If-None-Match':old.etag}:{})},cache:'no-store',signal:ac?.signal})
  if(r.status===304&&old){put(k,{...old,v,at:Date.now()});return {data:old.data.slice(0),etag:old.etag}}
  if(!r.ok)throw Object.assign(Error('Wege nicht verfügbar ('+r.status+').'),{status:r.status})
  // Kommt zweimal dieselbe vorläufige Kachel, meldet MapLibre die zweite nicht mehr, und das Nachladen bliebe stehen: darum jede eigens zählen.
  const data=await r.arrayBuffer();let etag=r.headers.get('ETag')
  if(/-p[0-9a-f]{16}/.test(etag||''))etag+='#'+ ++early
  if(/-h[0-9a-f]{16}/.test(etag||''))put(k,{v,etag,data,at:Date.now()});else drop(k)
  return {data:data.slice(0),etag}
 }
 return {load,clear(){pool.clear();size=0},start(){if(!ready){ready=true;maplibregl.addProtocol('ways',load)}}}
})()
async function accountVectors(epoch){
 // An Straßen angepasste Wege kennt nur der Server: dann kommen auch kleine Konten und einzelne Tage von dort.
 const roads=cfg.roads!==false&&typeof Cloud!=='undefined'&&Cloud.state()==='account'&&active.some(r=>r.kind==='track')
 if(heat||scope&&!roads||mapFilter.kind!=='all'||mapFilter.source!=='all'||
    active.some(r=>!r.cloud)||!roads&&active.reduce((n,r)=>n+(r.count||0),0)<100000){
  clearAccountVectors();if(typeof Cloud==='undefined'||Cloud.state()!=='account')WayTiles.clear()
  return false
 }
 // Nur der gewählte Zeitraum: Die Tage der Liste geben ihn vor, sonst lägen alle Wege des Kontos auf der Karte.
 let y=''
 if(scope||(cfg.range||'30')!=='all'){
  const from=Math.min(...active.map(r=>r.start).filter(Number.isFinite)),to=Math.max(...active.map(r=>r.end??r.start).filter(Number.isFinite))
  if(!(from<=to)){clearAccountVectors();return false}
  y='?start='+encodeURIComponent(new Date(from).toISOString())+'&end='+encodeURIComponent(new Date(to+1000).toISOString())
 }
 const base=location.origin+'/api/v1/map/vectors/'
 // Ein anderer Zeitraum verschwindet sofort, derselbe bleibt liegen, bis feststeht, ob es Neues gibt.
 const shown=map.getSource('account-vectors')?.tiles?.[0]
 if(shown&&!shown.startsWith('ways:///api/v1/map/vectors/{z}/{x}/{y}.mvt'+(y?y+'&':'?')+'tz='))clearAccountVectors()
 try{
  const probe=await fetch(base+'0/0/0.mvt'+y,{headers:{'X-Web1':'1'},cache:'no-store',signal:AbortSignal.timeout(6000)})
  if(epoch!==revisionMap)return false
  if(!probe.ok||!probe.headers.get('Content-Type')?.includes('mapbox-vector-tile')){clearAccountVectors();return false}
  const zone='tz='+encodeURIComponent(cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC')
  const q=(y?y+'&':'?')+zone+dataTag(probe,'&')
  const beforeId=map.getLayer('trk-casing')?'trk-casing':map.getLayer('trk-halo')?'trk-halo':undefined
  const tiles='ways:///api/v1/map/vectors/{z}/{x}/{y}.mvt'+q
  if(map.getSource('account-vectors')?.tiles?.[0]===tiles&&map.getLayer('account-vectors')){if(typeof paintTracks==='function')paintTracks();return true}
  clearAccountVectors();WayTiles.start()
  map.addSource('account-vectors',{type:'vector',tiles:[tiles],maxzoom:15})
  map.addLayer({id:'account-vectors-casing',type:'line',source:'account-vectors','source-layer':'tracks',
   layout:{'line-cap':'round','line-join':'round'},
   paint:{'line-color':'#ffffff','line-width':['interpolate',['linear'],['zoom'],3,3.8,10,5.8,15,8.2],'line-opacity':0.88}},beforeId)
  map.addLayer({id:'account-vectors',type:'line',source:'account-vectors','source-layer':'tracks',
   layout:{'line-cap':'round','line-join':'round'},
   paint:{'line-color':'#e85d2a',
    'line-width':['interpolate',['linear'],['zoom'],3,2.0,10,3.4,15,5.2],
    'line-opacity':Number(cfg.trackOpacity??0.92)}},beforeId)
  if(typeof paintTracks==='function')paintTracks()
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
  map.addSource('account-heat',{type:'vector',tiles:[base+'{z}/{x}/{y}'+dataTag(probe,'?')],maxzoom:18})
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
// Karte ohne WebGL (flatmap.js), erst bei Bedarf geladen
let flatLoad=null
const flatMap=()=>flatLoad||=new Promise((ok,no)=>{const js=document.createElement('script');js.src='flatmap.js';js.onload=ok;js.onerror=()=>{flatLoad=null;js.remove();no(Error('flatmap.js'))};document.head.append(js)})
const flatShow=full=>FlatMap.show($('#map'),{rows:active.map(r=>r===selected?full:r),sel:full,net:cfg.online,onpick:pick})
async function drawMap(fit=true){
 mapAbort?.abort();mapAbort=new AbortController()
 const epoch=++revisionMap,notice=$('#mapNotice')
 const text=notice.querySelector('span'),retry=notice.querySelector('button')
 notice.hidden=retry.hidden=true
 if(mapOff){
  active=chosen();if(!active.includes(selected))selected=active.find(r=>r.kind==='track'&&r.pts.length>1)||active[0]
  origin=selected?.pts[0][1]??0;$('#player').hidden=true;side()
  try{await flatMap()}catch{
   if(epoch!==revisionMap)return
   notice.classList.remove('is-flat');notice.hidden=false
   text.textContent='Dieser Browser kann die Karte nicht zeichnen, dafür braucht er WebGL 2. Schalte die Grafikbeschleunigung ein oder nimm einen aktuellen Browser. Tage, Reisen, Statistik, Import und Export funktionieren trotzdem.'
   return
  }
  if(epoch!==revisionMap)return
  flatShow(selected);notice.classList.add('is-flat');notice.hidden=false
  text.textContent='Einfache Karte ohne 3D, denn dieser Browser hat kein WebGL 2.'
  if(selected?.kind==='track'&&selected.pts.length>1)try{const full=await onRoads(selected);if(epoch===revisionMap&&full?.pts?.length>1)flatShow(full)}catch{} // Die vereinfachte Linie bleibt stehen
  return
 }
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
// Der gewählte Weg, auf Straßen gelegt. Klappt das nicht, bleibt er wie aufgezeichnet.
async function onRoads(r){
 try{return r.id.startsWith('trip:')?await Trips.onRoads(r):await loadRoute(r,true)}
 catch(e){if(e.guest)throw e;return loadRoute(r)}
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
  const r=await onRoads(selected);if(epoch!==revisionMap)return
  setupReplay(r)
 }
 if(fit||!viewSet){fitBounds(flyNext);flyNext=false}
 mapBase();side()
 const tiled=await accountHeat(epoch)
 // Liegen alle Wege schon in voller Genauigkeit auf der Karte, bleiben die ausgedünnten hier nur zum Antippen (srv).
 const served=await accountVectors(epoch)
 if(epoch!==revisionMap)return
 const budget=device().budget,per=Math.max(2,Math.floor(budget/Math.max(1,active.length)))
 const trackRows=active.filter(r=>r.kind!=='visit'&&r.pts.length>1)
 const cwList=Engine.corridorWeights(trackRows),cwById=new Map()
 trackRows.forEach((r,i)=>cwById.set(r.id,cwList[i]||1))
 const moves=active.filter(r=>r.kind==='activity'&&r.mode&&Number.isFinite(r.start)).sort((a,b)=>a.start-b.start)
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
  if(lines.length){
   const cat=wayCat(r,moves)
   const dHash=r.day?([...String(r.day)].reduce((a,ch)=>a*31+ch.charCodeAt(0),7)&7):0
   trackIndex.set(r.id,r);feats.push({type:'Feature',properties:{id:r.id,sel:picked?1:0,dash:r.kind==='activity'?1:0,cw:cwById.get(r.id)||1,cat,dcol:dHash,srv:served&&r.kind==='track'?1:0},geometry:{type:'MultiLineString',coordinates:lines.map(l=>l.map(ll))}})
  }
  if(performance.now()-tick>18){if(performance.now()-flushed>300){flush();flushed=performance.now()}await sleep(5);if(epoch!==revisionMap)return;tick=performance.now()}
 }
 if(epoch!==revisionMap)return
 flush();paintTracks()
 if(heat)setData('heat',heatData())
 visitIndex=Engine.spatialIndex(visits,r=>nearMap(r.pts[0]));cluster()
}
function cluster(){
 clearPins()
 // Auf der Heatmap verdecken die Kreise genau die heißen Stellen.
 if(!viewSet||heat)return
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
 cv.title='Höhen- & Steigungsprofil'
 // Pausen als zarte Streifen hinter der Linie
 if(line.timed&&typeof Playback==='object'){
  g.fillStyle='rgba(124,58,237,.13)'
  for(const s of Playback.pauses(line,pts)){const x=W*(s.from-pts[0][2])/line.duration;g.fillRect(x,0,Math.max(2*dpr,W*s.ms/line.duration),H)}
 }
 const gradeColor=v=>v==null?'#379960':v<=-6?'#0284c7':v<-2?'#06b6d4':v<=2?'#22c55e':v<=7?'#f59e0b':'#ef4444'
 const grades=replay?.pts===pts&&replayGrades.length===pts.length?replayGrades:Engine.grades(pts)
 const coords=[]
 let split=true,last=-2
 pts.forEach((p,i)=>{
  if(i&&Engine.gap(pts[i-1],p))split=true
  if(p[3]==null){split=true;return}
  const x=W*(line.timed?(p[2]-pts[0][2])/line.duration:i/(pts.length-1))
  if(!split&&x-last<.5)return
  const y=H*.87-H*.74*(p[3]-lo)/(hi-lo||1)
  coords.push({x,y,g:grades[i],split});split=false;last=x
 })
 // Soft gradient area fill under the elevation profile
 if(coords.length>1){
  const fillGrad=g.createLinearGradient(0,H*.13,0,H*.9)
  fillGrad.addColorStop(0,'rgba(55,153,96,0.28)')
  fillGrad.addColorStop(1,'rgba(55,153,96,0.02)')
  g.fillStyle=fillGrad
  let startX=null
  g.beginPath()
  for(let i=0;i<coords.length;i++){
   const c=coords[i]
   if(c.split||i===0){
    if(startX!=null){g.lineTo(coords[i-1].x,H*.9);g.lineTo(startX,H*.9);g.closePath()}
    startX=c.x;g.moveTo(c.x,c.y)
   }else g.lineTo(c.x,c.y)
  }
  if(startX!=null){g.lineTo(coords.at(-1).x,H*.9);g.lineTo(startX,H*.9);g.closePath();g.fill()}
 }
 // Grade-colored profile stroke
 if(pts.some(p=>p[4]))g.setLineDash([5*dpr,3*dpr])
 g.lineWidth=2.2*dpr;g.lineCap='round';g.lineJoin='round'
 for(let i=1;i<coords.length;i++){
  const a=coords[i-1],b=coords[i]
  if(b.split)continue
  g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y)
  g.strokeStyle=gradeColor(b.g??a.g);g.stroke()
 }
 g.setLineDash([])
 // Min / Max elevation labels
 const fs=Math.max(9,Math.round(9.5*dpr))
 g.font='600 '+fs+'px "DM Sans",system-ui,sans-serif'
 g.textBaseline='top'
 const dk=document.documentElement.dataset.theme==='dark'||(document.documentElement.dataset.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)
 g.fillStyle=dk?'rgba(230,240,232,0.72)':'rgba(24,42,30,0.68)'
 // Ein Saum in Flächenfarbe hält die Zahlen lesbar, wo die Linie durch sie läuft.
 g.strokeStyle=dk?'rgba(16,28,38,.85)':'rgba(255,255,255,.85)';g.lineWidth=3*dpr
 const mark=(v,y)=>{const t=Math.round(v)+' m';g.strokeText(t,8*dpr,y);g.fillText(t,8*dpr,y)}
 mark(hi,2*dpr)
 g.textBaseline='bottom'
 mark(lo,H-2*dpr)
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
 // Auf Straßen gelegt ist der Weg länger als gemessen. Es zählen die gemessenen Kilometer, wie in Statistik und Tagen.
 if(r.road&&series.d.at(-1)>0){const k=r.road/series.d.at(-1);series.d.forEach((v,i,d)=>{d[i]=v*k})}
 replayGrades=Engine.grades(r.pts)
 $('#player').hidden=false;$('#track').textContent=label(r)+(r.start!=null?' · '+span(r).replace(/ \S+$/,'').replace('–','\u2060–\u2060'):'')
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
 const g=replayGrades[index],gTxt=g!=null&&Number.isFinite(g)?' ('+(g>0?'+':g<0?'−':'')+num(Math.abs(g),1)+' %)':''
 $('#alt').textContent=(hole?'GPS-Lücke · ':p?.[3]!=null?(replay.pts[index]?.[4]?'≈ ':'')+num(p[3],0)+' m'+gTxt+' · ':'')+(series.timed?new Date(time??p[2]).toLocaleTimeString('de-DE',{timeZoneName:'short'}):'Simulation')
 dispatchEvent(new CustomEvent('lh2gpx-seek',{detail:{f,index,p}}))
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
let haltPlay=null
$('#play').onclick=()=>{if(playing)return stop();playing=true;if(percent>=1)seek(0);$('#play').innerHTML=icon('pause');$('#play').setAttribute('aria-label','Pause')
 // Gemeinsame Uhr: steht in Hintergrund-Tabs still und springt danach nicht.
 haltPlay?.();haltPlay=Motion.loop(dt=>{if(!playing)return false;seek(Math.min(1,percent+dt*rate/series.duration));if(percent>=1){stop();return false}})}
$('#open3').onclick=async()=>{const out=C.exportXML([replay]);if(out.xml.length>8e6)return say('3D-Vorschau bis 8 MB.');await put('track',{time:Date.now(),xml:out.xml},'bridge');location.href='tour.html?track=local#tour'}

function syncLocal(){try{localStorage.setItem('lh2gpx-real-terrain',cfg.realTerrain===false?'0':'1');localStorage.setItem('lh2gpx-weather-3d',cfg.weather3d===false?'0':'1')}catch{}}

// Atlas: optional map focus, without changing selected track, layers or camera.
{
 const focusButton=document.getElementById('mapFocus'),workspace=document.getElementById('karte')
 const desktop=matchMedia('(min-width:1001px),(min-width:841px) and (min-height:501px)')
 const setFocus=on=>{
  workspace.classList.toggle('atlas-focus',on)
  focusButton.setAttribute('aria-pressed',String(on))
  focusButton.title=on?'Kartenfokus: Seitenleiste einblenden':'Kartenfokus: Seitenleiste ausblenden'
  requestAnimationFrame(()=>map.resize())
 }
 focusButton.addEventListener('click',()=>setFocus(focusButton.getAttribute('aria-pressed')!=='true'))
 desktop.addEventListener('change',()=>{if(!desktop.matches)setFocus(false)})
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&workspace.classList.contains('atlas-focus')&&!workspace.hidden&&!document.querySelector('dialog[open]')){setFocus(false);focusButton.focus()}})
}
