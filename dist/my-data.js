'use strict'
const MyData=(()=>{
 const paths={
  cloud:"M7 18H6a5 5 0 0 1-.7-9.95A7 7 0 0 1 19 10a4 4 0 0 1 0 8h-2M12 12v9m-3-3 3 3 3-3",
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
 const MON=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
 const monthName=k=>MON[+k.slice(5,7)-1]+' '+k.slice(0,4)
 // Aktive Tage je Monat: [['2024-06',21],…]
 function months(){
  const m=new Map()
  if(records.length)for(const d of days)if(/^\d{4}-\d\d/.test(d.day))m.set(d.day.slice(0,7),(m.get(d.day.slice(0,7))||0)+1)
  return [...m]
 }
 const sourceName=k=>({google:'Google-Zeitachse',gpx:'GPX',tracker:'Tracker',mixed:'Gemischt'}[k]||k)
 function origins(sources){
  const top=[...sources].sort((a,b)=>b[1]-a[1]),max=top[0]?.[1]||1
  return '<h3 class="md-sub">Quellen</h3><div class="md-origins">'+top.slice(0,6).map(([k,n],i)=>'<div class="md-origin"><span>'+esc(sourceName(k))+'</span><b>'+num(n)+'</b><i style="--w:'+(n/max).toFixed(3)+';--i:'+i+'"></i></div>').join('')+(top.length>6?'<small>und '+num(top.length-6)+' weitere</small>':'')+'</div>'
 }
 /* 3D-Landschaft: Monate nach rechts, Jahre in die Tiefe, Höhe = aktive Tage */
 function stage(){
  const el=$('#mdStage');if(!el||typeof Stage3D==='undefined')return
  const m=new Map(months()),all=[...m.keys()].map(k=>+k.slice(0,4)),last=Math.max(...all),first=Math.max(Math.min(...all),last-19),rows=[]
  for(let y=first;y<=last;y++)rows.push(String(y))
  const v=rows.map(y=>MON.map((_,i)=>m.get(y+'-'+String(i+1).padStart(2,'0'))||0))
  Stage3D.mount(el,{scene:'bars',label:'3D-Säulen: aktive Tage je Monat von '+first+' bis '+last,yaw:-.42,pitch:.6,dist:3.55,y:.16,fit:1.55,onPick:k=>{year=rows[k.row];location.hash='statistik'}})
   ?.update({rows,cols:MON.map(x=>x[0]),v,high:.75,deep:Math.min(1.7,.5+rows.length*.16),tip:(i,j,n)=>MON[j]+' '+rows[i]+' · '+num(n)+(n===1?' aktiver Tag':' aktive Tage')})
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
  const best=months().sort((a,b)=>b[1]-a[1])[0]
  const empty=!records.length,range=first?date(first)+(last===first?'':' – '+date(last)):empty?'Importiere deine erste Strecke':'Ohne Zeitangaben'
  const guest=typeof Cloud!=='undefined'&&Cloud.state()==='guest'&&!(typeof LH2GPX!=='undefined'&&LH2GPX.user)
  const quick=(id,k,title)=>'<button '+(id?'id="'+id+'"':'data-action="import"')+' '+(id==='mdExport'&&empty?'disabled':'')+'>'+glyph(k)+title+'</button>'
  const breakdown=Object.entries(kind).map(([key,title],i)=>'<button data-md-kind="'+key+'" class="md-type md-t'+i+'" '+(!totals[key]?'disabled':'')+'><i></i>'+title+'<b>'+num(totals[key])+'</b>'+glyph('next')+'</button>').join('')
  return '<section class="md" aria-labelledby="mdHeading"><div class="md-title"><h1 id="mdHeading">Meine Daten</h1><button id="guide" aria-label="Kurzanleitung">'+glyph('help')+'</button></div>'+
   (guest?'<div class="ui-card md-guest" role="region" aria-labelledby="mdGuest"><h2 id="mdGuest">Du bist als Gast hier</h2><p>Karte, Tage und Statistik zeigen eine Beispieltour. Melde dich an, um deine Google-Zeitachse oder GPX-Dateien in dein Webkonto zu laden.</p><div class="md-guest-actions"><a class="ui-btn ui-btn--primary" href="login.html?next=%2F%23mehr">Anmelden</a><a class="ui-btn ui-btn--secondary" href="demo.html">Demo ansehen</a></div></div>':'')+
   '<div class="md-cover'+(best?' md-cover--3d':'')+'" '+(guest?'hidden':'')+'>'+(best?'<div class="md-stage" id="mdStage"></div>':landscape())+'<div class="md-caption"><span id="mdWhere">'+glyph('disk')+(guest?' Gastansicht':' Im Webkonto')+'</span><strong id="mdCount" data-count="'+records.length+'">'+num(records.length)+'</strong><span>Einträge</span><small>'+range+'</small>'+(best?'<p class="md-best"><b>'+monthName(best[0])+'</b>Dein stärkster Monat · '+num(best[1])+(best[1]===1?' aktiver Tag':' aktive Tage')+'</p><small class="md-tipline">Säule = aktive Tage im Monat. Ziehen dreht, Antippen öffnet die Statistik.</small>':'')+'</div>'+
   '<div class="md-facts">'+[[points,'GPS-Punkte'],[empty?0:days.filter(d=>/^\d{4}-/.test(d.day)).length,'Aktive Tage'],[sources.size,'Quellen']].map(([n,t])=>'<span><b data-count="'+n+'">'+num(n)+'</b>'+t+'</span>').join('')+'</div></div>'+
   (guest?'':Settings.nav())+'<div class="md-grid" id="mdData" data-sec><div class="md-main" '+(guest?'hidden':'')+'>'+
   (guest?'':'<div class="md-quick">'+quick('','import','Importieren')+quick('mdExport','export','Exportieren')+quick('backup','shield','Sicherung')+'</div>'+
   '<div class="card md-box">'+row('mdTracker','qr','Geräte verwalten','Tracker koppeln und App-Abgleich erlauben')+
   row('mdShares','export','Freigaben','Links erstellen oder zurückziehen')+
   row('mdSync','cloud','Jetzt abgleichen','Webdaten und Einstellungen neu laden')+'</div>')+
   '<div class="card md-box"><div class="md-head"><h2>Sammlung</h2><button id="mdSearch" class="ui-btn ui-btn--secondary ui-btn--sm" '+(empty?'disabled':'')+'>'+glyph('search')+'Suchen</button></div>'+
   (empty?'<p>Google-Zeitachse, ZIP oder GPX importieren. Du prüfst die Vorschau, bevor du Daten übernimmst.</p>':'<div class="md-bar" aria-hidden="true">'+Object.keys(kind).map((k,i)=>'<i class="md-t'+i+'" style="flex:'+totals[k]+'"></i>').join('')+'</div>'+breakdown+origins(sources))+
   '</div></div><div class="md-tools">'+(guest||empty?'':Settings.check())+'<div class="card md-box">'+
   '<h2>Werkzeuge</h2>'+
   row('heightLookup','peaks','Geländehöhen ergänzen','Fehlende Höhen mit deiner Zustimmung',empty)+
   row('mdHistory','time','Importverlauf',log.length?num(log.length)+' gespeicherte Vorgänge':'Noch keine Importe')+
   row('openAtlas','pin','3D-Globus','Deine Wege weltweit ansehen')+'</div>'+
   '</div></div><div class="md-head md-space-title" id="mdStore" data-sec><h2>Speicher &amp; Konto</h2><button class="ui-btn ui-btn--secondary ui-btn--sm" id="mdRefreshSpace">Aktualisieren</button></div>'+
   '<div class="md-space"><section class="card md-box md-space-card"><div class="md-space-head"><div><h3>Im Webkonto</h3><p class="md-explain">Online gespeichert. Bleibt erhalten, auch wenn du den Browser wechselst oder leerst.</p></div><span class="md-live-badge" id="mdCloudBadge"><i></i>Online</span></div><div id="mdRemote" role="status"></div><div class="md-action-grid"><button class="md-tile md-tile--primary" id="mdCloud"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><span>Import speichern</span><small>Dateien ins Konto</small></button><button class="md-tile" id="mdManage"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg><span>Importe &amp; Export</span><small>Herunterladen / löschen</small></button><button class="md-tile" id="mdDevices"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg><span>Geräte verwalten</span><small>iPhone &amp; Tracker</small></button><a class="md-tile" href="datenschutz.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg><span>Datenschutz</span><small>Speicherung &amp; Rechte</small></a></div></section></div>'+
   '</section>'
 }
 function history(){
  show('Importverlauf','<div id="mdLogs"></div><button class="ui-btn ui-btn--secondary" id="mdOlder">Weitere anzeigen</button>')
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
  show('Sammlung durchsuchen','<div class="stack"><label>Suchbegriff<input type="search" id="mdQuery" placeholder="Name, Ort oder Datum"></label><div class="grid"><label>Einträge<select id="mdKind"><option value="">Alle Arten</option>'+Object.entries(kind).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')+'</select></label><label>Quelle<select id="mdSource"><option value="">Alle Quellen</option>'+Array.from(new Set(records.map(source))).sort().map(option).join('')+'</select></label></div><div class="row spread"><strong id="mdHits" role="status"></strong><button id="mdReset" class="ui-btn ui-btn--secondary ui-btn--sm">Zurücksetzen</button></div><div id="mdList"></div><button class="ui-btn ui-btn--secondary" id="mdNext">Mehr anzeigen</button></div>')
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
  show('LH2GPX Tracker','<div class="stack"><p>Für iOS und Android · Bestätige dein Gerät und erlaube den App-Abgleich. Den Empfang von Live-Standorten schaltest du separat ein.</p><div class="stack" id="mdPair"></div><button class="ui-btn ui-btn--secondary" id="mdRefresh">Geräte aktualisieren</button></div>')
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
     panel.innerHTML='<p>Öffne „Konto“ in der App. Gib den Code ein oder scanne ihn auf dem iPhone. Bestätige dein Gerät danach hier.</p><img width="220" height="220" alt="Einmaliger Kopplungs-QR-Code"><code></code><small></small>'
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
    panel.innerHTML='<b role="status">'+data.devices.length+' von 3 Geräten gekoppelt</b><small>Aktualisiert um '+new Date().toLocaleTimeString('de-DE')+'</small>'
    for(const [id,name] of data.pending){
     const b=document.createElement('button')
     b.textContent=name+' bestätigen'
     b.onclick=()=>{if(confirm('Nur dein eigenes Gerät bestätigen. „'+name+'“ koppeln?'))run('/pairings/'+encodeURIComponent(id)+'/confirm','POST')}
     panel.append(b)
    }
    for(const [slot,name,enabled,count,sync] of data.devices){
     const line=document.createElement('span')
     line.textContent=name+' · Empfang '+(enabled?'erlaubt':'aus')
     const revoke=document.createElement('button')
     revoke.className='md-revoke'
     revoke.textContent='Gerät entfernen'
     revoke.onclick=()=>{if(confirm('Verbindung mit „'+name+'“ trennen? Zum erneuten Verbinden brauchst du einen neuen Code.'))run('/'+encodeURIComponent(slot),'DELETE')}
     const toggle=document.createElement('button')
     toggle.textContent=enabled?'Empfang stoppen':'Empfang erlauben'
     const setEnabled=value=>run('/'+encodeURIComponent(slot)+'/tracking?enabled='+value,'POST')
     toggle.onclick=()=>{
      if(enabled)return setEnabled(false)
      const ask=document.createElement('p'),allow=document.createElement('button'),cancel=document.createElement('button')
      ask.textContent='Neue Standorte von „'+name+'“ im Konto speichern und auf der Karte zeigen? Du entscheidest in der App, wann du sendest.'
      allow.className='ui-btn ui-btn--primary';allow.textContent='Ja, Empfang erlauben'
      allow.onclick=()=>setEnabled(true)
      cancel.textContent='Abbrechen'
      cancel.onclick=()=>{card.replaceChildren(line,access,share,stats,hint,toggle,revoke);toggle.focus()}
      card.replaceChildren(line,ask,allow,cancel)
      cancel.focus()
     }
     const card=document.createElement('section')
     card.className='md-device'
     const stats=document.createElement('small')
     stats.textContent=Number(count)===0?'Noch kein Standort angekommen.':Number(count)===1?'1 Standort gespeichert.':num(Number(count))+' Standorte gespeichert.'
     const hint=document.createElement('small')
     hint.textContent=enabled?'In der App startest und stoppst du das Senden.':'Erlaube den Empfang hier. Starte das Senden danach in der App.'
     const access=document.createElement('small')
     access.className='md-access'
     access.textContent=sync?'App-Abgleich erlaubt · Lesen und Ändern im Webkonto':'App-Abgleich aus · Keine Übertragung von Kontodaten'
     const share=document.createElement('button')
     share.textContent=sync?'App-Abgleich stoppen':'App-Abgleich erlauben'
     share.title='Die App darf dann alle Strecken, Fotos, Privatzonen, Einstellungen und Statistiken dieses Kontos laden und ändern.'
     share.onclick=()=>{if(sync||confirm('„'+name+'“ darf dann alle Daten dieses Kontos laden und ändern. Erlauben?'))run('/'+encodeURIComponent(slot)+'/sync?enabled='+!sync,'POST')}
     card.append(line,access,share,stats,hint,toggle)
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
     b.className='ui-btn ui-btn--primary';b.textContent=data.devices.length?'Weiteres Gerät verbinden':'QR-Code erstellen'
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
   b.className='ui-btn ui-btn--primary'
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
 // Live speed and remaining time from samples of the last 15 s: p = share done (0..1), n = amount done.
 function pace(unit){
  let s=[]
  const dur=x=>x<60?Math.max(1,Math.round(x))+' s':x<3600?Math.round(x/60)+' min':Math.floor(x/3600)+' h '+Math.round(x%3600/60)+' min'
  return (p,n)=>{
   const t=performance.now();s.push([t,p,n]);s=s.filter(x=>t-x[0]<15000)
   const a=s[0],dt=(t-a[0])/1000
   if(dt<2)return ''
   const rp=(p-a[1])/dt,rn=(n-a[2])/dt
   return (rn>0?' · '+unit(rn):'')+(rp>0&&p<1?' · noch ca. '+dur((1-p)/rp):'')
  }
 }
 const pct=p=>Math.floor(100*Math.min(1,Math.max(0,p||0)))+' %'
 const PHASE={read:'Datei wird gelesen',parse:'Punkte werden geprüft',store:'Prüfergebnis wird abgelegt',save:'Wird gespeichert'}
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
   if(typeof LH2GPX!=='undefined'&&LH2GPX.ready)await LH2GPX.ready.catch(()=>{})
   if(typeof LH2GPX!=='undefined'&&LH2GPX.signedIn===false){
    el.innerHTML='<p>Noch nicht angemeldet. Mit einem kostenlosen Webkonto bekommst du 1 GiB Online-Speicher.</p><button class="ui-btn ui-btn--secondary">Webkonto verbinden</button>'
    el.querySelector('button').onclick=()=>tracker()
    return
   }
   const res=await fetch('/api/v1/auth/me',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
   if(!el.isConnected)return
   if(res.status===401){
    el.innerHTML='<p>Noch nicht angemeldet. Mit einem kostenlosen Webkonto bekommst du 1 GiB Online-Speicher.</p><button class="ui-btn ui-btn--secondary">Webkonto verbinden</button>'
    el.querySelector('button').onclick=()=>tracker()
    return
   }
   if(!res.ok)throw Error()
   const {used,quota,devices,device_limit,plan,parts={},role}=await res.json()
   if(![used,quota,device_limit].every(Number.isSafeInteger)||used<0||quota<=0||!Array.isArray(devices))throw Error()
   const ratio=Math.max(0,Math.min(1,used/quota))
   const pctStr=used&&ratio<.0001?'< 0,01 %':num(ratio*100,2)+' %'
   const circ=2*Math.PI*36
   const off=circ*(1-ratio)
   const segDefs=[
    ['google','Google-Zeitachse','md-seg-0'],
    ['gpx','GPX','md-seg-1'],
    ['tracker','Tracker','md-seg-2'],
    ['mixed','Gemischt','md-seg-3'],
    ['pending','Unfertig','md-seg-4'],
    ['other','Sonstiges','md-seg-4'],
   ]
   const activeSegs=segDefs.filter(([k])=>parts[k]>0)
   const segBar=activeSegs.length
    ?activeSegs.map(([k,,cls])=>'<i class="'+cls+'" style="width:'+Math.max(2,(parts[k]/quota)*100).toFixed(2)+'%"></i>').join('')
    :'<i class="md-seg-0" style="width:'+(ratio*100).toFixed(2)+'%"></i>'
   const segLegend=activeSegs.map(([k,t,cls])=>'<div class="md-seg-chip"><span><i class="'+cls+'"></i>'+t+'</span><b>'+capacity(parts[k])+'</b></div>').join('')
   el.innerHTML=
    '<div class="md-space-cols"><div class="md-tower" id="mdTower"'+(activeSegs.length?'':' hidden')+'></div><div><div class="md-space-hero">'+
     '<div class="md-donut"><svg viewBox="0 0 84 84" aria-hidden="true"><circle class="track" cx="42" cy="42" r="36"/><circle class="fill'+(ratio>=.85?' fill--warn':'')+'" cx="42" cy="42" r="36" stroke-dasharray="'+circ.toFixed(1)+'" stroke-dashoffset="'+off.toFixed(1)+'"/></svg><div><b>'+Math.round(ratio*100)+'%</b><small>belegt</small></div></div>'+
     '<div class="md-space-nums"><div class="md-volume"><strong>'+capacity(used)+'</strong><span>'+esc(pctStr)+'</span></div><progress class="md-space-prog" aria-label="Belegter Serverspeicher" max="'+quota+'" value="'+used+'"></progress><small>'+capacity(Math.max(0,quota-used))+' frei von '+capacity(quota)+'</small>'+(ratio>=.9?'<p class="md-warn" role="status">Fast voll. Prüfe vor dem nächsten Import den freien Speicher.</p>':'')+'</div>'+
    '</div>'+
    (activeSegs.length?'<div class="md-segbar" role="img" aria-label="Speicheraufteilung: '+esc(pctStr)+' belegt">'+segBar+'</div><div class="md-seg-legend">'+segLegend+'</div>':'')+
    '<div class="md-mini-kpis"><div><small>Tarif</small><strong>'+(plan==='free'?'Kostenlos':'Webkonto')+'</strong></div><div><small>Gekoppelte Geräte</small><strong>'+devices.length+' von '+device_limit+'</strong></div></div>'+
    '<div class="md-account-links"><a class="md-acc-link" href="account.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/></svg><span>Profil &amp; Passkeys</span></a>'+(role==='admin'?'<a class="md-acc-link md-acc-link--admin" href="admin.html"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/></svg><span>Admin-Cockpit</span></a>':'')+'</div></div></div>'
   if(activeSegs.length&&typeof Stage3D!=='undefined')Stage3D.mount($('#mdTower'),{scene:'tower',label:'3D-Turm: Aufteilung des belegten Speichers nach Quelle',yaw:.4,pitch:.34,dist:4.5,y:.58,fit:1,reach:60})
    ?.update({items:activeSegs.map(([k,t,cls])=>({v:parts[k],c:+cls.slice(-1),tip:t+' · '+capacity(parts[k])}))})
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
  show('Daten im Webkonto','<div class="stack"><p id="mdInfo" role="status">Deine Importe werden geladen …</p><button class="ui-btn ui-btn--secondary" id="mdRefreshImports">Aufträge aktualisieren</button><div id="mdList" class="stack"></div><button class="ui-btn ui-btn--secondary" hidden id="mdMore">Weitere Importe</button><section hidden id="mdRights"><h3>Kopie herunterladen</h3><p>Die Datei enthält auch genaue Standorte in privaten Bereichen. Bewahre sie sicher auf.</p><a href="/api/v1/account/export" download>Kontodaten herunterladen (JSON)</a><h3>Webkonto löschen</h3><p>Alle Strecken, Fotos und Gerätekopplungen im Webkonto gehen verloren. Deine Anmeldung und die Daten im Browser bleiben erhalten.</p><button id="mdErase" class="ui-btn ui-btn--danger">Webkonto löschen</button></section></div>')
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
    for(const [id,date,state,count,size,events,error,name,received,skipped,phase,progress,duplicates,quality] of rows){
     const item=document.createElement('section'),button=document.createElement('button')
     const done=state==='done'
     item.className='card md-box'
     item.textContent=(name?name+' · ':'')+new Date(date).toLocaleString('de-DE')+' · '+capacity(size)+' · '+num(count)+' Punkte'+(events?' · '+num(events)+' Aufenthalte/Aktivitäten':'')+' · '+({done:'Gespeichert',failed:'Fehlgeschlagen: '+reason(error),preview:'Vorschau',upload:'Unvollständig'}[state]||'Wird geprüft')
     if(duplicates)item.append(' · '+num(duplicates)+' bereits vorhanden')
     if(skipped)item.append(' · '+num(skipped)+' übersprungen')
     if(quality){item.append(' · '+qualityText(quality));const download=document.createElement('button');download.className='ui-btn ui-btn--secondary';download.textContent='Qualitätsbericht (JSON)';download.onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({quality,skipped,duplicates},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='lh2gpx-import-qualitaet.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};item.append(download)}
     if(received>0&&received<size)item.append(' · '+capacity(received)+' übertragen · Dieselbe Datei zum Fortsetzen auswählen.')
     if(phase&&state!=='done'&&state!=='failed')item.append(' · '+(PHASE[phase]||phase)+(progress!=null?' '+pct(progress):''))
     button.textContent=done?'Strecke löschen':'Import verwerfen'
     button.className='ui-btn ui-btn--danger'
     button.onclick=async()=>{
      if(!confirm(item.textContent.slice(0,-button.textContent.length)+'\nDiesen Import endgültig aus dem Webkonto löschen?'))return
      button.disabled=true
      try{
       await call((done?'imports/':'uploads/')+encodeURIComponent(id),'DELETE',done?{'X-Confirm-Delete':id}:{'Tus-Resumable':'1.0.0'})
       item.remove();info.textContent='Import entfernt.';refreshSpace();Cloud.clear();reload()
      }catch(e){button.disabled=false;info.textContent=e.message}
     }
     if(state==='preview'){
      const compare=document.createElement('button');compare.textContent='Mit Bestand vergleichen';compare.className='ui-btn ui-btn--secondary'
      compare.onclick=async()=>{compare.disabled=true;try{const result=await (await call('imports/'+encodeURIComponent(id)+'/status?compare=true')).json();compare.textContent=result.overlap==null?'Vorschau nicht mehr verfügbar':num(result.overlap)+' exakte Treffer im Bestand (Momentaufnahme)'}catch(e){info.textContent=e.message}finally{compare.disabled=false}}
      item.append(compare)
      const keep=document.createElement('button');keep.textContent='Speichern';keep.className='ui-btn ui-btn--primary'
      keep.onclick=async()=>{keep.disabled=button.disabled=true;try{await call('imports/'+encodeURIComponent(id)+'/commit?retry=1','POST');keep.remove();button.remove();info.textContent='Import gespeichert. Zum Löschen die Liste neu öffnen.';refreshSpace();Cloud.clear();reload()}catch(e){keep.disabled=button.disabled=false;info.textContent=e.message}}
      item.append(keep)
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
  $('#mdRefreshImports').onclick=()=>{list.replaceChildren();load()}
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
  box.insertAdjacentHTML('beforeend','<p><b>So funktioniert es:</b> Du wählst eine Datei aus (Google-Zeitachse, GPX, KML/KMZ, TCX, FIT, GeoJSON oder ZIP, z. B. Strava- oder Apple-Health-Export). Sie wird an den LH2GPX-Server geschickt und geprüft. Nach der Prüfung wird sie direkt in deinem Webkonto gespeichert.</p>'+
   '<p class="md-warn"><b>Gut zu wissen:</b> Standortdaten verraten viel über dich, zum Beispiel wo du wohnst und arbeitest. Gesendet wird nur die Datei, die du hier auswählst. Nicht bestätigte Uploads löscht der Server nach 7 Tagen. Deine Daten auf diesem Gerät bleiben unverändert.</p>'+
   '<input type="file" id="mdCloudFile" accept=".gpx,.json,.zip,.kml,.kmz,.tcx,.fit,.geojson,.gz" aria-label="Datei auswählen"><label><input type="checkbox" id="mdCloudOk"> Ich möchte diese Datei hochladen und in meinem Webkonto speichern.</label>'+
   '<div id="mdCloudProg"></div><label><input id="mdReview" type="checkbox"> Vor dem Speichern die Prüfergebnisse ansehen</label><button type="button" class="ui-btn ui-btn--secondary" id="mdPause" hidden>Pausieren</button><button class="ui-btn ui-btn--secondary" id="mdCloudGo" disabled>Hochladen und speichern</button><button class="ui-btn ui-btn--secondary" id="mdCloudStop" hidden>Abbrechen</button>')
  const file=$('#mdCloudFile'),ok=$('#mdCloudOk'),go=$('#mdCloudGo'),stop=$('#mdCloudStop'),progHost=$('#mdCloudProg')
  const pause=$('#mdPause'),review=$('#mdReview')
  let job=null,stopped=false,prog=null,paused=false,resume=null,uploadKey=null
  function unpause(){
   paused=false
   pause.textContent='Pausieren'
   resume?.()
   resume=null
  }
  pause.onclick=()=>{
   if(paused)return unpause()
   paused=true
   pause.textContent='Fortsetzen'
   state.textContent='Pause nach dem laufenden Block. Bestätigte Daten bleiben auf dem Server.'
  }
  const checkpoint=async()=>{
   if(paused)await new Promise(resolve=>{resume=resolve})
   if(!stopped)state.textContent=''
  }
  function uploadRegistry(){
   try{
    const rows=JSON.parse(localStorage.getItem('lh2gpx-uploads')||'[]')
    const legacy=JSON.parse(localStorage.getItem('lh2gpx-upload')||'null')
    return [...(Array.isArray(rows)?rows:[]),...(legacy?[legacy]:[])].filter(x=>typeof x.key==='string'&&/^[0-9a-f-]{36}$/i.test(x.job))
   }catch{return []}
  }
  function remember(key,job){
   try{
    const rows=uploadRegistry().filter(x=>x.key!==key)
    if(job)rows.unshift({key,job})
    localStorage.setItem('lh2gpx-uploads',JSON.stringify(rows.slice(0,12)))
    localStorage.removeItem('lh2gpx-upload')
   }catch{}
  }
  function forget(){if(uploadKey)remember(uploadKey,null)}
  const ready=()=>go.disabled=!(file.files.length&&ok.checked)
  file.onchange=ok.onchange=ready
  const fail=res=>{throw Error(({401:'Bitte erneut anmelden.',409:'Der Stand hat sich geändert. Bitte erneut versuchen.',413:'Die Datei ist zu groß oder dein Speicher ist voll.',429:'Zu viele Versuche. Bitte später erneut versuchen.'})[res.status]||'Der Server konnte die Datei nicht annehmen.')}
  const call=async(...a)=>{const res=await api(...a);if(!res.ok)fail(res);return res}
  const makeProg=name=>{
   progHost.replaceChildren()
   if(typeof LH2GPXKit==='undefined'||!LH2GPXKit.progress)return null
   const p=LH2GPXKit.progress({title:'Webkonto-Import · '+name,steps:['1. Hochladen','2. Server prüft','3. Speichern'],phase:0,ratio:0,detail:'Verbindung wird vorbereitet …'})
   progHost.append(p.el);return p
  }
  const setFallback=t=>{state.textContent=prog?'':t}
  stop.onclick=async()=>{stopped=true;pause.hidden=true;unpause();go.disabled=stop.disabled=true;try{await call('uploads/'+job,'DELETE',null,{'Tus-Resumable':'1.0.0'});forget();job=null;go.onclick=upload;go.textContent='Hochladen und speichern';review.disabled=false;setFallback('Import verworfen.');prog?.fail('Import wurde abgebrochen und verworfen.')}catch{setFallback('Bitte prüfe deine Importe im Webkonto.');prog?.fail('Abbruch angefordert – bitte Importliste prüfen.')}stop.hidden=true;file.disabled=ok.disabled=false;ready();refreshSpace()}
  async function upload(){
   const data=file.files[0];if(!data)return
   stopped=false;job=null;unpause();review.disabled=go.disabled=file.disabled=ok.disabled=true;state.textContent=''
   prog=makeProg(data.name)
   const steps=['1. Hochladen','2. Server prüft','3. Speichern']
   try{
    // Resume an interrupted upload of the same file (name, size, date) where the server stopped.
    const first=await data.slice(0,65536).arrayBuffer()
    const last=await data.slice(-65536).arrayBuffer()
    const bytes=await new Blob([data.name,String(data.size),String(data.lastModified),first,last]).arrayBuffer()
    const key=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.')
    uploadKey=key;const saved=uploadRegistry().find(x=>x.key===key)
    let offset=0
    if(saved?.key===key){try{const res=await api('uploads/'+saved.job,'HEAD',null,{'Tus-Resumable':'1.0.0'});if(res.ok){job=saved.job;offset=Number(res.headers.get('Upload-Offset'))||0;setFallback('Upload wird fortgesetzt …');prog?.update({state:'running',phase:0,ratio:offset/Math.max(1,data.size),detail:'Unterbrochener Upload wird ab '+capacity(offset)+' fortgesetzt …',meta:[['Datei',data.name],['Übertragen',capacity(offset)+' / '+capacity(data.size)]]})}}catch{}}
    if(!job){job=(await (await call('uploads','POST',null,{'Tus-Resumable':'1.0.0','Upload-Length':String(data.size),'Upload-Metadata':meta(data.name)})).json()).id;remember(key,job)}
    pause.hidden=offset>=data.size;stop.hidden=false;stop.disabled=false
    const up=pace(b=>capacity(b)+'/s')
    while(offset<data.size){
     await checkpoint()
     if(stopped||!box.isConnected)return
     let res
     for(let attempt=0;;attempt++){
      try{
       res=await api('uploads/'+job,'PATCH',data.slice(offset,offset+4194304),{'Tus-Resumable':'1.0.0','Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)})
      }catch(err){if(attempt>=2)throw err}
      if(stopped)return
      if(res?.ok)break
      if(res&&(attempt>=2||(![409,429].includes(res.status)&&res.status<500)))fail(res)
      state.textContent='Verbindung unterbrochen. Der Upload-Stand wird geprüft …'
      await new Promise(resolve=>setTimeout(resolve,1000*2**attempt))
      await checkpoint()
      if(stopped||!box.isConnected)return
      const head=await call('uploads/'+job,'HEAD',null,{'Tus-Resumable':'1.0.0'})
      const confirmed=Number(head.headers.get('Upload-Offset'))
      if(confirmed===Math.min(data.size,offset+4194304)){res=head;break}
      if(confirmed!==offset)throw Error('Upload-Stand geändert. Bitte Datei erneut auswählen.')
      res=null
     }
     if(stopped)return
     const end=Number(res.headers.get('Upload-Offset'))
     if(!(end>offset))throw Error('Upload unterbrochen. Bitte erneut versuchen.')
     offset=end
     const frac=offset/Math.max(1,data.size),paceText=up(frac,offset)
     setFallback('1/3 Hochladen: '+pct(frac)+' · '+capacity(offset)+' von '+capacity(data.size)+paceText)
     prog?.update({state:'running',phase:0,ratio:frac*0.35,detail:'Übertrage 4-MiB-Blöcke an den Server'+paceText,meta:[['Phase','1/3 Hochladen'],['Daten',capacity(offset)+' / '+capacity(data.size)],['Abschnitt',pct(frac)]]})
    }
    pause.hidden=true;unpause()
    const check=pace(n=>num(Math.round(n))+' Punkte/s')
    for(;;){
     if(stopped||!box.isConnected)return
     const info=await (await call('imports/'+job+'/status')).json()
     if(stopped)return
     if(info.state==='failed'){forget();throw Error('Import fehlgeschlagen: '+reason(info.error))}
     if(info.state==='preview'||info.state==='done'){
      if(info.state==='done')break
      // Direct save remains the default. Review mode leaves the job pending.
      setFallback('Geprüft: '+found(info)+'. Wird gespeichert …')
      prog?.update({state:'running',phase:2,ratio:0.7,detail:'Prüfung abgeschlossen ('+found(info)+'). Übernehme ins Webkonto …',meta:[['Phase','3/3 Speichern'],['Punkte',num(info.points||0)],['Ereignisse',num(info.events||0)]]})
      const save=async()=>{stop.hidden=go.disabled=true;forget();prog?.update({state:'running',phase:2,ratio:0.72,detail:'Übernehme geprüfte Daten ins Webkonto …'});try{
       // Show the server's save progress while the commit request runs.
       let done=false;const pending=call('imports/'+job+'/commit?retry=1','POST').finally(()=>done=true),sp=pace(n=>num(Math.round(n))+' Punkte/s')
       ;(async()=>{while(!done&&box.isConnected){await new Promise(r=>setTimeout(r,1000));if(done)break;try{const i=await (await api('imports/'+job+'/status')).json();if(i.phase==='save'&&!done){const spText=sp(i.progress,i.progress*(info.points||0));setFallback('3/3 Speichern: '+pct(i.progress)+spText);prog?.update({state:'running',phase:2,ratio:0.7+(i.progress||0)*0.3,detail:'Dedupliziere & schreibe in die Webkonto-Datenbank'+spText,meta:[['Phase','3/3 Speichern'],['Abschnitt',pct(i.progress)],['Punkte',num(Math.round((i.progress||0)*(info.points||0)))+' / '+num(info.points||0)]]})}}catch{}}})()
       const res=await (await pending).json();forget();job=null;pause.hidden=stop.hidden=true;review.disabled=file.disabled=ok.disabled=false;go.textContent='Hochladen und speichern';go.onclick=upload;ready()
       const summary=found({...info,points:res.points??info.points,events:res.events??info.events})+(res.duplicates?'. '+num(res.duplicates)+' bereits vorhandene Einträge übersprungen':'')
       setFallback('✓ Gespeichert: '+summary+'. Die Daten liegen jetzt in deinem Webkonto.')
       prog?.done('Alle Daten wurden erfolgreich ins Webkonto übernommen.',[['Punkte',num(res.points??info.points??0)],['Ereignisse',num(res.events??info.events??0)],...(res.duplicates?[['Duplikate',num(res.duplicates)]]:[])])
       refreshSpace();Cloud.clear();reload()}catch(e){setFallback(e.message);prog?.fail(e.message);go.textContent='Erneut speichern';go.disabled=false;go.onclick=save}}
      if(review.checked){
       const detail=found(info)+(info.quality?' · '+qualityText(info.quality):'')
       state.textContent='Vorschau · '+detail+'. Du kannst den Import auch später unter Meine Daten speichern.'
       prog?.update({state:'running',phase:1,ratio:0.7,detail:'Bereit zur Übernahme'})
       go.textContent='Jetzt speichern'
       go.disabled=false
       go.onclick=()=>{state.textContent='';save()}
      }else await save()
      return
     }
     if(info.phase){
      const p=info.progress||0,chText=check(p,info.points||0),subPhase=PHASE[info.phase]||'Wird geprüft'
      setFallback('2/3 Prüfen: '+pct(p)+' · '+subPhase+(info.points?' · '+num(info.points)+' Punkte':'')+chText)
      prog?.update({state:'running',phase:1,ratio:0.35+p*0.35,detail:subPhase+chText,meta:[['Phase','2/3 Prüfen'],['Abschnitt',pct(p)],...(info.points?[['Punkte',num(info.points)]]:[]),...(info.events?[['Ereignisse',num(info.events)]]:[])]})
     }else{
      const waitTxt=info.state==='running'?'Prüf-Worker wird gestartet …':'Wartet auf einen freien Verarbeitungsplatz …'
      setFallback('2/3 Prüfen: '+waitTxt)
      prog?.update({state:'running',phase:1,ratio:null,detail:waitTxt,meta:[['Phase','2/3 Prüfen'],['Status',info.state==='running'?'Startet':'Warteschlange']]})
     }
     await new Promise(resolve=>setTimeout(resolve,1000))
    }
    forget();job=null;pause.hidden=stop.hidden=true;review.disabled=file.disabled=ok.disabled=false;ready();setFallback('✓ Gespeichert.');prog?.done('Im Webkonto gespeichert.',[['Status',steps[2]]]);refreshSpace()
   }catch(e){if(!stopped){setFallback(e.message);prog?.fail(e.message);pause.hidden=stop.hidden=true;review.disabled=file.disabled=ok.disabled=false;ready()}}
  }
  go.onclick=upload
 }
 function cover(){
  const el=$('.md-cover')
  if(!el||el.hidden||!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches)return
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
  cover();stage()
  $('#mdSearch').onclick=()=>archive()
  all('[data-md-kind]').forEach(b=>b.onclick=()=>archive(b.dataset.mdKind))
  if($('#mdShares'))$('#mdShares').onclick=()=>location.assign('freigaben.html')
  if($('#mdSync'))$('#mdSync').onclick=async e=>{
   const button=e.currentTarget
   button.disabled=true
   try{Cloud.clear();await reload()}finally{button.disabled=false}
  }
  if($('#mdTracker'))$('#mdTracker').onclick=()=>tracker()
  if(new URLSearchParams(location.search).get('tracker')==='link'&&$('#curtain').hidden){
   window.history.replaceState(null,'','/#mehr')
   tracker(true)
  }
  $('#mdHistory').onclick=history
  storage()
 }
 const meta=name=>'filename '+btoa(String.fromCharCode(...new TextEncoder().encode(String(name).slice(0,200))))
 function reason(code){
  return ({format:'Dateiformat nicht erkannt. Möglich sind Google-Zeitachse (JSON), GPX, KML/KMZ, TCX, FIT, GeoJSON oder ZIP.',corrupt:'Die Datei ist beschädigt oder unvollständig.',
   zip:'Das ZIP-Archiv ist beschädigt, verschlüsselt, zu groß oder enthält zu viele Dateien.',empty:'In der Datei wurden keine Wege, Orte oder Zeitstempel gefunden.',
   too_many:'Zu viele Punkte in einer Datei (höchstens 4 Mio.). Bitte aufteilen.',attempts:'Die Verarbeitung ist mehrfach abgebrochen. Bitte später erneut versuchen.'})[code]||'Unerwarteter Fehler beim Verarbeiten. Bitte später erneut versuchen.'
 }
 const qualityText=q=>'Qualität: '+num(q.gaps||0)+' Zeitlücken (>15 min), '+num(q.high_speed||0)+' hohe Geschwindigkeiten (>360 km/h), '+num(q.nonmonotonic||0)+' nicht aufsteigende Zeitstempel, '+num(q.missing_altitude||0)+' ohne Höhe'+(q.version>=2?' · '+num(q.high_acceleration||0)+' Beschleunigungshinweise · '+num(q.visits||0)+' Aufenthalte':'')+'. Nur Hinweise; Messwerte bleiben unverändert.'
 const found=i=>num(i.points||0)+' GPS-Punkte, '+num(i.events||0)+' Aufenthalte und Aktivitäten'+(i.skipped?' ('+num(i.skipped)+' ungültige übersprungen)':'')
 // Uploads one file with tus, waits for the server check and saves it. Returns the status.
 async function send(blob,progress=()=>{}){
  const api=async(path,method='GET',body,headers={})=>{
   const res=await fetch('/api/v1/'+path,{method,body,cache:'no-store',redirect:'error',headers:{'X-Web1':'1','Tus-Resumable':'1.0.0',...headers},signal:AbortSignal.timeout(120000)})
   if(!res.ok)throw Error(({401:'Bitte erneut anmelden.',413:'Dein Speicher im Webkonto ist voll.',429:'Zu viele Uploads gleichzeitig. Bitte später erneut versuchen.'})[res.status]||'Server-Fehler '+res.status+'.')
   return res
  }
  const job=(await (await api('uploads','POST',null,{'Upload-Length':String(blob.size),'Upload-Metadata':meta(blob.name||'GPS-Aufnahme.gpx')})).json()).id
  let offset=0
  while(offset<blob.size){
   const res=await api('uploads/'+job,'PATCH',blob.slice(offset,offset+4194304),{'Content-Type':'application/offset+octet-stream','Upload-Offset':String(offset)})
   const end=Number(res.headers.get('Upload-Offset'));if(!(end>offset))throw Error('Upload unterbrochen.')
   progress('upload',offset=end,blob.size)
  }
  for(;;){
   const info=await (await api('imports/'+job+'/status')).json()
   if(info.state==='failed')throw Error(reason(info.error))
   if(info.state==='preview'){await api('imports/'+job+'/commit?retry=1','POST');return info}
   progress('check');await new Promise(r=>setTimeout(r,2500))
  }
 }
 async function cloudReady(){
  try{
   const h={headers:{'X-Web1':'1','Tus-Resumable':'1.0.0'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(5000)}
   const [me,up]=await Promise.all([fetch('/api/v1/auth/me',h),fetch('/api/v1/uploads',{...h,method:'OPTIONS'})])
   return me.ok&&up.ok
  }catch{return false}
 }
 return {view,bind,tracker,cloud,cloudReady,send,manage,logout:()=>auth('logout')}
})()
