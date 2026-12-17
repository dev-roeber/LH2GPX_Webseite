'use strict'
const MyData=(()=>{
 const paths={
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  qr:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM21 14v4m-7 3h3m4 0h-1M6.5 6.5h.1m11 0h.1m-11 11h.1',
  import:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  export:'M12 15V3m-5 5 5-5 5 5M4 14v6h16v-6',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8 11l3 3 5-5',
  peaks:'M2 19 10 5l4 7 3-5 6 12zM7 11l3 2 2-3',
  time:'M3 11a9 9 0 1 1 2 7M3 5v6h5m4-4v5l4 2',
  next:'m9 6 6 6-6 6',
  disk:'M3 12V6a9 3 0 0 1 18 0v12a9 3 0 0 1-18 0v-6m0-6a9 3 0 0 0 18 0M3 12a9 3 0 0 0 18 0',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-12-3a3 3 0 1 1 4 3l-1 1v1m0 3h.01',
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 0 1 14 0Zm-4 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
 }
 const glyph=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
 const kind={track:'Strecken',visit:'Aufenthalte',activity:'Aktivitäten'}
 const source=r=>r.source||'Ohne Quelle'
 const row=(id,k,title,sub,disabled=false)=>'<button type="button" class="md-row" id="'+id+'" '+(disabled?'disabled':'')+'><span class="md-mark">'+glyph(k)+'</span><span>'+title+'<small>'+sub+'</small></span>'+glyph('next')+'</button>'
 function landscape(){
  return '<svg class="md-art" viewBox="0 0 340 164" aria-hidden="true" preserveAspectRatio="xMaxYMid slice">'+
   '<circle cx="264" cy="50" r="25" fill="#ffdb9a"/><path fill="#669f84" d="M75 132 190 44l22 10 20-16 29 30 36-35 43 23v108H75Z"/>'+
   '<path fill="#a5d7b4" d="m168 82 64-44 29 30-28-14 5 14-17-10-12 17 2-14zm98-19 31-30 30 17-28-7-4 9-4-4z"/>'+
   '<path fill="#398060" d="M0 148 161 77l26 7 41-15 32 19 80-31v107H0Z"/>'+
   '<path fill="#205e47" d="M0 148Q99 71 203 103T340 78v86H0Z"/>'+
   '<path d="M161 164Q279 115 232 109T260 88" stroke="#f8d99a" stroke-width="3" fill="none" stroke-dasharray="3 5" stroke-linecap="round"/>'+
   '<circle cx="261" cy="88" r="5" fill="#ffda91" stroke="white" stroke-width="2"/>'+
   '<path d="M205 164 Q262 133 340 118V164Z" fill="#0b392f"/>'+
   [0,1,2,3,4,5,6].map(i=>'<path transform="translate('+(256+14*i)+' '+(141-i*3)+') scale('+(0.6+i%3*.38)+')" fill="#0b392f" d="M0 0h-10l6-11h-4l6-12h-3l5-12 5 12H2l6 12H4L10 0Z"/>').join('')+'</svg>'
 }
 function view(){
  let points=0,first='',last=''
  const totals={track:0,visit:0,activity:0},sources=new Map()
  for(const r of records){
   points+=r.count??r.pts.length
   totals[r.kind]=(totals[r.kind]||0)+1
   sources.set(source(r),(sources.get(source(r))||0)+1)
  }
  if(records.length)for(const d of days)if(/^\d{4}-/.test(d.day)){
   if(!first||d.day<first)first=d.day
   if(d.day>last)last=d.day
  }
  const empty=!records.length,range=first?date(first)+(last===first?'':' – '+date(last)):empty?'Importiere deine erste Strecke':'Ohne Zeitangaben'
  const quick=(id,k,title)=>'<button '+(id?'id="'+id+'"':'data-action="import"')+' '+(id==='mdExport'&&empty?'disabled':'')+'>'+glyph(k)+title+'</button>'
  const breakdown=Object.entries(kind).map(([key,title],i)=>'<button data-md-kind="'+key+'" class="md-type md-t'+i+'" '+(!totals[key]?'disabled':'')+'><i></i>'+title+'<b>'+num(totals[key])+'</b>'+glyph('next')+'</button>').join('')
  return '<section class="md" aria-labelledby="mdHeading"><div class="md-title"><h1 id="mdHeading">Meine Daten</h1><button id="guide" aria-label="Kurzanleitung">'+glyph('help')+'</button></div>'+
   '<div class="md-grid"><div class="md-main"><div class="md-cover">'+landscape()+'<div class="md-caption"><span>'+glyph('disk')+' Lokal im Browser</span><strong id="mdCount">'+num(records.length)+'</strong><span>Einträge</span><small>'+range+'</small></div>'+
   '<div class="md-facts"><span><b>'+num(points)+'</b>GPS-Punkte</span><span><b>'+num(empty?0:days.filter(d=>/^\d{4}-/.test(d.day)).length)+'</b>Aktive Tage</span><span><b>'+num(sources.size)+'</b>Quellen</span></div></div>'+
   '<div class="md-quick">'+quick('','import','Importieren')+quick('mdExport','export','Exportieren')+quick('backup','shield','Sicherung')+'</div>'+
   row('mdTracker','qr','Tracker koppeln','QR-Code scannen oder Code eingeben')+
   '<div class="card md-box"><div class="md-head"><h2>Sammlung</h2><button id="mdSearch" class="mini" '+(empty?'disabled':'')+'>'+glyph('search')+'Suchen</button></div>'+
   (empty?'<p>Google-Zeitachse, ZIP oder GPX importieren. Du prüfst die Vorschau, bevor du Daten übernimmst.</p>':'<div class="md-bar" aria-hidden="true">'+Object.keys(kind).map((k,i)=>'<i class="md-t'+i+'" style="flex:'+totals[k]+'"></i>').join('')+'</div>'+breakdown)+
   '</div></div><div class="md-tools"><div class="card md-box">'+
   '<h2>Werkzeuge</h2>'+
   row('heightLookup','peaks','Geländehöhen ergänzen','Fehlende Höhen mit deiner Zustimmung',empty)+
   row('mdHistory','time','Importverlauf',log.length?num(log.length)+' gespeicherte Vorgänge':'Noch keine Importe')+
   row('openAtlas','pin','3D-Globus','Deine Wege weltweit ansehen')+'</div>'+
   '</div></div><div class="md-head md-space-title"><h2>Speicher</h2><button class="mini" id="mdRefreshSpace">Aktualisieren</button></div>'+
   '<div class="md-space"><section class="card md-box"><h3>Mein Konto auf dem Server</h3><div id="mdRemote" role="status"></div><button id="mdDevices">Geräte verwalten</button></section>'+
   '<section class="card md-box"><h3>Auf diesem Gerät</h3><div id="quota"></div><p id="mdStored" role="status"></p><button id="persist">Browserdaten behalten</button><small>Der Browser entscheidet, ob er deine Daten bei Platzmangel behält. Erstelle zusätzlich eine Sicherung.</small></section></div>'+
   '<details class="card md-box"><summary>Sammlung verwalten</summary><p>Wege, Tagesfotos, Vorschauen und Importverlauf auf diesem Gerät löschen. Einstellungen bleiben erhalten.</p><button class="danger" id="clear">Sammlung löschen</button></details></section>'
 }
 function history(){
  show('Importverlauf','<div id="mdLogs"></div><button id="mdOlder">Weitere anzeigen</button>')
  let cursor=0
  const next=()=>{
   $('#mdLogs').insertAdjacentHTML('beforeend',log.slice(cursor,cursor+8).map(x=>{
    const stamp=new Date(x.when)
    const details=[num(+x.files)+' Dateien',num(+x.count)+' Einträge']
    if(x.points!=null)details.push(num(+x.points)+' Punkte',num(+x.duplicates)+' Duplikate',num(+x.flags)+' Auffälligkeiten',num(+x.ignored)+' unbekannt',elapsed(x.ms))
    return '<div class="line log"><b>'+(isNaN(stamp)?'Ohne Datum':stamp.toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'}))+'</b><small>'+(x.mode==='merge'?'Zusammengeführt':'Ersetzt')+' · '+details.join(' · ')+'</small></div>'
   }).join(''))
   cursor+=8;$('#mdOlder').hidden=cursor>=log.length
  }
  if(!log.length)$('#mdLogs').textContent='Du hast hier noch keine Dateien geladen.'
  $('#mdOlder').onclick=next;next()
 }
 function archive(filter=''){
  const option=v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>'
  show('Sammlung durchsuchen','<div class="stack"><label>Suchbegriff<input type="search" id="mdQuery" placeholder="Name, Ort oder Datum"></label><div class="grid"><label>Einträge<select id="mdKind"><option value="">Alle Arten</option>'+Object.entries(kind).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>Quelle<select id="mdSource"><option value="">Alle Quellen</option>'+Array.from(new Set(records.map(source))).sort().map(option).join('')+'</select></label></div><div class="row spread"><strong id="mdHits" role="status"></strong><button id="mdReset" class="mini">Zurücksetzen</button></div><div id="mdList"></div><button id="mdNext">Mehr anzeigen</button></div>')
  const query=$('#mdQuery'),type=$('#mdKind'),src=$('#mdSource'),list=$('#mdList'),next=$('#mdNext')
  type.value=filter
  let hits=[],offset=0,timer
  function page(){
   hits.slice(offset,offset+25).forEach(r=>{
    const b=document.createElement('button')
    b.className='md-result'
    b.innerHTML='<b>'+esc(label(r))+'</b><small>'+esc(date(r.day))+' · '+esc(source(r))+' · '+num(r.count??r.pts.length)+' Punkte</small>'
    b.onclick=()=>detail(r);list.append(b)
   })
   offset+=25;next.hidden=offset>=hits.length
  }
  function search(){
   if(!list.isConnected)return
   const q=query.value.trim().toLocaleLowerCase('de')
   hits=records.filter(r=>(!type.value||type.value===r.kind)&&(!src.value||src.value===source(r))&&(!q||[r.name,label(r),r.day,source(r)].join(' ').toLocaleLowerCase('de').includes(q)))
   $('#mdHits').textContent=num(hits.length)+' Treffer'
   list.replaceChildren();offset=0;page()
  }
  query.oninput=()=>{clearTimeout(timer);timer=setTimeout(search,160)}
  type.onchange=src.onchange=search;next.onclick=page
  $('#mdReset').onclick=()=>{query.value=type.value=src.value='';search()}
  search()
 }
 async function auth(action){
  const link=action==='link'
  const res=await fetch('/api/v1/auth/'+action,{method:'POST',cache:'no-store',redirect:'error',
   headers:{'X-Web1':'1','Content-Type':'application/json'},body:link?'{"confirm":true}':'{}',signal:AbortSignal.timeout(12000)})
  if(!res.ok)throw res.status
  return res.json()
 }
 function tracker(returned=false){
  show('LH2GPX Tracker','<div class="stack"><p>Du entscheidest, welche Geräte Standorte senden dürfen.</p><div class="stack" id="mdPair"></div><button id="mdRefresh">Geräte aktualisieren</button></div>')
  const panel=$('#mdPair'),refresh=$('#mdRefresh')
  let timer
  function active(){return panel.isConnected&&modal.open}
  modal.addEventListener('close',()=>{clearInterval(timer);panel.replaceChildren();if($('#mdRemote')&&location.hash==='#mehr')refreshSpace()},{once:true})
  async function run(path='',method='GET'){
   clearInterval(timer)
   panel.innerHTML='<span role="status">Geräte werden geprüft …</span>'
   refresh.disabled=true
   const start=Date.now(),controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000)
   try{
    const res=await fetch('/api/v1/devices'+path,{method,signal:controller.signal,cache:'no-store',redirect:'error',headers:{'X-Web1':'1'}})
    if(!res.ok)throw res.status
    if(!active())return
    if(method!=='GET'&&path!=='/pairings')return await run()
    const data=await res.json()
    if(!active())return
    if(path==='/pairings'){
     if(!/^[A-Z2-7]{20}$/.test(data.code)||!(data.ttl>0)||!data.qr)throw Error()
     const until=start+Math.min(120,data.ttl)*1000
     panel.innerHTML='<p>Öffne in der App „Mit der Website verbinden“. Scanne den Code oder gib die Zeichen darunter ein. Bestätige dein Gerät danach hier.</p><img width="220" height="220" alt="Einmaliger Kopplungs-QR-Code"><code></code><small></small>'
     panel.querySelector('img').src='data:image/png;base64,'+data.qr
     panel.querySelector('code').textContent=data.code
     function tick(){
      const left=Math.ceil((until-Date.now())/1000)
      if(!active()||left<=0){
       clearInterval(timer);panel.textContent='Code abgelaufen. Aktualisiere die Liste oder erstelle einen neuen Code.'
      }else panel.querySelector('small').textContent='Noch '+left+' Sekunden gültig. Nach dem Scan Geräte aktualisieren.'
     }
     timer=setInterval(tick,500);tick()
     return
    }
    panel.innerHTML='<b>'+data.devices.length+' von 3 Geräten gekoppelt</b><small>Aktualisiert um '+new Date().toLocaleTimeString('de-DE')+'</small>'
    for(const [id,name] of data.pending){
     const b=document.createElement('button')
     b.textContent=name+' bestätigen'
     b.onclick=()=>{if(confirm('Nur dein eigenes Gerät bestätigen. „'+name+'“ koppeln?'))run('/pairings/'+encodeURIComponent(id)+'/confirm','POST')}
     panel.append(b)
    }
    for(const [slot,name,enabled,count] of data.devices){
     const line=document.createElement('span')
     line.textContent=name+' · Empfang '+(enabled?'erlaubt':'aus')
     const revoke=document.createElement('button')
     revoke.textContent='Gerät entfernen'
     revoke.onclick=()=>{if(confirm('Verbindung mit „'+name+'“ trennen? Zum erneuten Verbinden brauchst du einen neuen Code.'))run('/'+encodeURIComponent(slot),'DELETE')}
     const toggle=document.createElement('button')
     toggle.textContent=enabled?'Empfang stoppen':'Empfang erlauben'
     const setEnabled=value=>run('/'+encodeURIComponent(slot)+'/tracking?enabled='+value,'POST')
     toggle.onclick=()=>{
      if(enabled)return setEnabled(false)
      const ask=document.createElement('p'),allow=document.createElement('button'),cancel=document.createElement('button')
      ask.textContent='Neue Standorte von „'+name+'“ im Konto speichern und auf der Karte zeigen? Du entscheidest in der App, wann du sendest.'
      allow.className='primary';allow.textContent='Ja, Empfang erlauben'
      allow.onclick=()=>setEnabled(true)
      cancel.textContent='Abbrechen'
      cancel.onclick=()=>{card.replaceChildren(line,stats,hint,toggle,revoke);toggle.focus()}
      card.replaceChildren(line,ask,allow,cancel)
      cancel.focus()
     }
     const card=document.createElement('section')
     card.className='md-device'
     const stats=document.createElement('small')
     stats.textContent=Number(count)===0?'Noch kein Standort angekommen.':Number(count)===1?'1 Standort gespeichert.':num(Number(count))+' Standorte gespeichert.'
     const hint=document.createElement('small')
     hint.textContent=enabled?'In der App startest und stoppst du das Senden.':'Erlaube den Empfang hier. Starte das Senden danach in der App.'
     card.append(line,stats,hint,toggle)
     if(enabled){
      const live=document.createElement('button')
      live.textContent='Live-Karte öffnen'
      live.onclick=()=>{close();location.hash='karte';Live.start('tracker')}
      card.append(live)
     }
     card.append(revoke)
     panel.append(card)
    }
    if(data.devices.length<3){
     const b=document.createElement('button')
     b.className='primary';b.textContent=data.devices.length?'Weiteres Gerät verbinden':'QR-Code erstellen'
     b.onclick=()=>run('/pairings','POST');panel.append(b)
    }
   }catch(e){
    if(e===401){login(false);return}
    panel.textContent=e===404?'Das Verbinden von Geräten ist noch nicht freigeschaltet.':e===403?'Melde dich zuerst an.':e===429?'Zu viele Anfragen. Bitte später erneut versuchen.':'Kopplung nicht verfügbar. Bitte Geräte erneut abrufen.'
   }finally{clearTimeout(timeout);refresh.disabled=false}
  }
  function login(canLink){
   panel.innerHTML='<span>Melde dich an, um dein Gerät zu verbinden. Deine bisherigen Wege bleiben hier.</span>'
   const b=document.createElement('button')
   b.textContent=canLink?'Webkonto verknüpfen':'Erneut anmelden'
   b.className='primary'
   b.onclick=async()=>{
    b.disabled=refresh.disabled=true
    try{
     if(canLink){
      if(!(await auth('link')).linked)throw Error()
      if(active())await run()
     }else{
      if(!(await auth('challenge')).reauthenticate)throw Error()
      if(active())location.assign('/login.html?reauth=1&next='+encodeURIComponent('/?tracker=link#mehr'))
     }
    }catch(e){
     if(!active())return
     login(false)
     panel.firstChild.textContent=e===429?'Zu viele Versuche. Bitte später anmelden.':e===401||e===409?'Anmeldung abgelaufen. Bitte erneut anmelden.':'Verknüpfung nicht verfügbar. Bitte später erneut versuchen.'
    }finally{refresh.disabled=false;b.disabled=false}
   }
   panel.append(b)
   if(canLink){
    b.disabled=true
    fetch('/auth/me',{cache:'no-store',redirect:'error'}).then(r=>r.ok?r.json():Promise.reject()).then(u=>{
     if(!b.isConnected)return
     if(!u.user)throw Error()
     panel.firstChild.textContent='Anmeldung „'+u.user+'“ mit LH2GPX Web verknüpfen? Beim ersten Mal wird ein Webkonto angelegt. Lokale GPS-Daten bleiben auf diesem Gerät.'
     b.disabled=false
    }).catch(()=>{if(b.isConnected)login(false)})
   }
  }
  refresh.onclick=()=>run()
  if(returned)login(true);else run()
 }
 function capacity(bytes){
  const level=bytes<1024?0:Math.min(4,Math.floor(Math.log2(bytes)/10))
  return num(bytes/1024**level,2)+' '+['B','KiB','MiB','GiB','TiB'][level]
 }
 function meter(used,limit,name){
  const ratio=used/limit
  const percent=used&&ratio<.0001?'< 0,01 %':num(ratio*100,2)+' %'
  return '<div class="md-volume"><strong>'+capacity(used)+'</strong><span>'+esc(percent)+'</span></div>'+
   '<progress aria-label="'+name+'" max="'+limit+'" value="'+used+'"></progress>'+
   '<div class="md-volume"><small>'+capacity(Math.max(0,limit-used))+' frei</small><small>von '+capacity(limit)+'</small></div>'+
   (ratio>=.9?'<p role="status">Fast voll. Prüfe vor dem nächsten Import den freien Speicher.</p>':'')
 }
 async function serverSpace(el){
  try{
   await new Promise(resolve=>setTimeout(resolve,150))
   if(!el.isConnected||location.hash!=='#mehr')return
   const res=await fetch('/api/v1/auth/me',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
   if(!el.isConnected)return
   if(res.status===401){
    el.innerHTML='<p>Melde dich an, um den freien Platz in deinem Konto zu sehen.</p><button>Webkonto verbinden</button>'
    el.querySelector('button').onclick=()=>tracker()
    return
   }
   if(!res.ok)throw Error()
   const {used,quota,devices,device_limit,plan}=await res.json()
   if(![used,quota,device_limit].every(Number.isSafeInteger)||used<0||quota<=0||!Array.isArray(devices))throw Error()
   el.innerHTML=meter(used,quota,'Belegter Serverspeicher')+
    '<dl><dt>Tarif</dt><dd>'+(plan==='free'?'Kostenlos':'Webkonto')+'</dd><dt>Geräteplätze</dt><dd>'+devices.length+' von '+device_limit+'</dd><dt>Stand</dt><dd>'+new Date().toLocaleTimeString('de-DE')+'</dd></dl>'+
    '<small>Hier zählt nur, was in deinem Konto gespeichert ist. Dateien auf deinem Gerät zählen nicht mit.</small>'
  }catch{el.textContent='Wir können deinen Speicher im Konto gerade nicht prüfen. Tippe später auf „Aktualisieren“.'}
 }
 async function refreshSpace(){
  const local=$('#quota'),remote=$('#mdRemote'),button=$('#mdRefreshSpace')
  button.disabled=true
  remote.textContent='Wir prüfen den freien Speicher …'
  const server=serverSpace(remote)
  try{
   const {usage,quota,usageDetails}=await navigator.storage.estimate()
   if(!Number.isFinite(usage)||usage<0)throw Error()
   local.innerHTML=Number.isFinite(quota)&&quota>0?meter(usage,quota,'Belegter Browserspeicher'):capacity(usage)+' belegt · Limit unbekannt'
   const rows=[]
   for(const [key,name] of [['indexedDB','Lokale Datenbank'],['caches','Cache-Speicher'],['serviceWorkerRegistrations','Service Worker']]){
    if(Number.isFinite(usageDetails?.[key]))rows.push('<dt>'+name+'</dt><dd>'+capacity(usageDetails[key])+'</dd>')
   }
   local.insertAdjacentHTML('beforeend','<dl>'+rows.join('')+'<dt>Einträge im Browser</dt><dd>'+num(records.length)+'</dd><dt>Importvorgänge</dt><dd>'+num(log.length)+'</dd></dl><small>Dein Browser schätzt den Platz für diese Website. Auf deinem Gerät kann weniger Platz frei sein.</small>')
  }catch{local.textContent='Der Browser meldet keine Speicherbelegung.'}
  await server
  button.disabled=false
 }
 async function storage(){
  const status=$('#mdStored'),btn=$('#persist')
  $('#mdRefreshSpace').onclick=refreshSpace
  $('#mdDevices').onclick=()=>tracker()
  refreshSpace()
  function stored(ok){
   status.textContent=ok?'Der Browser behält deine Daten auch bei Platzmangel.':'Der Browser kann Daten bei Platzmangel entfernen.'
   btn.hidden=ok||!navigator.storage?.persist
  }
  btn.onclick=async()=>{
   btn.disabled=true
   try{if(await navigator.storage.persist())stored(true);else status.textContent='Der Browser kann deine Daten weiterhin löschen. Erstelle eine Sicherung.'}
   catch{status.textContent='Der Browser konnte die Einstellung nicht ändern.'}
   finally{btn.disabled=false}
  }
  try{stored(await navigator.storage.persisted())}catch{stored(false);status.textContent='Speicherschutz unbekannt.'}
 }
 function bind(){
  $('#mdSearch').onclick=()=>archive()
  all('[data-md-kind]').forEach(b=>b.onclick=()=>archive(b.dataset.mdKind))
  $('#mdTracker').onclick=()=>tracker()
  if(new URLSearchParams(location.search).get('tracker')==='link'&&$('#curtain').hidden){
   window.history.replaceState(null,'','/#mehr')
   tracker(true)
  }
  $('#mdHistory').onclick=history
  storage()
 }
 return {view,bind,tracker,logout:()=>auth('logout')}
})()
