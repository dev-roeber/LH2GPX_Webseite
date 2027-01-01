'use strict'
// Webkonto as the only data source for map, timeline and statistics.
// Loads simplified stretches year by year; full resolution only on demand.
const Cloud=(()=>{
 const opts={headers:{'X-Web1':'1'},cache:'no-store',redirect:'error'}
 let pending=null,loaded=null,state='unknown',zone='',generation=0,failed=false
 // Während eines Releases ist der Dienst rund 40 s weg: kurze Ausfälle überbrücken, statt Beispieldaten zu zeigen.
 const PAUSES=[1000,4000,12000,25000]
 const tz=()=>typeof cfg!=='undefined'&&cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC'
 function valid(version){
  if(version!==generation)throw new Error('Daten wurden inzwischen geändert. Bitte erneut laden.')
 }
 async function getWithSize(path,timeout=90000,version=generation,extSignal=null){
  for(let i=0;;i++){
   try{return await request(path,timeout,version,extSignal)}
   catch(e){
    const brief=e.brief||e instanceof TypeError&&(typeof navigator==='undefined'||navigator.onLine!==false)
    if(!brief||i>=PAUSES.length||extSignal?.aborted)throw e instanceof TypeError?Object.assign(Error('Das Webkonto ist gerade nicht erreichbar.'),{brief:true}):e
    await new Promise(ok=>setTimeout(ok,PAUSES[i]));valid(version)
   }
  }
 }
 async function request(path,timeout,version,extSignal){
  const toSig=AbortSignal.timeout(timeout)
  const signal=extSignal&&typeof AbortSignal.any==='function'?AbortSignal.any([toSig,extSignal]):(extSignal||toSig)
  const res=await fetch('/api/v1/'+path,{...opts,signal})
  valid(version)
  if(res.status===401){state='guest';if(typeof LH2GPX!=='undefined'&&LH2GPX.user)setTimeout(retry);throw Object.assign(Error('Bitte im Webkonto anmelden.'),{guest:true})}
  if(!res.ok)throw Object.assign(Error('Webkonto-Daten konnten nicht geladen werden ('+res.status+').'),{brief:[502,503,504].includes(res.status)})
  const text=await res.text()
  valid(version)
  const data=JSON.parse(text)
  valid(version)
  return {data,bytes:text.length}
 }
 async function get(path,timeout=90000,version=generation,extSignal=null){return (await getWithSize(path,timeout,version,extSignal)).data}
 const fmtNum=n=>Number(n||0).toLocaleString('de-DE')
 const fmtBytes=b=>b>=1048576?(b/1048576).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})+' MB':b>=1024?Math.round(b/1024)+' KB':b+' B'
 const fmtRate=(b,ms)=>{const s=Math.max(0.2,ms/1000);const bps=b/s;return bps>=1048576?(bps/1048576).toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})+' MB/s':Math.round(bps/1024)+' KB/s'}
 const label=s=>s==='gpx'?'GPX':s==='google'||s==='mixed'?'Google':'Tracker'
 // Der Server glättet den Aufstieg. Der Abstieg folgt daraus und aus dem Höhenunterschied, sonst zählte er jedes Messrauschen mit.
 function falls(p,up){const a=p[0]?.[3],b=p.at(-1)?.[3];return p.length>1&&up!=null&&a!=null&&b!=null?{down:Math.max(0,Math.round(up-(b-a)))}:{}}
 function track(row,names){
  const [id,segment,first,last,start,end,m,up,count,source,pts]=row
  const p=pts.map(q=>[q[0],q[1],q[2],q[3]])
  const kind=p.length===1?'visit':'track'
  const r=Engine.metrics(Core.record(kind,p,kind==='visit'?'GPS-Punkt':source==='gpx'?'Track':'Standortverlauf',label(source),start,end))
  return Object.assign(r,{id:'cloud:'+id+':'+segment+':'+first,cloud:{track:id,segment,first,last},m:kind==='track'?m:0,up,count,...falls(p,up),...(kind==='track'&&names?.[id]?{title:names[id]}:{})})
 }
 function event(row){
  const [id,seq,kind,start,end,lat,lon,lat2,lon2,name,mode,metres,source]=row
  const pts=[[lat,lon,start,null],...(kind==='activity'&&lat2!=null?[[lat2,lon2,end,null]]:[])]
  const r=kind==='visit'?Core.record('visit',pts,name||'Aufenthalt',label(source),start,end):Core.record('activity',pts,mode||'Aktivität',label(source),start,end,metres||0,mode||'Aktivität')
  return Object.assign(Engine.metrics(r),{m:r.m,id:'cloud:'+id+':e'+seq,cloud:{track:id,event:seq}})
 }
 async function fetchAll(first,version){
  let hasAcct=false
  try{hasAcct=localStorage.getItem('lh2gpx-acct')==='1'}catch{}
  if(!hasAcct&&typeof LH2GPX!=='undefined'&&LH2GPX.ready){
   await LH2GPX.ready.catch(()=>{})
   valid(version)
   if(LH2GPX.signedIn===false){state='guest';throw Object.assign(Error('Bitte im Webkonto anmelden.'),{guest:true})}
  }
  valid(version)
  const years=await get('records?tz='+encodeURIComponent(zone),30000)
  state='account'
  if(typeof document!=='undefined')document.dispatchEvent(new CustomEvent('lh2gpx:cloud',{detail:{state}}))
  const kit=typeof LH2GPXKit!=='undefined'?LH2GPXKit.activity:null
  const started=Date.now()
  const act=years.length&&kit?kit.start('cloud-sync',{
   title:'Webkonto-Abgleich',
   steps:['Kontostand','Jahre laden','Aufbereiten','Bereit'],
   phase:0,ratio:0.06,
   detail:years.length+' '+(years.length===1?'Jahr':'Jahre')+' im Webkonto gefunden …',
   meta:[['Jahre',years.length],['Zeitzone',zone]]
  }):null
  const out=[]
  let trackCount=0,eventCount=0,pointCount=0,totalBytes=0,shown=false
  const missing=[]
  try{
   for(const [i,[year]] of years.entries()){
    const elapsed=Math.max(1,Date.now()-started)
    act?.update({
     phase:1,
     ratio:(i+0.15)/Math.max(1,years.length),
     detail:'Lade Jahr '+year+' ('+(i+1)+' von '+years.length+')'+(totalBytes?' · '+fmtRate(totalBytes,elapsed):'')+' …',
     meta:[
      ['Jahr',year+' ('+(i+1)+'/'+years.length+')'],
      ['Strecken',fmtNum(trackCount)],
      ['Punkte',fmtNum(pointCount)],
      ['Ereignisse',fmtNum(eventCount)],
      ['Datenmenge',fmtBytes(totalBytes)],
      ...(totalBytes?[['Tempo',fmtRate(totalBytes,elapsed)]]:[])
     ]
    })
    let got
    try{got=await getWithSize('records/'+year+'?tz='+encodeURIComponent(zone))}
    catch(e){ // Ein kaputtes Jahr darf nicht alle anderen mitreißen. Ist der Dienst ganz weg, hilft Weitermachen nicht.
     if(e.guest||e.brief||version!==generation)throw e
     missing.push([year,e]);if(missing.length===years.length)throw e
     continue
    }
    const {data,bytes}=got
    totalBytes+=bytes
    for(const row of data.tracks){
     out.push(track(row,data.names));trackCount++
     pointCount+=Number(row[8]||row[10]?.length||0)
    }
    for(const row of data.events){out.push(event(row));eventCount++}
    const elapsedAfter=Math.max(1,Date.now()-started)
    const ptsRate=Math.round(pointCount/(elapsedAfter/1000))
    act?.update({
     phase:i+1<years.length?1:2,
     ratio:Math.min(0.96,(i+1)/Math.max(1,years.length)),
     detail:i+1<years.length
      ?'Jahr '+year+' geladen · '+fmtNum(pointCount)+' Punkte ('+fmtRate(totalBytes,elapsedAfter)+')'
      :'Bereite Karte und Statistiken auf ('+fmtNum(pointCount)+' Punkte) …',
     meta:[
      ['Geladen',(i+1)+' / '+years.length+' Jahre'],
      ['Strecken',fmtNum(trackCount)],
      ['Punkte',fmtNum(pointCount)],
      ['Ereignisse',fmtNum(eventCount)],
      ['Datenmenge',fmtBytes(totalBytes)],
      ['Tempo',fmtRate(totalBytes,elapsedAfter)+' · '+fmtNum(ptsRate)+' Pkt/s']
     ]
    })
    if(!shown&&years.length>1){shown=true;first(out.slice())}
   }
   const totalMs=Math.max(1,Date.now()-started)
   if(missing.length){
    const list=missing.map(([y])=>y||'ohne Datum').join(', ')
    act?.fail('Nicht geladen: '+list+'. '+missing[0][1].message)
    if(typeof say==='function')say('Diese Jahre fehlen gerade: '+list+'. Bitte Seite später neu laden.')
   }else act?.done('Alle Webkonto-Daten synchronisiert.',[
    ['Jahre',years.length],
    ['Strecken',fmtNum(trackCount)],
    ['Punkte',fmtNum(pointCount)],
    ['Ereignisse',fmtNum(eventCount)],
    ['Datenmenge',fmtBytes(totalBytes)],
    ['Ø Tempo',fmtRate(totalBytes,totalMs)]
   ],4500)
  }catch(e){
   act?.fail(e.message||'Laden aus dem Webkonto unterbrochen.')
   throw e
  }
  return out
 }
 // Newest year first: the page renders as soon as it arrived, older years follow
 // in the background and trigger Cloud.onupdate. Cached; clear() after changes.
 function records(){
  if(zone!==tz()){api.clear();zone=tz()}
  if(loaded)return Promise.resolve(loaded)
  const version=generation
  failed=false
  pending??=new Promise((ok,no)=>{
   let sent=false
   fetchAll(part=>{valid(version);sent=true;ok(part)},version).then(all=>{valid(version);loaded=all;if(sent)Cloud.onupdate?.();else ok(all)})
    .catch(e=>{if(version!==generation){ok([]);return}pending=null
     // Neuestes Jahr wird schon angezeigt: fehlende ältere Jahre nicht still verschlucken.
     if(sent){if(typeof say==='function')say('Ältere Jahre konnten nicht geladen werden. '+e.message+' Bitte Seite neu laden.');return}
     if(e.guest)ok([]);else{failed=true;no(e)}})
  })
  return pending
 }
 // road: für die Karte auf Straßen gelegt, mit mehr Punkten dazwischen. road am Ergebnis = gemessene Strecke in Metern.
 async function full(r,signal=null,road=false){
  const c=r?.cloud
  road=road&&r.kind==='track'&&typeof cfg!=='undefined'&&cfg.roads!==false
  if(!c||c.event!=null||r.pts.length>=r.count&&!road)return r
  const pts=await get('tracks/'+encodeURIComponent(c.track)+'/points?segment='+c.segment+'&first='+c.first+'&last='+c.last+(road?'&roads=true':''),90000,generation,signal)
  return {...r,pts,packed:false,...(road&&pts.length>r.count?{road:r.m}:{})}
 }
 const api={records,full,clear:()=>{generation++;pending=loaded=null},onupdate:null,state:()=>state,failed:()=>failed,complete:()=>!!loaded}
 /* Anmeldung erst nach dem ersten Abruf erkannt (401 vorher): einmal neu laden statt leer bleiben */
 if(typeof document!=='undefined')document.addEventListener('lh2gpx:account',e=>{
  if(state==='guest'&&e.detail?.user)retry()
 })
 let retried=false
 function retry(){if(retried)return;retried=true;state='unknown';api.clear();setTimeout(()=>api.onupdate?.(),400)}
 return api
})()
