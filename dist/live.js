'use strict'
/* LH2GPX · Live-Modus: zeigt die neuesten Standort-Updates auf der Karte.
   Quellen sind austauschbar (Live.register). Eingebaut:
   - device: Standort dieses Geräts (Browser-Geolocation), nichts verlässt das Gerät
   - feed:   JSON vom eigenen Server (nur gleiche Herkunft), z. B. später GPS-Tracker-App oder Dawarich-Proxy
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
 register('device',{name:'Dieses Gerät',note:'Standort dieses Browsers. Bleibt auf dem Gerät.',start(){
  if(!navigator.geolocation)throw Error('Dieser Browser bietet keinen Standortzugriff.')
  const id=navigator.geolocation.watchPosition(pos=>push([{lat:pos.coords.latitude,lon:pos.coords.longitude,time:pos.timestamp||Date.now(),acc:pos.coords.accuracy,speed:pos.coords.speed,device:'Dieses Gerät'}]),e=>{st.err=e.code===1?'Standortzugriff verweigert.':'Kein Standortsignal.';render()},{enableHighAccuracy:true,maximumAge:3000,timeout:20000})
  return ()=>navigator.geolocation.clearWatch(id)}})
 register('feed',{name:'Server-Feed',note:'Neueste Updates vom eigenen Server (Tracker-App, Dawarich). Wird abgefragt alle 15 s.',start(){
  const url=new URL(cfg.liveFeed||'live/latest.json',location.href)
  if(url.origin!==location.origin)throw Error('Feed muss von '+location.host+' kommen.')
  let alive=true,timer=0
  const poll=async()=>{
   try{const r=await fetch(url,{cache:'no-store',credentials:'same-origin'})
    if(r.status===404)st.err='Noch kein Feed eingerichtet ('+url.pathname+').'
    else if(r.status===401||r.status===403)st.err='Feed erfordert Anmeldung.'
    else if(!r.ok)st.err='Feed antwortet mit '+r.status+'.'
    else{const list=parse(await r.json());if(list.length)push(list);else st.err='Feed enthält keine Positionen.'}
   }catch{st.err='Feed nicht erreichbar.'}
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
   ensureLayers()
   const coords=st.pts.map(p=>[p.lon,p.lat]),now=st.pts.at(-1)
   map.getSource('live-trail').setData({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:coords.length>1?coords:[]}})
   if(now){
    if(!st.marker){const el=document.createElement('div');el.className='live-dot';el.innerHTML='<i></i><i></i><b></b>';st.marker=new maplibregl.Marker({element:el}).setLngLat([now.lon,now.lat]).addTo(map)}
    else st.marker.setLngLat([now.lon,now.lat])
    st.marker.getElement().classList.toggle('stale',Date.now()-now.time>300000)
    if(st.follow){const anim=cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;map.easeTo({center:[now.lon,now.lat],zoom:Math.max(map.getZoom(),15),duration:anim?800:0})}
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
   hud.innerHTML='<div class="row spread"><span class="live-badge">LIVE</span><b class="grow"></b><button id="liveFollow" class="mini">'+icon('target')+'Folgen</button><button id="liveStop" class="mini" aria-label="Live beenden">'+icon('close')+'</button></div><div id="liveBody"></div>'
   $('#liveFollow').onclick=()=>{st.follow=!st.follow;paint()}
   $('#liveStop').onclick=end
  }
  hud.querySelector('.live-badge').classList.toggle('on',!!(p&&Date.now()-p.time<120000))
  hud.querySelector('b.grow').textContent=p?.device||src?.name||''
  $('#liveFollow').setAttribute('aria-pressed',String(st.follow))
  $('#liveBody').innerHTML=(p?'<div class="live-facts"><span><small>Stand</small><b id="liveAgo">'+ago(p.time)+'</b></span><span><small>Tempo</small><b>'+(p.speed!=null&&p.speed>=0?num(p.speed*3.6,1)+' km/h':'–')+'</b></span><span><small>Genauigkeit</small><b>'+(p.acc!=null?'± '+num(p.acc,0)+' m':'–')+'</b></span><span><small>Punkte</small><b>'+st.pts.length+'</b></span></div>':'<p class="live-wait">'+(st.err?esc(st.err):'Warte auf erste Position …')+'</p>')+
   (p&&st.err?'<small class="error">'+esc(st.err)+'</small>':'')
 }
 async function start(id){
  end(true)
  const src=sources[id];if(!src)return
  st.on=true;st.id=id;st.pts=[];st.err='';cfg.liveSource=id;save()
  btn.setAttribute('aria-pressed','true');document.documentElement.classList.add('is-live')
  stop()
  $('#player').hidden=true
  try{st.stop=src.start()}catch(e){st.err=e.message}
  st.tick=setInterval(()=>{const a=$('#liveAgo'),p=st.pts.at(-1);if(a&&p)a.textContent=ago(p.time);if(p&&st.marker)st.marker.getElement().classList.toggle('stale',Date.now()-p.time>300000)},1000)
  render()
 }
 function end(quiet){
  if(!st.on)return
  try{st.stop?.()}catch{}
  st.stop=null;st.on=false;clearInterval(st.tick);clearMap()
  btn.setAttribute('aria-pressed','false');document.documentElement.classList.remove('is-live');hud.hidden=true
  if(quiet!==true)drawMap(false)
 }
 function chooser(){
  const cur=cfg.liveSource||'device'
  show('Live-Modus','<p>Zeigt die neuesten Standort-Updates mit Spur der letzten Positionen. Wähle die Quelle:</p><div class="stack" role="radiogroup">'+Object.entries(sources).map(([k,s])=>'<button class="source-card" role="radio" data-src="'+k+'" aria-checked="'+(k===cur)+'"><span class="src-ico">'+icon(k==='device'?'target':k==='feed'?'live':'spark')+'</span><span class="grow"><b>'+esc(s.name)+'</b><small>'+esc(s.note)+'</small></span></button>').join('')+'</div>'+
   '<details class="live-more"><summary>Feed-Adresse</summary><label>Pfad auf '+esc(location.host)+'<input id="liveFeed" value="'+esc(cfg.liveFeed||'live/latest.json')+'" spellcheck="false"></label><small>Erwartet JSON mit <code>points</code> (lat, lon, time) oder GeoJSON. Nur gleiche Herkunft, damit keine Standortdaten an Dritte gehen.</small></details>')
  for(const b of all('[data-src]'))b.onclick=async()=>{const f=$('#liveFeed')?.value.trim();if(f!=null)cfg.liveFeed=f||'live/latest.json';close();start(b.dataset.src)}
 }
new ResizeObserver(()=>$('#geo').style.setProperty('--live-h',hud.hidden?'0px':hud.offsetHeight+16+'px')).observe(hud)
 btn.onclick=()=>st.on?end():chooser()
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&st.on)render()})
 return {register,start,stop:end,parse,state:st,sources}
})()
