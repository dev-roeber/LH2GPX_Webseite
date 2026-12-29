'use strict'
/* LH2GPX · Live-Modus: zeigt die neuesten Standort-Updates auf der Karte.
   Quellen sind austauschbar (Live.register). Eingebaut:
   - device: Standort dieses Geräts (Browser-Geolocation), nichts verlässt das Gerät
   - feed:   JSON vom eigenen Server (nur gleiche Herkunft), explizit konfiguriert
   - demo:   Simulation entlang der Beispielroute
   Feed-Format: {"points":[{"lat":53.1,"lon":8.2,"time":"2026-12-17T08:00:00Z","acc":12,"speed":1.4,"device":"iPhone"}]}
   oder GeoJSON-FeatureCollection mit Point-Features (properties.time/acc/speed/device). */
const Live=(()=>{
 const sources={},MAX=600
 const st={on:false,id:null,pts:[],stop:null,follow:true,status:'',err:'',tick:0,marker:null}
 const hud=$('#liveHud'),btn=$('#live')
 function register(id,def){sources[id]=def}

 /* ---------- Normalisierung ---------- */
 function norm(p){
  const lat=+(p.lat??p.latitude),lon=+(p.lon??p.lng??p.longitude),t=p.time??p.timestamp??p.tst
  if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null
  const time=typeof t==='number'?(t<1e12?t*1000:t):Date.parse(t)
  return {lat,lon,time:isFinite(time)?time:Date.now(),acc:(p.acc??p.accuracy)!=null&&isFinite(+(p.acc??p.accuracy))?+(p.acc??p.accuracy):null,speed:p.speed!=null&&isFinite(+p.speed)?+p.speed:null,device:p.device?String(p.device).slice(0,60):''}
 }
 function parse(json){
  const raw=Array.isArray(json)?json:Array.isArray(json?.points)?json.points:json?.type==='FeatureCollection'?json.features.filter(f=>f?.geometry?.type==='Point').map(f=>({...f.properties,lon:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]})):json&&(json.lat!=null||json.latitude!=null)?[json]:[]
  return raw.map(norm).filter(Boolean).sort((a,b)=>a.time-b.time)
 }
 function push(list){
  let added=0
  for(const p of list){const last=st.pts.at(-1);if(last&&p.time<=last.time&&p.lat===last.lat&&p.lon===last.lon)continue;if(last&&p.time<last.time)continue;st.pts.push(p);added++}
  if(st.pts.length>MAX)st.pts.splice(0,st.pts.length-MAX)
  if(added){st.err='';paint()}
 }

 /* ---------- Quellen ---------- */
 register('tracker',{name:'LH2GPX Tracker',note:'Zeigt den letzten Standort, den eines deiner Geräte gesendet hat.',start(){
  let selected=0
  st.selectDevice=slot=>{
   selected=slot
   stopConnection()
   message('Gerät wird verbunden …')
   connect()
  }
  let active=true,stream=null,timer=0,watchdog=0,attempt=0,request=null,terminal=false
  function message(text){
   if(!active)return
   st.err=text;st.pts=[];clearMap();render()
  }
  function stopConnection(){
   clearTimeout(timer);clearTimeout(watchdog);request?.abort();request=null
   stream?.close();stream=null
  }
  function schedule(){
   if(!active||terminal)return
   stopConnection()
   if(document.hidden)return
   const delay=Math.min(30000,1000*2**Math.min(attempt++,5))
   message('Verbindung unterbrochen. Neuer Versuch in '+Math.ceil(delay/1000)+' s …')
   timer=setTimeout(connect,delay+Math.random()*250)
  }
  function touch(){
   clearTimeout(watchdog);attempt=0
   watchdog=setTimeout(schedule,32000)
  }
  async function connect(){
   if(!active||terminal||document.hidden)return
   stopConnection()
   const controller=new AbortController();request=controller
   try{
    const response=await fetch('/api/v1/devices',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error',signal:controller.signal})
    if(!active||request!==controller)return
    if(response.status===401||response.status===403){terminal=true;return message('Erneut anmelden und Webkonto verknüpfen.')}
    if(!response.ok)throw Error()
    const {devices}=await response.json()
    if(!active||request!==controller)return
    request=null
    st.devices=devices.filter(d=>d[2])
    let waiting=!devices.length?'Noch kein Gerät gekoppelt.':!devices.some(d=>d[2])?'Empfang aus. Öffne „Geräte verwalten“ und erlaube den Empfang.':'Warte auf einen Standort vom Tracker …'
    message(waiting)
    const source=stream=new EventSource('/api/v1/live/stream?details=true'+(selected?'&slot='+selected:''))
    const valid=()=>active&&source===stream
    source.onopen=()=>{if(valid()){clearTimeout(watchdog);watchdog=setTimeout(schedule,32000)}}
    source.onmessage=event=>{
     if(!valid())return
     touch();st.status=''
     try{
      const data=JSON.parse(event.data)
      if(data===null)return message(waiting)
      if(!Array.isArray(data)||!Number.isFinite(data[1])||!Number.isFinite(data[2])||!Number.isFinite(Date.parse(data[0])))throw Error()
      const point=norm({time:data[0],lat:data[1],lon:data[2]})
      if(!point)throw Error()
      point.height=Number.isFinite(data[3])?data[3]:null
      point.estimated=!!data[4]
      point.details=data[5]
      const trail=(point.details?.trail||[]).slice(0,-1).map(([lat,lon,time])=>norm({lat,lon,time})).filter(Boolean)
      clearInterval(st.replay)
      st.pts=[...trail,point];st.err='';waiting='Warte auf einen sichtbaren Standort vom Tracker …';paint()
     }catch{message('Ungültiges Standortformat.')}
    }
    source.addEventListener('privacy',event=>{
     if(!valid())return
     touch()
     try{
      const info=JSON.parse(event.data)
      const ts=info?.last&&Number.isFinite(Date.parse(info.last))?' ('+new Date(info.last).toLocaleTimeString('de-DE')+')':''
      const note='Standort empfangen'+ts+' – liegt in deiner Privatzone und wird verborgen.'
      if(st.pts.length){st.status=note;render()}
      else message(note)
     }catch{
      const note='Standort empfangen – liegt in deiner Privatzone und wird verborgen.'
      if(st.pts.length){st.status=note;render()}else message(note)
     }
    })
    source.addEventListener('heartbeat',event=>{
     if(!valid())return
     touch()
     try{
      const next=JSON.parse(event.data).mode==='fallback'?'Ersatzabgleich aktiv':''
      if(next&&next!==st.status){st.status=next;const s=$('#liveStatus');if(s)s.textContent=next;else render()}
      else if(!next&&st.status==='Ersatzabgleich aktiv'){st.status='';const s=$('#liveStatus');if(s)s.textContent=''}
     }catch{}
    })
    source.addEventListener('auth',()=>{
     if(!valid())return
     terminal=true;stopConnection();message('Sitzung abgelaufen. Bitte erneut anmelden.')
    })
    source.addEventListener('unavailable',()=>{if(valid())schedule()})
    source.onerror=()=>{if(valid())schedule()}
   }catch{if(active&&request===controller)schedule()}
  }
  function visibility(){
   if(document.hidden){stopConnection();message('Live-Ansicht im Hintergrund pausiert.')}
   else if(!terminal)connect()
  }
  document.addEventListener('visibilitychange',visibility)
  connect()
  return ()=>{active=false;document.removeEventListener('visibilitychange',visibility);stopConnection()}
 }})
 register('device',{name:'Dieses Gerät',note:'Standort dieses Browsers. Bleibt auf dem Gerät.',start(){
  if(!navigator.geolocation)throw Error('Dieser Browser bietet keinen Standortzugriff.')
  const id=navigator.geolocation.watchPosition(pos=>push([{lat:pos.coords.latitude,lon:pos.coords.longitude,time:pos.timestamp||Date.now(),acc:pos.coords.accuracy,speed:pos.coords.speed,device:'Dieses Gerät'}]),e=>{st.err=e.code===1?'Standortzugriff verweigert.':'Kein Standortsignal.';render()},{enableHighAccuracy:true,maximumAge:3000,timeout:20000})
  return ()=>navigator.geolocation.clearWatch(id)}})
 register('feed',{name:'Eigener JSON-Feed',note:'Optionaler eigener Pfad auf dieser Website.',start(){
  if(!cfg.liveFeed)throw Error('Bitte zuerst einen eigenen Feed-Pfad eintragen.')
  const url=new URL(cfg.liveFeed||'',location.href)
  if(url.origin!==location.origin)throw Error('Feed muss von '+location.host+' kommen.')
  let alive=true,timer=0
  const poll=async()=>{
   try{const r=await fetch(url,{cache:'no-store',credentials:'same-origin'})
    if(!alive)return
    if(r.status===404)st.err='Noch kein Feed eingerichtet ('+url.pathname+').'
    else if(r.status===401||r.status===403)st.err='Feed erfordert Anmeldung.'
    else if(!r.ok)st.err='Feed antwortet mit '+r.status+'.'
    else{const list=parse(await r.json());if(!alive)return;if(list.length)push(list);else st.err='Feed enthält keine Positionen.'}
   }catch{if(!alive)return;st.err='Feed nicht erreichbar.'}
   render();if(alive)timer=setTimeout(poll,document.hidden?60000:15000)}
  poll();return ()=>{alive=false;clearTimeout(timer)}}})
 register('demo',{name:'Simulation',note:'Bewegter Punkt entlang der Beispielroute, zum Ausprobieren.',start(){
  const route=demo[0]?.pts||[];if(route.length<2)throw Error('Keine Beispielroute.')
  let i=0;const step=()=>{const p=route[i%route.length];push([{lat:p[0],lon:p[1],time:Date.now(),acc:6,speed:1.3,device:'Simulation'}]);i+=3}
  step();const id=setInterval(step,1000);return ()=>clearInterval(id)}})

 /* ---------- Karte ---------- */
 function ensureLayers(){
  if(map.getSource('live-trail'))return
  map.addSource('live-trail',{type:'geojson',data:{type:'FeatureCollection',features:[]},lineMetrics:true})
  map.addLayer({id:'live-trail-glow',type:'line',source:'live-trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#e0492b','line-width':10,'line-opacity':.18,'line-blur':4}})
  map.addLayer({id:'live-trail',type:'line',source:'live-trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':4,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(224,73,43,0)',.6,'rgba(224,73,43,.6)',1,'#ff5a36']}})
 }
 function paint(){
  if(!st.on)return
  ready.then(()=>{
   if(!st.on)return
   ensureLayers()
   const coords=st.pts.map(p=>[p.lon,p.lat]),now=st.pts.at(-1)
   map.getSource('live-trail').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords.length>1?coords:[]}})
   if(now){
    if(!st.marker){const el=document.createElement('div');el.className='live-dot';el.innerHTML='<i></i><i></i><b></b>';st.marker=new maplibregl.Marker({element:el}).setLngLat([now.lon,now.lat]).addTo(map)}
    else st.marker.setLngLat([now.lon,now.lat])
    st.marker.getElement().classList.toggle('stale',Date.now()-now.time>300000)
    // Neue Live-Daten: einmal hinfliegen, danach folgen
    if(!st.flown){st.flown=true;const anim=cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;map.flyTo({center:[now.lon,now.lat],zoom:Math.max(map.getZoom(),15),duration:anim?2200:0,essential:true})}
    else if(st.follow){const anim=cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;map.easeTo({center:[now.lon,now.lat],duration:anim?800:0})}
   }
  })
  render()
 }
 function clearMap(){st.marker?.remove();st.marker=null;if(map.getSource('live-trail'))map.getSource('live-trail').setData({type:'FeatureCollection',features:[]})}

 /* ---------- Anzeige ---------- */
 const ago=t=>{const s=Math.max(0,Math.round((Date.now()-t)/1000));return s<5?'jetzt':s<60?'vor '+s+' s':s<3600?'vor '+Math.floor(s/60)+' min':'vor '+Math.floor(s/3600)+' h'}
 function render(){
  if(!st.on){hud.hidden=true;return}
  const p=st.pts.at(-1),src=sources[st.id]
  hud.hidden=false
  // Kopfzeile nur einmal bauen, damit die Buttons bei jedem Update stehen bleiben.
  if(!$('#liveStop')){
   hud.innerHTML='<div class="row spread"><span class="live-badge">LIVE</span><b class="grow"></b><button id="liveFollow" class="ui-btn ui-btn--secondary ui-btn--sm">'+icon('target')+'Folgen</button><button id="liveStop" class="ui-btn ui-btn--secondary ui-btn--sm" aria-label="Live beenden">'+icon('close')+'</button></div><div id="liveBody"></div>'
   $('#liveFollow').onclick=()=>{st.follow=!st.follow;paint()}
   $('#liveStop').onclick=end
   Fold.add(hud,{key:'live',name:'Live-Anzeige',icon:'live'})
  }
  hud.querySelector('.live-badge').classList.toggle('on',!!(p&&Date.now()-p.time<120000))
  hud.querySelector('b.grow').textContent=p?.device||src?.name||''
  $('#liveFollow').hidden=!p
  $('#liveFollow').setAttribute('aria-pressed',String(st.follow))
  $('#liveBody').innerHTML=(p?'<div class="live-facts"><span><small>Stand</small><b id="liveAgo">'+ago(p.time)+'</b></span><span><small>Tempo</small><b>'+(p.speed!=null&&p.speed>=0?num(p.speed*3.6,1)+' km/h':'–')+'</b></span><span><small>Genauigkeit</small><b>'+(p.acc!=null?'± '+num(p.acc,0)+' m':'–')+'</b></span><span><small>Punkte</small><b>'+st.pts.length+'</b></span></div>':'<p class="live-wait">'+(st.err?esc(st.err):'Warte auf erste Position …')+'</p>')+
   (p&&st.err?'<small class="error">'+esc(st.err)+'</small>':'')
  if(st.id==='tracker'){
   if(p)$('#liveBody').innerHTML='<div class="live-facts live-account"><span><small>Letzter Punkt</small><b id="liveAgo">'+ago(p.time)+'</b></span><span><small>Ortszeit</small><b>'+new Date(p.time).toLocaleTimeString('de-DE')+'</b></span><span><small>'+(p.estimated?'Gelände':'Höhe')+'</small><b>'+(p.height==null?'–':num(p.height,0)+' m')+'</b></span></div>'
   if(st.status){const status=document.createElement('small');status.id='liveStatus';status.textContent=st.status;$('#liveBody').append(status)}
   if(p?.details){
    const d=p.details,info=document.createElement('p'),delay=Date.parse(d.received)-p.time
    const values=[d.label,num(d.points)+' Punkte auf dieser Strecke']
    if(d.accuracy!=null)values.push('± '+num(d.accuracy,0)+' m')
    if(d.battery!=null)values.push('Akku '+d.battery+' %')
    if(Number.isFinite(delay)&&delay>=0)values.push('Übertragung '+Math.round(delay/1000)+' s')
    info.textContent=values.join(' · ')
    $('#liveBody').append(info)
    if(st.pts.length>1){
     const speeds=[1,2,5]
     if(!st.replaySpeed)st.replaySpeed=1
     const bar=document.createElement('div')
     bar.className='live-replay'
     bar.style.cssText='display:grid;gap:6px;margin:8px 0;padding:8px 10px;border-radius:10px;background:var(--surface-2);border:1px solid var(--line)'
     const top=document.createElement('div')
     top.className='row spread'
     const playBtn=document.createElement('button')
     playBtn.className='ui-btn ui-btn--secondary ui-btn--sm'
     const speedBtn=document.createElement('button')
     speedBtn.className='ui-btn ui-btn--secondary ui-btn--sm'
     speedBtn.textContent=st.replaySpeed+'×'
     const stamp=document.createElement('small')
     stamp.style.cssText='font-variant-numeric:tabular-nums;color:var(--ink-2)'
     const range=document.createElement('input')
     range.type='range';range.min='0';range.max=String(st.pts.length-1)
     range.value=String(st.replayIdx??(st.pts.length-1))
     range.setAttribute('aria-label','Live-Verlauf Zeitposition')
     const showAt=idx=>{
      const i=Math.max(0,Math.min(st.pts.length-1,idx))
      st.replayIdx=i
      const pt=st.pts[i]
      range.value=String(i)
      stamp.textContent=new Date(pt.time).toLocaleTimeString('de-DE')+' · '+(i+1)+'/'+st.pts.length
      st.marker?.setLngLat([pt.lon,pt.lat])
      if(st.follow)map.easeTo({center:[pt.lon,pt.lat],duration:120})
     }
     const stopPlay=()=>{clearInterval(st.replay);st.replay=0;playBtn.textContent='Abspielen'}
     const startPlay=()=>{
      stopPlay()
      const route=st.pts
      if((st.replayIdx??route.length-1)>=route.length-1)showAt(0)
      playBtn.textContent='Pause'
      const stepMs=Math.max(40,Math.round(400/st.replaySpeed))
      st.replay=setInterval(()=>{
       if(!st.on||st.pts!==route){stopPlay();return}
       const next=(st.replayIdx??0)+1
       if(next>=route.length){stopPlay();return}
       showAt(next)
      },stepMs)
     }
     playBtn.textContent=st.replay?'Pause':'Abspielen'
     playBtn.onclick=()=>st.replay?stopPlay():startPlay()
     speedBtn.onclick=()=>{
      st.replaySpeed=speeds[(speeds.indexOf(st.replaySpeed)+1)%speeds.length]
      speedBtn.textContent=st.replaySpeed+'×'
      if(st.replay)startPlay()
     }
     range.oninput=()=>{stopPlay();showAt(Number(range.value))}
     showAt(st.replayIdx??(st.pts.length-1))
     top.append(playBtn,speedBtn,stamp)
     bar.append(top,range)
     $('#liveBody').append(bar)
    }
   }
   if(st.devices?.length){
    const select=document.createElement('select')
    select.setAttribute('aria-label','Live-Gerät')
    select.add(new Option('Alle Geräte · letzte Position','0'))
    for(const d of st.devices)select.add(new Option(d[1]+' · '+num(d[3])+' Punkte',d[0]))
    select.value=String(st.slot||0)
    select.onchange=()=>{st.slot=Number(select.value);st.selectDevice(st.slot)}
    $('#liveBody').append(select)
   }
   const manage=document.createElement('button')
   manage.className='ui-btn ui-btn--secondary ui-btn--sm';manage.textContent='Geräte verwalten'
   manage.onclick=()=>{end(true);location.hash='mehr';MyData.tracker()}
   $('#liveBody').append(manage)
   if(p){
    const focus=document.createElement('button')
    focus.className='ui-btn ui-btn--secondary ui-btn--sm';focus.textContent='Zentrieren'
    focus.onclick=()=>map.easeTo({center:[p.lon,p.lat],zoom:Math.max(map.getZoom(),15)})
    $('#liveBody').append(focus)
   }
  }
 }
 async function start(id){
  end(true)
  const src=sources[id];if(!src)return
  st.on=true;st.flown=false;st.follow=true;st.id=id;st.pts=[];st.err='';st.status='';cfg.liveSource=id;save()
  btn.setAttribute('aria-pressed','true');document.documentElement.classList.add('is-live')
  stop()
  $('#player').hidden=true
  try{st.stop=src.start()}catch(e){st.err=e.message}
  st.tick=setInterval(()=>{const a=$('#liveAgo'),p=st.pts.at(-1);if(a&&p){a.textContent=(st.id==='tracker'&&Date.now()-p.time>120000?'Kein neuer Empfang · ':'')+ago(p.time);hud.querySelector('.live-badge').classList.toggle('on',Date.now()-p.time<120000)};if(p&&st.marker)st.marker.getElement().classList.toggle('stale',Date.now()-p.time>300000)},1000)
  render()
 }
 function end(quiet){
  if(!st.on)return
  try{st.stop?.()}catch{}
  clearInterval(st.replay);st.slot=0;st.devices=[];st.selectDevice=null
  st.stop=null;st.on=false;st.pts=[];hud.replaceChildren();clearInterval(st.tick);clearMap()
  btn.setAttribute('aria-pressed','false');document.documentElement.classList.remove('is-live');hud.hidden=true
  if(quiet!==true)drawMap(false)
 }
 function chooser(){
  const cur=cfg.liveSource==='feed'&&(!cfg.liveFeed||cfg.liveFeed==='live/latest.json')?'tracker':cfg.liveSource||'tracker'
  show('Live-Modus','<p>Welche Position möchtest du auf der Karte sehen?</p><div class="stack" role="radiogroup">'+Object.entries(sources).filter(([k])=>k!=='feed').map(([k,s])=>'<button class="source-card" role="radio" data-src="'+k+'" aria-checked="'+(k===cur)+'"><span class="src-ico">'+icon(k==='device'?'target':k==='feed'||k==='tracker'?'live':'spark')+'</span><span class="grow"><b>'+esc(s.name)+'</b><small>'+esc(s.note)+'</small></span></button>').join('')+'</div>'+
   '<details class="live-more"><summary>Feed-Adresse</summary><label>Pfad auf '+esc(location.host)+'<input id="liveFeed" value="'+esc(cfg.liveFeed==='live/latest.json'?'':cfg.liveFeed||'')+'" spellcheck="false"></label><small>Erwartet JSON mit <code>points</code> (lat, lon, time) oder GeoJSON. Nur gleiche Herkunft.</small><button class="ui-btn ui-btn--secondary" data-src="feed">Eigenen Feed öffnen</button></details>')
  for(const b of all('[data-src]'))b.onclick=async()=>{const f=$('#liveFeed')?.value.trim();if(f!=null)cfg.liveFeed=f;close();start(b.dataset.src)}
 }
new ResizeObserver(()=>$('#geo').style.setProperty('--live-h',hud.hidden?'0px':hud.offsetHeight+16+'px')).observe(hud)
 addEventListener('hashchange',()=>{if(st.on&&st.id==='tracker'&&location.hash!=='#karte')end(true)})
 addEventListener('pagehide',()=>{if(st.on&&st.id==='tracker')end(true)})
 // Wer die Karte selbst verschiebt, will sich umsehen: Folgen endet, „Folgen“ holt den Punkt zurück.
 map.on('dragstart',()=>{if(st.on&&st.follow&&st.pts.length){st.follow=false;$('#liveFollow')?.setAttribute('aria-pressed','false')}})
 btn.onclick=()=>st.on?end():chooser()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.on)render()})
 return {register,start,stop:end,parse,state:st,sources}
})()
