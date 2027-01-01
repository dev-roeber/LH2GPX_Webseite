'use strict'
/* LH2GPX · UI-Schicht des Redesigns: Design-Umschalter, Navigation, Übergänge,
   3D-Reliefs, Zahlenanimation, 3D-Karte (Neigung, Drehung, Gelände). */
/* Einklappbare Kartenelemente: ein Knopf je Element, eingeklappt bleibt nur ein runder Knopf mit Symbol.
   Die Wahl gilt je Gerät (localStorage lh2gpx-folds). */
paths.minus='M5 12h14'
const Fold=(()=>{
 const KEY='lh2gpx-folds';let is={}
 try{is=JSON.parse(localStorage.getItem(KEY))||{}}catch{}
 const keep=(key,on)=>{is[key]=on;try{localStorage.setItem(KEY,JSON.stringify(is))}catch{}}
 function add(el,{key,name,icon:sign}){
  const b=document.createElement('button');b.type='button';b.className='mx-fold'
  const show=()=>{const on=!!is[key];el.classList.toggle('is-folded',on);b.innerHTML=icon(on?sign:'minus');b.setAttribute('aria-expanded',String(!on));b.title=b.ariaLabel=name+(on?' ausklappen':' einklappen')}
  b.onclick=e=>{e.stopPropagation();keep(key,!is[key]);show()}
  show();el.append(b);return b
 }
 return {add,keep,get:key=>!!is[key]}
})()
;(()=>{
 const root=document.documentElement
 const calm=()=>!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.webdriver

 /* ---------- Design-Umschalter ---------- */
 const themes=['system','light','dark'],labels={system:'Design: System',light:'Design: Hell',dark:'Design: Dunkel'},icons={system:'auto',light:'sun',dark:'moon'}
 const tbtn=$('#themeToggle')
 function paintTheme(){const t=cfg.theme||'system';tbtn.innerHTML=icon(icons[t]);tbtn.title=tbtn.ariaLabel=labels[t]+' · wechseln'}
 tbtn.onclick=async()=>{
  cfg.theme=themes[(themes.indexOf(cfg.theme||'system')+1)%3]
  const go=()=>{applyTheme();paintTheme();Scene3D.sweep()}
  calm()?go():Motion.reveal(tbtn,go)
  await save();if(typeof pushServerSetting==='function')pushServerSetting('theme');if(location.hash==='#mehr')more();say(labels[cfg.theme])
 }
 const origApply=applyTheme
 applyTheme=function(){origApply();paintTheme();try{localStorage.setItem('lh2gpx-theme',cfg.theme||'system')}catch{}}

 /* ---------- Navigation: gleitender Indikator ---------- */
 const nav=$('nav'),ink=$('.nav-ink')
 function moveInk(){const a=$('nav a.active');if(!a){ink.style.width='0';return}const n=nav.getBoundingClientRect(),b=a.getBoundingClientRect();ink.style.width=b.width+'px';ink.style.transform='translateX('+(b.left-n.left)+'px)'}
 new ResizeObserver(moveInk).observe(nav)
 addEventListener('scroll',()=>root.classList.toggle('scrolled',scrollY>4),{passive:true})

 /* ---------- Seitenwechsel mit View Transition ---------- */
 /* Richtung folgt der Reihenfolge in der Navigation. Seiten mit laufender WebGL-Karte werden nicht abfotografiert:
    das kostet auf iPhones spürbar Zeit und kann die Navigation blockieren; dort bewegt sich nur die neue Seite. */
 const order=['start','karte','tage','statistik','mehr'],at=()=>location.hash.startsWith('#reise')?2:/^#(monat|jahr)/.test(location.hash)?3:Math.max(0,order.indexOf(location.hash.slice(1)||firstPage()))
 let place=at()
 window.onhashchange=()=>{
  const next=at(),was=place,live=was===1||next===1;place=next
  root.style.setProperty('--dir',String(Math.sign(next-was)))
  const go=()=>{scrollTo(0,0);render()}
  if(live)go();else Motion.swap(go)
 }

 /* ---------- Player-Höhe für Kartensteuerung ---------- */
 const geo=$('#geo'),player=$('#player')
 // Unten links steht genau eines davon: Live-Anzeige, Zeitachse oder (eingeklappt) ihr Knopf. Alles darüber richtet sich danach.
 const liveHud=$('#liveHud'),syncPlayer=()=>{const h=liveHud.offsetHeight||player.offsetHeight||$('#timeChip')?.offsetHeight;geo.style.setProperty('--player-h',h?h+16+'px':'0px')}
 new ResizeObserver(syncPlayer).observe(liveHud)
 new ResizeObserver(syncPlayer).observe(player)
 new MutationObserver(syncPlayer).observe(player,{attributes:true,attributeFilter:['hidden']})

 /* ---------- Rechte Knöpfe unter den Kartenknöpfen (Zoom, in 3D auch Kompass) ---------- */
 const ctrls=$('#map .maplibregl-ctrl-top-right')
 if(ctrls)new ResizeObserver(()=>geo.style.setProperty('--ctrl-h',ctrls.offsetHeight+'px')).observe(ctrls)
 Fold.add($('.locator'),{key:'right',name:'Kartenknöpfe',icon:'more'})

 /* ---------- 3D-Reliefs ---------- */
 const mounted=new WeakMap()
 function longest(items){return items.filter(r=>r.kind==='track'&&r.pts?.length>1).sort((a,b)=>(b.m||0)-(a.m||0))[0]}
 function routeFor(c){
  const kind=c.dataset.scene
  // Zeitraum ohne Weg: den eigenen längsten zeigen, das Beispiel nur ohne einen einzigen eigenen Weg.
  if(kind==='day')return longest(days.find(d=>d.day===c.dataset.day)?.items||[])
  if(kind==='side')return (selected?.kind==='track'&&selected.pts?.length>1?selected:null)||longest(active)||longest(records)||demo[0]
  if(kind==='recap'){const ds=days.filter(d=>d.day.startsWith(c.dataset.year||''));const best=ds.reduce((a,b)=>!a||b.m>a.m?b:a,null);return (best&&longest(best.items))||(records.length?longest(records):null)||demo[0]}
 }
 function mountScenes(){
  for(const c of document.querySelectorAll('canvas[data-scene]')){
   if(mounted.has(c))continue
   const r=routeFor(c);mounted.set(c,true)
   const name=c.closest('.relief-card')?.querySelector('[data-scene-name]');if(name&&r)name.textContent=(r===demo[0]?'Beispiel · ':'')+label(r)+(r.m?' · '+dist(r.m):'')+(r!==demo[0]&&r!==selected&&!active.includes(r)&&r.day?' · '+date(r.day):'')
   if(!r){c.closest('.relief-card')?.remove();continue}
   try{const sc=Scene3D.mount(c,r.pts,{dem:()=>cfg.realTerrain!==false&&navigator.onLine});if(sc){const dress=()=>ReliefView.dress(sc,()=>{},512);dress();ReliefView.tag(sc,r.pts,[...c.closest('.relief-card,.recap')?.querySelectorAll('.caption,.rv-open,h1,h2,.numbers')||[]]);ReliefView.listeners.add(()=>{if(c.isConnected)dress()});const big=c.closest('.relief-card,.recap')?.querySelector('[data-relief-big]');if(big){big.hidden=sc.kind!=='webgl';big.onclick=()=>ReliefView.open({...ReliefView.join([r]),title:label(r)+' · '+date(r.day)})}sc.onReal=()=>{dress();const t=c.closest('.relief-card')?.querySelector('.caption span');if(t&&!t.dataset.wx)t.innerHTML=icon('mountain')+'Echtes Gelände'}
    const mid=r.pts[Math.floor(r.pts.length/2)]
    if(typeof Wx!=='undefined'&&cfg.weather3d!==false&&Wx.allowed()&&mid?.[2]!=null)Wx.at(mid[0],mid[1],mid[2]).then(w=>{if(!c.isConnected&&!sc.canvas.isConnected)return;sc.setWeather(w);const t=c.closest('.relief-card,.recap')?.querySelector('.caption span');if(t){t.dataset.wx=1;t.innerHTML=icon(w.kind==='clear'?'sun':'cloud')+Wx.chip(w)}}).catch(()=>{})}}catch(e){console.warn(e)}
  }
 }

 /* ---------- Zahlen: nur vom zuletzt gezeigten echten Wert zum neuen, nie von 0 ---------- */
 const shown=new Map(),NUM='.numbers strong,.viz-kpis strong,.facts b',split=t=>{if(Lang.lang==='en')t=t.replace(/[.,]/g,c=>c==='.'?',':'.');const m=t.match(/^([+-]?)([\d.]+(?:,\d+)?)(.*)$/s);return m&&{sign:m[1],unit:m[3],dec:(m[2].split(',')[1]||'').length,v:parseFloat(m[2].replace(/\./g,'').replace(',','.'))}}
 function countFrom(el){
  if(el.dataset.counted)return;el.dataset.counted=1
  const now=split(el.textContent),name=(el.parentElement.textContent||'').replace(el.textContent,'').trim();if(!now||!name||!isFinite(now.v))return
  const key=location.hash+'|'+name,was=shown.get(key);shown.set(key,now)
  if(calm()||!was||was.v===now.v||was.unit!==now.unit||was.sign!==now.sign||el.children.length)return
  const f=new Intl.NumberFormat('de-DE',{minimumFractionDigits:now.dec,maximumFractionDigits:now.dec});Motion.count(el,was.v,now.v,x=>now.sign+f.format(x)+now.unit)
 }

 /* ---------- Nach jedem Rendern ---------- */
 let queued=false
 function after(){queued=false;moveInk();Scene3D.gc();mountScenes();for(const el of document.querySelectorAll(NUM))countFrom(el)}
 new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(after)}}).observe(document.body,{childList:true,subtree:true})

 /* ---------- Attribution auf Mobilgeräten einklappen ---------- */
 ready.then(()=>setTimeout(()=>{const c=$('#map .maplibregl-ctrl-attrib.maplibregl-compact-show');if(c&&matchMedia('(max-width:840px),(max-width:1000px) and (max-height:500px)').matches)c.classList.remove('maplibregl-compact-show')},4000))


 /* ---------- Konto & Freischaltungen ---------- */
 const acct=$('#account')
 window.LH2GPX={user:null,signedIn:null,ready:null,features:new Set(),has:f=>LH2GPX.features.has(f)}
 function gate(){for(const el of document.querySelectorAll('[data-feature]'))el.hidden=!LH2GPX.has(el.dataset.feature)}
 const featureNames={member:'Mitglied',pro:'Pro',admin:'Verwaltung'}
 function accountDialog(){
  const u=LH2GPX.user||{}
  const label=u.display_name||u.email||u.user||'Konto'
  const feats=Array.isArray(u.features)?u.features:(u.role==='admin'?['member','admin']:['member'])
  const isAdmin=u.role==='admin'||feats.includes('admin')
  const via={password:'E-Mail und Passwort',google:'Google',apple:'Apple',passkey:'Passkey',session:'Webkonto'}[u.via]||u.via||'Webkonto'
  show('Dein Konto','<div class="stack"><div class="row"><span class="avatar" aria-hidden="true">'+esc(label[0].toUpperCase())+'</span><span class="grow"><b>'+esc(label)+'</b>'+(u.email&&u.email!==label?'<small class="muted" style="display:block">'+esc(u.email)+'</small>':'')+'<small class="muted" style="display:block">Angemeldet über '+esc(via)+'</small></span></div><h3>Freigeschaltet</h3><div class="row wrap">'+(feats.length?feats.map(f=>'<span class="chip">'+esc(featureNames[f]||f)+'</span>').join(''):'<small>Keine zusätzlichen Funktionen.</small>')+'</div><p>Deine importierten Wege sind in deinem Webkonto gespeichert. Standorte aus der App werden nur mit deiner Freigabe im Konto gespeichert.</p><div class="row wrap gap"><a class="ui-btn ui-btn--primary" href="account.html">Konto &amp; Passkeys</a>'+(isAdmin?'<a class="ui-btn ui-btn--secondary" href="admin.html'+(LH2GPX.alarm?'#errors">Neue Fehler ansehen':'">Admin-Cockpit')+'</a>':'')+'<button id="logout" class="ui-btn ui-btn--danger">Abmelden</button></div></div>')
  $('#logout').onclick=async()=>{try{
   await globalThis.caches?.delete('lh2gpx-map-1').catch(()=>{});try{indexedDB.deleteDatabase('lh2gpx-film');localStorage.removeItem('lh2gpx-film')}catch{}
   await MyData.logout().catch(e=>{if(e!==404)throw e})
   if(!(await fetch('auth/logout',{method:'POST',credentials:'same-origin'})).ok)throw Error()
   location.reload()
  }catch{alert('Abmeldung unvollständig. Bitte erneut versuchen.')}}
 }
 async function account(){
  try{
   const pr=await fetch('auth/providers',{cache:'no-store'});if(!pr.ok||!(pr.headers.get('content-type')||'').includes('json'))return
   const info=await pr.json().catch(()=>null)
   const me=info&&info.signed_in===false?{ok:false}:await fetch('auth/me',{cache:'no-store'})
   acct.hidden=false
   if(me.ok){const u=await me.json();const feats=Array.isArray(u.features)?u.features:(u.role==='admin'?['member','admin']:['member']);const label=u.display_name||u.email||u.user||'?';LH2GPX.user={...u,features:feats};LH2GPX.signedIn=true;try{localStorage.setItem('lh2gpx-acct','1')}catch{};document.querySelector('.md-guest')?.remove();LH2GPX.features=new Set(feats)
    // Verwaltung: Punkt am Konto, wenn seit dem letzten Blick ins Cockpit ein neuer Fehler auftrat.
    let last=0;try{last=Date.parse(localStorage.getItem('lh2gpx-errors-seen'))||0}catch{};LH2GPX.alarm=Date.parse(u.newest_error)>last
    acct.innerHTML='<span class="avatar" aria-hidden="true">'+esc(label[0].toUpperCase())+'</span><span class="acct-name">Konto</span>'+(LH2GPX.alarm?'<span class="acct-alarm"><span class="ui-sr">Neue Fehler im Cockpit</span></span>':'');acct.removeAttribute('href');acct.setAttribute('role','button');acct.tabIndex=0
    acct.onclick=e=>{e.preventDefault();accountDialog()};acct.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();accountDialog()}}
   }else{LH2GPX.signedIn=false;try{localStorage.removeItem('lh2gpx-acct')}catch{};acct.href='login.html?next='+encodeURIComponent('/'+location.hash)}
   gate();document.dispatchEvent(new CustomEvent('lh2gpx:account',{detail:LH2GPX}))
  }catch{}
 }
 new MutationObserver(gate).observe(document.body,{childList:true,subtree:true})
 LH2GPX.ready=account()

 paintTheme();moveInk()
})()
