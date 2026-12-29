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
  traffic:{tag:'Übertragene Daten',title:'Datenverkehr',sub:'Wie viel die Webseite gerade, heute, gestern und an jedem gemessenen Tag überträgt. Nur Summen, ohne Personenbezug.'},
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
  auditDone:true,
  sessions:[],
  errors:[],
  activeUid:null,
  activeUser:null,
  autoTimer:null,
 }

 const setBadge=(name,val)=>{for(const el of $$(`[data-badge="${name}"]`))el.textContent=String(val)}
 const notify=(msg,isErr)=>{
  const box=$('#adminState')
  if(!msg){box.innerHTML='';return}
  if(window.LH2GPXKit&&LH2GPXKit.toast)LH2GPXKit.toast(msg,{kind:isErr?'error':'info'})
  box.innerHTML=isErr?`<div class="ui-error"><span class="ui-error__title">Hinweis</span><p>${esc(msg)}</p></div>`:''
 }

 async function api(path,opts={}){
  const res=await fetch(path,{credentials:'same-origin',cache:'no-store',...opts,headers:{'X-Web1':'1',...(opts.headers||{})}})
  if(res.status===204)return null
  const data=await res.json().catch(()=>({}))
  if(!res.ok){
   throw Object.assign(Error(LH2GPXKit.statusText(res.status,opts.method,path)),{status:res.status})
  }
  return data
 }

 function switchTab(tab){
  if(!tabMeta[tab])return
  state.tab=tab
  for(const btn of $$('[data-tab]'))btn.setAttribute('aria-selected',String(btn.dataset.tab===tab))
  const tabBtn=$('.adm-mobile-tabs [data-tab="'+tab+'"]'),bar=tabBtn.parentElement
  bar.scrollTo({left:tabBtn.offsetLeft-bar.clientWidth/2+tabBtn.offsetWidth/2,behavior:Motion.still()?'auto':'smooth'})
  for(const p of $$('.adm-panel'))p.hidden=p.id!=='panel-'+tab
  const m=tabMeta[tab]
  $('#sectionTag').textContent=m.tag
  $('#sectionTitle').textContent=m.title
  $('#sectionSub').textContent=m.sub
  if(tab==='errors')markSeen()
  Traffic.live(tab==='traffic')
  if(location.hash.slice(1)!==tab)history.replaceState(null,'',tab==='overview'?location.pathname:'#'+tab)
 }
 for(const btn of $$('[data-tab]'))btn.onclick=()=>switchTab(btn.dataset.tab)
 addEventListener('hashchange',()=>switchTab(location.hash.slice(1)||'overview'))

 // Keyboard shortcuts: / search, r reload, 1-6 tabs
 addEventListener('keydown',e=>{
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCmd();return}
  if(document.querySelector('dialog[open]'))return
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const tag=(document.activeElement?.tagName||'').toLowerCase()
  if(tag==='input'||tag==='textarea'||tag==='select')return
  if(e.key==='/'){e.preventDefault();switchTab('users');$('#searchInput').focus()}
  else if(e.key==='r'||e.key==='R'){e.preventDefault();loadAll()}
  else if(e.key>='1'&&e.key<='6'){switchTab(['overview','traffic','users','security','errors','audit'][Number(e.key)-1])}
 })

 // Auto-refresh 30s toggle
 $('#autoRefreshBtn').onclick=e=>{
  const btn=e.currentTarget
  const on=btn.getAttribute('aria-pressed')!=='true'
  btn.setAttribute('aria-pressed',String(on))
  clearInterval(state.autoTimer)
  state.autoTimer=on?setInterval(()=>{if(!document.hidden)loadAll(true)},30000):null
  $('#sideStatusText').textContent=on?'Live · alle 30 s':'Verbunden'
 }

 function initials(u){return ((u.display_name||u.email||u.user_id||'?').trim().slice(0,2)).toUpperCase()}

 function fmtUptime(s){
  if(!Number.isFinite(s)||s<0)return '–'
  const d=Math.floor(s/86400),h=Math.floor((s%86400)/3600),m=Math.floor((s%3600)/60)
  return d?d+'d '+h+'h':h?h+'h '+m+'m':m+'m'
 }
 /* ---------- 3D-Bühnen: einmal aufbauen, danach nur neue Werte ---------- */
 const stages={}
 function stage(id,opts,data,label){
  if(typeof Stage3D==='undefined')return false
  if(!(id in stages))stages[id]=Stage3D.mount($('#'+id),{...opts,label})
  stages[id]?.update(data,label)
  return Boolean(stages[id])
 }
 const Traffic=AdminTraffic({api,stage,notify,visible:()=>state.tab==='traffic'&&!$('#adminApp').hidden});let trafficReady=false
 const worst=list=>list.includes('bad')?'bad':list.includes('warn')?'warn':'ok'
 const lvl=(v,warn,bad)=>!Number.isFinite(v)?'ok':v>=bad?'bad':v>=warn?'warn':'ok'

 // Verlauf der Messwerte, nur in diesem Tab (sessionStorage)
 const TREND='lh2gpx-adm-trend'
 let trend=[];try{trend=JSON.parse(sessionStorage.getItem(TREND)||'[]')}catch{}
 function sparkline(key){
  const v=trend.map(t=>t[key]).filter(Number.isFinite);if(v.length<2)return ''
  const lo=Math.min(...v),hi=Math.max(...v),pt=v.map((x,i)=>(i/(v.length-1)*100).toFixed(1)+' '+(hi===lo?13:23-(x-lo)/(hi-lo)*20).toFixed(1))
  return `<svg class="adm-trend" viewBox="0 0 100 26" preserveAspectRatio="none" aria-hidden="true"><path class="f" d="M0 26L${pt.join('L')}L100 26Z"/><path d="M${pt.join('L')}" vector-effect="non-scaling-stroke"/></svg>`
 }
 function gauge(name,val,sub,p,level,key){
  return `<div class="adm-gauge" data-level="${level}"><svg viewBox="0 0 120 70" aria-hidden="true"><path pathLength="100" d="M12 62A48 48 0 0 1 108 62"/><path class="on" pathLength="100" style="stroke-dasharray:${(Math.max(0,Math.min(1,p||0))*100).toFixed(1)} 200" d="M12 62A48 48 0 0 1 108 62"/></svg><strong>${esc(val)}</strong><span>${esc(name)}</span><small>${esc(sub)}</small>${key?sparkline(key):''}</div>`
 }
 const kpiWas={}
 function kpi(key,label,val,fmt,sub,tab,warn){
  return `<button type="button" class="adm-kpi${warn?' adm-kpi--warn':''}" data-jump="${tab}"><span class="adm-kpi-label">${label}</span><span class="adm-kpi-val" data-kpi="${key}" data-v="${val}">${esc(fmt(val))}</span><span class="adm-kpi-sub">${sub}</span></button>`
 }

 function renderOverview(ov){
  const a=ov.accounts,st=ov.storage,sy=ov.system||{},rt=ov.runtime||{}
  const pct=st.quota_bytes>0?Math.min(100,(st.used_bytes/st.quota_bytes)*100):0
  const queues=(rt.imports_active||0)+(rt.exports_active||0),errs=sy.errors_24h||0,news=fresh().length
  const disk=rt.disk_total_bytes>0?(rt.disk_total_bytes-rt.disk_free_bytes)/rt.disk_total_bytes:NaN
  const conns=rt.db_max_connections>0?rt.db_connections/rt.db_max_connections:NaN
  trend.push({t:Date.now(),ping:rt.db_ping_ms,conns:rt.db_connections,load:rt.load_1m,mem:rt.mem_rss_bytes})
  trend=trend.slice(-60);try{sessionStorage.setItem(TREND,JSON.stringify(trend))}catch{}

  // Zustand aus festen Schwellen, jede Abweichung wird benannt
  const L={err:worst([lvl(errs,1,25),news?'warn':'ok']),disk:lvl(disk,.85,.94),ping:lvl(rt.db_ping_ms,50,250),conns:lvl(conns,.7,.9),store:lvl(pct,85,95)}
  // Sicherungen: jede meldet sich nach Erfolg. Grenzen = Abstand der Zeitpläne plus Reserve.
  const bak=ov.backups&&[['dump','Tagessicherung',26,50],['base','Wochensicherung',192,360],['wal','Laufende Sicherung',3,12]].map(([k,name,w,b])=>{
   const at=ov.backups[k],h=at?at.age_s/3600:null
   return {name,level:h==null?'warn':lvl(h,w,b),text:h==null?'noch keine Meldung':'vor '+(h<1?Math.max(1,Math.round(h*60))+' min':h<48?Math.round(h)+' h':Math.round(h/24)+' Tagen')}
  })||[]
  bak.forEach((b,i)=>L['bak'+i]=b.level)
  const all=worst(Object.values(L)),signals=[
   ...bak.filter(b=>b.level!=='ok').map(b=>[b.level,b.name+': '+b.text,'overview']),
   news?['warn',news+(news===1?' neuer Fehler':' neue Fehler')+' seit deinem letzten Besuch','errors']:null,
   errs?[L.err,errs+' Fehler in 24 Stunden','errors']:null,
   L.disk!=='ok'?[L.disk,'Festplatte zu '+Math.round(disk*100)+' % belegt','overview']:null,
   L.ping!=='ok'?[L.ping,'Datenbank antwortet langsam ('+rt.db_ping_ms+' ms)','overview']:null,
   L.conns!=='ok'?[L.conns,'Viele Datenbank-Verbindungen ('+rt.db_connections+')','overview']:null,
   L.store!=='ok'?[L.store,'Konten-Speicher zu '+Math.round(pct)+' % vergeben belegt','users']:null,
   a.disabled?['info',a.disabled+(a.disabled===1?' Konto gesperrt':' Konten gesperrt'),'users']:null,
   queues?['info',queues+(queues===1?' Auftrag läuft':' Aufträge laufen'),'overview']:null,
  ].filter(Boolean)
  $('#admHero').dataset.level=all
  $('#heroState').textContent=all==='ok'?'Alles in Ordnung':all==='warn'?'Bitte ansehen':'Handlungsbedarf'
  $('#heroTitle').textContent=all==='ok'?'Alle Systeme laufen.':all==='warn'?'Läuft, mit Hinweisen.':'Hier stimmt etwas nicht.'
  $('#heroText').textContent='Server seit '+fmtUptime(rt.uptime_s)+' in Betrieb, '+ov.sessions_active+' aktive Sitzungen, '+a.logins_24h+' Logins in den letzten 24 Stunden.'
  $('#heroSignals').innerHTML=signals.map(([l,t,tab])=>`<li>${tab==='overview'?`<span class="adm-signal" data-level="${l}">${esc(t)}</span>`:`<button type="button" class="adm-signal" data-level="${l}" data-jump="${tab}">${esc(t)}</button>`}</li>`).join('')
  stage('coreStage',{scene:'core',yaw:.35,pitch:.36,dist:4.1,y:.42,fit:1.5,sway:.5,reach:34,onPick:n=>n.tab==='overview'?$('#gauges').scrollIntoView({behavior:Motion.still()?'auto':'smooth',block:'center'}):switchTab(n.tab)},{level:all,nodes:[
   {name:'Konten',value:String(a.total),level:'ok',f:Math.min(1,a.total/20),tab:'users',tip:a.active+' aktiv, '+a.admins+' Admin'},
   {name:'Datenbank',value:(rt.db_ping_ms??'–')+' ms',level:worst([L.ping,L.conns]),f:.7,flow:4,tab:'overview',tip:(rt.db_connections??'–')+' Verbindungen'},
   {name:'Fehler 24 h',value:String(errs),level:L.err,f:Math.min(1,errs/10),flow:errs?3:0,tab:'errors',tip:(sy.errors_unique??0)+' verschiedene Einträge'},
   {name:'Speicher',value:Math.round(pct)+' %',level:L.store,f:pct/100,flow:2,tab:'users',tip:fmtBytes(st.used_bytes)+' von '+fmtBytes(st.quota_bytes)},
   {name:'Aufträge',value:String(queues),level:'ok',f:Math.min(1,queues/5),flow:Math.min(6,queues*2),tab:'overview',tip:'Importe und Exporte'},
   {name:'Sitzungen',value:String(ov.sessions_active),level:'ok',f:Math.min(1,ov.sessions_active/20),flow:Math.min(6,1+a.logins_24h),tab:'security',tip:a.logins_24h+' Logins in 24 Stunden'},
  ]},'3D-Systemkern: '+$('#heroState').textContent)

  $('#kpiGrid').innerHTML=kpi('total','Konten',a.total,String,`${a.active} aktiv · ${a.admins} Admin · +${a.new_7d} neu`,'users')+
   kpi('logins','Logins (7 T.)',a.logins_7d,String,`${a.logins_24h} in 24 Stunden`,'audit')+
   kpi('used','Speicher',st.used_bytes,fmtBytes,`von ${fmtBytes(st.quota_bytes)} (${pct.toFixed(1)} %)`,'users',pct>85)+
   `<button type="button" class="adm-kpi" id="kpiTraffic" data-jump="traffic"><span class="adm-kpi-label">Daten heute</span><span class="adm-kpi-val">–</span><span class="adm-kpi-sub">wird geladen</span></button>`+
   kpi('sess','Sitzungen',ov.sessions_active,String,`${sy.devices_total??0} Geräte · ${sy.devices_sync_enabled??0} mit Sync`,'security')+
   kpi('err','Fehler (24 h)',errs,String,`${sy.errors_unique??0} verschiedene Einträge`,'errors',errs>0)
  if(trafficReady)Traffic.tile()
  for(const el of $$('[data-kpi]')){const k=el.dataset.kpi,v=+el.dataset.v;Motion.count(el,kpiWas[k]??0,v,k==='used'?fmtBytes:n=>String(Math.round(n)));kpiWas[k]=v}

  // Aktivität: 3D-Säulen, ohne WebGL die flachen Balken
  const act=ov.activity_7d||[],wd=d=>new Date(d.day+'T12:00:00Z').toLocaleDateString('de-DE',{weekday:'short'})
  const has3d=act.length&&stage('activityStage',{scene:'bars',yaw:-.42,pitch:.42,dist:3.7,y:.3,fit:1.5},{rows:['Alle','Logins'],cols:act.map(wd),v:[act.map(d=>d.events),act.map(d=>d.logins)],tone:'rows',deep:.9,high:.9,tip:(i,j,n)=>wd(act[j])+' · '+n+(i?' Logins':' Ereignisse')},'3D-Säulen: '+act.map(d=>wd(d)+' '+d.logins+' Logins, '+d.events+' Ereignisse').join('; '))
  const spark=$('#activitySpark');spark.hidden=Boolean(has3d)
  const maxVal=Math.max(1,...act.map(d=>Math.max(d.logins,d.events)))
  if(!has3d)spark.innerHTML=act.map(d=>`<div class="adm-spark-col" title="${esc(d.day)}: ${d.logins} Logins, ${d.events} Ereignisse"><div class="adm-spark-bars"><i class="adm-spark-b" style="height:${Math.max(4,d.logins/maxVal*100)}%"></i><i class="adm-spark-b adm-spark-b--all" style="height:${Math.max(4,d.events/maxVal*100)}%"></i></div><small>${esc(wd(d))}</small></div>`).join('')

  const avg=act.reduce((s,d)=>s+d.logins,0)/(act.length||1),peak=act.reduce((x,d)=>!x||d.events>x.events?d:x,null)
  $('#activityFacts').innerHTML=act.length?`<span><b>${avg.toFixed(1).replace('.',',')}</b> Logins pro Tag</span><span>Stärkster Tag: <b>${esc(wd(peak))}</b> mit ${peak.events} Ereignissen</span>`:''
  // Füllstände
  const top=ov.top_storage||[],who=u=>u.display_name||u.email||u.user_id
  $('#storagePctBadge').textContent=pct.toFixed(1)+' % insgesamt'
  if(top.length)stage('storageStage',{scene:'pillars',yaw:.3,pitch:.24,dist:3.6,y:.5,reach:40,onPick:u=>openUserSheet(u.id)},{items:top.map(u=>({id:u.user_id,f:u.quota_bytes>0?u.used_bytes/u.quota_bytes:0,tip:who(u)+' · '+fmtBytes(u.used_bytes)}))},'3D-Säulen: Füllstand der größten Konten')
  $('#storageSummary').innerHTML=`<span><b>${fmtBytes(st.used_bytes)}</b> belegt</span><span><b>${fmtBytes(Math.max(0,st.quota_bytes-st.used_bytes))}</b> verfügbar</span>`
  $('#topStorageList').innerHTML=top.map(u=>`<li><button type="button" class="adm-top-item" data-open-user="${esc(u.user_id)}"><strong>${esc(who(u))}</strong><span>${fmtBytes(u.used_bytes)} / ${fmtBytes(u.quota_bytes)}</span></button></li>`).join('')||'<li>Keine Konten</li>'

  // Systemwerte
  $('#dbMigrationBadge').textContent='DB-Stand '+(sy.db_migration??'–')
  $('#trendNote').textContent=trend.length>1?'Verlauf: '+trend.length+' Messungen in diesem Tab':'Mit „Live“ entsteht hier ein Verlauf'
  const ok=Number.isFinite
  $('#gauges').innerHTML=gauge('DB-Antwortzeit',ok(rt.db_ping_ms)?rt.db_ping_ms+' ms':'–','gut unter 50 ms',rt.db_ping_ms/100,L.ping,'ping')+
   gauge('DB-Verbindungen',ok(rt.db_connections)?String(rt.db_connections):'–','von '+(rt.db_max_connections??'–'),conns,L.conns,'conns')+
   gauge('Festplatte',ok(disk)?Math.round(disk*100)+' %':'–',fmtBytes(rt.disk_free_bytes||0)+' frei',disk,L.disk)+
   gauge('Serverlast',ok(rt.load_1m)?String(rt.load_1m).replace('.',','):'–','Mittel über 1 Minute',rt.load_1m/4,'ok','load')+
   gauge('API-Speicher',rt.mem_rss_bytes?fmtBytes(rt.mem_rss_bytes):'–','Arbeitsspeicher, Skala bis 1 GB',rt.mem_rss_bytes/1073741824,'ok','mem')
  const imp=sy.imports_by_state||{},exp=sy.exports_by_state||{}
  $('#systemKv').innerHTML=[['Datenbankgröße',fmtBytes(rt.db_size_bytes||0)],['Importe fertig',imp.done||0],['Importe aktiv',(imp.running||0)+(imp.queued||0)],['Exporte aktiv',(exp.running||0)+(exp.queued||0)],['Aktive Freigaben',sy.shares_active||0],['Laufzeit',fmtUptime(rt.uptime_s)],...bak.map(b=>[b.name,b.text])]
   .map(([k,v])=>`<div class="adm-kv-item"><small>${k}</small><strong>${esc(v)}</strong></div>`).join('')

  // Anmeldewege
  const idMap=ov.identities_by_provider||{},totalId=Object.values(idMap).reduce((s,v)=>s+v,0)
  $('#providerDist').innerHTML=['password','google','apple','passkey'].map(k=>dist(provNames[k],idMap[k]||0,totalId)).join('')
  const ac=ov.auth_config||{}
  const provHtml=[['Passwort',ac.password],['Passkeys',ac.passkey],['Google',ac.google],['Apple',ac.apple],['Offene Registrierung',ac.registration]]
   .map(([n,on])=>`<span class="adm-badge ${on?'':'adm-badge--neutral'}">${esc(n)}: ${on?'Aktiv':'Aus'}</span>`).join('')
  $('#authProviderBadges').innerHTML=provHtml
  $('#secProviderBadges').innerHTML=provHtml
 }
 function dist(name,cnt,total){const p=total>0?cnt/total*100:0;return `<div class="adm-dist-row"><div class="adm-dist-meta"><b>${esc(name)}</b><span>${cnt} (${p.toFixed(0)} %)</span></div><div class="adm-bar"><i style="width:${p.toFixed(1)}%"></i></div></div>`}

 // Wochentag × Stunde aus den geladenen Audit-Einträgen (Ortszeit dieses Browsers)
 function renderRhythm(list){
  const days=['Mo','Di','Mi','Do','Fr','Sa','So'],v=days.map(()=>Array(24).fill(0));let best=[0,0,0]
  for(const e of list){const d=new Date(e.created_at);if(isNaN(d))continue;const i=(d.getDay()+6)%7,j=d.getHours();if(++v[i][j]>best[2])best=[i,j,v[i][j]]}
  $('#rhythmNote').textContent='Letzte '+list.length+' Ereignisse'
  $('#rhythmText').textContent=best[2]?'Am meisten los: '+days[best[0]]+', '+best[1]+' bis '+(best[1]+1)+' Uhr ('+best[2]+' Ereignisse).':'Noch keine Ereignisse.'
  if(list.length)stage('rhythmStage',{scene:'bars',yaw:-.3,pitch:.62,dist:2.9,y:.08,fit:2},{rows:days,cols:Array.from({length:24},(_,i)=>String(i)),v,step:3,deep:.95,high:.5,tip:(i,j,n)=>days[i]+' '+j+' Uhr · '+n+(n===1?' Ereignis':' Ereignisse')},'3D-Säulen: Ereignisse nach Wochentag und Stunde')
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

 const has=(q,...f)=>!q||f.join(' ').toLowerCase().includes(q.toLowerCase())
 function renderGlobalSessions(data){
  if(data)state.sessions=data.sessions||[]
  const all=state.sessions,q=$('#sessionSearch').value.trim(),list=all.filter(s=>has(q,s.email,s.display_name,parseUA(s.user_agent),s.ip_hint))
  setBadge('sessions',all.length)
  $('#sessionsCountNote').textContent=q?list.length+' von '+all.length:all.length+(all.length===1?' aktive Sitzung':' aktive Sitzungen')
  const mix=new Map();for(const s of all){const k=parseUA(s.user_agent);mix.set(k,(mix.get(k)||0)+1)}
  $('#sessionMix').innerHTML=[...mix].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([k,n])=>dist(k,n,all.length)).join('')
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
   </article>`).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine passenden Sitzungen</span></div>'
 }

 /* Neu ist, was seit dem letzten Blick in die Liste zum ersten Mal auftrat (je Browser gemerkt). */
 const SEEN='lh2gpx-errors-seen'
 const seen=()=>{try{return Date.parse(localStorage.getItem(SEEN))||0}catch{return 0}}
 const newest=()=>Math.max(0,...(state.errors||[]).map(e=>Date.parse(e.first)||0))
 let since=seen()
 const fresh=()=>(state.errors||[]).filter(e=>Date.parse(e.first)>since)
 function markSeen(){const n=newest();if(n>seen())try{localStorage.setItem(SEEN,new Date(n).toISOString())}catch{}}
 // Klartext für Gründe, die kein Programmfehler sind; der technische Name bleibt daneben stehen.
 const errNames={NoWebGL:'Gerät ohne 3D-Grafik (WebGL 2 fehlt)',NetworkError:'Verbindung abgebrochen',NameClash:'Erweiterung stört die Seite (Name doppelt vergeben)',ForeignScript:'Fehler in einem fremden Skript',LoadFailed:'Datei nicht geladen',PlainRejection:'Abbruch ohne Fehlertext',QuotaExceededError:'Browserspeicher voll',AbortError:'Vorgang abgebrochen',UnknownError:'Unbekannter Grund',SlowRequest:'Langsame Antwort',QueryCanceled:'Datenbankabfrage abgebrochen',PoolTimeout:'Keine freie Datenbankverbindung'}
 function renderErrors(data){
  if(data)state.errors=data.errors||[]
  if(state.tab==='errors')markSeen();else since=seen()
  const by=$('#errSort').value,list=[...state.errors].sort((a,b)=>by==='count'?b.count-a.count:new Date(b.last)-new Date(a.last))
  const sum=list.reduce((s,e)=>s+e.count,0),client=list.filter(e=>e.kind!=='api').reduce((s,e)=>s+e.count,0),max=Math.max(1,...list.map(e=>e.count))
  setBadge('errors',list.length);for(const b of $$('[data-badge=errors]'))b.classList.toggle('is-new',fresh().length>0)
  $('#errorsSum').hidden=!list.length
  $('#errorsSum').innerHTML=`<div><small>Vorkommen</small><strong>${sum}</strong></div><div><small>Verschiedene</small><strong>${list.length}</strong></div><div class="adm-split"><small>Browser ${client} · Server ${sum-client}</small><span class="adm-bar" aria-hidden="true"><i style="width:${sum?(client/sum*100).toFixed(1):0}%"></i></span></div>`
  $('#errorsList').innerHTML=list.map(e=>`
   <article class="adm-row-card adm-err" style="--w:${(e.count/max).toFixed(3)}">
    <div class="stack" style="gap:4px">
     <div class="row wrap gap">
      <span class="adm-badge ${e.kind==='api'?'adm-badge--danger':'adm-badge--sync'}">${e.kind==='api'?'Server':'Browser'}</span>
      <strong>${esc(errNames[e.message]||e.message)}</strong>${errNames[e.message]?`<span class="adm-mono">${esc(e.message)}</span>`:''}
      ${Date.parse(e.first)>since?'<span class="adm-badge adm-badge--danger">Neu</span>':''}
      <span class="adm-chip">${e.count}×</span>
      ${e.release?`<span class="adm-chip">${esc(e.release)}</span>`:''}
     </div>
     <span class="adm-mono">${esc(e.place||'–')}</span>
     <small class="show-note">Zuletzt: ${esc(relTime(e.last))} (${esc(fmtDate(e.last))}) · Zuerst: ${esc(fmtDate(e.first))}</small>
    </div>
    <div class="row gap"><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-copy-err="${esc(e.fingerprint)}">Kopieren</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-resolve-err="${esc(e.fingerprint)}">Erledigt</button></div>
   </article>`).join('')||'<div class="ui-empty"><span class="ui-empty__title">Keine Fehler im Zeitraum</span><p>Alle Systeme laufen unauffällig.</p></div>'
 }

 // Klartext für bekannte Aktionen; unbekannte bleiben technisch
 const actNames={'account.password.change':'Passwort geändert','account.password.reset.request':'Link für neues Passwort angefordert','account.password.reset':'Passwort zurückgesetzt','account.profile.update':'Profil geändert','account.register':'Konto registriert','account.export':'Kontodaten exportiert','admin.error.clear_all':'Fehlerliste geleert','admin.error.resolve':'Fehler erledigt','admin.session.revoke':'Sitzung beendet (Admin)','admin.user.create':'Konto angelegt','admin.user.delete':'Konto gelöscht','admin.user.revoke_sessions':'Alle Sitzungen beendet (Admin)','admin.user.update':'Konto bearbeitet','identity.link.google':'Google verknüpft','identity.link.apple':'Apple verknüpft','login.google':'Anmeldung mit Google','login.apple':'Anmeldung mit Apple','login.passkey':'Anmeldung mit Passkey','login.password':'Anmeldung mit Passwort','passkey.add':'Passkey hinzugefügt','sessions.revoke_others':'Andere Sitzungen beendet'}
 const actName=a=>actNames[a]||a
 function renderAudit(){
  const all=state.auditEntries,q=$('#auditSearch').value.trim(),list=all.filter(e=>has(q,e.action,actName(e.action),e.actor_email,e.target_email))
  setBadge('audit',all.length+(state.auditDone===false?'+':''))
  $('#auditMore').hidden=state.auditDone!==false
  let day='',html=''
  for(const e of list){
   const d=new Date(e.created_at),name=isNaN(d)?'Ohne Datum':d.toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long',year:'numeric'})
   if(name!==day){day=name;html+=`<h3>${esc(name)}</h3>`}
   const kind=/delete|remove|revoke|fail/.test(e.action)?'bad':e.action.startsWith('admin.')?'admin':'ok'
   const detail=e.detail&&Object.keys(e.detail).length?JSON.stringify(e.detail):''
   html+=`<article class="adm-event" data-kind="${kind}"><time>${isNaN(d)?'':d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}</time><div><strong>${esc(actName(e.action))}</strong><small>${esc(e.actor_email||e.actor_user_id||'System')}${e.target_email||e.target_user_id?' → '+esc(e.target_email||e.target_user_id):''}</small>${detail?`<span class="adm-mono">${esc(detail)}</span>`:''}</div>${actNames[e.action]?`<span class="adm-chip">${esc(e.action)}</span>`:''}</article>`
  }
  $('#auditList').innerHTML=html||'<div class="ui-empty"><span class="ui-empty__title">Keine passenden Einträge</span></div>'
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
 async function loadAudit(more=false){
  const p=new URLSearchParams({limit:'100',offset:String(more?state.auditEntries.length:0)}),want=state.auditFilter
  if(want)p.set('action',want)
  const data=await api('/api/v1/admin/audit?'+p.toString())
  if(want!==state.auditFilter)return
  const got=data.entries||[],seen=new Set(more?state.auditEntries.map(e=>e.id):[])
  state.auditEntries=[...(more?state.auditEntries:[]),...got.filter(e=>!seen.has(e.id))]
  state.auditDone=got.length<100
  if(!want)renderRhythm(state.auditEntries)
  renderAudit()
 }

 async function loadAll(silent=false){
  if(!silent)notify('')
  const errors=loadErrors()
  const results=await Promise.allSettled([
   Promise.all([api('/api/v1/admin/overview'),errors.catch(()=>{})]).then(([ov])=>renderOverview(ov)),
   loadUsers(),
   loadSessions(),
   errors,
   Traffic.load().then(()=>{trafficReady=true}),
   // Nachgeladene ältere Einträge nicht durch die stille Aktualisierung verwerfen
   silent&&state.auditEntries.length>100?null:loadAudit(),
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
   const up=u.quota_bytes>0?Math.min(100,u.used_bytes/u.quota_bytes*100):0
   $('#sheetUsage').innerHTML=`<div class="row spread"><b>${fmtBytes(u.used_bytes)}</b><span>${up.toFixed(1)} % von ${fmtBytes(u.quota_bytes)}</span></div><div class="adm-bar${up>90?' adm-bar--danger':''}"><i style="width:${up.toFixed(1)}%"></i></div>`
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
  const jump=e.target.closest('[data-jump]')
  if(jump){switchTab(jump.dataset.jump);scrollTo({top:0});return}
  const copy=e.target.closest('[data-copy-err]')
  if(copy){const x=state.errors.find(q=>q.fingerprint===copy.dataset.copyErr);if(x)navigator.clipboard?.writeText(`[${x.kind}] ${x.message}\n${x.place||'–'}\n${x.count}×, zuletzt ${fmtDate(x.last)}${x.release?', Version '+x.release:''}`).then(()=>notify('Fehler kopiert.',false)).catch(()=>{});return}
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

 $('#sessionSearch').oninput=()=>renderGlobalSessions()
 $('#errSort').onchange=()=>renderErrors()
 $('#auditSearch').oninput=()=>renderAudit()
 $('#auditMore').onclick=async e=>{const b=e.currentTarget;b.disabled=true;try{await loadAudit(true)}catch(err){notify(err.message,true)}finally{b.disabled=false}}

 // Befehle: Bereiche, Aktionen und geladene Konten
 const cmd=$('#cmdSheet'),cmdIn=$('#cmdInput'),cmdList=$('#cmdList')
 let hits=[],at=0
 function commands(){
  const go=(t,l)=>[l,'Bereich',()=>switchTab(t)]
  return [go('overview','Übersicht'),go('traffic','Datenverkehr'),go('users','Konten'),go('security','Sicherheit und Sitzungen'),go('errors','Fehler-Monitor'),go('audit','Audit-Log'),
   ['Daten aktualisieren','Aktion',()=>loadAll()],['Live-Ansicht ein- oder ausschalten','Aktion',()=>$('#autoRefreshBtn').click()],
   ...[['today','Heute'],['yesterday','Gestern'],['d7','7 Tage'],['d30','30 Tage']].map(([t,l])=>['Datenverkehr: '+l,'Zeitraum',()=>{switchTab('traffic');Traffic.choose({type:t})}]),['Datenverkehr als CSV exportieren','Aktion',()=>Traffic.csv()],
   ['Neues Konto anlegen','Aktion',()=>$('#openCreateBtn').click()],['Konten als CSV exportieren','Aktion',()=>$('#exportUsersCsvBtn').click()],['Audit als JSON exportieren','Aktion',()=>$('#exportAuditBtn').click()],
   ['Design wechseln','Aktion',()=>$('.adm-side [data-theme-toggle]').click()],['Zurück zur App','Aktion',()=>location.assign('./#mehr')],
   ...state.usersList.map(u=>[(u.display_name||u.email||u.user_id)+(u.display_name&&u.email?' · '+u.email:''),'Konto',()=>openUserSheet(u.user_id)])]
 }
 function paintCmd(){
  hits=commands().filter(c=>has(cmdIn.value.trim(),c[0],c[1])).slice(0,9);at=Math.max(0,Math.min(at,hits.length-1))
  cmdList.innerHTML=hits.map((c,i)=>`<button type="button" role="option" tabindex="-1" id="cmd-${i}" aria-selected="${i===at}" data-cmd="${i}"><span>${esc(c[0])}</span><small>${esc(c[1])}</small></button>`).join('')||'<p>Nichts gefunden.</p>'
  hits.length?cmdIn.setAttribute('aria-activedescendant','cmd-'+at):cmdIn.removeAttribute('aria-activedescendant')
 }
 function openCmd(){if($('#adminApp').hidden||document.querySelector('dialog[open]'))return;cmdIn.value='';at=0;paintCmd();cmd.showModal();cmdIn.focus()}
 const runCmd=i=>{const c=hits[i];cmd.close();c?.[2]()}
 $('#cmdBtn').onclick=openCmd
 cmdIn.oninput=()=>{at=0;paintCmd()}
 cmdIn.onkeydown=e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();at=(at+(e.key==='ArrowDown'?1:-1)+hits.length)%Math.max(1,hits.length);paintCmd()}else if(e.key==='Enter'){e.preventDefault();runCmd(at)}}
 cmdList.onclick=e=>{const b=e.target.closest('[data-cmd]');if(b)runCmd(+b.dataset.cmd)}
 cmd.onclick=e=>{if(e.target===cmd)cmd.close()}

 switchTab(location.hash.slice(1)||'overview')
 loadAll()
})()
