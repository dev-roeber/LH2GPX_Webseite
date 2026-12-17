'use strict'
/* LH2GPX · UI-Schicht des Redesigns: Design-Umschalter, Navigation, Übergänge,
   3D-Reliefs, Zahlenanimation, 3D-Karte (Neigung, Drehung, Gelände). */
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
  if(document.startViewTransition&&!calm())document.startViewTransition(go);else go()
  await save();if(location.hash==='#mehr')more();say(labels[cfg.theme])
 }
 const origApply=applyTheme
 applyTheme=function(){origApply();paintTheme();try{localStorage.setItem('lh2gpx-theme',cfg.theme||'system')}catch{}}

 /* ---------- Navigation: gleitender Indikator ---------- */
 const nav=$('nav'),ink=$('.nav-ink')
 function moveInk(){const a=$('nav a.active');if(!a){ink.style.width='0';return}const n=nav.getBoundingClientRect(),b=a.getBoundingClientRect();ink.style.width=b.width+'px';ink.style.transform='translateX('+(b.left-n.left)+'px)'}
 new ResizeObserver(moveInk).observe(nav)
 addEventListener('scroll',()=>root.classList.toggle('scrolled',scrollY>4),{passive:true})

 /* ---------- Seitenwechsel mit View Transition ---------- */
 window.onhashchange=()=>{
  const go=()=>{scrollTo(0,0);render()}
  if(document.startViewTransition&&!calm())document.startViewTransition(go);else go()
 }

 /* ---------- Player-Höhe für Kartensteuerung ---------- */
 const geo=$('#geo'),player=$('#player')
 const syncPlayer=()=>geo.style.setProperty('--player-h',player.hidden?'0px':player.offsetHeight+16+'px')
 new ResizeObserver(syncPlayer).observe(player)
 new MutationObserver(syncPlayer).observe(player,{attributes:true,attributeFilter:['hidden']})

 /* ---------- 3D-Reliefs ---------- */
 const mounted=new WeakMap()
 function longest(items){return items.filter(r=>r.kind==='track'&&r.pts?.length>1).sort((a,b)=>(b.m||0)-(a.m||0))[0]}
 function routeFor(c){
  const kind=c.dataset.scene
  if(kind==='side')return (selected?.kind==='track'&&selected.pts?.length>1?selected:null)||longest(active)||demo[0]
  if(kind==='day'){const d=days.find(x=>x.day===c.dataset.day);return d&&longest(d.items)}
  if(kind==='recap'){const ds=days.filter(d=>d.day.startsWith(c.dataset.year||''));const best=ds.reduce((a,b)=>!a||b.m>a.m?b:a,null);return (best&&longest(best.items))||demo[0]}
 }
 function mountScenes(){
  for(const c of document.querySelectorAll('canvas[data-scene]')){
   if(mounted.has(c))continue
   const r=routeFor(c);mounted.set(c,true)
   const name=c.closest('.relief-card')?.querySelector('[data-scene-name]');if(name&&r)name.textContent=label(r)+(r.m?' · '+dist(r.m):'')
   if(!r){c.closest('.relief-card')?.remove();continue}
   try{const sc=Scene3D.mount(c,r.pts,{dem:()=>cfg.realTerrain!==false&&navigator.onLine});if(sc){sc.onReal=()=>{const t=c.closest('.relief-card')?.querySelector('.caption span');if(t&&!t.dataset.wx)t.innerHTML=icon('mountain')+'Echtes Gelände'}
    const mid=r.pts[Math.floor(r.pts.length/2)]
    if(typeof Wx!=='undefined'&&cfg.weather3d!==false&&Wx.allowed()&&mid?.[2]!=null)Wx.at(mid[0],mid[1],mid[2]).then(w=>{if(!c.isConnected&&!sc.canvas.isConnected)return;sc.setWeather(w);const t=c.closest('.relief-card,.recap')?.querySelector('.caption span');if(t){t.dataset.wx=1;t.innerHTML=icon(w.kind==='clear'?'sun':'cloud')+Wx.chip(w)}}).catch(()=>{})}}catch(e){console.warn(e)}
  }
 }

 /* ---------- Zahlen hochzählen ---------- */
 const fmt=new Intl.NumberFormat('de-DE')
 function countUp(el){
  if(el.dataset.counted)return;el.dataset.counted=1
  const m=el.textContent.match(/^([+-]?)([\d.]+(?:,\d+)?)(.*)$/s);if(!m)return
  const target=parseFloat(m[2].replace(/\./g,'').replace(',','.'));if(!isFinite(target)||target===0)return
  const dec=(m[2].split(',')[1]||'').length,f=new Intl.NumberFormat('de-DE',{minimumFractionDigits:dec,maximumFractionDigits:dec}),t0=performance.now(),dur=900
  const final=el.textContent
  const step=now=>{const k=Math.min(1,(now-t0)/dur),e=1-Math.pow(1-k,4);el.textContent=m[1]+f.format(target*e)+m[3];if(k<1&&el.isConnected)requestAnimationFrame(step);else el.textContent=final}
  requestAnimationFrame(step)
 }
 const io=new IntersectionObserver(es=>{for(const e of es)if(e.isIntersecting){io.unobserve(e.target);countUp(e.target)}},{threshold:.4})

 /* ---------- Licht auf Karten ---------- */
 addEventListener('pointermove',e=>{const c=e.target.closest?.('.card');if(!c)return;const b=c.getBoundingClientRect();c.style.setProperty('--mx',e.clientX-b.left+'px');c.style.setProperty('--my',e.clientY-b.top+'px')},{passive:true})

 /* ---------- Nach jedem Rendern ---------- */
 let queued=false
 function after(){queued=false;moveInk();Scene3D.gc();mountScenes();if(!calm())for(const el of document.querySelectorAll('.numbers strong,.viz-kpis strong,.facts b'))if(!el.dataset.counted)io.observe(el)}
 new MutationObserver(()=>{if(!queued){queued=true;requestAnimationFrame(after)}}).observe(document.body,{childList:true,subtree:true})

 /* ---------- 3D-Karte ---------- */
 let demReady=false,compass=null,tilted=false
 function demProtocol(){
  if(demReady)return;demReady=true
  maplibregl.addProtocol('demterrain',params=>new Promise((ok,no)=>{
   const im=new Image();im.crossOrigin='anonymous'
   im.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(im,0,0);c.toBlob(b=>b?b.arrayBuffer().then(data=>ok({data})):no(Error('Höhenkachel leer.')),'image/png')}
   im.onerror=()=>no(Error('Höhendaten nicht verfügbar.'))
   im.src='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+params.url.slice(13)+'.png'
  }))
 }
 const demSource={type:'raster-dem',tiles:['demterrain://{z}/{x}/{y}'],tileSize:256,encoding:'terrarium',maxzoom:14,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a>'}
 function dark(){return root.dataset.theme==='dark'||(root.dataset.theme==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)}
 async function setTilt(on){
  await ready;tilted=on
  const b=$('#tilt');b.setAttribute('aria-pressed',on)
  const anim=!calm()
  if(on){
   map.dragRotate.enable();map.touchZoomRotate.enableRotation();map.touchPitch?.enable?.();map.keyboard.enable()
   if(!compass){compass=new maplibregl.NavigationControl({showZoom:false,visualizePitch:true});map.addControl(compass,'top-right')}
   if(cfg.online){
    demProtocol()
    if(!map.getSource('dem3d'))map.addSource('dem3d',{...demSource})
    if(!map.getSource('dem3dh'))map.addSource('dem3dh',{...demSource,attribution:undefined})
    if(!map.getLayer('hill3d'))map.addLayer({id:'hill3d',type:'hillshade',source:'dem3dh',paint:{'hillshade-exaggeration':.45,'hillshade-shadow-color':'#0b2014','hillshade-highlight-color':'#fff8e8','hillshade-accent-color':'#2f5a3b'}},'trk-halo')
    try{map.setTerrain({source:'dem3d',exaggeration:1.35})}catch(e){console.warn(e)}
   }else say('Die Karte ist geneigt. Für echtes Gelände wähle eine Online-Karte. Sie lädt Höhen von Amazon S3.')
   try{map.setSky({'sky-color':dark()?'#0c1a24':'#9cc8e8','horizon-color':dark()?'#24413a':'#e8efe6','fog-color':dark()?'#0f1611':'#f6f1e6','sky-horizon-blend':.6,'horizon-fog-blend':.6,'fog-ground-blend':.4})}catch{}
   map.easeTo({pitch:62,bearing:map.getBearing()||-18,duration:anim?1600:0,easing:t=>1-Math.pow(1-t,3)})
  }else{
   try{map.setTerrain(null)}catch{}
   if(map.getLayer('hill3d'))map.removeLayer('hill3d')
   for(const s of ['dem3d','dem3dh'])if(map.getSource(s))map.removeSource(s)
   if(compass){map.removeControl(compass);compass=null}
   map.easeTo({pitch:0,bearing:0,duration:anim?900:0})
   map.dragRotate.disable();map.touchZoomRotate.disableRotation()
  }
 }
 $('#tilt').onclick=()=>setTilt(!tilted)
 // Basiskarte neu → Gelände-Ebenen bleiben erhalten; nur bei „Nur lokale Spuren“ Gelände abschalten.
 const origBase=mapBase
 mapBase=function(){origBase();if(tilted)ready.then(()=>{if(!cfg.online&&map.getTerrain?.())setTilt(true).then(()=>{try{map.setTerrain(null)}catch{};if(map.getLayer('hill3d'))map.removeLayer('hill3d')});else if(cfg.online&&!map.getSource('dem3d'))setTilt(true)})}

 /* ---------- Attribution auf Mobilgeräten einklappen ---------- */
 ready.then(()=>setTimeout(()=>{const c=$('#map .maplibregl-ctrl-attrib.maplibregl-compact-show');if(c&&matchMedia('(max-width:840px)').matches)c.classList.remove('maplibregl-compact-show')},4000))


 /* ---------- Konto & Freischaltungen ---------- */
 const acct=$('#account')
 window.LH2GPX={user:null,features:new Set(),has:f=>LH2GPX.features.has(f)}
 function gate(){for(const el of document.querySelectorAll('[data-feature]'))el.hidden=!LH2GPX.has(el.dataset.feature)}
 const featureNames={member:'Mitglied',pro:'Pro',admin:'Verwaltung'}
 function accountDialog(){
  const u=LH2GPX.user
  show('Dein Konto','<div class="stack"><div class="row"><span class="avatar" aria-hidden="true">'+esc((u.user||'?')[0].toUpperCase())+'</span><span class="grow"><b>'+esc(u.user)+'</b><small class="muted" style="display:block">Angemeldet über '+esc({password:'E-Mail und Passwort',google:'Google',apple:'Apple'}[u.via]||u.via)+'</small></span></div><h3>Freigeschaltet</h3><div class="row wrap">'+(u.features.length?u.features.map(f=>'<span class="chip">'+esc(featureNames[f]||f)+'</span>').join(''):'<small>Keine zusätzlichen Funktionen.</small>')+'</div><p>Deine bisherigen Wege bleiben im Browser. Standorte aus der App werden nur mit deiner Freigabe im Konto gespeichert.</p><button id="logout" class="danger">Abmelden</button></div>')
  $('#logout').onclick=async()=>{try{
   await MyData.logout().catch(e=>{if(e!==404)throw e})
   if(!(await fetch('auth/logout',{method:'POST',credentials:'same-origin'})).ok)throw Error()
   location.reload()
  }catch{alert('Abmeldung unvollständig. Bitte erneut versuchen.')}}
 }
 async function account(){
  try{
   const pr=await fetch('auth/providers',{cache:'no-store'});if(!pr.ok||!(pr.headers.get('content-type')||'').includes('json'))return
   const me=await fetch('auth/me',{cache:'no-store'})
   acct.hidden=false
   if(me.ok){const u=await me.json();LH2GPX.user=u;LH2GPX.features=new Set(u.features||[])
    acct.innerHTML='<span class="avatar" aria-hidden="true">'+esc((u.user||'?')[0].toUpperCase())+'</span><span class="acct-name">Konto</span>';acct.removeAttribute('href');acct.setAttribute('role','button');acct.tabIndex=0
    acct.onclick=e=>{e.preventDefault();accountDialog()};acct.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();accountDialog()}}
   }else acct.href='login.html?next='+encodeURIComponent('/'+location.hash)
   gate();document.dispatchEvent(new CustomEvent('lh2gpx:account',{detail:LH2GPX}))
  }catch{}
 }
 new MutationObserver(gate).observe(document.body,{childList:true,subtree:true})
 account()

 paintTheme();moveInk()
})()
