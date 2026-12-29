'use strict'
let working=false,worker=null,halt=false
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const device=()=>Engine.adapt(navigator.deviceMemory||4,navigator.hardwareConcurrency||4,document.hidden||performance.memory?.usedJSHeapSize>performance.memory?.jsHeapSizeLimit*.65)
const loadRoute=async(r,road=false)=>r?.cloud?Cloud.full(r,null,road):r?.packed?{...r,pts:(await get(r.id,'geometry'))??(()=>{throw Error('Originalpunkte fehlen.')})(),packed:false}:r
async function cachedDays(list){
 if(!db||!records.length||heightView.size)return C.summary(list).map(d=>({...d,...Engine.summarize(d.items.map(Engine.metrics))}))
 let yieldAt=performance.now()
 const byDay=new Map(),old=new Map((await readAll('stats')).map(d=>[d.day,d])),changed=[],out=[]
 const zone=cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC'
 for(let r of list){
  const first=Engine.calendarDay(r.start,zone),last=Engine.calendarDay(r.end,zone)
  const rows=r.kind==='track'&&first!==last&&first!=='Undatiert'&&last!=='Undatiert'?Engine.splitTrack(r.cloud?r:await loadRoute(r),zone):[{...r,day:first}]
  for(const row of rows){if(!byDay.has(row.day))byDay.set(row.day,[]);byDay.get(row.day).push(row)}
  if(performance.now()-yieldAt>18){await sleep(0);yieldAt=performance.now()}
 }
 for(let [day,items] of byDay){
  const key='7/'+zone+'/'+items.map(r=>r.id).join('/'),cache=old.get(day)
  let d=cache?.key===key?cache:{...Engine.summarize(items.map(r=>r.count?r:Engine.metrics(r))),key}
  if(d!==cache)changed.push(d)
  old.delete(day);out.push({...d,items})
  if(performance.now()-yieldAt>18){await sleep(0);yieldAt=performance.now()}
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
 // Browser-only imports are retired: everything goes to the Webkonto.
 if(typeof MyData!=='undefined')return MyData.cloud()
 if(working)return say('Import läuft. Bitte diesen Tab geöffnet lassen.')
 const job=await get('job','journal'),legacy=await get('pendingInfo')
 if(working)return
 show('Daten importieren','<div id="progress"></div><div id="chooser" '+(job||legacy?'hidden':'')+'><div class="drop" id="drop"><h3>Google-Zeitachse oder GPX</h3><p>JSON, Takeout-ZIP oder GPX. Mehrfachauswahl möglich.</p><input id="files" type="file" multiple hidden accept=".gpx,.json,.zip"><button id="choose" class="ui-btn ui-btn--primary">Dateien wählen</button></div><p>Du kannst die Prüfung pausieren. Die Dateien bleiben im Browser, bis du den Import abschließt oder verwirfst.</p><div id="toCloud" class="to-cloud" hidden><p><b>Oder direkt ins Webkonto:</b> Die Datei wird an den LH2GPX-Server geschickt und ist danach auf allen deinen Geräten da.</p><button class="ui-btn ui-btn--secondary" id="cloudUpload">Direkt ins Webkonto hochladen</button></div><a href="./#mehr">Anleitung zum Google-Export</a></div>')
 MyData.cloudReady().then(ok=>{const box=$('#toCloud');if(ok&&box?.isConnected){box.hidden=false;$('#cloudUpload').onclick=()=>MyData.cloud()}})
 $('#choose').onclick=()=>$('#files').click();$('#files').onchange=e=>{const list=[...e.target.files];e.target.value='';prepare(list)}
 let drop=$('#drop')
 drop.ondragover=e=>{e.preventDefault();drop.classList.add('drag')};drop.ondragleave=()=>drop.classList.remove('drag');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('drag');prepare([...e.dataTransfer.files])}
 if(job)staged(job)
 else if(legacy)staged({...legacy,files:Array(legacy.files),i:legacy.files,ready:true,legacy:true})
}
// Copy file-backed blobs in bounded binary blocks. WebKit may stall when a
// selected File is persisted directly. The journal never marks an incomplete
// source as resumable, and all later reads use the durable local blocks.
const sourceKey=(job,i,n)=>'source/'+job.when+'/'+i+'/'+n
const sourceBlock=4*1024*1024
async function prepare(files){
 if(!files.length||working)return
 if(await get('job','journal'))return importDialog()
 if(files.some(f=>!/[.](gpx|zip|json)$/i.test(f.name)||/\.gpx$/i.test(f.name)&&f.size>33554432))throw Error('Bitte JSON, ZIP oder GPX bis 32 MiB pro GPX-Datei wählen.')
 const bytes=files.reduce((s,f)=>s+f.size,0),storage=await navigator.storage?.estimate?.()
 if(working)return
 if(storage&&bytes>storage.quota-storage.usage)throw Error('Nicht genug lokaler Speicher für die Quelldateien.')
 const job={when:Date.now(),files:files.map(f=>f.name),bytes,i:0,skip:0,count:0,points:0,fresh:0,duplicates:0,similar:0,holes:0,flags:0,meta:0,ignored:0,signatures:[],ms:0,status:'Quelldateien sichern',copying:true,ready:false}
 busy(true);$('#chooser').hidden=true;$('#progress').innerHTML='<div class="stack"><b id="sourceStatus">Quelldateien werden lokal gesichert …</b><progress id="sourceBar" value="0" max="'+Math.max(1,bytes)+'"></progress><small>Bitte den Tab geöffnet lassen.</small></div>'
 let owns=false,copied=0
 try{
  const task=async available=>{
   if(!available)throw Error('Ein anderer Tab importiert bereits.')
   await tx(['pending','journal','queued'],true,o=>{const check=o('journal').get('job');check.onsuccess=()=>{if(check.result)return;owns=true;o('pending').clear();o('queued').clear();o('journal').put(job,'job')}})
   if(!owns)throw Error('Eine andere Importvorschau existiert bereits.')
   // Every chunk write verifies ownership in the same transaction. An old tab
   // cannot add blocks after another tab has discarded its incomplete copy.
   async function write(key,value){
    let valid=false
    await tx('journal',true,o=>{const store=o('journal'),req=store.get('job');req.onsuccess=()=>{if(req.result?.when!==job.when)return;valid=true;store.put(value,key)}})
    if(!valid)throw Error('Importvorschau wurde zwischenzeitlich verworfen.')
   }
   for(let i=0;i<files.length;i++){
    const f=files[i],chunks=Math.ceil(f.size/sourceBlock)
    for(let n=0;n<chunks;n++){
     const block=await f.slice(n*sourceBlock,(n+1)*sourceBlock).arrayBuffer()
     await write(sourceKey(job,i,n),block);copied+=block.byteLength;$('#sourceBar').value=copied
    }
    await write(i,{kind:'chunk-source-v1',job:job.when,index:i,name:f.name,size:f.size,blockSize:sourceBlock,chunks})
   }
   await write('job',{...job,copying:false,status:'Vorbereitet'});job.copying=false;job.status='Vorbereitet'
  }
  if(navigator.locks)await navigator.locks.request('lh2gpx-import',{ifAvailable:true},task);else await task(true)
 }catch(e){if(owns){job.problem=e.message;job.status='Quelldateien unvollständig';await tx('journal',true,o=>{const store=o('journal'),req=store.get('job');req.onsuccess=()=>{if(req.result?.when===job.when)store.put(job,'job')}})}else{ $('#chooser').hidden=false;$('#progress').textContent=e.message;return }}
 finally{busy(false)}
 if(job.copying){const saved=await get('job','journal');if(saved?.when===job.when)staged(saved);else importDialog();return}
 await resumeImport(job)
}
async function resumeImport(job){
 if(working)return
 const task=async available=>{
 if(!available)throw Error('Ein anderer Tab importiert bereits.')
 const valid=await get('job','journal')
 if(!valid||valid.when!==job.when||valid.copying)return importDialog()
 job=valid
 busy(true);halt=false
 $('#chooser').hidden=true
 $('#progress').innerHTML='<div class="stack"><b id="msg"></b><label>Aktuelle Datei<progress id="fileBar"></progress></label><label>Gesamt<progress id="allBar"></progress></label><div id="diag"></div><button class="ui-btn ui-btn--secondary" id="abort">Pausieren</button></div>'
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
    let input=file
    if(file.kind==='chunk-source-v1'){const blocks=[];for(let n=0;n<file.chunks;n++){const block=await get(sourceKey(job,job.i,n),'journal');if(!(block instanceof ArrayBuffer))throw Error('Quelldateiblock fehlt.');blocks.push(block)}input=new Blob(blocks)}
    const list=C.gpx(await input.text())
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
    worker.terminate();worker=null;abort=null;job.meta+=final.meta;job.ignored+=final.ignored;job.signatures=[...new Set([...job.signatures,...Object.keys(final.unsupported)])]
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
 $('#progress').innerHTML='<section class="stack"><h3>'+(job.ready?'Importvorschau':job.copying?'Quelldateien unvollständig':'Import fortsetzen')+'</h3>'+(job.legacy?'<p>Gesicherte Vorschau der Vorversion</p>':diagnostics(job))+(job.ready?'<p>Ähnliche Einträge bleiben erhalten. Exakte Duplikate werden beim Zusammenführen ausgelassen.</p><button class="ui-btn ui-btn--primary" id="merge">Zusammenführen</button><button class="ui-btn ui-btn--secondary" id="replace">Sammlung ersetzen</button>':job.copying?'<p>Die Originaldateien wurden nicht vollständig gesichert. Bitte Vorschau verwerfen und Dateien erneut wählen.</p>':'<p>Wir lesen die letzte Datei noch einmal und überspringen alles, was schon gespeichert ist.</p><button id="resume" class="ui-btn ui-btn--primary">Fortsetzen</button>')+'<button class="ui-btn ui-btn--secondary" id="diagExport">Diagnose als JSON</button><button class="ui-btn ui-btn--secondary" id="discard">Vorschau verwerfen</button></section>'
 if($('#diagExport'))$('#diagExport').onclick=()=>extraJSON({...job,files:job.files.length,signatures:job.signatures},'LH2GPX-Importdiagnose.json')
 if($('#resume'))$('#resume').onclick=()=>resumeImport(job)
 const controls=Array.from($('#progress').querySelectorAll('button'))
 const status=document.createElement('div')
 status.className='commit-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.hidden=true
 const label=document.createElement('b'),bar=document.createElement('progress'),hint=document.createElement('small')
 status.append(label,bar,hint)
 const first=$('#merge')||$('#discard');first.before(status)
 function update(message,n,total){
  status.hidden=false;label.textContent=message
  if(total>0){bar.max=total;bar.value=Math.min(n,total);hint.textContent=num(n,0)+' / '+num(total,0)+' Einträge verarbeitet'}
  else{bar.removeAttribute('value');hint.textContent='Bitte den Tab geöffnet lassen.'}
 }
 async function commit(mode){
  if(working)return
  if(mode==='replace'&&(!job.count||!confirm('Alle bisherigen Wege und Tagesfotos ersetzen?')))return
  busy(true);controls.forEach(b=>b.disabled=true);status.classList.remove('error');bar.hidden=false
  update('Importabschluss wird vorbereitet …',0,0)
  let saved=false
  try{
   // Paint feedback before opening an expensive IndexedDB transaction.
   await sleep(50)
   const task=async lock=>{
    if(!lock)throw Error('In einem anderen Tab läuft ein Import. Beende ihn dort und versuche es erneut.')
    await commitStaged(job,mode,(n,total)=>update(mode==='discard'?'Vorschau wird verworfen …':'Sammlung wird gespeichert …',n,total))
    saved=true
   }
   if(navigator.locks)await navigator.locks.request('lh2gpx-import',{ifAvailable:true},task)
   else await task(true) // The journal check and all writes share one atomic transaction.
   update('Gespeichert. Sammlung wird aufgebaut …',0,0)
   await reload()
   close();if(mode!=='discard')location.hash='karte'
   say(mode==='discard'?'Vorschau verworfen.':'Import abgeschlossen.')
  }catch(e){
   status.classList.add('error');update(saved?'Gespeichert – Ansicht konnte nicht aufgebaut werden. Bitte Seite neu laden.':'Import nicht übernommen. Vorschau bleibt erhalten.',0,0)
   bar.hidden=true;hint.textContent=e?.message||String(e)
   if(saved){controls.forEach(b=>b.hidden=true)}
   status.scrollIntoView({block:'nearest'})
  }finally{busy(false);controls.forEach(b=>b.disabled=false)}
 }
 for(const k of ['merge','replace','discard'])if($('#'+k))$('#'+k).onclick=()=>commit(k)
}
// Batch reads/writes within one IndexedDB transaction, without per-record
// getKey/cursor round-trips. The journal and history are validated inside that
// transaction. Abort rolls back every write, including replacement and cleanup.
function commitStaged(job,mode,progress=()=>{}){
 return new Promise((resolve,reject)=>{
  const t=db.transaction(['pending','routes','prefs','photos','gallery','queued','geometry','journal','stats'],'readwrite')
  const store=n=>t.objectStore(n)
  let error=null,done=0,total=0
  function stop(e){error=e;try{t.abort()}catch{}}
  function on(req,fn){req.onsuccess=()=>{try{fn(req.result)}catch(e){stop(e)}};return req}
  t.onabort=()=>reject(error||t.error||Error('Speichern abgebrochen.'))
  t.oncomplete=()=>resolve()
  on(store(job.legacy?'prefs':'journal').get(job.legacy?'pendingInfo':'job'),saved=>{
   if(saved?.when!==job.when||mode!=='discard'&&!saved?.ready&&!job.legacy)throw Error('Vorschau geändert. Bitte neu öffnen.')
   function cleanup(){
    store('pending').clear();store('queued').clear();store('journal').clear();store('prefs').delete('pendingInfo')
   }
   if(mode==='discard'){cleanup();return}
   on(store('pending').count(),a=>on(store('queued').count(),b=>{
    if(!a&&mode==='replace')throw Error('Leere Vorschau: Sammlung wird nicht gelöscht.')
    if(mode==='replace')for(const s of ['routes','photos','gallery','geometry','stats'])store(s).clear()
    total=a+b;progress(done,total)
    function copy(src,dest,limit,next){
     const from=store(src),to=store(dest)
     on(mode==='merge'?to.getAllKeys():from.getAllKeys(IDBKeyRange.only(''),1),existing=>{
      const known=new Set(mode==='merge'?existing:[])
      function page(after){
       const range=after===undefined?undefined:IDBKeyRange.lowerBound(after,true)
       on(from.getAllKeys(range,limit),keys=>{
        if(!keys.length){next();return}
        on(from.getAll(range,limit),values=>{
         if(keys.length!==values.length)throw Error('Inkonsistente Vorschau.')
         for(let i=0;i<keys.length;i++)if(!known.has(keys[i]))to.put(values[i],keys[i])
         done+=keys.length;progress(done,total)
         page(keys.at(-1))
        })
       })
      }
      page()
     })
    }
    copy('pending','routes',128,()=>copy('queued','geometry',8,()=>{
     on(store('prefs').get('history'),history=>{
      const info={...saved,files:job.files.length,mode}
      store('prefs').put([info,...(Array.isArray(history)?history:[])].slice(0,40),'history')
      cleanup()
     })
    }))
   }))
  })
 })
}

// Only derive a temporary view. Never rewrite browser originals or send data on startup.
const heightView=new Map()
async function estimateHeights(points,signal){
 const groups=new Map(),output=points.slice()
 points.forEach((p,i)=>{
  if(p[3]!=null)return
  const key=Math.floor(p[0])+','+Math.floor(p[1])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(i)
 })
 for(const ids of groups.values())for(let i=0;i<ids.length;i+=2048){
  const block=ids.slice(i,i+2048)
  const res=await fetch('/api/v1/elevation',{method:'POST',signal,cache:'no-store',credentials:'omit',
   redirect:'error',headers:{'Content-Type':'application/json','X-Elevation-Consent':'1','X-Web1':'1'},
   body:JSON.stringify(block.map(j=>points[j].slice(0,2)))})
  if(!res.ok)throw Error(res.status===429?'Anfragelimit erreicht. Später erneut versuchen.':'Höhendienst noch nicht verfügbar.')
  const values=await res.json()
  if(!Array.isArray(values)||values.length!==block.length)throw Error('Ungültige Höhenantwort.')
  values.forEach(([height,source],k)=>{
   if(!Number.isFinite(height)||!['GLO-30','GLO-90'].includes(source))return
   const j=block[k]
   output[j]=[...points[j].slice(0,3),height,source]
  })
 }
 return output
}
async function heightsDialog(){
 if(records.length&&records.every(r=>r.cloud))return say('Im Webkonto werden fehlende Höhen beim Import automatisch ergänzt.')
 if(working||draft)return say('Import oder Aufnahme zuerst beenden.')
 if(!records.length)return say('Zuerst eigene Wege importieren.')
 show('Geländehöhen ergänzen','<p>Für fehlende Höhen senden wir die genauen Standorte an lh2gpx.devroeber.de. Auch Orte in deinen Privatzonen können dabei sein. Namen und Uhrzeiten bleiben auf dem Gerät.</p><p>Die Höhen stammen aus dem Geländemodell von Copernicus. Auf Brücken und in Tunneln können sie abweichen. Nach dem Neuladen siehst du wieder die Originaldaten.</p><button class="ui-btn ui-btn--primary" id="allowHeight">Koordinaten senden und ergänzen</button><p id="heightStatus" role="status"></p>')
 $('#allowHeight').onclick=async e=>{
  const button=e.currentTarget,status=$('#heightStatus'),controller=new AbortController()
  busy(true);button.textContent='Abbrechen';button.onclick=()=>controller.abort()
  const pending=new Map()
  try{
   let changed=0
   for(const r of records){
    controller.signal.throwIfAborted()
    status.textContent=(pending.size+1)+' / '+records.length
    const full=await loadRoute(r)
    const pts=await estimateHeights(full.pts,controller.signal)
    changed+=pts.filter(p=>p[4]==='GLO-30'||p[4]==='GLO-90').length
    pending.set(r.id,Engine.metrics({...full,pts}))
   }
   controller.signal.throwIfAborted()
   for(const [id,r] of pending)heightView.set(id,r)
   await reload(true)
   close();say(changed?num(changed)+' geschätzte Höhen für diese Ansicht.':'Keine ergänzbaren Höhen gefunden.')
  }catch(err){
   status.textContent=controller.signal.aborted?'Abgebrochen.':err.message
   button.hidden=true
  }finally{busy(false)}
 }
}
