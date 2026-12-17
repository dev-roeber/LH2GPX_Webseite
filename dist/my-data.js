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
   '<defs><radialGradient id="mdSun"><stop offset=".55" stop-color="#ffdb9a"/><stop offset="1" stop-color="#ffdb9a" stop-opacity="0"/></radialGradient></defs>'+
   '<g class="md-l0"><circle class="md-glow" cx="264" cy="50" r="44" fill="url(#mdSun)" opacity=".45"/><circle cx="264" cy="50" r="25" fill="#ffdb9a"/>'+
   '<path class="md-cloud1" fill="#ffffff" opacity=".18" d="M196 34a8 8 0 0 1 15-3 6 6 0 0 1 9 5h-28a4 4 0 0 1 4-2Z"/></g>'+
   '<g class="md-l1"><path fill="#669f84" d="M75 132 190 44l22 10 20-16 29 30 36-35 43 23v108H75Z"/>'+
   '<path fill="#a5d7b4" d="m168 82 64-44 29 30-28-14 5 14-17-10-12 17 2-14zm98-19 31-30 30 17-28-7-4 9-4-4z"/></g>'+
   '<g class="md-l2"><path fill="#398060" d="M0 148 161 77l26 7 41-15 32 19 80-31v107H0Z"/>'+
   '<path fill="#205e47" d="M0 148Q99 71 203 103T340 78v86H0Z"/>'+
   '<path class="md-trail" pathLength="100" d="M161 164Q279 115 232 109T260 88" stroke="#f8d99a" stroke-width="3" fill="none" stroke-linecap="round"/>'+
   '<circle class="md-pin" cx="261" cy="88" r="5" fill="#ffda91" stroke="white" stroke-width="2"/></g>'+
   '<g class="md-l3"><path d="M205 164 Q262 133 340 118V164Z" fill="#0b392f"/>'+
   [0,1,2,3,4,5,6].map(i=>'<path transform="translate('+(256+14*i)+' '+(141-i*3)+') scale('+(0.6+i%3*.38)+')" fill="#0b392f" d="M0 0h-10l6-11h-4l6-12h-3l5-12 5 12H2l6 12H4L10 0Z"/>').join('')+'</g></svg>'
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
  const perYear=new Map()
  for(const d of days)if(/^\d{4}-/.test(d.day))perYear.set(d.day.slice(0,4),(perYear.get(d.day.slice(0,4))||0)+1)
  const years=[...perYear].sort(),peak=Math.max(1,...perYear.values())
  const spark=years.length>1?'<div class="md-years" role="img" aria-label="Aktive Tage pro Jahr">'+years.map(([y,n],i)=>'<i style="--h:'+(n/peak).toFixed(3)+';--i:'+i+'" title="'+y+': '+num(n)+' aktive Tage"><b>'+(i===0||i===years.length-1?y:'')+'</b></i>').join('')+'</div>':''
  const empty=!records.length,range=first?date(first)+(last===first?'':' – '+date(last)):empty?'Importiere deine erste Strecke':'Ohne Zeitangaben'
  const quick=(id,k,title)=>'<button '+(id?'id="'+id+'"':'data-action="import"')+' '+(id==='mdExport'&&empty?'disabled':'')+'>'+glyph(k)+title+'</button>'
  const breakdown=Object.entries(kind).map(([key,title],i)=>'<button data-md-kind="'+key+'" class="md-type md-t'+i+'" '+(!totals[key]?'disabled':'')+'><i></i>'+title+'<b>'+num(totals[key])+'</b>'+glyph('next')+'</button>').join('')
  return '<section class="md" aria-labelledby="mdHeading"><div class="md-title"><h1 id="mdHeading">Meine Daten</h1><button id="guide" aria-label="Kurzanleitung">'+glyph('help')+'</button></div>'+
   '<div class="md-grid"><div class="md-main"><div class="md-cover">'+landscape()+'<div class="md-caption"><span id="mdWhere">'+glyph('disk')+' Im Webkonto</span><strong id="mdCount" data-count="'+records.length+'">'+num(records.length)+'</strong><span>Einträge</span><small>'+range+'</small>'+spark+'</div>'+
   '<div class="md-facts">'+[[points,'GPS-Punkte'],[empty?0:days.filter(d=>/^\d{4}-/.test(d.day)).length,'Aktive Tage'],[sources.size,'Quellen']].map(([n,t])=>'<span><b data-count="'+n+'">'+num(n)+'</b>'+t+'</span>').join('')+'</div></div>'+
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
   '<div class="md-space"><section class="card md-box"><h3>Im Webkonto</h3><p class="md-explain">Online gespeichert. Bleibt erhalten, auch wenn du den Browser wechselst oder leerst.</p><div id="mdRemote" role="status"></div><div class="md-actions"><button id="mdCloud">Import im Webkonto speichern</button><button id="mdManage">Daten herunterladen oder löschen</button><a href="datenschutz.html">Datenschutz</a><button id="mdDevices">Geräte verwalten</button></div></section></div>'+
   '<section class="card md-box" id="mdMove" hidden><h2>Alte Browser-Sammlung</h2><p>In diesem Browser liegt noch eine ältere lokale Sammlung. Die Seite zeigt nur noch Daten aus dem Webkonto. Übertrage sie, damit nichts fehlt.</p><button class="primary" id="mdMoveGo">Lokale Sammlung ins Webkonto hochladen</button><details><summary>Browser-Kopie löschen</summary><p>Erst löschen, wenn die Übertragung fertig ist und Karte und Statistik stimmen.</p><button class="danger" id="clear">Browser-Kopie löschen</button></details></section></section>'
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
    el.innerHTML='<p>Noch nicht angemeldet. Mit einem kostenlosen Webkonto bekommst du 1 GiB Online-Speicher.</p><button>Webkonto verbinden</button>'
    el.querySelector('button').onclick=()=>tracker()
    return
   }
   if(!res.ok)throw Error()
   const {used,quota,devices,device_limit,plan}=await res.json()
   if(![used,quota,device_limit].every(Number.isSafeInteger)||used<0||quota<=0||!Array.isArray(devices))throw Error()
   el.innerHTML=meter(used,quota,'Belegter Serverspeicher')+
    '<dl><dt>Tarif</dt><dd>'+(plan==='free'?'Kostenlos':'Webkonto')+'</dd><dt>Gekoppelte Geräte</dt><dd>'+devices.length+' von '+device_limit+'</dd></dl>'
  }catch{el.textContent='Wir können deinen Speicher im Konto gerade nicht prüfen. Tippe später auf „Aktualisieren“.'}
 }
 async function refreshSpace(){
  const remote=$('#mdRemote'),button=$('#mdRefreshSpace')
  button.disabled=true
  remote.textContent='Wir prüfen den freien Speicher …'
  const server=serverSpace(remote)
  await server
  button.disabled=false
 }
 function storage(){
  $('#mdRefreshSpace').onclick=refreshSpace
  $('#mdDevices').onclick=()=>tracker()
  $('#mdCloud').onclick=cloud
  $('#mdManage').onclick=manage
  refreshSpace()
 }
 async function manage(){
  show('Daten im Webkonto','<div class="stack"><p id="mdInfo" role="status">Deine Importe werden geladen …</p><div id="mdList" class="stack"></div><button hidden id="mdMore">Weitere Importe</button><section hidden id="mdRights"><h3>Kopie herunterladen</h3><p>Die Datei enthält auch genaue Standorte in privaten Bereichen. Bewahre sie sicher auf.</p><a href="/api/v1/account/export" download>Kontodaten herunterladen (JSON)</a><h3>Webkonto löschen</h3><p>Alle Strecken, Fotos und Gerätekopplungen im Webkonto gehen verloren. Deine Anmeldung und die Daten im Browser bleiben erhalten.</p><button id="mdErase" class="danger">Webkonto löschen</button></section></div>')
  const info=$('#mdInfo'),list=$('#mdList'),more=$('#mdMore'),rights=$('#mdRights')
  const call=async(path,method='GET',headers={})=>{
   const res=await fetch('/api/v1/'+path,{method,headers:{'X-Web1':'1',...headers},cache:'no-store',redirect:'error'})
   if(!res.ok)throw Error(res.status===401?'Bitte melde dich zuerst im Webkonto an.':'Das hat nicht geklappt. Aktualisiere die Liste und versuche es erneut.')
   return res
  }
  async function load(after=''){
   more.hidden=true
   try{
    const rows=await (await call('imports'+(after?'?after='+encodeURIComponent(after):''))).json()
    rights.hidden=false
    info.textContent=rows.length||list.children.length?'Deine Importe im Webkonto':'Noch keine Importe im Webkonto.'
    for(const [id,date,state,count,size,events,error] of rows){
     const item=document.createElement('section'),button=document.createElement('button')
     const done=state==='done'
     item.className='card md-box'
     item.textContent=new Date(date).toLocaleString('de-DE')+' · '+capacity(size)+' · '+num(count)+' Punkte'+(events?' · '+num(events)+' Aufenthalte/Aktivitäten':'')+' · '+({done:'Gespeichert',failed:'Fehlgeschlagen: '+reason(error),preview:'Vorschau',upload:'Unvollständig'}[state]||'Wird geprüft')
     button.textContent=done?'Strecke löschen':'Import verwerfen'
     button.className='danger'
     button.onclick=async()=>{
      if(!confirm(item.textContent.slice(0,-button.textContent.length)+'\nDiesen Import endgültig aus dem Webkonto löschen?'))return
      button.disabled=true
      try{
       await call((done?'imports/':'uploads/')+encodeURIComponent(id),'DELETE',done?{'X-Confirm-Delete':id}:{'Tus-Resumable':'1.0.0'})
       item.remove();info.textContent='Import entfernt.';refreshSpace();Cloud.clear();reload()
      }catch(e){button.disabled=false;info.textContent=e.message}
     }
     item.append(button);list.append(item)
    }
    more.hidden=rows.length<100
    more.onclick=()=>load(rows.at(-1)[0])
   }catch(e){info.textContent=e.message}
  }
  $('#mdErase').onclick=async()=>{
   if(prompt('Zum endgültigen Löschen des Webkontos und aller Daten darin bitte LÖSCHEN eingeben.')!=='LÖSCHEN')return
   try{await call('account','DELETE',{'X-Confirm-Delete':'account'});location.reload()}catch(e){info.textContent=e.message}
  }
  await load()
 }
 async function cloud(){
  const api=(path,method='GET',body,headers={})=>fetch('/api/v1/'+path,{method,body,cache:'no-store',redirect:'error',headers:{'X-Web1':'1',...headers},signal:AbortSignal.timeout(60000)})
  show('Import im Webkonto speichern','<div class="stack md-cloud"><p id="mdCloudState" role="status">Verbindung wird geprüft …</p></div>')
  const box=$('.md-cloud'),state=$('#mdCloudState')
  try{
   const me=await api('auth/me')
   if(me.status===401){state.textContent='Dafür brauchst du ein Webkonto. Deine Daten auf diesem Gerät bleiben unverändert.';return tracker()}
   const probe=await api('uploads','OPTIONS',null,{'Tus-Resumable':'1.0.0'})
   if(!probe.ok||!me.ok){state.textContent='Kommt bald: Das Speichern von Importen im Webkonto ist auf dem Server noch nicht freigeschaltet. Bis dahin bleiben Importe nur auf diesem Gerät. Erstelle am besten eine Sicherung.';return}
  }catch{state.textContent='Server gerade nicht erreichbar. Bitte später erneut versuchen.';return}
  state.textContent=''
  box.insertAdjacentHTML('beforeend','<p><b>So funktioniert es:</b> Du wählst eine Datei aus (Google-Zeitachse, GPX oder ZIP). Sie wird an den LH2GPX-Server geschickt und geprüft. Danach siehst du, wie viele Punkte gefunden wurden, und entscheidest, ob sie gespeichert werden.</p>'+
   '<p class="md-warn"><b>Gut zu wissen:</b> Standortdaten verraten viel über dich, zum Beispiel wo du wohnst und arbeitest. Gesendet wird nur die Datei, die du hier auswählst. Nicht bestätigte Uploads löscht der Server nach 7 Tagen. Deine Daten auf diesem Gerät bleiben unverändert.</p>'+
   '<input type="file" id="mdCloudFile" accept=".gpx,.json,.zip" aria-label="Datei auswählen"><label><input type="checkbox" id="mdCloudOk"> Ich möchte diese Datei zur Prüfung hochladen.</label>'+
   '<progress id="mdCloudBar" max="1" value="0" hidden></progress><button id="mdCloudGo" disabled>Hochladen und prüfen</button><button id="mdCloudStop" hidden>Abbrechen</button>')
  const file=$('#mdCloudFile'),ok=$('#mdCloudOk'),go=$('#mdCloudGo'),stop=$('#mdCloudStop'),bar=$('#mdCloudBar')
  let job=null,stopped=false
  const ready=()=>go.disabled=!(file.files.length&&ok.checked)
  file.onchange=ok.onchange=ready
  const fail=res=>{throw Error(({401:'Bitte erneut anmelden.',409:'Der Stand hat sich geändert. Bitte erneut versuchen.',413:'Die Datei ist zu groß oder dein Speicher ist voll.',429:'Zu viele Versuche. Bitte später erneut versuchen.'})[res.status]||'Der Server konnte die Datei nicht annehmen.')}
  const call=async(...a)=>{const res=await api(...a);if(!res.ok)fail(res);return res}
  stop.onclick=async()=>{stopped=true;go.disabled=stop.disabled=true;try{await call('uploads/'+job,'DELETE',null,{'Tus-Resumable':'1.0.0'});state.textContent='Import verworfen.'}catch{state.textContent='Bitte prüfe deine Importe im Webkonto.'}stop.hidden=bar.hidden=true;refreshSpace()}
  async function upload(){
   const data=file.files[0]
   go.disabled=file.disabled=ok.disabled=true;bar.hidden=false
   try{
    job=(await (await call('uploads','POST',null,{'Tus-Resumable':'1.0.0','Upload-Length':String(data.size)})).json()).id
    stop.hidden=false
    let offset=0
    bar.max=data.size||1
    while(offset<data.size){
     if(stopped||!box.isConnected)return
     const res=await call('uploads/'+job,'PATCH',data.slice(offset,offset+4194304),{'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)})
     if(stopped)return
     const end=Number(res.headers.get('Upload-Offset'))
     if(!(end>offset))throw Error('Upload unterbrochen. Bitte erneut versuchen.')
     bar.value=offset=end;state.textContent='Wird hochgeladen … '+capacity(offset)+' von '+capacity(data.size)
    }
    for(;;){
     if(stopped||!box.isConnected)return
     const info=await (await call('imports/'+job+'/status')).json()
     if(stopped)return
     if(info.state==='failed')throw Error('Import fehlgeschlagen: '+reason(info.error))
     if(info.state==='preview'||info.state==='done'){
      if(info.state==='done')break
      state.textContent='Geprüft: '+found(info)+'. Jetzt speichern?'
      go.textContent='Im Webkonto speichern';go.disabled=false
      go.onclick=async()=>{stop.hidden=go.disabled=true;try{await call('imports/'+job+'/commit','POST');job=null;stop.hidden=true;state.textContent='✓ Gespeichert. Die Daten liegen jetzt in deinem Webkonto.';refreshSpace();Cloud.clear();reload()}catch(e){state.textContent=e.message;go.disabled=false}}
      return
     }
     state.textContent='Datei wird geprüft …';await new Promise(resolve=>setTimeout(resolve,2500))
    }
    job=null;stop.hidden=true;state.textContent='✓ Gespeichert.';refreshSpace()
   }catch(e){if(!stopped)state.textContent=e.message}
  }
  go.onclick=upload
 }
 function cover(){
  const el=$('.md-cover')
  if(!el||!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return
  el.classList.add('md-live')
  for(const b of el.querySelectorAll('[data-count]')){
   const end=+b.dataset.count,t0=performance.now()
   if(!(end>0))continue
   const step=t=>{const k=Math.min(1,(t-t0)/1100);b.textContent=num(Math.round(end*(1-(1-k)**3)));if(k<1&&b.isConnected)requestAnimationFrame(step)}
   requestAnimationFrame(step)
  }
  let raf=0
  const tilt=(x,y)=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{el.style.setProperty('--tx',x.toFixed(3));el.style.setProperty('--ty',y.toFixed(3))})}
  el.onpointermove=e=>{const r=el.getBoundingClientRect();tilt((e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5)}
  el.onpointerleave=()=>tilt(0,0)
  const orient=e=>{if(!el.isConnected)return removeEventListener('deviceorientation',orient);if(e.gamma!=null)tilt(Math.max(-.5,Math.min(.5,e.gamma/60)),Math.max(-.5,Math.min(.5,(e.beta-45)/60)))}
  addEventListener('deviceorientation',orient)
 }
 function bind(){
  cover()

  $('#mdSearch').onclick=()=>archive()
  all('[data-md-kind]').forEach(b=>b.onclick=()=>archive(b.dataset.mdKind))
  $('#mdTracker').onclick=()=>tracker()
  if(new URLSearchParams(location.search).get('tracker')==='link'&&$('#curtain').hidden){
   window.history.replaceState(null,'','/#mehr')
   tracker(true)
  }
  $('#mdHistory').onclick=history
  $('#mdMoveGo').onclick=migrate
  keys('routes').then(k=>{if(k.length&&$('#mdMove'))$('#mdMove').hidden=false}).catch(()=>{})
  storage()
 }
 function reason(code){
  return ({format:'Dateiformat nicht erkannt. Möglich sind Google-Zeitachse (JSON), GPX oder ZIP.',corrupt:'Die Datei ist beschädigt oder unvollständig.',
   zip:'Das ZIP-Archiv ist beschädigt, verschlüsselt, zu groß oder enthält zu viele Dateien.',empty:'In der Datei wurden keine Wege, Orte oder Zeitstempel gefunden.',
   too_many:'Zu viele Punkte in einer Datei (höchstens 4 Mio.). Bitte aufteilen.',attempts:'Die Verarbeitung ist mehrfach abgebrochen. Bitte später erneut versuchen.'})[code]||'Unerwarteter Fehler beim Verarbeiten. Bitte später erneut versuchen.'
 }
 const found=i=>num(i.points||0)+' GPS-Punkte, '+num(i.events||0)+' Aufenthalte und Aktivitäten'+(i.skipped?' ('+num(i.skipped)+' ungültige übersprungen)':'')
 // Uploads one file with tus, waits for the server check and saves it. Returns the status.
 async function send(blob,progress=()=>{}){
  const api=async(path,method='GET',body,headers={})=>{
   const res=await fetch('/api/v1/'+path,{method,body,cache:'no-store',redirect:'error',headers:{'X-Web1':'1','Tus-Resumable':'1.0.0',...headers},signal:AbortSignal.timeout(120000)})
   if(!res.ok)throw Error(({401:'Bitte erneut anmelden.',413:'Dein Speicher im Webkonto ist voll.',429:'Zu viele Uploads gleichzeitig. Bitte später erneut versuchen.'})[res.status]||'Server-Fehler '+res.status+'.')
   return res
  }
  const job=(await (await api('uploads','POST',null,{'Upload-Length':String(blob.size)})).json()).id
  let offset=0
  while(offset<blob.size){
   const res=await api('uploads/'+job,'PATCH',blob.slice(offset,offset+4194304),{'Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)})
   const end=Number(res.headers.get('Upload-Offset'));if(!(end>offset))throw Error('Upload unterbrochen.')
   progress('upload',offset=end,blob.size)
  }
  for(;;){
   const info=await (await api('imports/'+job+'/status')).json()
   if(info.state==='failed')throw Error(reason(info.error))
   if(info.state==='preview'){await api('imports/'+job+'/commit','POST');return info}
   progress('check');await new Promise(r=>setTimeout(r,2500))
  }
 }
 // One-time move of the old IndexedDB collection into the Webkonto, year by year.
 async function migrate(){
  show('Lokale Sammlung übertragen','<div class="stack md-move"><p id="mvState" role="status">Lokale Sammlung wird gezählt …</p></div>')
  const box=$('.md-move'),state=$('#mvState')
  const local=(await readAll('routes').catch(()=>[])).filter(r=>r.kind)
  if(!local.length){state.textContent='In diesem Browser liegt keine lokale Sammlung.';return}
  let me
  try{me=await fetch('/api/v1/auth/me',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error'})}catch{}
  if(!me?.ok){state.textContent='Bitte melde dich zuerst im Webkonto an.';return}
  const {used=0,quota=0}=await me.json()
  const done=new Set(await get('migrated')||[]),size=r=>r.kind==='track'?(r.count??r.pts.length):1
  const groups=new Map()
  for(const r of local.sort((a,b)=>(a.start??0)-(b.start??0))){
   const year=/^\d{4}/.test(r.day)?r.day.slice(0,4):'ohne Datum'
   let list=groups.get(year);if(!list)groups.set(year,list=[[]])
   const batch=list.at(-1);batch.points=(batch.points||0)+size(r);batch.push(r)
   if(batch.points>1e6)list.push([])
  }
  const batches=[...groups].flatMap(([year,list])=>list.filter(b=>b.length).map((b,i)=>({key:year+'/'+i,year,list:b,points:b.points})))
  const open=batches.filter(b=>!done.has(b.key)),points=open.reduce((n,b)=>n+b.points,0),need=points*256,free=quota-used
  state.textContent=num(local.length)+' Einträge mit '+num(points)+' Punkten'+(done.size?' (noch offen)':'')+'. Benötigt etwa '+capacity(need)+' im Webkonto, frei sind '+capacity(free)+'.'
  if(!open.length){state.textContent='✓ Die lokale Sammlung ist bereits vollständig übertragen.';return}
  if(need>free){box.insertAdjacentHTML('beforeend','<p class="md-warn">Der Speicher im Webkonto reicht dafür nicht. Es wurde nichts übertragen.</p>');return}
  box.insertAdjacentHTML('beforeend','<p>Die Übertragung läuft jahresweise ('+num(open.length)+' Pakete). Bereits übertragene Jahre werden beim nächsten Versuch übersprungen. Lass diese Seite geöffnet. Die Browser-Kopie bleibt erhalten.</p><label><input type="checkbox" id="mvOk"> Ich möchte meine lokale Sammlung ins Webkonto hochladen.</label><progress id="mvBar" max="1" value="0"></progress><button id="mvGo" class="primary" disabled>Übertragen</button>')
  const ok=$('#mvOk'),go=$('#mvGo'),bar=$('#mvBar')
  ok.onchange=()=>go.disabled=!ok.checked
  go.onclick=async()=>{
   go.disabled=ok.disabled=true;bar.max=open.length
   const iso=t=>t==null?null:new Date(t).toISOString(),at=p=>p[0]+','+p[1]
   try{
    for(const [i,b] of open.entries()){
     state.textContent='Paket '+(i+1)+' von '+open.length+' ('+b.year+') wird vorbereitet …'
     const locations=[],segments=[]
     for(const row of b.list){
      const r=await loadRoute(row)
      if(r.kind==='track'){for(const p of r.pts)if(p[2]!=null)locations.push(JSON.stringify({lat:p[0],lon:p[1],time:iso(p[2]),altitude:p[3]??undefined}))}
      else if(r.kind==='visit')segments.push(JSON.stringify({startTime:iso(r.start),endTime:iso(r.end),visit:{topCandidate:{placeLocation:{latLng:at(r.pts[0]),name:r.name}}}}))
      else segments.push(JSON.stringify({startTime:iso(r.start),endTime:iso(r.end),activity:{start:{latLng:at(r.pts[0])},end:{latLng:at(r.pts.at(-1))},distanceMeters:r.m,topCandidate:{type:r.mode}}}))
     }
     const blob=new Blob(['{"locations":[',locations.join(','),'],"semanticSegments":[',segments.join(','),']}'],{type:'application/json'})
     try{
      await send(blob,(phase,a,z)=>state.textContent='Paket '+(i+1)+' von '+open.length+' ('+b.year+'): '+(phase==='upload'?'Upload '+capacity(a)+' von '+capacity(z):'wird geprüft …'))
     }catch(e){if(!/keine Wege/.test(e.message))throw e}
     done.add(b.key);await put('migrated',[...done]);bar.value=i+1
    }
    state.textContent='✓ Fertig. Deine Sammlung liegt jetzt im Webkonto. Prüfe Karte und Statistik, bevor du die Browser-Kopie löschst.'
    Cloud.clear();refreshSpace();reload()
   }catch(e){state.textContent='Übertragung angehalten: '+e.message+' Bereits übertragene Jahre bleiben gespeichert. Du kannst es später fortsetzen.';go.disabled=ok.disabled=false}
  }
 }
 async function cloudReady(){
  try{
   const h={headers:{'X-Web1':'1','Tus-Resumable':'1.0.0'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)}
   const [me,up]=await Promise.all([fetch('/api/v1/auth/me',h),fetch('/api/v1/uploads',{...h,method:'OPTIONS'})])
   return me.ok&&up.ok
  }catch{return false}
 }
 return {view,bind,tracker,cloud,cloudReady,logout:()=>auth('logout')}
})()
