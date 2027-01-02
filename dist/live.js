'use strict'
/* LH2GPX · Live-Modus: zeigt die neuesten Standort-Updates auf der Karte.
   Die Anzeige hat drei Größen (mini, card, full), auf dem Handy beginnt sie als schmale Zeile: Die Karte ist die Hauptsache.
   „Nur Karte“ blendet alles andere aus. Der Punkt gleitet zwischen zwei Messungen, gezeichnet werden nur echte Punkte.
   Quellen sind austauschbar (Live.register). Eingebaut:
   - tracker: eigene Geräte über das Webkonto (Server-Sent Events), dazu der bisherige Weg der laufenden Aufnahme
   - device: Standort dieses Geräts (Browser-Geolocation), nichts verlässt das Gerät
   - feed:   JSON vom eigenen Server (nur gleiche Herkunft), explizit konfiguriert
   - demo:   Simulation entlang der Beispielroute
   Feed-Format: {"points":[{"lat":53.1,"lon":8.2,"time":"2026-12-17T08:00:00Z","acc":12,"speed":1.4,"device":"iPhone"}]}
   oder GeoJSON-FeatureCollection mit Point-Features (properties.time/acc/speed/device). */
const Live=(()=>{
 const sources={},MOST=20000,SIZES=['mini','card','full'],SESSION='lh2gpx-live'
 // legs: gezeigter Weg, now: letzte Meldung, at: Zeit im Verlauf oder null für „jetzt“
 const st={on:false,id:null,legs:[],now:null,s:null,stop:null,follow:true,turn:false,at:null,status:'',err:'',tick:0,marker:null,devices:[],others:[],slot:0}
 const hud=$('#liveHud'),btn=$('#live'),geo=$('#geo')
 const phone=()=>matchMedia('(max-width:840px),(max-width:1000px) and (max-height:500px)').matches
 const calm=()=>!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches
 const onMap=()=>!document.hidden&&!$('#karte').hidden
 function register(id,def){sources[id]=def}

 /* ---------- Normalisierung ---------- */
 function norm(p){
  const lat=+(p.lat??p.latitude),lon=+(p.lon??p.lng??p.longitude),t=p.time??p.timestamp??p.tst
  if(!isFinite(lat)||!isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)return null
  const time=typeof t==='number'?(t<1e12?t*1000:t):Date.parse(t)
  return {lat,lon,time:isFinite(time)?time:Date.now(),acc:(p.acc??p.accuracy)!=null&&isFinite(+(p.acc??p.accuracy))?+(p.acc??p.accuracy):null,speed:p.speed!=null&&isFinite(+p.speed)?+p.speed:null,height:(p.alt??p.altitude)!=null&&isFinite(+(p.alt??p.altitude))?+(p.alt??p.altitude):null,device:p.device?String(p.device).slice(0,60):''}
 }
 function parse(json){
  const raw=Array.isArray(json)?json:Array.isArray(json?.points)?json.points:json?.type==='FeatureCollection'?json.features.filter(f=>f?.geometry?.type==='Point').map(f=>({...f.properties,lon:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]})):json&&(json.lat!=null||json.latitude!=null)?[json]:[]
  return raw.map(norm).filter(Boolean).sort((a,b)=>a.time-b.time)
 }
 const raw=p=>[p.lat,p.lon,p.time,p.height??null]
 function push(list){
  const fresh=list.filter(p=>!st.now||p.time>st.now.time);if(!fresh.length)return
  st.now=fresh.at(-1);LiveTrack.add(st.legs,fresh.map(raw));trim();st.err='';update()
 }
 // Sehr lange Aufnahmen: Der Anfang fällt weg, statt dass die Karte stockt.
 function trim(){let n=st.legs.reduce((a,l)=>a+l.length,0);while(n>MOST){const l=st.legs[0],k=Math.min(l.length,n-MOST);l.splice(0,k);n-=k;if(!l.length)st.legs.shift()}}

 /* ---------- Quellen ---------- */
 register('tracker',{name:'LH2GPX Tracker',note:'Zeigt den letzten Standort, den eines deiner Geräte gesendet hat.',start(){
  let active=true,stream=null,timer=0,watchdog=0,attempt=0,request=null,terminal=false,track=null,seen=false
  // Das letzte Bild bleibt stehen, wenn die Verbindung kurz weg ist. Gelöscht wird nur, was nicht mehr gezeigt werden darf.
  function message(text,wipe){if(!active)return;if(wipe){st.legs=[];st.now=null;st.others=[];track=null;clearMap()}if(st.now){st.status=text;st.err=''}else st.err=text;render()}
  function stopConnection(){clearTimeout(timer);clearTimeout(watchdog);request?.abort();request=null;stream?.close();stream=null}
  function schedule(){
   if(!active||terminal)return
   stopConnection();if(!onMap())return
   const delay=attempt?Math.min(30000,1000*2**Math.min(attempt-1,5)):0;attempt++
   // Der Server beendet jede Verbindung nach fünf Minuten: Der erste neue Versuch läuft still.
   if(delay)message('Verbindung unterbrochen. Neuer Versuch in '+Math.ceil(delay/1000)+' s …')
   timer=setTimeout(connect,delay+Math.random()*250)
  }
  const touch=()=>{clearTimeout(watchdog);attempt=0;watchdog=setTimeout(schedule,32000)}
  /* Der bisherige Weg der laufenden Aufnahme. Der Strom selbst schickt nur die letzten 256 Punkte. */
  async function history(id){
   try{
    const r=await fetch('/api/v1/tracks/'+id,{headers:{'X-Web1':'1'},cache:'no-store'});if(!r.ok)return
    const legs=(await r.json()).filter(l=>l.length).map(l=>l.map(p=>[p[0],p[1],p[2],p[3]??null]));if(!active||track!==id||!legs.length)return
    LiveTrack.add(legs,st.legs.flat());st.legs=legs;trim();update(true)
   }catch{}
  }
  async function connect(){
   if(!active||terminal||!onMap())return
   stopConnection();const controller=new AbortController();request=controller
   try{
    const response=await fetch('/api/v1/devices',{headers:{'X-Web1':'1'},cache:'no-store',redirect:'error',signal:controller.signal})
    if(!active||request!==controller)return
    if(response.status===401||response.status===403){terminal=true;return message('Erneut anmelden und Webkonto verknüpfen.',true)}
    if(!response.ok)throw Error()
    const {devices}=await response.json();if(!active||request!==controller)return
    request=null;st.devices=devices.filter(d=>d[2])
    if(!st.now)message(!devices.length?'Noch kein Gerät gekoppelt.':!st.devices.length?'Empfang aus. Öffne „Geräte verwalten“ und erlaube den Empfang.':'Warte auf einen Standort vom Tracker …')
    const source=stream=new EventSource('/api/v1/live/stream?details=true'+(st.slot?'&slot='+st.slot:'')),valid=()=>active&&source===stream
    source.onopen=()=>{if(valid()){clearTimeout(watchdog);watchdog=setTimeout(schedule,32000)}}
    source.onmessage=event=>{
     if(!valid())return
     touch();st.status=''
     try{
      const data=JSON.parse(event.data)
      if(data===null)return message(!st.devices.length?'Empfang aus. Öffne „Geräte verwalten“ und erlaube den Empfang.':seen?'Warte auf einen sichtbaren Standort vom Tracker …':'Warte auf einen Standort vom Tracker …',true)
      if(!Array.isArray(data)||!Number.isFinite(data[1])||!Number.isFinite(data[2])||!Number.isFinite(Date.parse(data[0])))throw Error()
      const d=data[5],point=norm({time:data[0],lat:data[1],lon:data[2],acc:d?.accuracy,device:d?.label});if(!point)throw Error()
      point.height=Number.isFinite(data[3])?data[3]:null;point.estimated=!!data[4];point.details=d;seen=true
      const id=d?.track||null,tail=(d?.trail||[]).slice(0,-1).map(([lat,lon,time])=>[lat,lon,Date.parse(time),null])
      // Andere Aufnahme, anderes Gerät oder ein nachgereichter älterer Punkt: neu beginnen.
      const other=id!==track||st.now&&point.time<st.now.time
      if(other){st.legs=[];st.at=null;track=id;st.flown=false}
      st.others=(d?.others||[]).filter(o=>Number.isFinite(o.lat)&&Number.isFinite(o.lon));st.now=point;st.err=''
      LiveTrack.add(st.legs,[...tail,raw(point)]);trim();update(other)
      if(other&&id)history(id)
     }catch{message('Ungültiges Standortformat.')}
    }
    source.addEventListener('privacy',event=>{
     if(!valid())return
     touch();let ts='';try{const last=Date.parse(JSON.parse(event.data)?.last);if(Number.isFinite(last))ts=' ('+new Date(last).toLocaleTimeString('de-DE')+')'}catch{}
     message('Standort empfangen'+ts+' – liegt in deiner Privatzone und wird verborgen.')
    })
    source.addEventListener('heartbeat',event=>{
     if(!valid())return
     touch();let next='';try{next=JSON.parse(event.data).mode==='fallback'?'Ersatzabgleich aktiv':''}catch{}
     if(next!==st.status&&(next||!/Privatzone/.test(st.status))){st.status=next;render()}
    })
    source.addEventListener('auth',()=>{if(!valid())return;terminal=true;stopConnection();message('Sitzung abgelaufen. Bitte erneut anmelden.',true)})
    source.addEventListener('unavailable',()=>{if(valid())schedule()})
    source.onerror=()=>{if(valid())schedule()}
   }catch{if(active&&request===controller){attempt=Math.max(1,attempt);schedule()}}
  }
  // Im Hintergrund und auf anderen Seiten ruht die Verbindung, danach geht es von selbst weiter.
  function visibility(){if(!onMap()){if(stream||request||timer)stopConnection();timer=0}else if(!terminal&&!stream&&!request){attempt=0;st.flown=false;connect()}}
  // Der Seitenwechsel blendet weich über, #karte erscheint erst danach. Deshalb zählt die Karte selbst, nicht die Adresse.
  const later=()=>setTimeout(visibility),shownAgain=new MutationObserver(visibility)
  st.selectDevice=slot=>{st.slot=slot;st.now=null;stopConnection();message('Gerät wird verbunden …',true);terminal=false;attempt=0;connect()}
  document.addEventListener('visibilitychange',visibility);shownAgain.observe($('#karte'),{attributes:true,attributeFilter:['hidden']});addEventListener('pagehide',stopConnection);addEventListener('pageshow',later)
  connect()
  return ()=>{active=false;document.removeEventListener('visibilitychange',visibility);shownAgain.disconnect();removeEventListener('pagehide',stopConnection);removeEventListener('pageshow',later);stopConnection()}
 }})
 register('device',{name:'Dieses Gerät',note:'Standort dieses Browsers. Bleibt auf dem Gerät.',start(){
  if(!navigator.geolocation)throw Error('Dieser Browser bietet keinen Standortzugriff.')
  const id=navigator.geolocation.watchPosition(pos=>push([{lat:pos.coords.latitude,lon:pos.coords.longitude,time:pos.timestamp||Date.now(),acc:pos.coords.accuracy,speed:pos.coords.speed,height:pos.coords.altitude,device:'Dieses Gerät'}]),e=>{st.err=e.code===1?'Standortzugriff verweigert.':'Kein Standortsignal.';render()},{enableHighAccuracy:true,maximumAge:3000,timeout:20000})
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
  // Mit 5 m/s über die Route, hin und zurück. Die letzten zehn Minuten sind schon gefahren.
  const d=[0];for(let i=1;i<route.length;i++)d.push(d[i-1]+C.meters(route[i-1],route[i]))
  const all=d.at(-1),begin=Date.now()-600000
  const at=t=>{let x=(t-begin)/200%(all*2);if(x>all)x=2*all-x;let i=1;while(i<d.length-1&&d[i]<x)i++;const a=route[i-1],b=route[i],q=(x-d[i-1])/(d[i]-d[i-1]||1);return {lat:a[0]+(b[0]-a[0])*q,lon:a[1]+(b[1]-a[1])*q,time:t,acc:6,speed:5,height:a[3]==null||b[3]==null?null:a[3]+(b[3]-a[3])*q,device:'Simulation'}}
  push(Array.from({length:200},(_,i)=>at(begin+i*3000)));push([at(Date.now())]);const id=setInterval(()=>push([at(Date.now())]),3000);return ()=>clearInterval(id)}})

 /* ---------- Karte ---------- */
 const COLOR='#ff5a36',line=(coordinates,properties={})=>({type:'Feature',properties,geometry:{type:'LineString',coordinates}}),none={type:'FeatureCollection',features:[]}
 function ensureLayers(){
  if(map.getSource('live-trail'))return
  for(const id of ['live-acc','live-trail','live-tip'])map.addSource(id,{type:'geojson',data:none,...(id==='live-trail'?{lineMetrics:true}:{})})
  const round={'line-cap':'round','line-join':'round'}
  map.addLayer({id:'live-acc',type:'fill',source:'live-acc',paint:{'fill-color':COLOR,'fill-opacity':.12,'fill-outline-color':COLOR}})
  map.addLayer({id:'live-trail-glow',type:'line',source:'live-trail',layout:round,paint:{'line-color':'#fff','line-width':8,'line-opacity':.75}})
  map.addLayer({id:'live-tip-glow',type:'line',source:'live-tip',layout:round,paint:{'line-color':'#fff','line-width':8,'line-opacity':.75}})
  map.addLayer({id:'live-trail',type:'line',source:'live-trail',layout:round,paint:{'line-width':4.5,'line-gradient':['interpolate',['linear'],['line-progress'],0,'#c63f8f',.5,'#ea4b4b',1,COLOR]}})
  map.addLayer({id:'live-tip',type:'line',source:'live-tip',layout:round,paint:{'line-width':4.5,'line-color':COLOR}})
 }
 const data=(id,d)=>map.getSource(id)?.setData(d)
 // Der Weg über den 180. Längengrad bleibt eine Linie.
 function flat(pts){let x=pts[0]?.[1];return pts.map(p=>{x+=Engine.wrap(p[1]-x);return [x,p[0]]})}
 function drawTrail(until=Infinity){
  ensureLayers()
  const parts=st.legs.map(l=>flat(l.filter(p=>p[2]<=until))).filter(l=>l.length>1);data('live-trail',{type:'FeatureCollection',features:parts.map(l=>line(l))});data('live-tip',none)
 }
 let glide=0,shown=null,last=0
 function pin(p,dir,acc){
  shown=p
  if(!st.marker){
   const el=document.createElement('div');el.className='live-dot';el.innerHTML='<i></i><i></i><svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 1 28 14H12Z"/></svg><b></b>'
   st.marker=new maplibregl.Marker({element:el,rotationAlignment:'map',pitchAlignment:'viewport'}).setLngLat([p[1],p[0]]).addTo(map)
  }else st.marker.setLngLat([p[1],p[0]])
  const el=st.marker.getElement();el.classList.toggle('has-dir',dir!=null);if(dir!=null)st.marker.setRotation(dir)
  el.classList.toggle('stale',st.at==null&&!!st.now&&Date.now()-st.now.time>300000);el.classList.toggle('past',st.at!=null)
  data('live-acc',acc>0&&acc<5000?{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[LiveTrack.circle(p[0],p[1],acc)]}}:none)
 }
 /* Freie Kartenfläche: unter der Werkzeugleiste, über der Anzeige. Dort steht der Punkt, beim Mitdrehen etwas tiefer. */
 function offset(){
  const H=geo.clientHeight,bar=geo.querySelector('.mapbar'),top=bar?.offsetHeight&&bar.offsetWidth>120?bar.offsetTop+bar.offsetHeight:0,wide=hud.offsetWidth>geo.clientWidth*.6
  const bottom=wide&&hud.offsetHeight?hud.offsetTop:H,side=!wide&&hud.offsetHeight>H*.4?Math.round((hud.offsetLeft+hud.offsetWidth)/2):0;return [side,Math.round(top+(bottom-top)*(st.turn?.68:.5)-H/2)]
 }
 // Zielzoom: Neue Meldungen unterbrechen Flüge, deshalb gilt er, bis er erreicht ist oder jemand selbst zoomt.
 let goal=null
 function aim(p,ms,dir){
  const o={center:[p[1],p[0]],offset:offset(),duration:calm()?0:ms,...(ms>1000&&st.flown?{easing:t=>t}:{})}
  if(st.turn&&dir!=null)o.bearing=dir
  if(!st.flown){st.flown=true;goal=Math.max(map.getZoom(),15.5);return map.flyTo({...o,zoom:goal,duration:calm()?0:2200,essential:true})}
  if(goal!=null){if(Math.abs(map.getZoom()-goal)<.05&&(!st.turn||map.getPitch()>57))goal=null;else{o.zoom=goal;if(st.turn)o.pitch=Math.max(map.getPitch(),58);if(!calm())o.duration=Math.min(ms,1500)}}
  map.easeTo({...o,essential:true})
 }
 const dirNow=()=>st.s?LiveTrack.heading(st.s,st.s.t.length-1):null
 /* Neue Daten. fresh = anderer Weg, dann ohne Gleiten. */
 function update(fresh){
  if(!st.on||!st.now)return
  st.s=LiveTrack.series(st.legs);render()
  ready.then(()=>{
   if(!st.on||!st.now)return
   ensureLayers();drawOthers()
   if(st.at!=null)return drawTrail() // im Verlauf bleibt die Ansicht, wo sie ist
   cancelAnimationFrame(glide);glide=0
   const to=raw(st.now),dir=dirNow(),acc=st.now.acc,gone=performance.now()-last;last=performance.now()
   const leg=st.legs.at(-1)||[],from=shown,k=from?leg.findIndex(p=>p[2]>from[2]):-1,way=k>0?[from,...leg.slice(k)]:[]
   const len=way.reduce((a,p,i)=>i?a+C.meters(way[i-1],p):0,0)
   if(fresh||calm()||document.hidden||len<1||len>3000){drawTrail();pin(to,dir,acc);if(st.follow)aim(to,800,dir);return}
   // Gleiten: so lange, wie zwischen zwei Meldungen etwa vergeht, damit die Bewegung nicht stockt.
   const ms=Math.max(800,Math.min(8000,gone*.85)),t0=performance.now(),d=[0];for(let i=1;i<way.length;i++)d.push(d[i-1]+C.meters(way[i-1],way[i]))
   drawTrail(from[2]);if(st.follow)aim(to,ms,dir)
   const base=leg.filter(p=>p[2]<=from[2]).at(-1),step=now=>{
    const f=Math.min(1,(now-t0)/ms),x=f*len;let i=1;while(i<d.length-1&&d[i]<x)i++
    const a=way[i-1],b=way[i],q=(x-d[i-1])/(d[i]-d[i-1]||1),p=f===1?to:[a[0]+(b[0]-a[0])*q,a[1]+Engine.wrap(b[1]-a[1])*q,a[2]+(b[2]-a[2])*q,a[3]]
    if(f===1){glide=0;drawTrail();return pin(to,dir,acc)}
    pin(p,dir,acc);data('live-tip',line(flat([...(base?[base]:[]),...way.slice(0,i),p])));glide=requestAnimationFrame(step)}
   glide=requestAnimationFrame(step)
  })
 }
 const marks=new Map()
 function drawOthers(){
  const keep=new Set()
  for(const o of st.others){
   keep.add(o.slot);let m=marks.get(o.slot)
   if(!m){const el=document.createElement('button');el.type='button';el.className='live-other';el.innerHTML='<i></i><span translate="no"></span>';el.onclick=e=>{e.stopPropagation();pick(o.slot)};m=new maplibregl.Marker({element:el,anchor:'left',offset:[-8,0]}).setLngLat([o.lon,o.lat]).addTo(map);marks.set(o.slot,m)}
   m.setLngLat([o.lon,o.lat]);const el=m.getElement();el.querySelector('span').textContent=o.label;el.title=el.ariaLabel=o.label+' · '+ago(Date.parse(o.time))
  }
  for(const [k,m] of marks)if(!keep.has(k)){m.remove();marks.delete(k)}
 }
 function clearMap(){cancelAnimationFrame(glide);glide=0;shown=null;st.s=null;st.at=null;st.marker?.remove();st.marker=null;for(const m of marks.values())m.remove();marks.clear();for(const id of ['live-acc','live-trail','live-tip'])data(id,none)}

 /* ---------- Folgen: aus, Norden oben, mitdrehen ---------- */
 function follow(on,turn=false){
  const was=st.turn;st.follow=on;st.turn=on&&turn
  if(on&&shown){const dir=dirNow();if(was&&!st.turn)map.easeTo({center:[shown[1],shown[0]],offset:offset(),bearing:0,pitch:$('#tilt').getAttribute('aria-pressed')==='true'?map.getPitch():0,duration:calm()?0:700})
   else if(st.turn){goal=Math.max(map.getZoom(),16);aim(shown,1000,dir??map.getBearing())}
   else aim(shown,700,dir)}
  render()
 }

 /* ---------- Verlauf: zurückspulen, während weiter empfangen wird ---------- */
 const RATES=[10,30,60];let rate=30,play=0
 function seek(t){
  const s=st.s;if(!s)return
  const end=s.t.at(-1);cancelAnimationFrame(glide);glide=0
  if(t==null||t>=end&&!play){st.at=null;halt();drawTrail();pin(raw(st.now),dirNow(),st.now.acc);if(st.follow)aim(raw(st.now),500,dirNow());return render()}
  st.at=Math.max(s.t[0],Math.min(end,t));const g=LiveTrack.place(s,st.at),dir=LiveTrack.heading(s,g.i);pin(g.p,dir,null)
  if(st.follow)aim(g.p,play?260:200,dir);render()
 }
 const halt=()=>{cancelAnimationFrame(play);play=0}
 function toggle(){
  if(play){halt();return render()}
  const s=st.s;if(!s||s.t.length<2)return
  let t=st.at==null||st.at>=s.t.at(-1)-1000?s.t[0]:st.at,was=performance.now(),paint=0
  const step=now=>{
   if(!st.on||!st.s)return halt()
   const S=st.s,i=LiveTrack.index(S,t);t+=Math.min(200,now-was)*rate;was=now;if(S.cut.has(i+1)&&t>S.t[i])t=Math.max(t,S.t[i+1]) // Pausen überspringen
   if(t>=S.t.at(-1)){halt();return seek(null)}
   if(now-paint>240){paint=now;seek(t)}else{st.at=t;const g=LiveTrack.place(S,t);st.marker?.setLngLat([g.p[1],g.p[0]])}
   play=requestAnimationFrame(step)}
  play=requestAnimationFrame(step);render()
 }

 /* ---------- Anzeige ---------- */
 let pref={};try{pref=JSON.parse(localStorage.getItem('lh2gpx-live-ui'))||{}}catch{}
 const keep=(k,v)=>{pref[k]=v;try{localStorage.setItem('lh2gpx-live-ui',JSON.stringify(pref))}catch{}}
 const sizeNow=()=>SIZES.includes(pref.size)?pref.size:phone()?'mini':'card'
 const miles=()=>cfg.unit==='mi',kmh=v=>num(v*(miles()?2.2369363:3.6),v<2.8?1:0)+(miles()?' mph':' km/h')
 const ago=t=>{const s=Math.max(0,Math.round((Date.now()-t)/1000));return s<5?'jetzt':s<60?'vor '+s+' s':s<3600?'vor '+Math.floor(s/60)+' min':s<172800?'vor '+Math.floor(s/3600)+' h':'vor '+Math.floor(s/86400)+' Tagen'}
 const span=s=>{const m=Math.round(s/60);return m<60?m+' min':Math.floor(m/60)+' h '+String(m%60).padStart(2,'0')}
 const SVG=d=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
 const I={up:SVG('M5 15l7-7 7 7'),down:SVG('M5 9l7 7 7-7'),off:SVG('M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v4m0 14v4M1 12h4m14 0h4'),north:SVG('M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v4m0 14v4M1 12h4m14 0h4M14.500 12a2.500 2.500 0 1 1-5 0 2.500 2.500 0 1 1 5 0Z'),turn:SVG('M12 3 19 20l-7-4-7 4Z'),free:SVG('M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6'),busy:SVG('M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6')}
 function build(){
  const b=(id,cls='')=>'<button type="button" id="'+id+'" class="ui-btn ui-btn--sm lv-btn'+cls+'"></button>'
  hud.innerHTML='<div class="lv-grip" id="liveGrip" aria-hidden="true"><i></i></div><div class="lv-bar"><button type="button" class="lv-sum" id="liveSum"><span class="live-badge"></span><span class="lv-now"><b id="liveSpeed" translate="no"></b><small id="liveAgo"></small></span></button>'+b('liveFollow')+b('liveFree')+b('liveMore')+b('liveLess')+'</div>'+
   '<div id="liveBody"><p class="live-wait" hidden></p><div class="live-facts" translate="yes"></div><div class="lv-full"><p class="lv-info"></p>'+
   '<div class="lv-past"><div class="row spread"><div class="lv-tabs" role="group" aria-label="Verlauf zeigt"><button type="button" data-plot="ele">Höhe</button><button type="button" data-plot="v">Tempo</button></div><small id="liveStamp"></small></div><div class="lv-plot"><canvas aria-hidden="true"></canvas><input type="range" id="liveSeek" min="0" max="1000" value="1000" aria-label="Live-Verlauf Zeitposition"></div><div class="row"><button type="button" class="ui-btn ui-btn--sm" id="livePlay"></button><button type="button" class="ui-btn ui-btn--sm" id="liveRate" title="Abspieltempo" aria-label="Abspieltempo"></button><button type="button" class="ui-btn ui-btn--sm" id="liveWhole">Ganzer Weg</button></div></div>'+
   '<div class="lv-devices" role="group" aria-label="Live-Gerät"></div><div class="lv-opts"><label><input type="checkbox" role="switch" id="liveAwake"><i aria-hidden="true"></i><span>Bildschirm bleibt an</span></label><button type="button" class="ui-btn ui-btn--sm" id="liveManage">Geräte verwalten</button></div></div>'+
   '<div class="lv-foot"><small id="liveStatus" role="status"></small><button type="button" class="ui-btn ui-btn--sm" id="liveNow">Zurück zu jetzt</button><button type="button" class="ui-btn ui-btn--sm" id="liveStop">Live beenden</button></div></div>'
  const on=(id,f)=>{$('#'+id).onclick=f}
  on('liveGrip',()=>moved||size(sizeNow()==='full'?'mini':bigger()));on('liveSum',()=>moved||(st.at!=null&&sizeNow()==='mini'?seek(null):size(sizeNow()==='mini'?'card':'mini')))
  on('liveMore',()=>size(bigger()));on('liveLess',()=>size('mini'));on('liveFree',()=>free(!root.classList.contains('live-free')));on('liveStop',()=>end());on('liveNow',()=>{halt();seek(null)})
  on('liveFollow',()=>!st.follow?follow(true):st.turn?follow(true,false):follow(true,true))
  on('livePlay',toggle);on('liveRate',()=>{rate=RATES[(RATES.indexOf(rate)+1)%RATES.length];render()});on('liveManage',()=>{end(true);location.hash='mehr';MyData.tracker()})
  on('liveWhole',()=>{const pts=st.legs.flatMap(flat);if(pts.length<2)return;follow(false);const b=pts.reduce((b,p)=>b.extend(p),new maplibregl.LngLatBounds(pts[0],pts[0]));if(phone())size('mini');map.fitBounds(b,{padding:{top:90,left:50,right:60,bottom:geo.clientHeight-hud.offsetTop+30},maxZoom:16,duration:calm()?0:900})})
  for(const t of hud.querySelectorAll('[data-plot]'))t.onclick=()=>{keep('plot',t.dataset.plot);render()}
  $('#liveSeek').oninput=e=>{halt();const s=st.s;if(s)seek(+e.target.value>=1000?null:s.t[0]+(s.t.at(-1)-s.t[0])*e.target.value/1000)}
  $('#liveAwake').onchange=e=>{keep('awake',e.target.checked);awake()}
  // Wischen am oberen Rand: hoch = größer, runter = kleiner
  let y0=null;const head=[$('#liveGrip'),hud.querySelector('.lv-bar')]
  for(const h of head){h.onpointerdown=e=>{y0=e.clientY;moved=false};h.onpointerup=h.onpointercancel=e=>{if(y0!=null&&Math.abs(e.clientY-y0)>24&&e.type==='pointerup'){moved=true;setTimeout(()=>{moved=false},80);size(e.clientY<y0?bigger(true):smaller())}y0=null}}
 }
 let moved=false
 const root=document.documentElement,bigger=stay=>SIZES[Math.min(2,SIZES.indexOf(sizeNow())+1)]===sizeNow()&&!stay?'card':SIZES[Math.min(2,SIZES.indexOf(sizeNow())+1)],smaller=()=>SIZES[Math.max(0,SIZES.indexOf(sizeNow())-1)]
 function size(s){keep('size',s);render();if(st.follow&&shown&&!glide)aim(shown,300,dirNow())}
 /* Nur Karte: Kopfzeile, Werkzeuge und Seitenleiste weg. Escape oder derselbe Knopf holt sie zurück. */
 function free(on){if(root.classList.contains('live-free')===on)return;root.classList.toggle('live-free',on);if(on&&sizeNow()==='full')keep('size','mini');map.resize();render();if(st.follow&&shown)aim(shown,300,dirNow())}
 const put=(el,t)=>{if(el&&el.textContent!==t)el.textContent=t},name=(el,t)=>{if(el.title!==t){el.title=t;el.setAttribute('aria-label',t)}}
 function facts(){
  const s=st.s,p=st.now,past=st.at!=null;if(!p||!s||!hud.childElementCount)return
  const i=past?LiveTrack.index(s,st.at):s.t.length-1,rest=past?null:LiveTrack.standing(s),old=!past&&Date.now()-p.time>180000
  const v=past||p.speed==null||p.speed<0?s.v[i]:p.speed,ele=past?s.ele[i]:p.height
  put($('#liveSpeed'),old||v==null?'–':kmh(v));put($('#liveAgo'),past?new Date(st.at).toLocaleTimeString('de-DE'):ago(p.time))
  const wait=rest!=null&&!old&&p.time-rest>=300000,box=hud.querySelector('.live-facts'),cells=[['Strecke',dist(past?s.m[i]:s.metres)],[wait?'Steht seit':'Dauer',wait?span((Date.now()-rest)/1000):span(past?(s.t[i]-s.t[0])/1000:s.secs)],[p.estimated&&!past?'Gelände':'Höhe',ele==null?'–':num(ele,0)+' m'],['Aufstieg',num(s.up,0)+' m']]
  if(box.childElementCount!==4)box.innerHTML='<span><small></small><b></b></span>'.repeat(4)
  cells.forEach(([k,t],n)=>{put(box.children[n].firstChild,k);put(box.children[n].lastChild,t)})
  if(sizeNow()==='full'){const seekbar=$('#liveSeek'),a=s.t[0],len=s.t.at(-1)-a;if(document.activeElement!==seekbar||play||!past)seekbar.value=past&&len?String(Math.round((st.at-a)/len*1000)):'1000';seekbar.setAttribute('aria-valuetext',new Date(past?st.at:s.t.at(-1)).toLocaleTimeString('de-DE'));put($('#liveStamp'),new Date(a).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+' – '+new Date(past?st.at:s.t.at(-1)).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}));plot()}
 }
 function plot(){
  const cv=hud.querySelector('.lv-plot canvas'),s=st.s,w=cv.clientWidth,h=cv.clientHeight;if(!w||!s)return
  const r=Math.min(2,devicePixelRatio||1);if(cv.width!==Math.round(w*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}
  const g=cv.getContext('2d'),vals=pref.plot==='v'?s.v:s.ele,a=s.t[0],len=s.t.at(-1)-a||1,real=vals.filter(v=>v!=null);g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);if(real.length<2)return
  let lo=pref.plot==='v'?0:Math.min(...real.slice(-5000)),hi=Math.max(...real.slice(-5000));const least=pref.plot==='v'?2:12;if(hi-lo<least){const m=(hi+lo)/2;lo=pref.plot==='v'?0:m-least/2;hi=lo+least}
  const ink=getComputedStyle(cv).color,x=t=>(t-a)/len*w,y=v=>h-5-(v-lo)/(hi-lo)*(h-22),every=Math.max(1,Math.floor(vals.length/(w*2)))
  const cut=st.at==null?w:x(st.at)
  for(const [alpha,clip] of [[.35,[cut,w]],[1,[0,cut]]]){
   g.save();g.beginPath();g.rect(clip[0],0,clip[1]-clip[0],h);g.clip();g.globalAlpha=alpha;g.strokeStyle=g.fillStyle=ink;g.lineWidth=2;g.lineJoin='round'
   let run=[];const done=()=>{if(run.length>1){g.beginPath();run.forEach((p,i)=>g[i?'lineTo':'moveTo'](...p));g.stroke();g.lineTo(run.at(-1)[0],h);g.lineTo(run[0][0],h);g.globalAlpha=alpha*.18;g.fill();g.globalAlpha=alpha}run=[]}
   vals.forEach((v,i)=>{if(s.cut.has(i))done();if(v==null)return;if(i%every&&i!==vals.length-1)return;run.push([x(s.t[i]),y(v)])});done();g.restore()}
  g.globalAlpha=.85;g.fillStyle=ink;g.font='600 11px "DM Sans",sans-serif';g.textBaseline='top';g.fillText(pref.plot==='v'?kmh(hi):num(hi,0)+' m',2,1);g.globalAlpha=1
 }
 function render(){
  if(!st.on){hud.hidden=true;return}
  const p=st.now,src=sources[st.id],s=sizeNow(),past=st.at!=null,fullOn=s==='full',isFree=root.classList.contains('live-free')
  hud.hidden=false;if(!hud.childElementCount)build()
  hud.dataset.size=s;hud.classList.toggle('has-pos',!!p)
  const badge=hud.querySelector('.live-badge');badge.classList.toggle('on',!past&&!!p&&Date.now()-p.time<120000);badge.classList.toggle('past',past);put(badge,past?'VERLAUF':'LIVE')
  if(!p){put($('#liveSpeed'),'');put($('#liveAgo'),st.err||'Warte auf erste Position …')}
  name($('#liveSum'),s==='mini'?'Live-Anzeige ausklappen':'Live-Anzeige einklappen');$('#liveSum').setAttribute('aria-expanded',String(s!=='mini'))
  const f=$('#liveFollow'),mode=!st.follow?'off':st.turn?'turn':'north';f.hidden=!p;f.setAttribute('aria-pressed',String(st.follow));if(f.dataset.mode!==mode){f.dataset.mode=mode;f.innerHTML=I[mode]}name(f,{off:'Karte folgt nicht. Folgen',north:'Karte folgt, Norden oben. Mitdrehen',turn:'Karte folgt und dreht mit. Norden oben'}[mode])
  const b=$('#liveFree');if(b.dataset.on!==String(isFree)){b.dataset.on=String(isFree);b.innerHTML=isFree?I.busy:I.free}b.setAttribute('aria-pressed',String(isFree));name(b,isFree?'Alles wieder einblenden':'Nur Karte zeigen')
  const more=$('#liveMore'),less=$('#liveLess');more.innerHTML=fullOn?I.down:I.up;name(more,fullOn?'Weniger Einzelheiten':'Mehr Einzelheiten');less.innerHTML=icon('minus');less.hidden=s==='mini';name(less,'Live-Anzeige ganz klein')
  const wait=hud.querySelector('.live-wait');wait.hidden=!!p;put(wait,st.err||'Warte auf erste Position …');hud.querySelector('.live-facts').hidden=!p
  const quiet=p&&!past&&Date.now()-p.time>180000?'Kein Empfang seit '+new Date(p.time).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+(Date.now()-p.time>86400000?', '+new Date(p.time).toLocaleDateString('de-DE',{day:'numeric',month:'short'}):''):''
  put($('#liveStatus'),p?(st.err||st.status||quiet):'');$('#liveNow').hidden=!past
  if(fullOn){
   const d=p?.details,info=[p?.device||src?.name||''];if(p?.acc!=null)info.push('± '+num(p.acc,0)+' m');if(d?.battery!=null)info.push('Akku '+d.battery+' %')
   const delay=d?Date.parse(d.received)-p.time:NaN;if(Number.isFinite(delay)&&delay>=0&&delay<864e5)info.push('Übertragung '+(delay<120000?Math.round(delay/1000)+' s':Math.round(delay/60000)+' min'))
   if(st.s)info.push(num(st.s.t.length)+' Punkte');put(hud.querySelector('.lv-info'),info.filter(Boolean).join(' · '))
   hud.querySelector('.lv-past').hidden=!(st.s?.t.length>1);for(const t of hud.querySelectorAll('[data-plot]'))t.setAttribute('aria-pressed',String((pref.plot==='v'?'v':'ele')===t.dataset.plot))
   put($('#livePlay'),play?'Pause':'Abspielen');put($('#liveRate'),rate+'×')
   const list=hud.querySelector('.lv-devices'),sig=JSON.stringify([st.devices.map(x=>[x[0],x[1]]),st.slot]);list.hidden=st.devices.length<2
   if(list.dataset.sig!==sig){list.dataset.sig=sig;list.innerHTML='<button type="button" data-slot="0">Neuestes Gerät</button>'+st.devices.map(x=>'<button type="button" data-slot="'+x[0]+'" translate="no">'+esc(x[1])+'</button>').join('');for(const x of list.children){x.setAttribute('aria-pressed',String(+x.dataset.slot===st.slot));x.onclick=()=>pick(+x.dataset.slot)}}
   $('#liveAwake').checked=pref.awake!==false;$('#liveAwake').closest('label').hidden=!navigator.wakeLock;$('#liveManage').hidden=st.id!=='tracker'
  }
  facts()
 }
 function pick(slot){if(slot!==st.slot)st.selectDevice?.(slot)}

 /* Bildschirm an lassen, solange die Karte zu sehen ist. Der Browser gibt die Sperre beim Tabwechsel selbst frei. */
 let lock=null,asking=false
 async function awake(){
  const want=st.on&&onMap()&&pref.awake!==false
  if(!want){lock?.release().catch(()=>{});lock=null;return}
  if(asking||lock&&!lock.released||!navigator.wakeLock)return
  asking=true;try{lock=await navigator.wakeLock.request('screen')}catch{lock=null}asking=false;if(lock&&!(st.on&&onMap()&&pref.awake!==false))awake()
 }
 async function start(id){
  end(true)
  const src=sources[id];if(!src)return
  Object.assign(st,{on:true,flown:false,follow:true,turn:false,id,legs:[],now:null,s:null,at:null,err:'',status:'',slot:0,devices:[],others:[]});cfg.liveSource=id;save()
  try{id==='tracker'?sessionStorage.setItem(SESSION,'1'):sessionStorage.removeItem(SESSION)}catch{}
  btn.setAttribute('aria-pressed','true');root.classList.add('is-live')
  stop()
  $('#player').hidden=true
  try{st.stop=src.start()}catch(e){st.err=e.message}
  st.tick=setInterval(()=>{if(onMap()&&!play){render();if(st.now&&st.marker&&st.at==null)st.marker.getElement().classList.toggle('stale',Date.now()-st.now.time>300000)}},1000)
  render();awake()
 }
 function end(quiet){
  if(!st.on)return
  try{st.stop?.()}catch{}
  halt();clearInterval(st.tick);st.stop=null;st.on=false;st.selectDevice=null;clearMap();Object.assign(st,{legs:[],now:null,others:[],devices:[],slot:0})
  try{sessionStorage.removeItem(SESSION)}catch{}
  const wasFree=root.classList.contains('live-free');hud.replaceChildren();btn.setAttribute('aria-pressed','false');root.classList.remove('is-live','live-free');hud.hidden=true;awake();if(wasFree)map.resize()
  if(quiet!==true)drawMap(false)
 }

 function chooser(){
  const cur=cfg.liveSource==='feed'&&(!cfg.liveFeed||cfg.liveFeed==='live/latest.json')?'tracker':cfg.liveSource||'tracker'
  show('Live-Modus','<p>Welche Position möchtest du auf der Karte sehen?</p><div class="stack" role="radiogroup">'+Object.entries(sources).filter(([k])=>k!=='feed').map(([k,s])=>'<button class="source-card" role="radio" data-src="'+k+'" aria-checked="'+(k===cur)+'"><span class="src-ico">'+icon(k==='device'?'target':k==='feed'||k==='tracker'?'live':'spark')+'</span><span class="grow"><b>'+esc(s.name)+'</b><small>'+esc(s.note)+'</small></span></button>').join('')+'</div>'+
   '<details class="live-more"><summary>Feed-Adresse</summary><label>Pfad auf '+esc(location.host)+'<input id="liveFeed" value="'+esc(cfg.liveFeed==='live/latest.json'?'':cfg.liveFeed||'')+'" spellcheck="false"></label><small>Erwartet JSON mit <code>points</code> (lat, lon, time) oder GeoJSON. Nur gleiche Herkunft.</small><button class="ui-btn ui-btn--secondary" data-src="feed">Eigenen Feed öffnen</button></details>')
  for(const b of all('[data-src]'))b.onclick=async()=>{const f=$('#liveFeed')?.value.trim();if(f!=null)cfg.liveFeed=f;close();start(b.dataset.src)}
 }
 new ResizeObserver(()=>geo.style.setProperty('--live-h',hud.hidden?'0px':hud.offsetHeight+16+'px')).observe(hud)
 new MutationObserver(()=>{if(!st.on)return;if(!onMap())root.classList.remove('live-free');awake();render()}).observe($('#karte'),{attributes:true,attributeFilter:['hidden']})
 // Wer die Karte selbst verschiebt, will sich umsehen: Folgen endet, der Knopf holt den Punkt zurück.
 map.on('dragstart',()=>{goal=null;if(st.on&&st.follow&&st.now){st.follow=st.turn=false;render()}})
 map.on('rotatestart',e=>{if(st.on&&st.turn&&e.originalEvent){st.turn=false;render()}})
 map.on('zoomend',e=>{if(st.on&&st.follow&&st.now&&e.originalEvent&&shown){goal=null;aim(shown,300,dirNow())}})
 // Ein neuer Kartenstil kennt die Ebenen nicht mehr.
 map.on('styledata',()=>{if(st.on&&st.now&&!map.getSource('live-trail')){try{drawTrail();if(shown)pin(shown,st.at==null?dirNow():null,st.at==null?st.now.acc:null)}catch{}}})
 addEventListener('keydown',e=>{if(e.key==='Escape'&&root.classList.contains('live-free')&&!document.querySelector('dialog[open]'))free(false)})
 btn.onclick=()=>st.on?end():chooser()
 document.addEventListener('visibilitychange',()=>{if(!st.on)return;awake();if(!document.hidden){if(glide||shown){cancelAnimationFrame(glide);glide=0}render()}})
 // Das Handy lädt Seiten im Hintergrund gern neu: Lief Live, geht es danach weiter.
 document.addEventListener('lh2gpx:cloud',e=>{try{if(e.detail?.state==='account'&&!st.on&&sessionStorage.getItem(SESSION)&&!$('#karte').hidden)start('tracker')}catch{}})
 return {register,start,stop:end,parse,state:st,sources,size,free,follow,seek}
})()
