'use strict'
let wake=null,token=0,cut=false,writing=Promise.resolve(),gpsBusy=false,gpsRelease=null,gpsLine=null,gpsLon=null
// A lock covers the entire draft, including a paused recording. Reload the
// authoritative journal after acquiring it, never continue a stale tab snapshot.
async function ownGPS(){
 if(gpsRelease)return true
 if(!navigator.locks){say('GPS-Aufnahme benötigt Web Locks zur sicheren Speicherung.');return false}
 return new Promise((ok,no)=>{
  navigator.locks.request('lh2gpx-gps',{ifAvailable:true},async lock=>{
   if(!lock){say('Ein anderer Tab verwaltet die GPS-Aufnahme.');ok(false);return}
   const hold=new Promise(resolve=>gpsRelease=resolve)
   try{draft=await restoreGPS();ok(true);await hold}
   catch(e){gpsRelease=null;no(e)}
  }).catch(no)
 })
}
function releaseGPS(){const release=gpsRelease;gpsRelease=null;release?.()}

async function restoreGPS(){
 const d=await get('draft')
 if(!d)return null
 if(!d.version){
  if(!gpsRelease)return d
  const next={version:2,mode:d.mode,n:0,skips:0,breaks:0}
  await tx(['gps','prefs'],true,o=>{
   o('gps').clear()
   for(let seg of d.segs)seg.forEach((p,i)=>o('gps').put({p,start:i===0},++next.n))
   o('prefs').put(next,'draft')
  })
  return {...next,segs:d.segs}
 }
 d.segs=[]
 for(let a of await readAll('gps')){
  if(a.start||!d.segs.length)d.segs.push([])
  d.segs.at(-1).push(a.p)
 }
 return d
}
function journal(point){
 const {segs,...state}=draft
 return tx(['prefs','gps'],true,o=>{
  o('prefs').put(state,'draft')
  if(point)o('gps').put(point,state.n)
 })
}
function session(increment){
 const b=$('#session');b.hidden=!draft;document.documentElement.style.setProperty('--session',draft?'60px':'0px')
 if(!increment||!draft){map.resize();liveParts=[];drawLive();gpsLine=null;gpsLon=null
  if(!draft){b.innerHTML='';return}
  for(let s of draft.segs)if(s.length)for(const part of Engine.spans(s)){
   gpsLine=part.map(ll);liveParts.push(gpsLine);gpsLon=part.at(-1)[1]
  }
 }else{
  const {p,start}=increment
  if(start||!gpsLine){gpsLon=p[1];gpsLine=[[gpsLon,p[0]]];liveParts.push(gpsLine)}
  else{gpsLon+=Engine.wrap(p[1]-gpsLon);gpsLine.push([gpsLon,p[0]])}
 }
 drawLive();b.innerHTML='<button id="signal">'+(watch==null?'Pausiert':document.hidden?'Unterbrochen':auto?'Auto-Pause':'GPS')+' · '+draft.n+'</button><button id="pause">'+(watch==null?'Fortsetzen':'Pause')+'</button><button class="ui-btn ui-btn--secondary" id="finish">Sichern</button><button class="ui-btn ui-btn--secondary" id="dropGPS" aria-label="Aufnahme verwerfen">×</button>'
 $('#signal').onclick=()=>show('GPS-Journal',facts([['Punkte',draft.n],['Abschnitte',draft.segs.length],['Verworfen',draft.skips],['Tabwechsel',draft.breaks],['Genauigkeit',draft.accuracy!=null?'± '+num(draft.accuracy)+' m':'–'],['Display aktiv',wake&&!wake.released?'Ja':'Nicht zugesichert']])+'<p>'+esc(draft.status||'Warte auf GPS')+'</p><p>Lass die Seite geöffnet und den Bildschirm an. Wir überspringen alte Messungen, große Sprünge und Punkte mit mindestens 80 m Ungenauigkeit. Nach einer Pause beginnt ein neuer Abschnitt.</p>')
 $('#pause').onclick=()=>watch==null?startWatch():pauseGPS()
 $('#finish').onclick=()=>finishGPS(false)
 $('#dropGPS').onclick=()=>{if(confirm('Aufnahme verwerfen?'))finishGPS(true)}
}
function pauseGPS(){
 token++
 if(watch!=null)navigator.geolocation.clearWatch(watch)
 watch=null;auto=false;wake?.release().catch(()=>{});wake=null;session()
}
async function screenOn(){
 if(document.hidden||watch==null||!navigator.wakeLock)return
 const id=token
 try{
  const w=await navigator.wakeLock.request('screen')
  if(token!==id||document.hidden)await w.release();else wake=w
 }catch{say('Display kann automatisch ausgehen. Bitte wach halten.')}
}
function enqueueGPS(fn){
 writing=writing.then(fn).catch(async e=>{pauseGPS();draft=await restoreGPS();session();fail(e)})
}
async function accept(pos){
 const {latitude,longitude,altitude,accuracy}=pos.coords,p=[latitude,longitude,Math.round(pos.timestamp),altitude]
 const prev=draft.segs.at(-1)?.at(-1)
 const reason=Engine.quality(prev,p,accuracy)
 draft.accuracy=accuracy
 if(reason){draft.skips++;draft.status=reason;return journal()}
 if(!cut&&prev&&C.meters(prev,p)<Math.max(cfg.gap,accuracy*.45)){
  if(cfg.autoPause&&p[2]-prev[2]>=60000&&!auto){auto=true;draft.status='Stillstand';await journal();session()}
  return
 }
 const start=cut||auto||!prev||Engine.gap(prev,p)
 if(start)draft.segs.push([])
 auto=cut=false;draft.segs.at(-1).push(p);draft.n++;draft.status='Gesichert · '+clock(p[2])
 await journal({p,start});session({p,start});locate(latlon(p))
}
async function startWatch(){
 if(gpsBusy||watch!=null)return
 if(!navigator.geolocation)return say('Standortzugriff nicht verfügbar.')
 gpsBusy=true
 try{
  await writing
  if(!await ownGPS())return
  draft??={segs:[],version:2,n:0,skips:0,breaks:0,mode:cfg.mode}
  cut=true;await journal();drawMap(false)
  const id=++token
  watch=navigator.geolocation.watchPosition(pos=>{
   if(token===id&&!document.hidden)enqueueGPS(()=>accept(pos))
  },e=>{if(token===id){gpsError(e);if(e.code===1)pauseGPS()}},gpsOpts)
  screenOn();session()
 }finally{gpsBusy=false}
}
document.addEventListener('visibilitychange',()=>{
 if(watch==null)return
 if(document.hidden)enqueueGPS(async()=>{if(!draft)return;cut=true;draft.breaks++;draft.status='Tab ausgeblendet';await journal()})
 else{pauseGPS();startWatch()}
})
$('#record').onclick=()=>{
 if(draft)return $('#signal').click()
 show('GPS-Aufnahme','<p>Der Browser fragt nach deinem Standort und hält das Display nach Möglichkeit aktiv. Bei Bildschirmsperre oder Tabwechsel entstehen Lücken. Nach einem Neustart kannst du die lokal gesicherten Punkte fortsetzen oder speichern.</p><button id="startGPS" class="ui-btn ui-btn--primary">Aufnahme starten</button>')
 $('#startGPS').onclick=()=>{close();startWatch()}
}
async function finishGPS(discard){
 if(gpsBusy)return
 gpsBusy=true
 try{
  if(!await ownGPS())return
  pauseGPS();await writing
  if(!draft){releaseGPS();session();return say('Keine offene GPS-Aufnahme.')}
  const routes=discard?[]:draft.segs.filter(s=>s.length).map(s=>Engine.metrics(C.record(s.length>1?'track':'visit',s,draft.mode,'GPS',null,null,0,draft.mode)))
  if(!discard&&!routes.length)return say('Noch keine GPS-Punkte.')
  // Recordings go straight into the Webkonto; the local draft is only removed after a successful upload.
  if(routes.length){say('GPS-Aufnahme wird im Webkonto gespeichert …');await MyData.send(new Blob([C.exportXML(routes).xml],{type:'application/gpx+xml'}))}
  await tx(['prefs','gps'],true,o=>{o('prefs').delete('draft');o('gps').clear()})
  draft=null;releaseGPS();session();Cloud.clear();await reload()
  if(routes.length)say('GPS-Aufnahme im Webkonto gespeichert.')
 }finally{gpsBusy=false}
}
// Erst starten, wenn alle defer-Skripte (auch mapx.js) geladen sind.
if(document.readyState==="complete")init();else addEventListener("DOMContentLoaded",init,{once:true})
