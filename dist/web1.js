'use strict'
async function openWebAccount(){
 const root='/api/v1/',ctrl=new AbortController(),signal=ctrl.signal
 show('Webkonto','<section id="cloud" class="grid"><p id="cloudState" role="status">Verbindung wird geprüft …</p><div id="cloudActions"></div></section>')
 modal.addEventListener('close',()=>ctrl.abort(),{once:true})
 const state=$('#cloudState'),actions=$('#cloudActions')
 const fail=e=>{if(!signal.aborted)state.textContent=e.message}
 async function api(path,method='GET',data,headers={}){
  const res=await fetch(root+path,{method,signal,redirect:'error',cache:'no-store',headers:{'X-Web1':'1',...headers},body:data})
  if(!res.ok){
   const err=Error(({401:'Bitte erneut anmelden.',403:'Keine Berechtigung.',409:'Stand geändert. Bitte erneut laden.',413:'Größenlimit erreicht.',429:'Limit erreicht. Bitte später erneut versuchen.'})[res.status]||'Webdienst noch nicht verfügbar.')
   err.status=res.status;throw err
  }
  return res
 }
 function button(label,fn){
  const b=document.createElement('button');b.textContent=label;actions.append(b)
  b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){fail(e)}finally{b.disabled=false}}
  return b
 }
 function note(s){const p=document.createElement('p');p.textContent=s;actions.append(p)}
 function choose(){
  const input=document.createElement('input');input.type='file';input.accept='.gpx,.json,.zip'
  input.setAttribute('aria-label','Importdatei');actions.append(input)
  return ()=>{if(!input.files.length)throw Error('Datei auswählen.');return input.files[0]}
 }
 async function guest(){
  actions.replaceChildren()
  state.textContent='Gast · 5 MiB · 25.000 Punkte · 2 Analysen pro Stunde · 30 Minuten'
  note('Nur die gewählte Datei wird zur temporären Analyse an devroeber gesendet.')
  const file=choose()
  let started=false
  button('Datei senden und analysieren',async()=>{
   const data=file()
   if(data.size>5*1024**2)throw Error('Maximal 5 MiB.')
   if(!started){await api('guest/session','POST');started=true}
   const result=await (await api('guest/preview','POST',data)).json()
   state.textContent=num(result.points)+' eindeutige Punkte'
  })
  button('Gastsitzung löschen',async()=>{await api('guest/session','DELETE');started=false;state.textContent='Gastsitzung gelöscht.'})
 }
 async function login(){
  state.textContent='Lokale Wege bleiben auf diesem Gerät.'
  button('Erneut anmelden',async()=>{
   await api('auth/challenge','POST')
   location.href='/login.html?reauth=1&next=%2F%23mehr'
  })
  button('Anmeldung mit Webkonto verknüpfen',async()=>{
   if(!confirm('Webkonto erstellen oder verknüpfen? Lokale Wege werden nicht übertragen.'))return
   await api('auth/link','POST','{"confirm":true}',{'Content-Type':'application/json'})
   await refresh()
  })
  button('Als Gast analysieren',guest)
 }
 async function refresh(){
  actions.replaceChildren()
  let user
  try{user=await (await api('auth/me')).json()}catch(e){if(e.status===401)return login();throw e}
  state.textContent='Free · '+num(user.used/1048576,1)+' / 1.024 MiB · '+user.devices.length+' / 3 Geräte'
  const meter=document.createElement('progress');meter.max=user.quota;meter.value=user.used;meter.setAttribute('aria-label','Speicher');actions.append(meter)
  note('Nur die ausgewählte Datei wird übertragen. Unbestätigte Importe verfallen nach sieben Tagen.')
  const file=choose()
  let job,source
  button('Upload starten oder fortsetzen',async()=>{
   const data=file()
   if(job&&source!==data)throw Error('Zuerst laufenden Upload abbrechen.')
   if(!job){job=(await (await api('uploads','POST',null,{'Tus-Resumable':'1.0.0','Upload-Length':String(data.size)})).json()).id;source=data}
   const url='uploads/'+job
   let offset=Number((await api(url,'HEAD')).headers.get('Upload-Offset'))
   while(offset<data.size){
    const res=await api(url,'PATCH',data.slice(offset,offset+4194304),{'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)})
    const end=Number(res.headers.get('Upload-Offset'))
    if(!(end>offset))throw Error('Upload unterbrochen.')
    offset=end;state.textContent=num(offset)+' / '+num(data.size)+' Bytes'
   }
   for(;;){
    const info=await (await api('imports/'+job+'/status')).json()
    if(info.state==='failed')throw Error('Import fehlgeschlagen. Bitte abbrechen und die Datei prüfen.')
    if(info.state==='preview'){
     state.textContent=num(info.points)+' Punkte bereit'
     if(confirm(num(info.points)+' Punkte im Konto speichern?')){await api('imports/'+job+'/commit','POST');await refresh()}
     return
    }
    if(info.state==='done')return refresh()
    state.textContent='Datei wird geprüft …';await sleep(2500)
   }
  })
  button('Upload abbrechen',async()=>{if(job){await api('uploads/'+job,'DELETE',null,{'Tus-Resumable':'1.0.0'});job=null;await refresh()}})
  button('Gerät koppeln',async()=>{
   const data=await (await api('devices/pairings','POST')).json()
   const img=new Image();img.src='data:image/png;base64,'+data.qr;img.alt='Einmaliger Kopplungscode';img.width=180;actions.append(img)
   note(data.code+' · 120 Sekunden gültig. Danach „Aktualisieren“ wählen.')
   setTimeout(()=>{img.nextElementSibling?.remove();img.remove()},120000)
  })
  button('Aktualisieren',refresh)
  const devices=await (await api('devices')).json()
  for(const [id,name] of devices.pending)button(name+' bestätigen',async()=>{await api('devices/pairings/'+id+'/confirm','POST');await refresh()})
  for(const [slot,name,enabled,count] of devices.devices){
   note(name+' · '+num(count)+' Punkte')
   button(enabled?'Tracking stoppen':'Tracking freigeben',async()=>{await api('devices/'+slot+'/tracking?enabled='+!enabled,'POST');await refresh()})
   button('Gerät widerrufen',async()=>{if(confirm('Gerät wirklich trennen?')){await api('devices/'+slot,'DELETE');await refresh()}})
  }
  button('Abmelden',async()=>{await api('auth/logout','POST');location.reload()})
  const tracks=await (await api('tracks')).json()
  for(const [id,start,count] of tracks)button(new Date(start).toLocaleDateString('de-DE')+' · '+num(count)+' Punkte',async()=>{
   const groups=await (await api('tracks/'+id)).json()
   if(!groups.length)throw Error('Keine sichtbaren Punkte.')
   const routes=groups.map((pts,i)=>({...C.record('track',pts,'Webstrecke','Web'),id:id+'-'+i}))
   close();records=routes;days=C.summary(routes);selected=routes[0];selectedDay=selected.day;scope=null
   render();pick(selected);say('Temporäre Webansicht · Neuladen zeigt lokale Wege.')
  })
 }
 try{await refresh()}catch(e){fail(e);button('Erneut versuchen',refresh)}
}
