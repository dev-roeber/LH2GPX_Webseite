'use strict'
let working=false,worker=null,halt=false
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const device=()=>Engine.adapt(navigator.deviceMemory||4,navigator.hardwareConcurrency||4,document.hidden||performance.memory?.usedJSHeapSize>performance.memory?.jsHeapSizeLimit*.65)
const loadRoute=async r=>r?.packed?{...r,pts:(await get(r.id,'geometry'))??(()=>{throw Error('Originalpunkte fehlen.')})(),packed:false}:r
async function cachedDays(list){
 if(!db||!records.length)return C.summary(list).map(d=>({...d,...Engine.summarize(d.items.map(Engine.metrics))}))
 const byDay=new Map(),old=new Map((await readAll('stats')).map(d=>[d.day,d])),changed=[],out=[]
 const zone=cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC'
 for(let r of list){
  const first=Engine.calendarDay(r.start,zone),last=Engine.calendarDay(r.end,zone)
  const rows=r.kind==='track'&&first!==last&&first!=='Undatiert'&&last!=='Undatiert'?Engine.splitTrack(await loadRoute(r),zone):[{...r,day:first}]
  for(const row of rows){if(!byDay.has(row.day))byDay.set(row.day,[]);byDay.get(row.day).push(row)}
 }
 for(let [day,items] of byDay){
  const key='6/'+zone+'/'+items.map(r=>r.id).join('/'),cache=old.get(day)
  let d=cache?.key===key?cache:{...Engine.summarize(items.map(r=>r.count?r:Engine.metrics(r))),key}
  if(d!==cache)changed.push(d)
  old.delete(day);out.push({...d,items})
 }
 if(changed.length||old.size)await tx('stats',true,o=>{for(let k of old.keys())o('stats').delete(k);for(let d of changed)o('stats').put(d,d.day)})
 return out.sort((a,b)=>b.day.localeCompare(a.day))
}
function summaryRow(r){
 if(r.pts.length<=256)return r
 const jump=Math.ceil((r.pts.length-1)/200),pts=[]
 for(let i=0;i<r.pts.length;i++)if(i%jump===0||i===r.pts.length-1||i&&Engine.gap(r.pts[i-1],r.pts[i])||i+1<r.pts.length&&Engine.gap(r.pts[i],r.pts[i+1]))pts.push(r.pts[i])
 const preview=Engine.spans(r.pts).map(part=>part.filter((_,i)=>i%jump===0||i===part.length-1))
 return {...r,packed:true,pts,preview}
}
const keys=n=>tx(n,false,o=>o(n).getAllKeys())
function busy(on){working=on;$('#close').disabled=on;modal.oncancel=e=>{if(working)e.preventDefault()}}
const elapsed=ms=>Math.round(ms/1000)+' s'
function diagnostics(job){
 return '<div class="facts">'+[['Dateien',job.i+' / '+job.files.length],['Punkte',num(job.points)],['Punkte/s',num(job.ms>0?job.points/(job.ms/1000):0,0)],['Einträge',num(job.count)],['Neu',num(job.fresh)],['Duplikate',num(job.duplicates)],['Ähnlich',num(job.similar)],['Zeitlücken',num(job.holes)],['Auffälligkeiten',num(job.flags)],['Metadaten',num(job.meta)],['Unbekannt',num(job.ignored)]].map(([k,v])=>'<span>'+k+'<b>'+v+'</b></span>').join('')+'</div><small>'+esc(job.status)+' · '+elapsed(job.ms)+' · '+num(job.bytes/1048576)+' MiB</small>'+
 (job.problem?'<p class="error">'+esc(job.problem)+'</p>':'')+(job.signatures.length?'<p>Unbekannte Felder: '+esc(job.signatures.join(' · '))+'</p>':'')
}
async function importDialog(){
 const job=await get('job','journal'),legacy=await get('pendingInfo')
 show('Daten importieren','<div id="progress"></div><div id="chooser" '+(job||legacy?'hidden':'')+'><div class="drop" id="drop"><h3>Google-Zeitachse oder GPX</h3><p>JSON, Takeout-ZIP oder GPX. Mehrfachauswahl möglich.</p><input id="files" type="file" multiple hidden accept=".gpx,.json,.zip"><button id="choose" class="primary">Dateien wählen</button></div><p>Für die Wiederaufnahme verbleiben die Originaldateien bis zum Abschluss oder Verwerfen lokal im Browser. Während der Prüfung kannst du pausieren.</p><a href="./#mehr">Anleitung zum Google-Export</a></div>')
 $('#choose').onclick=()=>$('#files').click();$('#files').onchange=e=>prepare([...e.target.files])
 let drop=$('#drop')
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');prepare([...e.dataTransfer.files])}
 if(job)staged(job)
 else if(legacy)staged({...legacy,files:Array(legacy.files),i:legacy.files,ready:true,legacy:true})
}
async function prepare(files){
 if(!files.length||working)return
 if(await get('job','journal'))return importDialog()
 if(files.some(f=>!/[.](gpx|zip|json)$/i.test(f.name)||/\.gpx$/i.test(f.name)&&f.size>33554432))throw Error('Bitte JSON, ZIP oder GPX bis 32 MiB pro GPX-Datei wählen.')
 const bytes=files.reduce((s,f)=>s+f.size,0),storage=await navigator.storage?.estimate?.()
 if(storage&&bytes>storage.quota-storage.usage)throw Error('Nicht genug lokaler Speicher für die Quelldateien.')
 const job={when:Date.now(),files:files.map(f=>f.name),bytes,i:0,skip:0,count:0,points:0,fresh:0,duplicates:0,similar:0,holes:0,flags:0,meta:0,ignored:0,signatures:[],ms:0,status:'Vorbereitet',ready:false}
 await tx(['pending','journal','queued'],true,o=>{const check=o('journal').get('job')
  check.onsuccess=()=>{
   if(check.result)return
   o('pending').clear();o('queued').clear();files.forEach((f,i)=>o('journal').put(f,i));o('journal').put(job,'job')}})
 await resumeImport(job)
}
async function resumeImport(job){
 if(working)return
 const task=async available=>{
 if(!available)throw Error('Ein anderer Tab importiert bereits.')
 const valid=await get('job','journal')
 if(!valid||valid.when!==job.when)return importDialog()
 job=valid
 busy(true);halt=false
 $('#chooser').hidden=true
 $('#progress').innerHTML='<div class="stack"><b id="msg"></b><label>Aktuelle Datei<progress id="fileBar"></progress></label><label>Gesamt<progress id="allBar"></progress></label><div id="diag"></div><button id="abort">Pausieren</button></div>'
 let tick=Date.now(),abort=null,lastUi=0
 const ui=(p=0,force=false)=>{
  if(!force&&performance.now()-lastUi<160)return
  lastUi=performance.now()
  $('#msg').textContent=job.files[job.i]||'Geprüft'
  $('#fileBar').value=p;$('#allBar').value=(job.i+p)/job.files.length;$('#diag').innerHTML=diagnostics(job)
 }
 $('#abort').onclick=()=>{halt=true;abort?.()}
 function check(){if(halt)throw Error('Pausiert')}
 const near=r=>[r.day,r.kind,r.start,Math.round(r.pts[0][0]*1000),Math.round(r.pts[0][1]*1000)].join('/')
 try{
  const known=new Set(records.map(r=>r.id)),seen=new Set(await keys('pending')),similar=new Set(records.map(near))
  job.status='Prüfung';job.problem=''
  async function stage(batch,sequence,p){
   check()
   const start=performance.now(),next={...job,skip:sequence,ms:job.ms+Date.now()-tick}
   tick=Date.now()
   await tx(['journal','pending','queued'],true,o=>{
    for(const r of batch){
     if(seen.has(r.id)){next.duplicates++;continue}
     seen.add(r.id);if(known.has(r.id))next.duplicates++;else{next.fresh++;if(similar.has(near(r)))next.similar++}
     similar.add(near(r));next.count++;next.points+=r.pts.length-(r.bridgePoint?1:0);next.holes+=r.gaps;next.flags+=r.anomalies
     const row=summaryRow(r);if(row.packed)o('queued').put(r.pts,r.id)
     o('pending').put(row,r.id)
    }
    o('journal').put(next,'job')
   })
   job=next;ui(p)
   const profile=device();if(performance.now()-start>180){profile.points=4000;profile.entries=64;profile.delay=65}
   await sleep(profile.delay);return profile
  }
  while(job.i<job.files.length){
   check();ui(0,true)
   const file=await get(job.i,'journal')
   if(!file)throw Error('Quelldatei fehlt. Vorschau verwerfen und neu auswählen.')
   if(/\.gpx$/i.test(job.files[job.i])){
    const list=C.gpx(await file.text())
    if(!list.length)throw Error('Keine GPX-Position gefunden.')
    for(let i=job.skip;i<list.length;){
     const rows=list.slice(i,i+30).map(Engine.metrics)
     for(let r of rows)r.id=await C.hash(r)
     i+=rows.length;await stage(rows,i,i/list.length)
    }
   }else{
    const final=await new Promise((ok,no)=>{
     worker=new Worker('import-worker.js')
     let writing=false
     abort=()=>{if(!writing)no(Error('Pausiert'))}
     worker.onerror=e=>no(Error(e.message||'Fehler im Import-Worker'))
     worker.onmessage=async({data:d})=>{
      try{
       if(d.error){job.signatures=Object.keys(d.unsupported||{});throw Error(d.error)}
       if(d.batch){writing=true;const profile=await stage(d.batch,d.sequence,d.progress);writing=false;check();worker.postMessage({ack:true,profile})}
       else if(d.complete)ok(d);else ui(d.progress)
      }catch(e){no(e)}
     }
     worker.postMessage({file,skip:job.skip,profile:device()})
    })
    worker.terminate();worker=null;abort=null;job.meta+=final.meta;job.ignored+=final.ignored;job.signatures.push(...Object.keys(final.unsupported))
   }
   job.i++;job.skip=0;await put('job',job,'journal')
  }
  job.status='Vorschau bereit';job.ready=true
 }catch(e){job.status=halt?'Pausiert':'Unterbrochen';job.problem=halt?'':e.message}
 finally{
  worker?.terminate();worker=null;job.ms+=Date.now()-tick;busy(false)
  try{await put('job',job,'journal')}finally{staged(job)}
 }
 }
 return navigator.locks?navigator.locks.request('lh2gpx-import',{ifAvailable:true},task):task(true)
}
function staged(job){
 $('#progress').innerHTML='<section class="stack"><h3>'+(job.ready?'Importvorschau':'Import fortsetzen')+'</h3>'+(job.legacy?'<p>Gesicherte Vorschau der Vorversion</p>':diagnostics(job))+(job.ready?'<p>Ähnliche Einträge bleiben erhalten. Exakte Duplikate werden beim Zusammenführen ausgelassen.</p><button class="primary" id="merge">Zusammenführen</button><button id="replace">Sammlung ersetzen</button>':'<p>Ab dem letzten Prüfpunkt. Die aktuelle Datei wird erneut gelesen, bereits gesicherte Einträge werden übersprungen.</p><button id="resume" class="primary">Fortsetzen</button>')+'<button id="diagExport">Diagnose als JSON</button><button id="discard">Vorschau verwerfen</button></section>'
 if($('#diagExport'))$('#diagExport').onclick=()=>extraJSON({...job,files:job.files.length,signatures:job.signatures},'LH2GPX-Importdiagnose.json')
 if($('#resume'))$('#resume').onclick=()=>resumeImport(job)
 async function commit(mode){
  if(working)return
  if(mode==='replace'&&(!job.count||!confirm('Alle bisherigen Wege und Tagesfotos ersetzen?')))return
  busy(true)
  try{
   const saved=job.legacy?await get('pendingInfo'):await get('job','journal')
   if(saved?.when!==job.when||mode!=='discard'&&!saved?.ready&&!job.legacy)throw Error('Vorschau geändert. Bitte neu öffnen.')
   const info={...job,files:job.files.length,mode}
   await tx(['pending','routes','prefs','photos','gallery','queued','geometry','journal','stats'],true,o=>{
    if(mode==='replace')for(const s of ['routes','photos','gallery','geometry','stats'])o(s).clear()
    if(mode!=='discard'){
     for(const [src,dest] of [['pending','routes'],['queued','geometry']]){
      const cursor=o(src).openCursor()
      cursor.onsuccess=()=>{
       const c=cursor.result
       if(!c){o(src).clear();return}
       if(mode==='merge'){
        const found=o(dest).getKey(c.key)
        found.onsuccess=()=>{if(found.result==null)o(dest).put(c.value,c.key);c.continue()}
       }else{o(dest).put(c.value,c.key);c.continue()}
      }
     }
     o('prefs').put([info,...log].slice(0,40),'history')
    }else{o('pending').clear();o('queued').clear()}
    o('journal').clear();o('prefs').delete('pendingInfo')
   })
   close();await reload();if(mode!=='discard')location.hash='karte';say(mode==='discard'?'Vorschau verworfen.':'Import abgeschlossen.')
  }finally{busy(false)}
 }
 for(let k of ['merge','replace','discard'])if($('#'+k))$('#'+k).onclick=()=>navigator.locks?navigator.locks.request('lh2gpx-import',()=>commit(k)):commit(k)
}
