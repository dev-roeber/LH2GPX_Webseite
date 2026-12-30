'use strict'
;(()=>{
 const $=s=>document.querySelector(s)
 const $$=s=>Array.from(document.querySelectorAll(s))
 const q=new URLSearchParams(location.search)

 const b64uToBuf=s=>{const pad='='.repeat((4-s.length%4)%4);const bin=atob((s+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(bin,c=>c.charCodeAt(0))}
 const bufToB64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmtBytes=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB'
 const fmtDate=iso=>iso?new Date(iso).toLocaleDateString('de-DE',{dateStyle:'medium'}):'–'
 const relTime=iso=>{
  if(!iso)return 'Hinterlegt'
  const diff=Math.max(0,(Date.now()-new Date(iso).getTime())/1000)
  if(diff<60)return 'gerade eben'
  if(diff<3600)return 'vor '+Math.floor(diff/60)+' Min.'
  if(diff<86400)return 'vor '+Math.floor(diff/3600)+' Std.'
  return 'vor '+Math.floor(diff/86400)+' T.'
 }
 const parseUA=ua=>{
  if(!ua)return 'Unbekanntes Gerät'
  const b=/Edg\//.test(ua)?'Edge':/Firefox\//.test(ua)?'Firefox':/Chrome\//.test(ua)&&!/Chromium/.test(ua)?'Chrome':/Safari\//.test(ua)?'Safari':'Browser'
  const os=/iPhone|iPad/.test(ua)?'iOS':/Android/.test(ua)?'Android':/Mac OS X/.test(ua)?'macOS':/Windows/.test(ua)?'Windows':/Linux/.test(ua)?'Linux':''
  return os?b+' · '+os:b
 }
 const hdr={'X-Web1':'1','Content-Type':'application/json'}
 const provNames={password:'Passwort',google:'Google',apple:'Apple',passkey:'Passkey'}
 const provIcons={
  passkey:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 2-9.6 9.6M15.5 7.5 18 10l3-3-2.5-2.5"/></svg>',
  google:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 12h9"/></svg>',
  apple:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a3 3 0 0 1 3-3"/><path d="M18 13c0 4-2.5 8-6 8s-6-4-6-8a6 6 0 0 1 12 0Z"/></svg>',
  password:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>',
 }
 const tabMeta={
  overview:{tag:'Webkonto',title:'Konto & Sicherheit',sub:'Dein persönliches Kontrollzentrum für Sicherheitsstatus, Speicher, Anmeldewege und Schnellaktionen.'},
  profile:{tag:'Identität',title:'Profil & Daten',sub:'Anzeigename, E-Mail-Adresse, Rolle und Konto-ID verwalten.'},
  security:{tag:'Zugriffsschutz',title:'Sicherheit & Passkeys',sub:'Passkeys, verknüpfte Google-/Apple-Logins und Passwort-Stärke zentral steuern.'},
  sessions:{tag:'Geräte & Aktivität',title:'Sitzungen & Geräte',sub:'Aktive Browser-Sitzungen prüfen, fremde Sitzungen beenden und gekoppelte Tracker sehen.'},
  data:{tag:'Datenschutz',title:'Export & Löschung',sub:'Vollständigen DSGVO-Datenexport herunterladen oder das Webkonto unwiderruflich entfernen.'},
 }

 // Theme sync
 const themes=['system','light','dark']
 const applyTheme=t=>{
  document.documentElement.dataset.theme=t
  const label=t==='dark'?'Dunkel':t==='light'?'Hell':'System'
  for(const b of $$('[data-theme-toggle]'))b.textContent=label
 }
 try{applyTheme(localStorage.getItem('lh2gpx-theme')||'system')}catch{applyTheme('system')}
 for(const b of $$('[data-theme-toggle]'))b.onclick=()=>{
  const cur=document.documentElement.dataset.theme||'system'
  const next=themes[(themes.indexOf(cur)+1)%themes.length]
  try{localStorage.setItem('lh2gpx-theme',next)}catch{}
  Motion.reveal(b,()=>applyTheme(next))
 }

 const setBadge=(name,val)=>{for(const el of $$(`[data-badge="${name}"]`))el.textContent=String(val)}
 const notify=(msg,isErr)=>{
  const box=$('#accState')
  if(!msg){box.innerHTML='';return}
  if(window.LH2GPXKit&&LH2GPXKit.toast)LH2GPXKit.toast(msg,{error:Boolean(isErr)})
  box.innerHTML=isErr?`<div class="ui-error"><span class="ui-error__title">Hinweis</span><p>${esc(msg)}</p></div>`:''
 }

 function switchTab(tab){
  if(!tabMeta[tab])return
  for(const btn of $$('[data-tab]'))btn.setAttribute('aria-selected',String(btn.dataset.tab===tab))
  for(const p of $$('.acc-panel'))p.hidden=p.id!=='panel-'+tab
  const m=tabMeta[tab]
  $('#accSecTag').textContent=m.tag
  $('#accSecTitle').textContent=m.title
  $('#accSecSub').textContent=m.sub
 }
 for(const btn of $$('[data-tab]'))btn.onclick=()=>switchTab(btn.dataset.tab)
 for(const btn of $$('[data-jump]'))btn.onclick=()=>switchTab(btn.dataset.jump)

 const fmtErr=(raw,fb)=>window.LH2GPXKit?.errText?LH2GPXKit.errText(raw,fb):(raw||fb)
 if(q.get('error'))notify(fmtErr(q.get('error'),'Anmeldung fehlgeschlagen.'),true)
 else if(q.get('linked')){notify('Anmeldeweg '+(provNames[q.get('linked')]||q.get('linked'))+' wurde verknüpft.',false);switchTab('security')}

 async function api(path,opts={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts,headers:{'X-Web1':'1',...(opts.headers||{})}})
  if(res.status===204)return null
  const data=await res.json().catch(()=>({}))
  if(!res.ok)throw Object.assign(Error(LH2GPXKit.statusText(res.status,opts.method,path)),{status:res.status})
  return data
 }

 function initials(p){return ((p.display_name||p.email||p.user_id||'?').trim().slice(0,2)).toUpperCase()}

 function renderSecurityScore(prof,enabled){
  const idents=prof.identities||[]
  const hasEmail=Boolean(prof.email && prof.email_verified)
  const hasPasskey=idents.some(i=>i.provider==='passkey')
  const providers=new Set(idents.map(i=>i.provider).filter(k=>['password','passkey',...enabled].includes(k)))
  const hasBackup=providers.size>=2


  let score=0
  if(hasEmail)score+=25
  if(hasPasskey)score+=50
  if(hasBackup)score+=25


  const circ=2*Math.PI*46
  const off=circ*(1-score/100)
  const level=score===100?'Vollständig':score>=50?'Teilweise':'Offen'
  $('#secRing').innerHTML=`<svg viewBox="0 0 110 110" aria-hidden="true"><circle class="track" cx="55" cy="55" r="46"/><circle class="fill${score<55?' fill--warn':''}" cx="55" cy="55" r="46" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><div class="acc-ring-val"><b>${score}%</b><small>Checkliste</small></div>`
  $('#secStatusBadge').textContent=level
  $('#secStatusBadge').className='acc-badge'+(score<55?' acc-badge--danger':'')

  const tips=[]
  if(!hasPasskey)tips.push('einen Passkey (Face ID / Touch ID) hinzuzufügen')
  if(!hasBackup)tips.push('einen zweiten Anmeldeweg als Backup zu verknüpfen')
  if(!hasEmail)tips.push('deine E-Mail-Adresse zu bestätigen')
  $('#secAdvice').textContent=tips.length?'Empfehlung: Erhöhe den Schutz deines Kontos, indem du '+tips.join(' und ')+'.':'Alle drei Empfehlungen sind umgesetzt.'

  const pills=[
   {ok:hasPasskey,label:hasPasskey?'✓ Passkey aktiv':'Passkey fehlt'},
   {ok:hasBackup,label:hasBackup?'✓ Backup-Login':'Nur 1 Login-Weg'},
   {ok:hasEmail,label:hasEmail?'✓ E-Mail bestätigt':'E-Mail unbestätigt'},
   {ok:true,label:`${(prof.sessions||[]).length} aktive Sitzung${(prof.sessions||[]).length===1?'':'en'}`},
  ]
  $('#secChecks').innerHTML=pills.map(p=>`<span class="acc-badge${p.ok?'':' acc-badge--neutral'}">${esc(p.label)}</span>`).join('')
 }

 function renderStorage(prof,me){
  const used=prof.used_bytes||0,quota=prof.quota_bytes||1
  const pct=Math.min(100,(used/quota)*100)
  $('#accQuota').textContent=`${fmtBytes(used)} / ${fmtBytes(quota)} (${pct.toFixed(1)} %)`
  const parts=(me&&me.parts)||{}
  const segDefs=[
   ['google','Google-Zeitachse','acc-seg-google'],
   ['gpx','GPX','acc-seg-gpx'],
   ['tracker','Tracker','acc-seg-tracker'],
   ['mixed','Gemischt','acc-seg-mixed'],
   ['pending','Unfertig','acc-seg-other'],
   ['other','Sonstiges','acc-seg-other'],
  ]
  const activeSegs=segDefs.filter(([k])=>(parts[k]||0)>0)
  const totalParts=activeSegs.reduce((s,[k])=>s+(parts[k]||0),0)||used||1
  if(activeSegs.length){
   $('#accSegBar').innerHTML=activeSegs.map(([k,,cls])=>`<i class="${cls}" style="width:${Math.max(2,(parts[k]/quota)*100).toFixed(2)}%"></i>`).join('')
   $('#accLegend').innerHTML=activeSegs.map(([k,label,cls])=>`<div class="acc-legend-item"><span><i class="acc-legend-dot ${cls}"></i>${esc(label)}</span><strong>${fmtBytes(parts[k])}</strong></div>`).join('')
  }else{
   $('#accSegBar').innerHTML=`<i class="acc-seg-google" style="width:${pct.toFixed(1)}%"></i>`
   $('#accLegend').innerHTML=`<div class="acc-legend-item"><span><i class="acc-legend-dot acc-seg-google"></i>Belegt</span><strong>${fmtBytes(used)}</strong></div><div class="acc-legend-item"><span>Frei</span><strong>${fmtBytes(Math.max(0,quota-used))}</strong></div>`
  }
  const free=Math.max(0,quota-used)
  $('#accMeta').textContent=`${fmtBytes(free)} frei · Tarif: ${(me&&me.plan==='free')?'Kostenlos':'Webkonto'} · Rolle: ${prof.role==='admin'?'Administrator':'Mitglied'}`
 }

 async function load(){
  try{
   const [prov,prof,me]=await Promise.all([
    fetch('auth/providers',{cache:'no-store'}).then(r=>r.ok?r.json():{providers:[]}),
    api('/api/v1/account/profile'),
    fetch('/api/v1/auth/me',{credentials:'same-origin',cache:'no-store',headers:{'X-Web1':'1'}}).then(r=>r.ok?r.json():null).catch(()=>null),
   ])
   $('#accLoading').hidden=true
   $('#accGuest').hidden=true
   $('#accBody').hidden=false
   for(const b of $$('[data-logout]'))b.hidden=false
   $('#adminLink').hidden=prof.role!=='admin'
   $('#adminLinkMob').hidden=prof.role!=='admin'

   // Sidebar & Profile header
   const init=initials(prof)
   $('#sideUserCard').hidden=false
   $('#sideAvatar').textContent=init
   $('#sideName').textContent=prof.display_name||prof.email||'Mein Konto'
   $('#sideEmail').textContent=prof.email||prof.user_id.slice(0,8)+'…'
   $('#profAvatar').textContent=init
   $('#profTitle').textContent=prof.display_name||prof.email||'Mein Profil'
   $('#profRoleBadge').textContent=prof.role==='admin'?'Administrator':'Mitglied'
   $('#profVerBadge').hidden=!prof.email_verified
   $('#profUid').textContent=prof.user_id
   $('#profCreated').textContent='Erstellt am '+fmtDate(prof.created_at)+(prof.last_login_at?' · Letzte Anmeldung '+relTime(prof.last_login_at):'')

   $('#displayName').value=prof.display_name||''
   $('#emailInput').value=prof.email||''

   // Badges
   const idents=prof.identities||[],sess=prof.sessions||[],devs=(me&&me.devices)||[]
   setBadge('identities',idents.length)
   setBadge('sessions',sess.length)
   $('#identCountBadge').textContent=idents.length+' aktiv'

   // Overview KPIs + Security Score + Storage
   renderSecurityScore(prof,prov.providers||[])
   renderStorage(prof,me)
   const usedPct=prof.quota_bytes>0?((prof.used_bytes/prof.quota_bytes)*100).toFixed(1):'0.0'
   $('#accKpis').innerHTML=`
    <article class="acc-kpi"><span class="acc-kpi-label">Speicher</span><span class="acc-kpi-val">${fmtBytes(prof.used_bytes)}</span><span class="acc-kpi-sub">${usedPct} % von ${fmtBytes(prof.quota_bytes)}</span></article>
    <article class="acc-kpi"><span class="acc-kpi-label">Anmeldewege</span><span class="acc-kpi-val">${idents.length}</span><span class="acc-kpi-sub">${[...new Set(idents.map(i=>provNames[i.provider]||i.provider))].join(', ')||'Keine'}</span></article>
    <article class="acc-kpi"><span class="acc-kpi-label">Aktive Sitzungen</span><span class="acc-kpi-val">${sess.length}</span><span class="acc-kpi-sub">Inkl. diesem Browser</span></article>
    <article class="acc-kpi"><span class="acc-kpi-label">Tracker-Geräte</span><span class="acc-kpi-val">${devs.length}</span><span class="acc-kpi-sub">von ${(me&&me.device_limit)||3} Kopplungen</span></article>
   `

   // Providers & Password state
   const provList=prov.providers||[]
   const linkedSet=new Set(idents.map(i=>i.provider))
   $('#linkGoogleBtn').hidden=!provList.includes('google')
   $('#linkGoogleBtn').textContent=linkedSet.has('google')?'Google erneut verknüpfen':'Google verknüpfen'
   $('#linkAppleBtn').hidden=!provList.includes('apple')
   $('#linkAppleBtn').textContent=linkedSet.has('apple')?'Apple erneut verknüpfen':'Apple verknüpfen'
   $('#addPasskeyBtn').hidden=!window.PublicKeyCredential

   const hasPw=linkedSet.has('password')
   $('#curPwWrap').hidden=!hasPw
   $('#curPw').required=hasPw
   $('#pwHeading').textContent=hasPw?'Passwort ändern':'Passwort festlegen'
   $('#pwStatusBadge').textContent=hasPw?'Aktiv (scrypt)':'Nicht gesetzt'

   // Identities list
   const canRemove=idents.length>1
   $('#identitiesList').innerHTML=idents.map(i=>`
    <li class="acc-item">
     <div class="acc-item-main">
      <div class="acc-item-icon">${provIcons[i.provider]||provIcons.password}</div>
      <div class="acc-item-text">
       <strong>${esc(provNames[i.provider]||i.provider)}${i.label&&i.label!==i.provider?' · '+esc(i.label):''}</strong>
       <small>${i.email?esc(i.email)+' · ':''}${i.last_used_at?'Zuletzt genutzt '+relTime(i.last_used_at):'Hinterlegt'}</small>
      </div>
     </div>
     ${canRemove?`<button type="button" class="ui-btn ui-btn--danger ui-btn--sm" data-del-ident="${esc(i.id)}">Entfernen</button>`:'<span class="acc-badge acc-badge--neutral">Letzter Login-Weg</span>'}
    </li>`).join('')||'<li class="acc-item">Keine verknüpften Anmeldewege.</li>'

   // Sessions list
   $('#sessionsList').innerHTML=sess.map(s=>`
    <li class="acc-item">
     <div class="acc-item-main">
      <div class="acc-item-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="14" rx="2"/><path d="M8 21h8M12 18v3"/></svg></div>
      <div class="acc-item-text">
       <strong>${esc(parseUA(s.user_agent))} ${s.current?'<span class="acc-badge">Aktuell</span>':''}</strong>
       <small>IP: ${esc(s.ip_hint||'unbekannt')} · Aktivität: ${esc(relTime(s.last_seen_at))}</small>
      </div>
     </div>
     ${s.current?'':`<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-del-sess="${esc(s.id)}">Abmelden</button>`}
    </li>`).join('')||'<li class="acc-item">Keine aktiven Sitzungen.</li>'

   // Devices list
   $('#devicesList').innerHTML=devs.map(d=>`
    <li class="acc-item">
     <div class="acc-item-main">
      <div class="acc-item-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/></svg></div>
      <div class="acc-item-text">
       <strong>Slot ${d.slot}: ${esc(d.label||'Gekoppeltes Gerät')}</strong>
       <small>Tracking: ${d.enabled?'Aktiv':'Aus'} · Cloud-Sync: ${d.sync?'Aktiv':'Aus'}</small>
      </div>
     </div>
     <span class="acc-badge${d.enabled?'':' acc-badge--neutral'}">${d.enabled?'Aktiv':'Pausiert'}</span>
    </li>`).join('')||'<li class="acc-item">Noch keine Tracker-Geräte gekoppelt.</li>'
  }catch(err){
   $('#accLoading').hidden=true
   if(err.status===401){
    $('#accGuest').hidden=false
    $('#accBody').hidden=true
    for(const b of $$('[data-logout]'))b.hidden=true
   }else{
    notify(err.message,true)
   }
  }
 }

 // Password strength meter & toggle
 $('#togglePwBtn').onclick=()=>{
  const inp=$('#newPw')
  const show=inp.type==='password'
  inp.type=show?'text':'password'
  $('#togglePwBtn').textContent=show?'Verbergen':'Zeigen'
 }
 $('#newPw').oninput=()=>{
  const v=$('#newPw').value
  let pts=0
  if(v.length>=10)pts+=35
  if(v.length>=14)pts+=20
  if(/[a-z]/.test(v)&&/[A-Z]/.test(v))pts+=20
  if(/\d/.test(v))pts+=12
  if(/[^A-Za-z0-9]/.test(v))pts+=13
  const bar=$('#pwStrengthBar'),txt=$('#pwStrengthText')
  bar.style.width=Math.min(100,pts)+'%'
  bar.style.background=pts>=75?'var(--accent)':pts>=45?'var(--contour)':'var(--danger)'
  txt.textContent=!v?'Mindestens 10 Zeichen, idealerweise mit Zahlen und Sonderzeichen.':pts>=75?'Starkes Passwort ✓':pts>=45?'Mittel – noch ein paar Zeichen oder Sonderzeichen ergänzen.':'Zu schwach – mindestens 10 Zeichen erforderlich.'
 }

 $('#accRefreshBtn').onclick=()=>load()
 $('#copyUidBtn').onclick=()=>{
  const uid=$('#profUid').textContent
  if(uid&&navigator.clipboard)navigator.clipboard.writeText(uid).then(()=>notify('Konto-ID kopiert.',false)).catch(()=>{})
 }

 $('#profileForm').onsubmit=async e=>{
  e.preventDefault();notify('')
  try{
   await api('/api/v1/account/profile',{method:'PATCH',headers:hdr,body:JSON.stringify({display_name:$('#displayName').value.trim(),email:$('#emailInput').value.trim()||null})})
   notify('Profil gespeichert.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#pwForm').onsubmit=async e=>{
  e.preventDefault();notify('')
  try{
   await api('/api/v1/account/password',{method:'POST',headers:hdr,body:JSON.stringify({current_password:$('#curPw').value||null,new_password:$('#newPw').value})})
   $('#curPw').value='';$('#newPw').value='';$('#newPw').oninput()
   notify('Passwort gespeichert.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#addPasskeyBtn').onclick=async()=>{
  notify('')
  try{
   const opt=await api('/auth/passkey/register/options',{method:'POST',headers:hdr})
   const pub=opt.options
   pub.challenge=b64uToBuf(pub.challenge)
   pub.user.id=b64uToBuf(pub.user.id)
   if(Array.isArray(pub.excludeCredentials))pub.excludeCredentials=pub.excludeCredentials.map(c=>({...c,id:b64uToBuf(c.id)}))
   const cred=await navigator.credentials.create({publicKey:pub})
   if(!cred)throw Error('Passkey-Erstellung abgebrochen.')
   const payload={
    id:cred.id,
    rawId:bufToB64u(cred.rawId),
    type:cred.type,
    response:{
     clientDataJSON:bufToB64u(cred.response.clientDataJSON),
     attestationObject:bufToB64u(cred.response.attestationObject),
     transports:cred.response.getTransports?cred.response.getTransports():[]
    }
   }
   await api('/auth/passkey/register/verify',{method:'POST',headers:hdr,body:JSON.stringify({challenge_id:opt.challenge_id,credential:payload,label:$('#passkeyLabel').value.trim()||'Passkey'})})
   $('#passkeyLabel').value=''
   notify('Passkey hinzugefügt.',false)
   await load()
  }catch(err){notify(err.name==='NotAllowedError'?'Passkey-Erstellung abgebrochen.':err.message,true)}
 }

 $('#identitiesList').onclick=async e=>{
  const btn=e.target.closest('[data-del-ident]')
  if(!btn)return
  notify('')
  try{
   await api('/api/v1/account/identities/'+encodeURIComponent(btn.dataset.delIdent),{method:'DELETE'})
   notify('Anmeldeweg entfernt.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#sessionsList').onclick=async e=>{
  const btn=e.target.closest('[data-del-sess]')
  if(!btn)return
  notify('')
  try{
   await api('/api/v1/account/sessions/'+encodeURIComponent(btn.dataset.delSess),{method:'DELETE'})
   notify('Sitzung beendet.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 $('#revokeOthersBtn').onclick=async()=>{
  notify('')
  try{
   const r=await api('/api/v1/account/sessions/revoke-others',{method:'POST',headers:hdr})
   notify((r.revoked||0)+' andere Sitzung(en) beendet.',false)
   await load()
  }catch(err){notify(err.message,true)}
 }

 for(const b of $$('[data-logout]'))b.onclick=async()=>{
  await globalThis.caches?.delete('lh2gpx-map-1').catch(()=>{});try{indexedDB.deleteDatabase('lh2gpx-film');localStorage.removeItem('lh2gpx-film')}catch{}
  await fetch('auth/logout',{method:'POST',credentials:'same-origin'}).catch(()=>{})
  location.replace('./')
 }

 // 2-step delete confirmation dialog
 const delDlg=$('#deleteDialog'),delInp=$('#deleteConfirmInput'),delBtn=$('#confirmDeleteBtn')
 $('#deleteAccBtn').onclick=()=>{delInp.value='';delBtn.disabled=true;delDlg.showModal()}
 $('#closeDeleteDlg').onclick=()=>delDlg.close()
 $('#cancelDeleteBtn').onclick=()=>delDlg.close()
 delInp.oninput=()=>{delBtn.disabled=delInp.value.trim().toUpperCase()!=='LÖSCHEN'}
 $('#deleteForm').onsubmit=async e=>{
  e.preventDefault()
  if(delInp.value.trim().toUpperCase()!=='LÖSCHEN')return
  try{
   await api('/api/v1/account',{method:'DELETE',headers:{'X-Confirm-Delete':'account'}})
   location.replace('./')
  }catch(err){delDlg.close();notify(err.message,true)}
 }

 load()
})()
