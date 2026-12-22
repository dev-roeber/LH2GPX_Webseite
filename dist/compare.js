'use strict'
/* LH2GPX · Kartenwerkzeuge (O06 Welle 2):
   Jahr-Vergleich (Überlagerung & Split-Screen), Ebenen-Transparenzregler,
   Ortssuche, Gebietsauswahl (Rechteck) und favorisierte Kartenansichten.
   Global als window.MapTools, in Node per module.exports für Unit-Tests. */
;(root=>{
 const yearOf=r=>{
  const t=r?.start??r?.pts?.[0]?.[2]
  if(t==null||!Number.isFinite(t))return null
  const y=new Date(t).getUTCFullYear()
  return y>=1970&&y<=2100?y:null
 }
 const years=recs=>{
  const set=new Set()
  for(const r of recs||[]){const y=yearOf(r);if(y!=null)set.add(y)}
  return [...set].sort((a,b)=>b-a)
 }
 const yearSummary=(recs,year)=>{
  let tracks=0,visits=0,metres=0,climb=0,points=0
  for(const r of recs||[]){
   if(yearOf(r)!==year)continue
   if(r.kind==='visit')visits++
   else tracks++
   metres+=Number(r.m||0)
   climb+=Number(r.up||0)
   points+=Number(r.count||r.pts?.length||0)
  }
  return {year,tracks,visits,metres,climb,points}
 }
 const compareYears=(recs,yearA,yearB)=>{
  const a=yearSummary(recs,yearA),b=yearSummary(recs,yearB)
  const deltaMetres=b.metres-a.metres
  const deltaTracks=b.tracks-a.tracks
  const deltaPct=a.metres>0?Math.round((deltaMetres/a.metres)*100):null
  return {a,b,deltaMetres,deltaTracks,deltaPct}
 }
 const inBounds=(p,b)=>p&&p[0]>=b.south&&p[0]<=b.north&&p[1]>=b.west&&p[1]<=b.east
 const filterByBounds=(recs,bounds)=>{
  const hits=[];let metres=0,tracks=0,visits=0
  if(!bounds)return {hits,metres,tracks,visits}
  for(const r of recs||[]){
   const pts=r?.pts||[]
   let ok=false
   for(let i=0;i<pts.length;i++){if(inBounds(pts[i],bounds)){ok=true;break}}
   if(!ok)continue
   hits.push(r)
   if(r.kind==='visit')visits++
   else{tracks++;metres+=Number(r.m||0)}
  }
  return {hits,metres,tracks,visits}
 }
 const searchPlaces=(recs,query)=>{
  const q=String(query||'').trim().toLowerCase()
  const grouped=new Map()
  for(const r of recs||[]){
   if(!r?.pts?.length)continue
   const title=String(r.name||r.title||'').trim()
   if(!title||title==='Aufenthalt'||title==='GPS-Punkt'||title==='Track'||title==='Standortverlauf')continue
   if(q&&!title.toLowerCase().includes(q))continue
   const key=title.toLowerCase()
   const cur=grouped.get(key)||{name:title,count:0,lat:0,lon:0}
   cur.count++;cur.lat+=r.pts[0][0];cur.lon+=r.pts[0][1]
   grouped.set(key,cur)
  }
  return [...grouped.values()]
   .map(g=>({name:g.name,count:g.count,lat:g.lat/g.count,lon:g.lon/g.count}))
   .sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'de'))
   .slice(0,40)
 }
 const buildView=(name,cam,cfgObj={})=>{
  const clean=String(name||'').trim().slice(0,60)
  if(!clean)return null
  const lng=Number(cam?.lng),lat=Number(cam?.lat),zoom=Number(cam?.zoom)
  if(!Number.isFinite(lng)||!Number.isFinite(lat)||!Number.isFinite(zoom))return null
  return {
   id:'v_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,6),
   name:clean,
   lng:+lng.toFixed(5),lat:+lat.toFixed(5),zoom:+zoom.toFixed(2),
   pitch:+Number(cam?.pitch||0).toFixed(1),
   bearing:+Number(cam?.bearing||0).toFixed(1),
   range:String(cfgObj.range||'all'),
   style:String(cfgObj.style||'modern'),
   heat:Boolean(cfgObj.heat),
   savedAt:new Date().toISOString()
  }
 }

 /* ---------- Browser-UI ---------- */
 let cmpActive=null,splitState=null,lassoActive=false
 const kmFmt=m=>(Number(m||0)/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
 const numFmt=n=>Number(n||0).toLocaleString('de-DE')

 function toFC(recs,year){
  const features=[]
  for(const r of recs||[]){
   if(yearOf(r)!==year||r.kind==='visit'||!r.pts||r.pts.length<2)continue
   const coords=r.pts.map(p=>[p[1],p[0]])
   features.push({type:'Feature',properties:{id:r.id,year},geometry:{type:'LineString',coordinates:coords}})
  }
  return {type:'FeatureCollection',features}
 }
 function clearCompare(){
  if(typeof map==='undefined')return
  for(const id of ['cmp-a-line','cmp-b-line'])if(map.getLayer(id))map.removeLayer(id)
  for(const id of ['cmp-a','cmp-b'])if(map.getSource(id))map.removeSource(id)
  document.querySelector('.mt-pill--cmp')?.remove()
  cmpActive=null
 }
 function startOverlay(yearA,yearB){
  if(typeof map==='undefined'||typeof records==='undefined')return
  clearSplit();clearCompare()
  const fcA=toFC(records,yearA),fcB=toFC(records,yearB)
  map.addSource('cmp-a',{type:'geojson',data:fcA})
  map.addSource('cmp-b',{type:'geojson',data:fcB})
  map.addLayer({id:'cmp-a-line',type:'line',source:'cmp-a',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#2f7d50','line-width':3.2,'line-opacity':.9}})
  map.addLayer({id:'cmp-b-line',type:'line',source:'cmp-b',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#d2491a','line-width':3.2,'line-opacity':.85}})
  cmpActive={yearA,yearB}
  const pill=document.createElement('div')
  pill.className='mt-pill mt-pill--cmp'
  pill.innerHTML='<span class="mt-dot mt-dot--a"></span><b>'+yearA+'</b><span class="mt-vs">vs.</span><span class="mt-dot mt-dot--b"></span><b>'+yearB+'</b><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm">Beenden</button>'
  pill.querySelector('button').onclick=clearCompare
  document.querySelector('#geo')?.append(pill)
 }
 function clearSplit(){
  if(!splitState)return
  try{splitState.syncOff?.();splitState.mapB?.remove()}catch{}
  splitState.wrap?.remove()
  splitState=null
 }
 function startSplit(yearA,yearB){
  if(typeof map==='undefined'||typeof maplibregl==='undefined'||typeof records==='undefined')return
  clearCompare();clearSplit()
  const geo=document.querySelector('#geo');if(!geo)return
  const wrap=document.createElement('div');wrap.className='mt-split'
  const pane=document.createElement('div');pane.className='mt-split__pane'
  const divider=document.createElement('div');divider.className='mt-divider';divider.setAttribute('role','slider');divider.setAttribute('aria-label','Split-Screen Trenner');divider.setAttribute('aria-valuemin','10');divider.setAttribute('aria-valuemax','90');divider.setAttribute('aria-valuenow','50');divider.tabIndex=0
  divider.innerHTML='<span>↔</span>'
  const badgeA=document.createElement('div');badgeA.className='mt-split__tag mt-split__tag--a';badgeA.textContent='Links · '+yearA
  const badgeB=document.createElement('div');badgeB.className='mt-split__tag mt-split__tag--b';badgeB.textContent='Rechts · '+yearB
  const closeBtn=document.createElement('button');closeBtn.type='button';closeBtn.className='ui-btn ui-btn--secondary ui-btn--sm mt-split__close';closeBtn.textContent='Split-Screen beenden'
  closeBtn.onclick=()=>{clearSplit();clearCompare()}
  wrap.append(pane,divider,badgeA,badgeB,closeBtn)
  geo.append(wrap)
  startOverlay(yearA,yearB)
  if(map.getLayer('cmp-b-line'))map.setLayoutProperty('cmp-b-line','visibility','none')
  const mapB=new maplibregl.Map({
   container:pane,interactive:false,attributionControl:false,
   style:map.getStyle(),center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()
  })
  mapB.on('load',()=>{
   for(const id of ['cmp-a-line','cmp-b-line','trk','trk-casing','trk-halo','trk-glow','trk-dash','trk-hover','trk-hit','selseg','account-vectors','account-vectors-casing'])if(mapB.getLayer(id))try{mapB.removeLayer(id)}catch{}
   for(const id of ['cmp-a','cmp-b'])if(mapB.getSource(id))try{mapB.removeSource(id)}catch{}
   mapB.addSource('split-b',{type:'geojson',data:toFC(records,yearB)})
   mapB.addLayer({id:'split-b-casing',type:'line',source:'split-b',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ffffff','line-width':6.4,'line-opacity':.92}})
   mapB.addLayer({id:'split-b-line',type:'line',source:'split-b',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#d2491a','line-width':4.0,'line-opacity':.96}})
  })
  const sync=()=>{mapB.jumpTo({center:map.getCenter(),zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()})}
  map.on('move',sync)
  let pct=50
  const applyPct=v=>{
   pct=Math.max(10,Math.min(90,v))
   pane.style.clipPath='inset(0 0 0 '+pct+'%)'
   divider.style.left=pct+'%'
   divider.setAttribute('aria-valuenow',String(Math.round(pct)))
  }
  applyPct(50)
  let drag=false
  const movePtr=e=>{if(!drag)return;const r=wrap.getBoundingClientRect();if(r.width>0)applyPct(((e.clientX-r.left)/r.width)*100)}
  divider.addEventListener('pointerdown',e=>{drag=true;divider.setPointerCapture?.(e.pointerId)})
  divider.addEventListener('pointermove',movePtr)
  divider.addEventListener('pointerup',()=>{drag=false})
  divider.addEventListener('keydown',e=>{if(e.key==='ArrowLeft')applyPct(pct-5);else if(e.key==='ArrowRight')applyPct(pct+5)})
  splitState={wrap,mapB,syncOff:()=>map.off('move',sync)}
 }
 function applyOpacity(kind,val){
  if(typeof map==='undefined'||typeof cfg==='undefined')return
  const v=Math.max(0,Math.min(1,Number(val)))
  if(kind==='tracks'){
   cfg.trackOpacity=v
   if(typeof paintTracks==='function'){paintTracks()}
   else for(const id of ['trk','trk-dash','selseg','account-vectors'])if(map.getLayer(id))try{map.setPaintProperty(id,'line-opacity',v)}catch{}
  }else if(kind==='heat'){
   cfg.heatOpacity=v
   for(const id of ['heat','account-heat'])if(map.getLayer(id))try{map.setPaintProperty(id,'heatmap-opacity',v)}catch{}
  }else if(kind==='buildings'){
   cfg.bOpacity=v
   for(const id of ['b3d','local-roofs'])if(map.getLayer(id))try{map.setPaintProperty(id,'fill-extrusion-opacity',v)}catch{}
   if(typeof Lod2==='object')Lod2.fade(v)
  }else if(kind==='dop'){
   cfg.dopOpacity=v
   if(map.getLayer('dop'))try{map.setPaintProperty('dop','raster-opacity',v)}catch{}
  }
  if(typeof save==='function')save()
 }
 function startLasso(){
  if(lassoActive||typeof map==='undefined')return
  lassoActive=true
  const geo=document.querySelector('#geo');if(!geo)return
  const box=document.createElement('div');box.className='mt-lasso';box.hidden=true
  const pill=document.createElement('div');pill.className='mt-pill mt-pill--lasso'
  pill.innerHTML='<span>Ziehe ein Rechteck auf der Karte auf …</span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm">Abbrechen</button>'
  geo.append(box,pill)
  const canvas=map.getCanvasContainer()
  canvas.style.cursor='crosshair'
  map.dragPan.disable()
  let p0=null
  const cleanup=()=>{
   lassoActive=false;box.remove();pill.remove();canvas.style.cursor='';map.dragPan.enable()
   canvas.removeEventListener('pointerdown',down);addEventListener('pointermove',move);addEventListener('pointerup',up)
  }
  pill.querySelector('button').onclick=cleanup
  const down=e=>{
   const r=geo.getBoundingClientRect()
   p0={x:e.clientX-r.left,y:e.clientY-r.top}
   box.hidden=false;box.style.left=p0.x+'px';box.style.top=p0.y+'px';box.style.width='0px';box.style.height='0px'
  }
  const move=e=>{
   if(!p0)return
   const r=geo.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
   box.style.left=Math.min(p0.x,x)+'px';box.style.top=Math.min(p0.y,y)+'px'
   box.style.width=Math.abs(x-p0.x)+'px';box.style.height=Math.abs(y-p0.y)+'px'
  }
  const up=e=>{
   if(!p0)return
   const r=geo.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top
   const x1=Math.min(p0.x,x),y1=Math.min(p0.y,y),x2=Math.max(p0.x,x),y2=Math.max(p0.y,y)
   cleanup()
   if(x2-x1<12||y2-y1<12)return
   const sw=map.unproject([x1,y2]),ne=map.unproject([x2,y1])
   const res=filterByBounds(typeof records!=='undefined'?records:[],{west:sw.lng,south:sw.lat,east:ne.lng,north:ne.lat})
   open('gebiet',res)
  }
  canvas.addEventListener('pointerdown',down)
  addEventListener('pointermove',move)
  addEventListener('pointerup',up)
 }
 function open(initialTab='vergleich',areaResult=null){
  if(typeof show!=='function'||typeof records==='undefined')return
  const ys=years(records)
  const yB=ys[0]||new Date().getFullYear(),yA=ys[1]||yB
  const views=Array.isArray(cfg?.mapViews)?cfg.mapViews:[]
  const html='<div class="mt-wrap">'
   +'<div class="mt-tabs" role="tablist">'
   +'<button type="button" role="tab" data-mt-tab="vergleich" aria-selected="'+(initialTab==='vergleich')+'">Vergleich</button>'
   +'<button type="button" role="tab" data-mt-tab="ebenen" aria-selected="'+(initialTab==='ebenen')+'">Ebenen</button>'
   +'<button type="button" role="tab" data-mt-tab="gebiet" aria-selected="'+(initialTab==='gebiet')+'">Orte &amp; Gebiet</button>'
   +'<button type="button" role="tab" data-mt-tab="ansichten" aria-selected="'+(initialTab==='ansichten')+'">Ansichten ('+views.length+')</button>'
   +'</div>'
   +'<section class="mt-pane" data-mt-pane="vergleich"'+(initialTab==='vergleich'?'':' hidden')+'>'
   +(ys.length?'<div class="mt-grid2"><label>Jahr A (Smaragd)<select id="mtYearA">'+ys.map(y=>'<option value="'+y+'"'+(y===yA?' selected':'')+'>'+y+'</option>').join('')+'</select></label><label>Jahr B (Terrakotta)<select id="mtYearB">'+ys.map(y=>'<option value="'+y+'"'+(y===yB?' selected':'')+'>'+y+'</option>').join('')+'</select></label></div><div id="mtCmpStats" class="mt-kpis"></div><div class="row wrap gap"><button type="button" class="ui-btn ui-btn--primary" id="mtOverlay">Auf Karte überlagern</button><button type="button" class="ui-btn ui-btn--secondary" id="mtSplit">Split-Screen öffnen</button><button type="button" class="ui-btn ui-btn--ghost" id="mtCmpClear">Zurücksetzen</button></div>':'<p class="muted">Lade mindestens ein Jahr aus deinem Webkonto, um Jahre zu vergleichen.</p>')
   +'</section>'
   +'<section class="mt-pane" data-mt-pane="ebenen"'+(initialTab==='ebenen'?'':' hidden')+'>'
   +'<div class="mt-sliders">'
   +'<label><span>Strecken-Deckkraft <b id="mtValTracks">'+Math.round(Number(cfg?.trackOpacity??1)*100)+' %</b></span><input type="range" id="mtOpTracks" min="0.25" max="1" step="0.05" value="'+Number(cfg?.trackOpacity??1)+'"></label>'
   +'<label><span>Heatmap-Deckkraft <b id="mtValHeat">'+Math.round(Number(cfg?.heatOpacity??0.85)*100)+' %</b></span><input type="range" id="mtOpHeat" min="0.2" max="1" step="0.05" value="'+Number(cfg?.heatOpacity??0.85)+'"></label>'
   +'<label><span>3D-Gebäude-Deckkraft <b id="mtValBld">'+Math.round(Number(cfg?.bOpacity??0.85)*100)+' %</b></span><input type="range" id="mtOpBld" min="0.2" max="1" step="0.05" value="'+Number(cfg?.bOpacity??0.85)+'"></label>'
   +'<label><span>Luftbild-Deckkraft (DOP20) <b id="mtValDop">'+Math.round(Number(cfg?.dopOpacity??1)*100)+' %</b></span><input type="range" id="mtOpDop" min="0" max="1" step="0.05" value="'+Number(cfg?.dopOpacity??1)+'"></label>'
   +'</div></section>'
   +'<section class="mt-pane" data-mt-pane="gebiet"'+(initialTab==='gebiet'?'':' hidden')+'>'
   +'<div class="row wrap gap"><input type="search" id="mtPlaceQuery" placeholder="Besuchten Ort suchen …" class="grow"><button type="button" class="ui-btn ui-btn--secondary" id="mtLassoBtn">Gebiet auf Karte markieren</button></div>'
   +'<div id="mtAreaBox" class="mt-list"></div>'
   +'<div id="mtPlaceList" class="mt-list"></div>'
   +'</section>'
   +'<section class="mt-pane" data-mt-pane="ansichten"'+(initialTab==='ansichten'?'':' hidden')+'>'
   +'<div class="row wrap gap"><input type="text" id="mtViewName" placeholder="Name der Kartenansicht (z. B. Alpen 2026)" maxlength="60" class="grow"><button type="button" class="ui-btn ui-btn--primary" id="mtSaveView">Speichern</button></div>'
   +'<div id="mtViewList" class="mt-list"></div>'
   +'</section></div>'
  show('Kartenwerkzeuge',html)
  const body=document.querySelector('#body')
  body.querySelectorAll('[data-mt-tab]').forEach(btn=>{
   btn.onclick=()=>{
    const t=btn.dataset.mtTab
    body.querySelectorAll('[data-mt-tab]').forEach(b=>b.setAttribute('aria-selected',String(b===btn)))
    body.querySelectorAll('[data-mt-pane]').forEach(p=>{p.hidden=p.dataset.mtPane!==t})
   }
  })
  const renderCmp=()=>{
   const selA=body.querySelector('#mtYearA'),selB=body.querySelector('#mtYearB'),box=body.querySelector('#mtCmpStats')
   if(!selA||!selB||!box)return
   const c=compareYears(records,Number(selA.value),Number(selB.value))
   const sign=c.deltaMetres>=0?'+':''
   box.innerHTML='<div class="mt-kpi"><span>'+c.a.year+'</span><b>'+kmFmt(c.a.metres)+'</b><small>'+numFmt(c.a.tracks)+' Strecken</small></div>'
    +'<div class="mt-kpi"><span>'+c.b.year+'</span><b>'+kmFmt(c.b.metres)+'</b><small>'+numFmt(c.b.tracks)+' Strecken</small></div>'
    +'<div class="mt-kpi"><span>Differenz</span><b>'+sign+kmFmt(c.deltaMetres)+'</b><small>'+(c.deltaPct!=null?(sign+c.deltaPct+' %'):'—')+'</small></div>'
  }
  renderCmp()
  body.querySelector('#mtYearA')?.addEventListener('change',renderCmp)
  body.querySelector('#mtYearB')?.addEventListener('change',renderCmp)
  body.querySelector('#mtOverlay')?.addEventListener('click',()=>{
   startOverlay(Number(body.querySelector('#mtYearA').value),Number(body.querySelector('#mtYearB').value))
   document.querySelector('#modal')?.close()
  })
  body.querySelector('#mtSplit')?.addEventListener('click',()=>{
   startSplit(Number(body.querySelector('#mtYearA').value),Number(body.querySelector('#mtYearB').value))
   document.querySelector('#modal')?.close()
  })
  body.querySelector('#mtCmpClear')?.addEventListener('click',()=>{clearSplit();clearCompare();if(typeof say==='function')say('Vergleich beendet.')})
  const bindOp=(id,valId,kind)=>{
   const inp=body.querySelector('#'+id),out=body.querySelector('#'+valId)
   inp?.addEventListener('input',()=>{const v=Number(inp.value);if(out)out.textContent=Math.round(v*100)+' %';applyOpacity(kind,v)})
  }
  bindOp('mtOpTracks','mtValTracks','tracks');bindOp('mtOpHeat','mtValHeat','heat');bindOp('mtOpBld','mtValBld','buildings');bindOp('mtOpDop','mtValDop','dop')
  const renderPlaces=()=>{
   const q=body.querySelector('#mtPlaceQuery')?.value||'',list=body.querySelector('#mtPlaceList')
   if(!list)return
   const found=searchPlaces(records,q)
   if(!found.length){list.innerHTML='<p class="muted">Keine benannten Orte gefunden.</p>';return}
   list.innerHTML=found.map((p,i)=>'<div class="line spread"><span><b>'+esc(p.name)+'</b><small class="muted"> · '+p.count+'×</small></span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-mt-place="'+i+'">Anfliegen</button></div>').join('')
   list.querySelectorAll('[data-mt-place]').forEach(b=>b.onclick=()=>{
    const p=found[Number(b.dataset.mtPlace)]
    document.querySelector('#modal')?.close()
    map?.flyTo({center:[p.lon,p.lat],zoom:14.5,duration:1200})
   })
  }
  renderPlaces()
  body.querySelector('#mtPlaceQuery')?.addEventListener('input',renderPlaces)
  body.querySelector('#mtLassoBtn')?.addEventListener('click',()=>{document.querySelector('#modal')?.close();startLasso()})
  const areaBox=body.querySelector('#mtAreaBox')
  if(areaResult&&areaBox){
   areaBox.innerHTML='<div class="mt-area-head"><b>Gebietsauswahl:</b> '+numFmt(areaResult.tracks)+' Strecken ('+kmFmt(areaResult.metres)+') · '+numFmt(areaResult.visits)+' Aufenthalte</div>'
    +areaResult.hits.slice(0,25).map((r,i)=>'<div class="line spread"><span>'+esc(typeof label==='function'?label(r):(r.name||'Strecke'))+'</span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-mt-hit="'+i+'">Zeigen</button></div>').join('')
   areaBox.querySelectorAll('[data-mt-hit]').forEach(b=>b.onclick=()=>{
    const r=areaResult.hits[Number(b.dataset.mtHit)]
    document.querySelector('#modal')?.close()
    if(r?.pts?.[0])map?.flyTo({center:[r.pts[0][1],r.pts[0][0]],zoom:14,duration:1100})
   })
  }
  const renderViews=()=>{
   const list=body.querySelector('#mtViewList');if(!list)return
   const cur=Array.isArray(cfg?.mapViews)?cfg.mapViews:[]
   if(!cur.length){list.innerHTML='<p class="muted">Noch keine Kartenansichten gespeichert.</p>';return}
   list.innerHTML=cur.map(v=>'<div class="line spread"><span><b>'+esc(v.name)+'</b><small class="muted"> · Zoom '+v.zoom+'</small></span><span class="row gap"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-mt-go="'+esc(v.id)+'">Öffnen</button><button type="button" class="ui-btn ui-btn--ghost ui-btn--sm" data-mt-del="'+esc(v.id)+'">×</button></span></div>').join('')
   list.querySelectorAll('[data-mt-go]').forEach(b=>b.onclick=()=>{
    const v=cur.find(x=>x.id===b.dataset.mtGo);if(!v)return
    document.querySelector('#modal')?.close()
    map?.flyTo({center:[v.lng,v.lat],zoom:v.zoom,pitch:v.pitch||0,bearing:v.bearing||0,duration:1200})
   })
   list.querySelectorAll('[data-mt-del]').forEach(b=>b.onclick=()=>{
    cfg.mapViews=cur.filter(x=>x.id!==b.dataset.mtDel)
    if(typeof save==='function')save()
    renderViews()
   })
  }
  renderViews()
  body.querySelector('#mtSaveView')?.addEventListener('click',()=>{
   const inp=body.querySelector('#mtViewName')
   const c=map?.getCenter()
   const v=buildView(inp?.value,{lng:c?.lng,lat:c?.lat,zoom:map?.getZoom(),pitch:map?.getPitch(),bearing:map?.getBearing()},cfg)
   if(!v){if(typeof say==='function')say('Bitte einen Namen eingeben.');return}
   cfg.mapViews=[v,...(Array.isArray(cfg.mapViews)?cfg.mapViews:[])].slice(0,24)
   if(typeof save==='function')save()
   if(inp)inp.value=''
   renderViews()
   if(typeof say==='function')say('Kartenansicht gespeichert.')
  })
 }

 if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{if(e.target.closest('#mapTools'))open()})
 }
 const api={years,yearSummary,compareYears,filterByBounds,searchPlaces,buildView,open,clearCompare,clearSplit,startLasso}
 if(typeof module!=='undefined'&&module.exports)module.exports=api
 else root.MapTools=api
})(typeof window!=='undefined'?window:globalThis)
