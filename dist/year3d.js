'use strict'
/* LH2GPX · Jahresrückblick in 3D (Phase 3).
   Vollbild-Story auf der echten Karte: Globus → Heatmap als 3D-Hexsäulen → pro Monat ein Flug zur längsten Tour
   mit Kometenschweif → Abschluss mit allen Wegen. Privatzonen werden ausgeblendet. Optional als MP4 (WebCodecs). */
const Year3D=(()=>{
 const rad=Math.PI/180,MONTHS=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember']
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||!cfg.motion
 const dark=()=>{const t=document.documentElement.dataset.theme;return t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)}
 const hav=(a,b)=>{const dLa=(b[0]-a[0])*rad,dLo=(b[1]-a[1])*rad,s=Math.sin(dLa/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLo/2)**2;return 12742e3*Math.asin(Math.sqrt(s))}
 const hidden=p=>(cfg.zones||[]).some(z=>hav(p,[z.lat,z.lon])<=(+z.radius||200))
 const km=m=>num(m/1000,m<1e5?1:0)+' km'
 function collect(year){
  const all=current().filter(r=>r.kind==='track'&&r.pts?.length>1&&(!year||String(r.day||'').startsWith(year)))
  const months=new Map(),lines=[],pts=[];let meters=0;const dayset=new Set()
  for(const r of all){
   const segs=[];let seg=[]
   const step=Math.max(1,Math.ceil(r.pts.length/1500))
   for(let i=0;i<r.pts.length;i+=step){const p=r.pts[i];if(hidden(p)){if(seg.length>1)segs.push(seg);seg=[];continue}seg.push([p[1],p[0]]);pts.push(p)}
   if(seg.length>1)segs.push(seg)
   if(!segs.length)continue
   const m=r.m||0;meters+=m;dayset.add(r.day)
   lines.push(...segs)
   const mo=+String(r.day).slice(5,7)-1;if(mo>=0){const best=months.get(mo);if(!best||m>best.m)months.set(mo,{r,m,segs})}
  }
  return {lines,pts,meters,days:dayset.size,tracks:all.length,months:[...months.entries()].sort((a,b)=>a[0]-b[0])}
 }
 // Hexsäulen (gleiche Rasterung wie die Heatmap der Karte), Zellgröße aus der Ausdehnung
 function hexes(pts){
  if(!pts.length)return []
  let s=90,n=-90,w=180,e=-180;for(const p of pts){s=Math.min(s,p[0]);n=Math.max(n,p[0]);w=Math.min(w,p[1]);e=Math.max(e,p[1])}
  const lat0=(s+n)/2,kx=111320*Math.cos(lat0*rad),ky=110540,s3=Math.sqrt(3),S=Math.max(60,Math.hypot((e-w)*kx,(n-s)*ky)/70)
  const cells=new Map()
  for(const p of pts){const x=p[1]*kx,y=p[0]*ky;let q=(s3/3*x-y/3)/S,r=(2/3*y)/S,c=-q-r,rq=Math.round(q),rr=Math.round(r),rs=Math.round(c)
   const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-c);if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs
   const k=rq+','+rr;cells.set(k,(cells.get(k)||0)+1)}
  let peak=0;for(const v of cells.values())peak=Math.max(peak,v)
  const out=[]
  for(const [k,v] of cells){const [q,r]=k.split(',').map(Number),cx=S*s3*(q+r/2),cy=S*1.5*r,t=Math.pow(v/peak,.5),ring=[]
   for(let j=0;j<=6;j++){const a=(60*j-30)*rad;ring.push([(cx+S*.86*Math.cos(a))/kx,(cy+S*.86*Math.sin(a))/ky])}
   out.push({type:'Feature',properties:{h:Math.max(S*.3,t*S*12),t},geometry:{type:'Polygon',coordinates:[ring]}})}
  return out
 }
 const fc=f=>({type:'FeatureCollection',features:f})
 const ml=l=>({type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:l}})
 function bounds(lines){const b=new maplibregl.LngLatBounds();for(const l of lines)for(const p of l)b.extend(p);return b}

 let st=null
 function open(year){
  if(typeof maplibregl!=='object'||mapOff)return say('Die 3D-Karte ist nicht verfügbar.')
  const d=collect(year)
  if(!d.lines.length)return say('Für '+(year||'diesen Zeitraum')+' gibt es keine GPS-Wege.')
  close()
  const el=document.createElement('div');el.className='y3d';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Jahresrückblick in 3D')
  el.innerHTML='<div class="y3d-map"></div><div class="y3d-cap" aria-live="polite"><span class="tag"></span><h2></h2><p></p></div>'+
   '<div class="y3d-bar"><button class="ui-btn ui-btn--secondary ui-btn--icon" data-y="prev" aria-label="Zurück">‹</button><button class="ui-btn ui-btn--primary" data-y="play">Pause</button><button class="ui-btn ui-btn--secondary ui-btn--icon" data-y="next" aria-label="Weiter">›</button>'+
   ('VideoEncoder' in window?'<button class="ui-btn ui-btn--secondary" data-y="video">Video</button>':'')+'<span class="y3d-dots"></span></div><button class="icon y3d-x" data-y="close" aria-label="Rückblick schließen">'+icon('close')+'</button>'
  document.body.append(el)
  const T=typeof Tier==='object'?Tier.level():2
  const map=new maplibregl.Map({container:el.querySelector('.y3d-map'),style:'https://tiles.openfreemap.org/styles/'+(dark()?'dark':'liberty'),center:bounds(d.lines).getCenter(),zoom:1.2,attributionControl:false,maxPitch:75,pixelRatio:typeof Tier==='object'?Tier.pixelRatio():undefined,interactive:true,locale:{'Map.Title':'Jahresrückblick'}})
  map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
  const steps=[{k:'intro'},{k:'heat'},...d.months.map(([mo,v])=>({k:'month',mo,v})),{k:'outro'}]
  st={el,map,d,year,steps,i:-1,playing:true,timer:0,raf:0,job:0}
  el.querySelector('.y3d-dots').innerHTML=steps.map((_,i)=>'<i data-i="'+i+'"></i>').join('')
  map.on('style.load',()=>{
   for(const l of map.getStyle().layers)if(l.type==='symbol'&&JSON.stringify(l.layout?.['text-field']||'').includes('"name'))map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:'+Lang.lang],['get','name:latin'],['get','name']])
   try{map.setProjection({type:'globe'})}catch{}
   try{map.setSky({'sky-color':'#050b18','horizon-color':dark()?'#1b3550':'#7fb0dc','fog-color':dark()?'#0b1622':'#e3ecef','sky-horizon-blend':.6,'horizon-fog-blend':.7,'fog-ground-blend':.35,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]})}catch{}
   const sym=map.getStyle().layers.find(l=>l.type==='symbol')?.id
   map.addSource('y-all',{type:'geojson',data:ml(d.lines)})
   map.addSource('y-hex',{type:'geojson',data:fc(T>0?hexes(d.pts):[])})
   map.addSource('y-run',{type:'geojson',lineMetrics:true,data:fc([])})
   map.addLayer({id:'y-hex',type:'fill-extrusion',source:'y-hex',paint:{'fill-extrusion-color':['interpolate',['linear'],['get','t'],0,'#3b2a7a',.35,'#c2367d',.7,'#f26b2a',1,'#ffe08a'],'fill-extrusion-height':0,'fill-extrusion-height-transition':{duration:1600},'fill-extrusion-opacity':0,'fill-extrusion-opacity-transition':{duration:900},'fill-extrusion-vertical-gradient':true}},sym)
   map.addLayer({id:'y-glow',type:'line',source:'y-all',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#5cffb5','line-width':['interpolate',['linear'],['zoom'],0,3,12,10],'line-blur':6,'line-opacity':.35}})
   map.addLayer({id:'y-all',type:'line',source:'y-all',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':dark()?'#8dffc9':'#0c7a47','line-width':['interpolate',['linear'],['zoom'],0,1,12,3],'line-opacity':1,'line-opacity-transition':{duration:800}}})
   if(T>1)map.addLayer({id:'y-run-glow',type:'line',source:'y-run',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':22,'line-blur':10,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(240,96,32,0)',1,'rgba(255,122,61,.6)']}})
   map.addLayer({id:'y-run',type:'line',source:'y-run',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':6,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(232,80,20,.15)',.85,'#ff8a3d',1,'#ffd27a']}})
   st.ready=true;go(Math.max(0,st.i))
  })
  map.on('error',()=>{if(st?.map===map&&!st.ready)cap('Rückblick','Kartendienst nicht erreichbar','Bitte später erneut versuchen.')})
  cap('Rückblick','Karte wird geladen …','')
  el.addEventListener('click',e=>{const b=e.target.closest('[data-y]'),di=e.target.closest('[data-i]');if(di)return go(+di.dataset.i);if(!b)return
   const a=b.dataset.y;if(a==='close')close();else if(a==='next')go(Math.min(st.i+1,st.steps.length-1));else if(a==='prev')go(Math.max(0,st.i-1));else if(a==='play'){st.playing=!st.playing;b.textContent=st.playing?'Pause':'Abspielen';if(st.playing)go(st.i>=st.steps.length-1?0:st.i+1)}else if(a==='video')video()})
  el.addEventListener('keydown',e=>{if(e.key==='Escape')close();if(e.key==='ArrowRight')go(Math.min(st.i+1,st.steps.length-1));if(e.key==='ArrowLeft')go(Math.max(0,st.i-1))})
  el.tabIndex=-1;el.focus()
 }
 function cap(tag,h,p){const c=st.el.querySelector('.y3d-cap');c.classList.remove('in');void c.offsetWidth;c.querySelector('.tag').textContent=tag;c.querySelector('h2').textContent=h;c.querySelector('p').textContent=p;c.classList.add('in')}
 const pad=n=>innerWidth<560?{top:180,bottom:100,left:24,right:24}:{top:n+60,bottom:n,left:n,right:n}
 function go(i){
  if(!st)return
  if(!st.ready){st.i=i;return} // Knöpfe vor dem Laden der Karte: „style.load“ beginnt mit diesem Schritt
  const {map,d,steps}=st;st.i=i;const job=++st.job;clearTimeout(st.timer);st.halt?.()
  st.el.querySelectorAll('[data-i]').forEach(x=>x.classList.toggle('on',+x.dataset.i===i))
  const s=steps[i],ms=calm()?0:1,Y=st.year||'Alle Jahre',all=bounds(d.lines)
  map.getSource('y-run')?.setData(fc([]))
  const hex=on=>{map.setPaintProperty('y-hex','fill-extrusion-height',on?['get','h']:0);map.setPaintProperty('y-hex','fill-extrusion-opacity',on?.9:0);map.setPaintProperty('y-all','line-opacity',on?.25:1)}
  let wait=6500
  if(s.k==='intro'){hex(false);cap('Rückblick '+Y,'Dein Jahr in 3D',km(d.meters)+' auf '+num(d.days,0)+' Tagen · '+num(d.tracks,0)+' Wege')
   map.jumpTo({center:all.getCenter(),zoom:1.2,pitch:0,bearing:0})
   if(ms)map.easeTo({center:[all.getCenter().lng+40,all.getCenter().lat],duration:6000,easing:t=>t})}
  else if(s.k==='heat'){cap('Heatmap','Hier warst du am meisten','Je höher die Säule, desto öfter warst du dort.')
   map.fitBounds(all,{padding:pad(60),pitch:58,bearing:-25,duration:4200*ms,maxZoom:13.5});setTimeout(()=>job===st?.job&&hex(true),ms?2600:0);wait=8000}
  else if(s.k==='month'){hex(false);const {mo,v}=s,r=v.r
   cap(MONTHS[mo],label(r),km(v.m)+(r.start!=null?' · '+clock(r.start):'')+' · längste Tour im '+MONTHS[mo])
   const b=bounds(v.segs);map.fitBounds(b,{padding:pad(80),pitch:60,bearing:(mo*47)%360-150,duration:4000*ms,maxZoom:15.2})
   const path=v.segs.flat(),dur=ms?4200:0;let t=ms?-3600:0
   st.halt?.();st.halt=Motion.loop(dt=>{if(job!==st?.job)return false;t+=dt;const f=dur?Math.max(0,Math.min(1,t/dur)):1,n=Math.max(2,Math.round(f*path.length))
    map.getSource('y-run')?.setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:path.slice(0,n)}});if(f>=1)return false});wait=8600}
  else{hex(false);cap('Rückblick '+Y,km(d.meters),num(d.days,0)+' Tage unterwegs · '+num(d.months.length,0)+' Monate mit Touren · Danke fürs Mitnehmen!')
   map.fitBounds(all,{padding:pad(60),pitch:45,bearing:20,duration:4000*ms,maxZoom:12});wait=7000}
  if(st.playing&&i<steps.length-1)st.timer=setTimeout(()=>job===st?.job&&go(i+1),calm()?4000:wait)
  else if(i===steps.length-1){st.playing=false;const p=st.el.querySelector('[data-y="play"]');if(p)p.textContent='Nochmal'}
  if(i===steps.length-1)st.onEnd?.()
 }
 // Video: Story einmal in Echtzeit abspielen und Bild für Bild (30 fps) mit Titel als MP4 kodieren.
 async function video(){
  if(!st?.ready||st.rec)return
  const b=st.el.querySelector('[data-y="video"]');b.disabled=true;b.textContent='Aufnahme …'
  try{
   const M=await import('./mediabunny.js'),src=st.map.getCanvas(),sc=Math.min(1,1280/Math.max(src.width,src.height))
   const W=Math.round(src.width*sc/2)*2,H=Math.round(src.height*sc/2)*2
   if(!await M.canEncodeVideo('avc',{width:W,height:H}))throw Error('H.264 wird hier nicht unterstützt.')
   const cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d')
   const out=new M.Output({format:new M.Mp4OutputFormat({fastStart:'in-memory'}),target:new M.BufferTarget()}),vs=new M.CanvasSource(cv,{codec:'avc',bitrate:M.QUALITY_HIGH,keyFrameInterval:2})
   out.addVideoTrack(vs,{frameRate:30});await out.start()
   const credit='OpenFreeMap © OpenMapTiles © OpenStreetMap'
   const draw=()=>{g.drawImage(src,0,0,W,H);const c=st.el.querySelector('.y3d-cap'),fs=Math.round(H/26)
    g.fillStyle='rgba(0,0,0,.45)';g.fillRect(0,0,W,fs*4.2);g.fillStyle='#b9e8d0';g.font=Math.round(fs*.6)+'px system-ui,sans-serif';g.fillText(c.querySelector('.tag').textContent.toUpperCase(),fs,fs*1.2)
    g.fillStyle='#fff';g.font='700 '+fs*1.2+'px "DM Sans",system-ui,sans-serif';g.fillText(c.querySelector('h2').textContent,fs,fs*2.5)
    g.font=Math.round(fs*.7)+'px system-ui,sans-serif';g.fillText(c.querySelector('p').textContent.slice(0,90),fs,fs*3.5)
    g.fillStyle='rgba(0,0,0,.4)';g.fillRect(0,H-fs*1.3,W,fs*1.3);g.fillStyle='#fff';g.font='700 '+Math.round(fs*.8)+'px "DM Sans",system-ui,sans-serif';g.fillText('LH2GPX',fs*.6,H-fs*.4)
    g.font=Math.round(fs*.5)+'px system-ui,sans-serif';g.textAlign='right';g.fillText(credit,W-fs*.5,H-fs*.45);g.textAlign='left'}
   let frame=0,t0=performance.now(),busy=false,done=false
   const onRender=()=>{if(done||busy)return;const due=Math.floor((performance.now()-t0)/1000*30);if(due<frame)return;busy=true;draw();vs.add(frame/30,1/30).finally(()=>{busy=false});frame++}
   st.map.on('render',onRender);const keep=setInterval(()=>st?.map.triggerRepaint(),33)
   st.rec=true;st.playing=true;st.el.querySelector('[data-y="play"]').textContent='Pause'
   await new Promise(ok=>{st.onEnd=()=>setTimeout(ok,5000);go(0)})
   done=true;clearInterval(keep);st.map.off('render',onRender);while(busy)await new Promise(r=>setTimeout(r,20))
   await out.finalize();download(new Blob([out.target.buffer],{type:'video/mp4'}),'LH2GPX-Rueckblick-'+(st.year||'alle')+'.mp4');say('Video fertig.')
  }catch(e){console.warn(e);say('Video fehlgeschlagen: '+(e.message||e))}
  finally{if(st){st.rec=false;st.onEnd=null};b.disabled=false;b.textContent='Video'}
 }
 function close(){if(!st)return;clearTimeout(st.timer);st.halt?.();st.job++;try{st.map.remove()}catch{};st.el.remove();st=null}
 return {open,close,collect}
})()
