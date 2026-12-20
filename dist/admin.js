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
 const hdr={'X-Web1':'1','Content-Type':'application/json'}
 const provNames={password:'Passwort',google:'Google',apple:'Apple',passkey:'Passkey'}

 // Theme persistence matching main app
 const themes=['system','light','dark']
 const applyTheme=t=>{
  document.documentElement.dataset.theme=t
  $('#themeBtn').textContent=t==='dark'?'Dunkel':t==='light'?'Hell':'System'
 }
 try{applyTheme(localStorage.getItem('lh2gpx-theme')||'system')}catch{applyTheme('system')}
 $('#themeBtn').onclick=()=>{
  const cur=document.documentElement.dataset.theme||'system'
  const next=themes[(themes.indexOf(cur)+1)%themes.length]
  try{localStorage.setItem('lh2gpx-theme',next)}catch{}
  applyTheme(next)
 }

 const state={
  tab:'overview',
  userFilter:'all',
  userSort:'newest',
  userQuery:'',
  errKind:'all',
  errDays:14,
  auditFilter:'',
  auditEntries:[],
  activeUid:null,
  activeUser:null,
 }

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
  if(!res.ok)throw Object.assign(Error(data.detail||data.error||'Fehler ('+res.status+')'),{status:res.status})
  return data
 }

 // Tabs
 function switchTab(tab){
  state.tab=tab
  for(const btn of $$('.adm-tab'))btn.setAttribute('aria-selected',String(btn.dataset.tab===tab))
  for(const p of $$('.adm-panel'))p.hidden=p.id!=='panel-'+tab
 }
 for(const btn of $$('.adm-tab'))btn.onclick=()=>switchTab(btn.dataset.tab)

 function renderOverview(ov){
  const a=ov.accounts,st=ov.storage,sy=ov.system||{}
  const pct=st.quota_bytes>0?Math.min(100,(st.used_bytes/st.quota_bytes)*100):0
  $('#kpiGrid').innerHTML=`
   <article class="adm-kpi">
    <span class="adm-kpi-label">Konten gesamt</span>
    <span class="adm-kpi-val">${a.total}</span>
    <span class="adm-kpi-sub">${a.active} aktiv · ${a.admins} Admin · ${a.disabled} gesperrt</span>
   </article>
   <article class="adm-kpi">
    <span class="adm-kpi-label">Aktivität (7 Tage)</span>
    <span class="adm-kpi-val">${a.logins_7d}</span>
    <span class="adm-kpi-sub">${a.logins_24h} Logins (24 Std.) · +${a.new_7d} neu</span>
   </article>
   <article class="adm-kpi${pct>85?' adm-kpi--warn':''}">
    <span class="adm-kpi-label">Speicherbelegung</span>
    <span class="adm-kpi-val">${fmtBytes(st.used_bytes)}</span>
    <div class="adm-bar${pct>85?' adm-bar--danger':''}"><i style="width:${pct.toFixed(1)}%"></i></div>
    <span class="adm-kpi-sub">${pct.toFixed(1)} % von ${fmtBytes(st.quota_bytes)}</span>
   </article>
   <article class="adm-kpi">
    <span class="adm-kpi-label">Sitzungen &amp; Geräte</span>
    <span class="adm-kpi-val">${ov.sessions_active}</span>
    <span class="adm-kpi-sub">${sy.devices_total??0} Geräte (${sy.devices_sync_enabled??0} mit Sync)</span>
   </article>
   <article class="adm-kpi${(sy.errors_24h||0)>0?' adm-kpi--warn':''}">
    <span class="adm-kpi-label">Fehler (24 Std.)</span>
    <span class="adm-kpi-val">${sy.errors_24h??0}</span>
    <span class="adm-kpi-sub">${sy.errors_unique??0} eindeutige Einträge</span>
   </article>
  `
  $('#dbMigrationBadge').textContent='DB Migration '+(sy.db_migration??'–')
  const imp=sy.imports_by_state||{},exp=sy.exports_by_state||{}
  $('#systemKv').innerHTML=`
   <div class="adm-kv-item"><small>Importe fertig</small><strong>${imp.done||0}</strong></div>
   <div class="adm-kv-item"><small>Importe aktiv/wartend</small><strong>${(imp.running||0)+(imp.queued||0)}</strong></div>
   <div class="adm-kv-item"><small>Exporte aktiv</small><strong>${(exp.running||0)+(exp.queued||0)}</strong></div>
   <div class="adm-kv-item"><small>Aktive Freigaben</small><strong>${sy.shares_active||0}</strong></div>
  `
  const ac=ov.auth_config||{}
  $('#authProviderBadges').innerHTML=[
   ['Passwort',ac.password],['Passkeys',ac.passkey],['Google OIDC',ac.google],['Apple OIDC',ac.apple],['Offene Registrierung',ac.registration]
  ].map(([name,on])=>`<span class="adm-badge ${on?'':'adm-badge--neutral'}">${esc(name)}: ${on?'Aktiv':'Aus'}</span>`).join('')

  const idMap=ov.identities_by_provider||{}
  const totalId=Object.values(idMap).reduce((s,v)=>s+v,0)
  $('#identTotalNote').textContent=totalId+' hinterlegte Anmeldewege'
  $('#providerDist').innerHTML=['password','google','apple','passkey'].map(k=>{
   const cnt=idMap[k]||0
   const p=totalId>0?(cnt/totalId)*100:0
   return `<div class="adm-dist-row">
    <div class="adm-dist-meta"><b>${esc(provNames[k])}</b><span>${cnt} (${p.toFixed(0)} %)</span></div>
    <div class="adm-bar"><i style="width:${p.toFixed(1)}%"></i></div>
   </div>`
  }).join('')
 }

 function initials(u){
  const s=(u.display_name||u.email||u.user_id||'?').trim()
  return s.slice(0,2).toUpperCase()
 }

 function renderUsers(data){
  $('#badgeUsers').textContent=String(data.total_users)
  $('#usersList').innerHTML=data.users.map(u=>{
   const pct=u.quota_bytes>0?Math.min(100,(u.used_bytes/u.quota_bytes)*100):0
   const avCls=u.disabled?'adm-avatar--disabled':u.role==='admin'?'adm-avatar--admin':''
   const chips=(u.providers||[]).map(p=>`<span class="adm-chip">${esc(provNames[p]||p)}</span>`).join('')
   return `<article class="adm-user${u.disabled?' adm-user--disabled':''}" data-uid="${esc(u.user_id)}">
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

 function renderErrors(data){
  const list=data.errors||[]
  $('#badgeErrors').textContent=String(list.length)
  $('#errorsList').innerHTML=list.map(e=>`
   <article class="adm-error-item">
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
  $('#badgeAudit').textContent=String(list.length)
  $('#auditList').innerHTML=list.map(e=>{
   const cls=e.action.startsWith('admin.')?'adm-badge--sync':e.action.includes('delete')||e.action.includes('remove')?'adm-badge--danger':'adm-badge--neutral'
   const detail=e.detail&&Object.keys(e.detail).length?JSON.stringify(e.detail):''
   return `<article class="adm-audit-item">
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
  }).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine Audit-Einträge</span><p>Für diesen Filter liegen noch keine Einträge vor.</p></div>'
 }

 async function loadUsers(){
  const p=new URLSearchParams({q:state.userQuery,sort:state.userSort,limit:'100'})
  if(state.userFilter==='admin')p.set('role','admin')
  else if(state.userFilter==='active'||state.userFilter==='disabled')p.set('status',state.userFilter)
  renderUsers(await api('/api/v1/admin/users?'+p.toString()))
 }

 async function loadErrors(){
  const p=new URLSearchParams({kind:state.errKind,days:String(state.errDays)})
  renderErrors(await api('/api/v1/admin/errors?'+p.toString()))
 }

 async function loadAudit(){
  const p=new URLSearchParams({limit:'100'})
  if(state.auditFilter)p.set('action',state.auditFilter)
  renderAudit(await api('/api/v1/admin/audit?'+p.toString()))
 }

 async function loadAll(){
  notify('')
  try{
   const [ov]=await Promise.all([api('/api/v1/admin/overview'),loadUsers(),loadErrors(),loadAudit()])
   renderOverview(ov)
   $('#adminLoading').hidden=true
   $('#adminDenied').hidden=true
   $('#adminApp').hidden=false
   $('#lastUpdated').textContent='Stand: '+new Date().toLocaleTimeString('de-DE')
  }catch(err){
   $('#adminLoading').hidden=true
   if(err.status===401||err.status===403){
    $('#adminDenied').hidden=false
    $('#adminApp').hidden=true
   }else{
    notify(err.message,true)
   }
  }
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
   $('#sheetQuota').min=String(Math.ceil(u.used_bytes/1048576))
   $('#sheetQuota').value=String(Math.round(u.quota_bytes/1048576))
   const tBtn=$('#sheetToggleBtn')
   tBtn.textContent=u.disabled?'Konto entsperren':'Konto sperren'
   tBtn.className='ui-btn '+(u.disabled?'ui-btn--secondary':'ui-btn--danger')

   $('#sheetIdentities').innerHTML=u.identities.map(i=>`<li><strong>${esc(provNames[i.provider]||i.provider)}</strong><span>${esc(i.label)}${i.email?' · '+esc(i.email):''} · ${esc(relTime(i.last_used_at))}</span></li>`).join('')||'<li>Keine hinterlegten Anmeldewege</li>'
   $('#sheetSessions').innerHTML=u.sessions.map(s=>`<li><span>${esc(s.ip_hint||'Netz unbekannt')} · ${esc((s.user_agent||'').slice(0,55))}</span><small>${esc(relTime(s.last_seen_at))}</small></li>`).join('')||'<li>Keine aktiven Sitzungen</li>'
   $('#sheetDevices').innerHTML=u.devices.map(d=>`<li><strong>Slot ${d.slot}: ${esc(d.label||'Gerät')}</strong><span>Tracking: ${d.enabled?'An':'Aus'} · Sync: ${d.sync?'An':'Aus'}</span></li>`).join('')||'<li>Keine gekoppelten Geräte</li>'
   $('#sheetAudit').innerHTML=u.audit.map(a=>`<li><strong>${esc(a.action)}</strong><small>${esc(fmtDate(a.created_at))}</small></li>`).join('')||'<li>Keine Einträge</li>'
   if(!sheet.open)sheet.showModal()
  }catch(err){notify(err.message,true)}
 }

 $('#sheetClose').onclick=()=>sheet.close()
 for(const btn of $$('[data-preset-mb]'))btn.onclick=()=>{$('#sheetQuota').value=btn.dataset.presetMb}

 $('#sheetForm').onsubmit=async e=>{
  e.preventDefault()
  if(!state.activeUid)return
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{
    method:'PATCH',
    headers:hdr,
    body:JSON.stringify({
     display_name:$('#sheetName').value.trim(),
     role:$('#sheetRole').value,
     quota_bytes:Math.round(Number($('#sheetQuota').value)*1048576),
    }),
   })
   notify('Konto aktualisiert.',false)
   await Promise.all([loadAll(),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }

 $('#sheetToggleBtn').onclick=async()=>{
  if(!state.activeUid||!state.activeUser)return
  const disable=!state.activeUser.disabled
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{method:'PATCH',headers:hdr,body:JSON.stringify({disabled:disable})})
   notify(disable?'Konto gesperrt und abgemeldet.':'Konto entsperrt.',false)
   await Promise.all([loadAll(),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }

 $('#sheetRevokeBtn').onclick=async()=>{
  if(!state.activeUid)return
  try{
   const r=await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid)+'/revoke-sessions',{method:'POST',headers:hdr})
   notify((r.revoked||0)+' Sitzung(en) beendet.',false)
   await Promise.all([loadAll(),openUserSheet(state.activeUid)])
  }catch(err){notify(err.message,true)}
 }

 $('#sheetDeleteBtn').onclick=async()=>{
  if(!state.activeUid||!state.activeUser)return
  const label=state.activeUser.email||state.activeUid
  if(!confirm('Konto „'+label+'“ wirklich unwiderruflich löschen? Alle Strecken, Fotos, Geräte und Sitzungen werden entfernt.'))return
  try{
   await api('/api/v1/admin/users/'+encodeURIComponent(state.activeUid),{method:'DELETE',headers:{'X-Confirm-Delete':state.activeUid}})
   sheet.close()
   notify('Konto gelöscht.',false)
   await loadAll()
  }catch(err){notify(err.message,true)}
 }

 // Wire toolbars
 $('#refreshBtn').onclick=()=>loadAll()
 $('#searchForm').onsubmit=e=>{e.preventDefault();state.userQuery=$('#searchInput').value.trim();loadUsers().catch(err=>notify(err.message,true))}
 for(const btn of $$('[data-filter]'))btn.onclick=()=>{
  state.userFilter=btn.dataset.filter
  for(const b of $$('[data-filter]'))b.setAttribute('aria-pressed',String(b===btn))
  loadUsers().catch(err=>notify(err.message,true))
 }
 $('#sortSelect').onchange=()=>{state.userSort=$('#sortSelect').value;loadUsers().catch(err=>notify(err.message,true))}
 $('#usersList').onclick=e=>{
  const btn=e.target.closest('[data-open-user]')
  if(btn)openUserSheet(btn.dataset.openUser)
 }

 for(const btn of $$('[data-err-kind]'))btn.onclick=()=>{
  state.errKind=btn.dataset.errKind
  for(const b of $$('[data-err-kind]'))b.setAttribute('aria-pressed',String(b===btn))
  loadErrors().catch(err=>notify(err.message,true))
 }
 $('#errDaysSelect').onchange=()=>{state.errDays=Number($('#errDaysSelect').value);loadErrors().catch(err=>notify(err.message,true))}
 $('#errorsList').onclick=async e=>{
  const btn=e.target.closest('[data-resolve-err]')
  if(!btn)return
  try{
   await api('/api/v1/admin/errors/'+encodeURIComponent(btn.dataset.resolveErr),{method:'DELETE'})
   notify('Fehlereintrag entfernt.',false)
   await loadAll()
  }catch(err){notify(err.message,true)}
 }

 for(const btn of $$('[data-audit-filter]'))btn.onclick=()=>{
  state.auditFilter=btn.dataset.auditFilter
  for(const b of $$('[data-audit-filter]'))b.setAttribute('aria-pressed',String(b===btn))
  loadAudit().catch(err=>notify(err.message,true))
 }
 $('#exportAuditBtn').onclick=()=>{
  const blob=new Blob([JSON.stringify(state.auditEntries,null,2)],{type:'application/json'})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download='lh2gpx-audit-'+new Date().toISOString().slice(0,10)+'.json'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }

 loadAll()
})()
