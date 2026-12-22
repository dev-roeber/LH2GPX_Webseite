'use strict'
;(()=>{
 const $=s=>document.querySelector(s)
 const $$=s=>Array.from(document.querySelectorAll(s))
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
 const fmtBytes=b=>b>=1073741824?(b/1073741824).toFixed(2)+' GB':b>=1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB'
 const fmtDate=iso=>iso?new Date(iso).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'}):'–'
 const relTime=iso=>{
  if(!iso)return 'nie'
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
 const tabMeta={
  overview:{tag:'System & Kennzahlen',title:'Übersicht',sub:'Echtzeit-Kennzahlen, Speicherverteilung, 7-Tage-Aktivität und Systemstatus – strikt ohne GPS-Daten.'},
  users:{tag:'Nutzerverwaltung',title:'Konten & Kontingente',sub:'Konten suchen, anlegen, Rollen und Speicherlimits anpassen oder Zugriffe sofort sperren.'},
  security:{tag:'Zugriffsschutz',title:'Sicherheit & Sitzungen',sub:'Alle aktiven Sitzungen systemweit im Blick behalten, fremde Sitzungen sofort widerrufen.'},
  errors:{tag:'Stabilität',title:'Fehler-Monitor',sub:'Aggregierte Client- und API-Fehler aus web1.errors ohne personenbezogene Nutzdaten.'},
  audit:{tag:'Nachvollziehbarkeit',title:'Sicherheits-Audit-Log',sub:'Alle Anmeldungen, Passkey-Änderungen und Admin-Eingriffe (ohne Standortdaten).'},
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

 const state={
  tab:'overview',
  userFilter:'all',
  userSort:'newest',
  userQuery:'',
  errKind:'all',
  errDays:14,
  auditFilter:'',
  usersList:[],
  auditEntries:[],
  activeUid:null,
  activeUser:null,
  autoTimer:null,
 }

 const setBadge=(name,val)=>{for(const el of $$(`[data-badge="${name}"]`))el.textContent=String(val)}
 const notify=(msg,isErr)=>{
  const box=$('#adminState')
  if(!msg){box.innerHTML='';return}
  if(window.LH2GPXKit&&LH2GPXKit.toast)LH2GPXKit.toast(msg,{error:Boolean(isErr)})
  box.innerHTML=isErr?`<div class="ui-error"><span class="ui-error__title">Hinweis</span><p>${esc(msg)}</p></div>`:''
 }

 async function api(path,opts={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts,headers:{'X-Web1':'1',...(opts.headers||{})}})
  if(res.status===204)return null
  const data=await res.json().catch(()=>({}))
  if(!res.ok){
   const raw=data.detail||data.error||''
   const msg=window.LH2GPXKit?.errText?LH2GPXKit.errText(raw,'Fehler ('+res.status+')'):(raw||'Fehler ('+res.status+')')
   throw Object.assign(Error(msg),{status:res.status})
  }
  return data
 }

 function switchTab(tab){
  if(!tabMeta[tab])return
  state.tab=tab
  for(const btn of $$('[data-tab]'))btn.setAttribute('aria-selected',String(btn.dataset.tab===tab))
  for(const p of $$('.adm-panel'))p.hidden=p.id!=='panel-'+tab
  const m=tabMeta[tab]
  $('#sectionTag').textContent=m.tag
  $('#sectionTitle').textContent=m.title
  $('#sectionSub').textContent=m.sub
 }
 for(const btn of $$('[data-tab]'))btn.onclick=()=>switchTab(btn.dataset.tab)

 // Keyboard shortcuts: / search, r reload, 1-5 tabs
 addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const tag=(document.activeElement?.tagName||'').toLowerCase()
  if(tag==='input'||tag==='textarea'||tag==='select')return
  if(e.key==='/'){e.preventDefault();switchTab('users');$('#searchInput').focus()}
  else if(e.key==='r'||e.key==='R'){e.preventDefault();loadAll()}
  else if(e.key>='1'&&e.key<='5'){switchTab(['overview','users','security','errors','audit'][Number(e.key)-1])}
 })

 // Auto-refresh 30s toggle
 $('#autoRefreshBtn').onclick=e=>{
  const btn=e.currentTarget
  const on=btn.getAttribute('aria-pressed')!=='true'
  btn.setAttribute('aria-pressed',String(on))
  clearInterval(state.autoTimer)
  state.autoTimer=on?setInterval(()=>loadAll(true),30000):null
  $('#sideStatusText').textContent=on?'Live (30s)':'Verbunden'
 }

 function initials(u){return ((u.display_name||u.email||u.user_id||'?').trim().slice(0,2)).toUpperCase()}

 function fmtUptime(s){
  if(!Number.isFinite(s)||s<0)return '–'
  const d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60)
  return d?d+'d '+h+'h':h?h+'h '+m+'m':m+'m'
 }
 function renderOverview(ov){
  const a=ov.accounts,st=ov.storage,sy=ov.system||{},rt=ov.runtime||{}
  const pct=st.quota_bytes>0?Math.min(100,(st.used_bytes/st.quota_bytes)*100):0
  const queues=(rt.imports_active||0)+(rt.exports_active||0)
  const diskPct=rt.disk_total_bytes>0?Math.round(((rt.disk_total_bytes-rt.disk_free_bytes)/rt.disk_total_bytes)*100):0
  $('#kpiGrid').innerHTML=`
   <article class="adm-kpi"><span class="adm-kpi-label">Konten</span><span class="adm-kpi-val">${a.total}</span><span class="adm-kpi-sub">${a.active} aktiv · ${a.admins} Admin · ${a.disabled} gesperrt</span></article>
   <article class="adm-kpi"><span class="adm-kpi-label">Aktivität (7 T.)</span><span class="adm-kpi-val">${a.logins_7d}</span><span class="adm-kpi-sub">${a.logins_24h} Logins (24h) · +${a.new_7d} neu</span></article>
   <article class="adm-kpi${pct>85?' adm-kpi--warn':''}"><span class="adm-kpi-label">Speicher</span><span class="adm-kpi-val">${fmtBytes(st.used_bytes)}</span><span class="adm-kpi-sub">von ${fmtBytes(st.quota_bytes)} (${pct.toFixed(1)} %)</span></article>
   <article class="adm-kpi"><span class="adm-kpi-label">Sitzungen &amp; Geräte</span><span class="adm-kpi-val">${ov.sessions_active}</span><span class="adm-kpi-sub">${sy.devices_total??0} Geräte · ${sy.devices_sync_enabled??0} Sync</span></article>
   <article class="adm-kpi${(sy.errors_24h||0)>0?' adm-kpi--warn':''}"><span class="adm-kpi-label">Fehler (24h)</span><span class="adm-kpi-val">${sy.errors_24h??0}</span><span class="adm-kpi-sub">${sy.errors_unique??0} eindeutige Einträge</span></article>
   <article class="adm-kpi${diskPct>85?' adm-kpi--warn':''}"><span class="adm-kpi-label">System &amp; Queues</span><span class="adm-kpi-val">${fmtBytes(rt.db_size_bytes||0)}</span><span class="adm-kpi-sub">${queues} aktive Jobs · Uptime ${fmtUptime(rt.uptime_s)} · Disk ${diskPct}%</span></article>
  `
  // Storage Donut
  const circ=251.33
  const arc=$('#storageDonutArc')
  arc.style.strokeDashoffset=String(circ-(circ*pct)/100)
  arc.classList.toggle('fill--danger',pct>85)
  $('#donutPct').textContent=pct.toFixed(1)+' %'
  $('#storagePctBadge').textContent=pct.toFixed(1)+' % belegt'
  const free=Math.max(0,st.quota_bytes-st.used_bytes)
  $('#storageSummary').innerHTML=`
   <div><strong>${fmtBytes(st.used_bytes)}</strong> <small class="show-note">belegt</small></div>
   <div><strong>${fmtBytes(free)}</strong> <small class="show-note">verfügbar</small></div>
   <div class="adm-bar${pct>85?' adm-bar--danger':''}"><i style="width:${pct.toFixed(1)}%"></i></div>
  `
  $('#topStorageList').innerHTML=(ov.top_storage||[]).map(u=>`
   <li class="adm-top-item" data-open-user="${esc(u.user_id)}">
    <span><strong>${esc(u.display_name||u.email||u.user_id)}</strong></span>
    <span>${fmtBytes(u.used_bytes)} / ${fmtBytes(u.quota_bytes)}</span>
   </li>`).join('')||'<li>Keine Konten</li>'

  // 7-day sparkline
  const act=ov.activity_7d||[]
  const maxVal=Math.max(1,...act.map(d=>Math.max(d.logins,d.events)))
  $('#activitySpark').innerHTML=act.map(d=>{
   const hEv=Math.max(6,Math.round((d.events/maxVal)*100))
   const hLo=Math.max(d.logins?8:4,Math.round((d.logins/maxVal)*100))
   const wd=new Date(d.day+'T12:00:00Z').toLocaleDateString('de-DE',{weekday:'short'})
   return `<div class="adm-spark-col" title="${esc(d.day)}: ${d.logins} Logins, ${d.events} Events">
    <div class="adm-spark-bars">
     <i class="adm-spark-b" style="height:${hLo}%"></i>
     <i class="adm-spark-b adm-spark-b--all" style="height:${hEv}%"></i>
    </div>
    <small>${esc(wd)}</small>
   </div>`
  }).join('')

  // Provider distribution
  const idMap=ov.identities_by_provider||{}
  const totalId=Object.values(idMap).reduce((s,v)=>s+v,0)
  $('#providerDist').innerHTML=['password','google','apple','passkey'].map(k=>{
   const cnt=idMap[k]||0
   const p=totalId>0?(cnt/totalId)*100:0
   return `<div class="adm-dist-row"><div class="adm-dist-meta"><b>${esc(provNames[k])}</b><span>${cnt} (${p.toFixed(0)} %)</span></div><div class="adm-bar"><i style="width:${p.toFixed(1)}%"></i></div></div>`
  }).join('')

  // System status
  $('#dbMigrationBadge').textContent='DB Migration '+(sy.db_migration??'–')
  const imp=sy.imports_by_state||{},exp=sy.exports_by_state||{}
  $('#systemKv').innerHTML=`
   <div class="adm-kv-item"><small>Importe fertig</small><strong>${imp.done||0}</strong></div>
   <div class="adm-kv-item"><small>Importe aktiv</small><strong>${(imp.running||0)+(imp.queued||0)}</strong></div>
   <div class="adm-kv-item"><small>Exporte aktiv</small><strong>${(exp.running||0)+(exp.queued||0)}</strong></div>
   <div class="adm-kv-item"><small>Aktive Freigaben</small><strong>${sy.shares_active||0}</strong></div>
   <div class="adm-kv-item"><small>Datenbank · Antwortzeit</small><strong>${Number.isFinite(rt.db_ping_ms)?rt.db_ping_ms+' ms':'–'}</strong></div>
   <div class="adm-kv-item"><small>DB-Verbindungen</small><strong>${Number.isFinite(rt.db_connections)?rt.db_connections+' / '+rt.db_max_connections:'–'}</strong></div>
   <div class="adm-kv-item"><small>Serverlast · 1 Min.</small><strong>${Number.isFinite(rt.load_1m)?rt.load_1m:'Nicht verfügbar'}</strong></div>
  `
  const ac=ov.auth_config||{}
  const provHtml=[['Passwort',ac.password],['Passkeys',ac.passkey],['Google OIDC',ac.google],['Apple OIDC',ac.apple],['Offene Registrierung',ac.registration]]
   .map(([n,on])=>`<span class="adm-badge ${on?'':'adm-badge--neutral'}">${esc(n)}: ${on?'Aktiv':'Aus'}</span>`).join('')
  $('#authProviderBadges').innerHTML=provHtml
  $('#secProviderBadges').innerHTML=provHtml
 }

 function renderUsers(data){
  state.usersList=data.users||[]
  setBadge('users',data.total_users)
  $('#usersList').innerHTML=state.usersList.map(u=>{
   const pct=u.quota_bytes>0?Math.min(100,(u.used_bytes/u.quota_bytes)*100):0
   const avCls=u.disabled?'adm-avatar--disabled':u.role==='admin'?'adm-avatar--admin':''
   const chips=(u.providers||[]).map(p=>`<span class="adm-chip">${esc(provNames[p]||p)}</span>`).join('')
   return `<article class="adm-user${u.disabled?' adm-user--disabled':''}">
    <div class="adm-avatar ${avCls}" aria-hidden="true">${esc(initials(u))}</div>
    <div class="adm-user-main">
     <div class="adm-user-title">
      <strong>${esc(u.display_name||u.email||u.user_id)}</strong>
      ${u.role==='admin'?'<span class="adm-badge">Admin</span>':''}
      ${u.disabled?'<span class="adm-badge adm-badge--danger">Gesperrt</span>':''}
     </div>
     <div class="adm-user-meta">
      <span>${esc(u.email||'Keine E-Mail')}</span>
      <span>· Login: ${esc(relTime(u.last_login_at))}</span>
      <span>· ${u.sessions} Sitz. · ${u.devices} Geräte · ${u.imports} Imp.</span>
     </div>
     <div class="adm-chips">${chips||'<span class="adm-chip">Legacy</span>'}</div>
    </div>
    <div class="adm-user-storage">
     <div class="row spread"><span>${fmtBytes(u.used_bytes)}</span><small>${fmtBytes(u.quota_bytes)}</small></div>
     <div class="adm-bar${pct>90?' adm-bar--danger':''}"><i style="width:${pct.toFixed(1)}%"></i></div>
    </div>
    <div class="adm-user-actions">
     <button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-open-user="${esc(u.user_id)}">Verwalten</button>
    </div>
   </article>`
  }).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine Konten gefunden</span><p>Passe Suche oder Filter an.</p></div>'
 }

 function renderGlobalSessions(data){
  const list=data.sessions||[]
  setBadge('sessions',list.length)
  $('#sessionsCountNote').textContent=list.length+' aktive Sitzung(en)'
  $('#globalSessionsList').innerHTML=list.map(s=>`
   <article class="adm-row-card">
    <div class="stack" style="gap:3px">
     <div class="row wrap gap">
      <strong>${esc(s.email||s.display_name||s.user_id)}</strong>
      ${s.role==='admin'?'<span class="adm-badge">Admin</span>':''}
      ${s.current?'<span class="adm-badge adm-badge--sync">Aktuelle Sitzung</span>':''}
     </div>
     <small class="show-note">${esc(parseUA(s.user_agent))} · Netz: ${esc(s.ip_hint||'–')} · Aktiv: ${esc(relTime(s.last_seen_at))} · Läuft ab: ${esc(fmtDate(s.expires))}</small>
    </div>
    ${s.current?'':`<button type="button" class="ui-btn ui-btn--danger ui-btn--sm" data-revoke-sess="${esc(s.id)}">Beenden</button>`}
   </article>`).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine aktiven Sitzungen</span></div>'
 }

 function renderErrors(data){
  const list=data.errors||[]
  setBadge('errors',list.length)
  $('#errorsList').innerHTML=list.map(e=>`
   <article class="adm-row-card">
    <div class="stack" style="gap:4px">
     <div class="row wrap gap">
      <span class="adm-badge ${e.kind==='api'?'adm-badge--danger':'adm-badge--sync'}">${esc(e.kind.toUpperCase())}</span>
      <strong>${esc(e.message)}</strong>
      <span class="adm-chip">${e.count}×</span>
      ${e.release?`<span class="adm-chip">${esc(e.release)}</span>`:''}
     </div>
     <span class="adm-mono">${esc(e.place||'–')}</span>
     <small class="show-note">Zuletzt: ${esc(fmtDate(e.last))} · Zuerst: ${esc(fmtDate(e.first))}</small>
    </div>
    <button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-resolve-err="${esc(e.fingerprint)}">Erledigt</button>
   </article>`).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine Fehler im Zeitraum</span><p>Alle Systeme laufen unauffällig.</p></div>'
 }

 function renderAudit(data){
  const list=data.entries||[]
  state.auditEntries=list
  setBadge('audit',list.length)
  $('#auditList').innerHTML=list.map(e=>{
   const cls=e.action.startsWith('admin.')?'adm-badge--sync':e.action.includes('delete')||e.action.includes('remove')||e.action.includes('revoke')?'adm-badge--danger':'adm-badge--neutral'
   const detail=e.detail&&Object.keys(e.detail).length?JSON.stringify(e.detail):''
   return `<article class="adm-row-card">
    <div class="stack" style="gap:4px">
     <div class="row wrap gap">
      <span class="adm-badge ${cls}">${esc(e.action)}</span>
      <small>Akteur: <strong>${esc(e.actor_email||e.actor_user_id||'System')}</strong></small>
      ${e.target_email||e.target_user_id?`<small>→ Ziel: <strong>${esc(e.target_email||e.target_user_id)}</strong></small>`:''}
     </div>
     ${detail?`<span class="adm-mono">${esc(detail)}</span>`:''}
    </div>
    <small class="show-note">${esc(fmtDate(e.created_at))}</small>
   </article>`
  }).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine Audit-Einträge</span></div>'
 }

 async function loadUsers(){
  const p=new URLSearchParams({q:state.userQuery,sort:state.userSort,limit:'100'})
  if(state.userFilter==='admin')p.set('role','admin')
  else if(state.userFilter==='active'||state.userFilter==='disabled')p.set('status',state.userFilter)
  renderUsers(await api('/api/v1/admin/users?'+p.toString()))
 }
 async function loadSessions(){renderGlobalSessions(await api('/api/v1/admin/sessions?limit=100'))}
 async function loadErrors(){
  const p=new URLSearchParams({kind:state.errKind,days:String(state.errDays)})
  renderErrors(await api('/api/v1/admin/errors?'+p.toString()))
 }
 async function loadAudit(){
  const p=new URLSearchParams({limit:'100'})
  if(state.auditFilter)p.set('action',state.auditFilter)
  renderAudit(await api('/api/v1/admin/audit?'+p.toString()))
 }

 async function loadAll(silent=false){
  if(!silent)notify('')
  const results=await Promise.allSettled([
   api('/api/v1/admin/overview').then(renderOverview),
   loadUsers(),
   loadSessions(),
   loadErrors(),
   loadAudit(),
  ])
  $('#adminLoading').hidden=true
  const authErr=results.find(r=>r.status==='rejected'&&(r.reason?.status===401||r.reason?.status===403))
  if(authErr){
   $('#adminDenied').hidden=false
   $('#adminApp').hidden=true
   $('#openCreateBtn').hidden=true
   return
  }
  $('#adminDenied').hidden=true
  $('#adminApp').hidden=false
  $('#openCreateBtn').hidden=false
  $('#lastUpdated').textContent='Stand: '+new Date().toLocaleTimeString('de-DE')
  const firstErr=results.find(r=>r.status==='rejected')
  if(firstErr)notify(firstErr.reason?.message||'Teilweise Ladefehler',true)
 }

 // User Detail Sheet
 const sheet=$('#userSheet')
 async function openUserSheet(uid){
  notify('')
  try{
   const u=await api('/api/v1/admin/users/'+encodeURIComponent(uid))
   state.activeUid=uid
   state.activeUser=u
   $('#sheetAvatar').textContent=initials(u)
   $('#sheetAvatar').className='adm-avatar '+(u.disabled?'adm-avatar--disabled':u.role==='admin'?'adm-avatar--admin':'')
   $('#sheetTitle').textContent=u.email||u.display_name||'Konto'
   $('#sheetUid').textContent=u.user_id
   $('#sheetName').value=u.display_name||''
   $('#sheetRole').value=u.role
   $('#sheetVerified').checked=Boolean(u.email_verified)
   $('#sheetQuota').min=String(Math.ceil(u.used_bytes/1048576))
   $('#sheetQuota').value=String(Math.round(u.quota_bytes/1048576))
   const tBtn=$('#sheetToggleBtn')
   tBtn.textContent=u.disabled?'Konto entsperren':'Konto sperren'
   tBtn.className='ui-btn '+(u.disabled?'ui-btn--secondary':'ui-btn--danger')

   $('#sheetIdentities').innerHTML=u.identities.map(i=>`<li><strong>${esc(provNames[i.provider]||i.provider)}</strong><span>${esc(i.label)}${i.email?' · '+esc(i.email):''} · ${esc(relTime(i.last_used_at))}</span></li>`).join('')||'<li>Keine Anmeldewege</li>'
   $('#sheetSessions').innerHTML=u.sessions.map(s=>`<li><span>${esc(parseUA(s.user_agent))} · ${esc(s.ip_hint||'–')}</span><small>${esc(relTime(s.last_seen_at))}</small></li>`).join('')||'<li>Keine aktiven Sitzungen</li>'
   $('#sheetDevices').innerHTML=u.devices.map(d=>`<li><strong>Slot ${d.slot}: ${esc(d.label||'Gerät')}</strong><span>Tracking: ${d.enabled?'An':'Aus'} · Sync: ${d.sync?'An':'Aus'}</span></li>`).join('')||'<li>Keine gekoppelten Geräte</li>'
   $('#sheetAudit').innerHTML=u.audit.map(a=>`<li><strong>${esc(a.action)}</strong><small>${esc(fmtDate(a.created_at))}</small></li>`).join('')||'<li>Keine Einträge</li>'
   if(!sheet.open)sheet.showModal()
  }catch(err){notify(err.message,true)}
 }

 $('#sheetClose').onclick=()=>sheet.close()
 $('#copyUidBtn').onclick=()=>navigator.clipboard?.writeText(state.activeUid||'').then(()=>notify('Konto-ID kopiert.',false)).catch(()=>{})
 for(const btn of $$('[data-preset-mb]'))btn.onclick=()=>{$('#sheetQuota').value=btn.dataset.presetMb}

 $('#sheetForm').onsubmit=async e=>{
  e.preventDefault()
  if(!state.activeUid)return
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{
    method:'PATCH',headers:hdr,
    body:JSON.stringify({
     display_name:$('#sheetName').value.trim(),
     role:$('#sheetRole').value,
     email_verified:$('#sheetVerified').checked,
     quota_bytes:Math.round(Number($('#sheetQuota').value)*1048576),
    }),
   })
   notify('Konto aktualisiert.',false)
   await Promise.all([loadAll(true),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }
 $('#sheetToggleBtn').onclick=async()=>{
  if(!state.activeUid||!state.activeUser)return
  const disable=!state.activeUser.disabled
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{method:'PATCH',headers:hdr,body:JSON.stringify({disabled:disable})})
   notify(disable?'Konto gesperrt und abgemeldet.':'Konto entsperrt.',false)
   await Promise.all([loadAll(true),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }
 $('#sheetRevokeBtn').onclick=async()=>{
  if(!state.activeUid)return
  try{
   const r=await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid)+'/revoke-sessions',{method:'POST',headers:hdr})
   notify((r.revoked||0)+' Sitzung(en) beendet.',false)
   await Promise.all([loadAll(true),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }
 $('#sheetDeleteBtn').onclick=async()=>{
  if(!state.activeUid||!state.activeUser)return
  const label=state.activeUser.email||state.activeUid
  if(!confirm('Konto „'+label+'“ unwiderruflich löschen? Alle Strecken, Fotos, Geräte und Sitzungen werden entfernt.'))return
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{method:'DELETE',headers:{'X-Confirm-Delete':state.activeUid}})
   sheet.close()
   notify('Konto gelöscht.',false)
   await loadAll(true)
  }catch(err){notify(err.message,true)}
 }

 // Create User Sheet
 const createSheet=$('#createSheet')
 $('#openCreateBtn').onclick=()=>{createSheet.showModal();$('#newEmail').focus()}
 $('#createClose').onclick=()=>createSheet.close()
 for(const btn of $$('[data-new-preset]'))btn.onclick=()=>{$('#newQuota').value=btn.dataset.newPreset}
 $('#genPwBtn').onclick=()=>{
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*-_'
  const buf=new Uint8Array(18);crypto.getRandomValues(buf)
  $('#newPw').value=Array.from(buf,v=>chars[v%chars.length]).join('')
 }
 $('#createForm').onsubmit=async e=>{
  e.preventDefault()
  try{
   await api('/api/v1/admin/users',{
    method:'POST',headers:hdr,
    body:JSON.stringify({
     email:$('#newEmail').value.trim(),
     display_name:$('#newName').value.trim(),
     password:$('#newPw').value,
     role:$('#newRole').value,
     quota_bytes:Math.round(Number($('#newQuota').value)*1048576),
    }),
   })
   $('#createForm').reset();$('#newQuota').value='1024'
   createSheet.close()
   notify('Konto angelegt.',false)
   await loadAll(true)
  }catch(err){notify(err.message,true)}
 }

 // Wire global events
 $('#refreshBtn').onclick=()=>loadAll()
 $('#searchForm').onsubmit=e=>{e.preventDefault();state.userQuery=$('#searchInput').value.trim();loadUsers().catch(err=>notify(err.message,true))}
 for(const btn of $$('[data-filter]'))btn.onclick=()=>{
  state.userFilter=btn.dataset.filter
  for(const b of $$('[data-filter]'))b.setAttribute('aria-pressed',String(b===btn))
  loadUsers().catch(err=>notify(err.message,true))
 }
 $('#sortSelect').onchange=()=>{state.userSort=$('#sortSelect').value;loadUsers().catch(err=>notify(err.message,true))}

 document.addEventListener('click',async e=>{
  const openEl=e.target.closest('[data-open-user]')
  if(openEl){openUserSheet(openEl.dataset.openUser);return}
  const revSess=e.target.closest('[data-revoke-sess]')
  if(revSess){
   try{
    await api('/api/v1/admin/sessions/'+encodeURIComponent(revSess.dataset.revokeSess),{method:'DELETE'})
    notify('Sitzung beendet.',false)
    await loadAll(true)
   }catch(err){notify(err.message,true)}
   return
  }
  const resErr=e.target.closest('[data-resolve-err]')
  if(resErr){
   try{
    await api('/api/v1/admin/errors/'+encodeURIComponent(resErr.dataset.resolveErr),{method:'DELETE'})
    notify('Fehlereintrag entfernt.',false)
    await loadAll(true)
   }catch(err){notify(err.message,true)}
  }
 })

 $('#exportUsersCsvBtn').onclick=()=>{
  const cols=['user_id','email','display_name','role','disabled','used_bytes','quota_bytes','last_login_at']
  const rows=[cols.join(','),...state.usersList.map(u=>cols.map(c=>'"'+String(u[c]??'').replace(/"/g,'""')+'"').join(','))]
  const blob=new Blob([rows.join('\n')],{type:'text/csv;charset=utf-8'})
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='lh2gpx-users-'+new Date().toISOString().slice(0,10)+'.csv';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }

 for(const btn of $$('[data-err-kind]'))btn.onclick=()=>{
  state.errKind=btn.dataset.errKind
  for(const b of $$('[data-err-kind]'))b.setAttribute('aria-pressed',String(b===btn))
  loadErrors().catch(err=>notify(err.message,true))
 }
 $('#errDaysSelect').onchange=()=>{state.errDays=Number($('#errDaysSelect').value);loadErrors().catch(err=>notify(err.message,true))}
 $('#clearErrorsBtn').onclick=async()=>{
  if(!confirm('Alle angezeigten Fehlereinträge als erledigt entfernen?'))return
  try{
   const r=await api('/api/v1/admin/errors?kind='+encodeURIComponent(state.errKind),{method:'DELETE'})
   notify((r.deleted||0)+' Fehlereintrag/Einträge entfernt.',false)
   await loadAll(true)
  }catch(err){notify(err.message,true)}
 }

 for(const btn of $$('[data-audit-filter]'))btn.onclick=()=>{
  state.auditFilter=btn.dataset.auditFilter
  for(const b of $$('[data-audit-filter]'))b.setAttribute('aria-pressed',String(b===btn))
  loadAudit().catch(err=>notify(err.message,true))
 }
 $('#exportAuditBtn').onclick=()=>{
  const blob=new Blob([JSON.stringify(state.auditEntries,null,2)],{type:'application/json'})
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='lh2gpx-audit-'+new Date().toISOString().slice(0,10)+'.json';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }

 loadAll()
})()
