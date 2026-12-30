'use strict'
// Landingpage: eine echte Karte ist die Bühne. Beim Scrollen steuern Kapitel Kamera und Ebenen:
// Globus → Anflug aufs Stilfser Joch → Woche → Leuchtschweif → Heatmap → 3D-Stadt → Luftbilder → Reisen auf dem Globus.
// Geräte-Stufe 0 oder ohne WebGL 2: Standbild. Reduzierte Bewegung: Kamera springt, nichts läuft von selbst.
const Landing=(()=>{
 const root=document.documentElement,$=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
 const still=()=>Motion.still()
 let paused=false
 const calm=()=>still()||paused||navigator.webdriver
 const wide=()=>innerWidth>860
 let side='l',map=null,tok={},spinId=0,cur='',introDone=false,chIO=null
 function leave(){if(!root.classList.contains('landing-mode'))return
  // Mit offenem App-Fenster stecken Beispieljahre in der App: sauber neu laden.
  if(window.lightLanding||typeof LandingApp==='object'&&LandingApp.active()){
   if(!location.hash)location.hash=typeof firstPage==='function'?firstPage():'karte'
   location.reload()
   return
  }
  root.classList.remove('landing-mode');tok.off=true;spinId++;chIO?.disconnect();try{typeof DemoWorld==='object'&&DemoWorld.destroy();map?.remove()}catch{};map=null;scrollTo(0,0);dispatchEvent(new Event('resize'));if(typeof entered==='function')entered()}
 // A full-page view-transition snapshot of a live WebGL canvas can block navigation.
 // Keep chapter camera/visual animations; release the map synchronously when opening the app.
 addEventListener('hashchange',e=>{if(!location.hash)return;if(typeof LandingApp==='object'&&LandingApp.hash(location.hash)){history.replaceState(null,'',location.pathname+location.search);return}leave()})
 document.addEventListener('lh2gpx:account',e=>{if(e.detail?.user)leave()})
 document.addEventListener('lh2gpx:cloud',e=>{if(e.detail?.state==='account'){try{localStorage.setItem('lh2gpx-acct','1')}catch{};leave()}})

 /* ---------- kleine Effekte ---------- */
 function reveal(){const els=$$('#landing .lp-rv');if(still()||!('IntersectionObserver' in window)){els.forEach(e=>e.classList.add('in'));return}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -10% 0px'});els.forEach(e=>io.observe(e))}
 function counters(){const fmt=new Intl.NumberFormat('de-DE')
  const run=el=>{const to=+el.dataset.lpCount,suf=el.dataset.lpSuffix||'';if(still()||!to){el.textContent=fmt.format(to)+suf;return}
   Motion.count(el,0,to,v=>fmt.format(Math.round(v))+suf,1600)}
  const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){run(e.target);io.unobserve(e.target)}}),{threshold:.6});$$('[data-lp-count]').forEach(e=>io.observe(e))}
 // Lichtkegel folgt dem Zeiger auf Karten (Bento, Datenschutz)
 function spotlight(){if(still()||!matchMedia('(hover:hover)').matches)return
  for(const g of $$('[data-lp-spot]'))g.addEventListener('pointermove',e=>{for(const c of g.children){const r=c.getBoundingClientRect();c.style.setProperty('--mx',(e.clientX-r.left)+'px');c.style.setProperty('--my',(e.clientY-r.top)+'px')}})}
 // Sprünge innerhalb der Seite ohne #-Hash (ein Hash öffnet die App)
 function jumps(){document.addEventListener('click',e=>{const a=e.target.closest('#landing a[href^="#lp-"],#landing [data-lp-go]');if(!a)return;e.preventDefault()
  const el=a.dataset.lpApp?$('[data-lp-win]'):document.getElementById(a.dataset.lpGo||a.getAttribute('href').slice(1));if(!el)return;el.scrollIntoView({behavior:still()?'auto':'smooth',block:'start'});if(el.tabIndex<0)el.tabIndex=-1;el.focus({preventScroll:true})})}
 function head(){const h=$('.lp-head');if(!h)return;const on=()=>h.classList.toggle('lp-solid',scrollY>30);addEventListener('scroll',on,{passive:true});on()}

 /* ---------- Bühne: echte Karte ---------- */
 const P=()=>DemoWeek.P
 const LL=p=>[p[1],p[0]]
 const DOP='https://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ni_dop20&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg'
 const TRIPS=[['Lissabon',[38.72,-9.14]],['Oslo',[59.91,10.75]],['Wien',[48.21,16.37]],['Mallorca',[39.57,2.65]],['Rom',[41.9,12.5]]]
 const SKY={'sky-color':'#07111f','horizon-color':'#1f4160','fog-color':'#0c1722','sky-horizon-blend':.55,'horizon-fog-blend':.65,'fog-ground-blend':.35,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]}
 const km=m=>(m/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
 const hud=(k,c)=>{const a=$('[data-lp-km]'),b=$('[data-lp-cap]');if(a)a.textContent=k;if(b)b.textContent=c}
 const wait=(ms,t)=>new Promise(r=>setTimeout(r,calm()?0:ms)).then(()=>!t.off)
 function pad(hero){const el=map.getContainer(),w=el.clientWidth,h=el.clientHeight
  if(wide()&&side==='r')return{left:60,right:Math.round(w*.42),top:100,bottom:110}
  if(wide())return{left:Math.round(w*(hero?.5:.42)),right:60,top:100,bottom:110}
  return hero?{left:16,right:16,top:Math.round(h*.6),bottom:50}:{left:20,right:20,top:80,bottom:Math.round(h*.42)}}
 function move(o,hero){if(!map)return Promise.resolve();o={...o,padding:pad(hero)}
  // Erst die laufende Bewegung beenden: Ihr moveend würde sonst als Ankunft der neuen Fahrt zählen.
  map.stop();return new Promise(r=>{map.once('moveend',()=>r());calm()?map.jumpTo(o):map.flyTo({duration:3000,essential:true,...o})})}
 // Anflug aus dem All, derselbe Kameramotor wie beim Flug in der App.
 function dive(o,t,ms=6200){map.stop();const pd=pad(true),to={lat:o.center[1],lng:o.center[0],zoom:o.zoom,pitch:o.pitch,bearing:o.bearing};let q=0
  return new Promise(r=>Motion.loop(dt=>{if(t.off||!map){r();return false}q=Math.min(1,q+dt/ms);const c=Cine.descent(to,q,{zoom:wide()?1.7:.55,turn:36});map.jumpTo({center:[c.lng,c.lat],zoom:c.zoom,pitch:c.pitch,bearing:c.bearing,padding:pd});if(q>=1){r();return false}}))}
 // Eigener Ausschnitt statt fitBounds (fitBounds bewegt sich im Globus-Modus mit Neigung nicht zuverlässig)
 function frame(segs,o={},hero){if(!map)return Promise.resolve();const pts=segs.flat(),X=p=>(p[1]+180)/360,Y=p=>{const s=Math.sin(p[0]*Math.PI/180);return .5-Math.log((1+s)/(1-s))/(4*Math.PI)}
  const xs=pts.map(X),ys=pts.map(Y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),pd=pad(hero),el=map.getContainer()
  const w=Math.max(100,el.clientWidth-pd.left-pd.right),h=Math.max(100,el.clientHeight-pd.top-pd.bottom),z=Math.log2(Math.min(w/((x1-x0||1e-6)*512),h/((y1-y0||1e-6)*512)))-.25
  const cy=(y0+y1)/2,lat=Math.atan(Math.sinh(Math.PI*(1-2*cy)))*180/Math.PI
  return move({center:[(x0+x1)/2*360-180,lat],zoom:Math.min(16,z),pitch:50,bearing:-15,duration:3000,...o},hero)}
 function orbit(deg=24,ms=9000){const id=++spinId;if(calm())return;const go=()=>{if(id!==spinId||!map)return;map.easeTo({bearing:map.getBearing()+deg,duration:ms,easing:x=>x});map.once('moveend',go)};go()}
 function drift(){const id=++spinId;if(calm())return;const go=()=>{if(id!==spinId||!map)return;const c=map.getCenter();map.easeTo({center:[c.lng+30,c.lat],duration:14000,easing:x=>x});map.once('moveend',go)};go()}
 const vis=(id,on)=>{try{map.setLayoutProperty(id,'visibility',on?'visible':'none')}catch{}}
 const LPC=['#4fd18b','#ff7a3d','#5aa9ff','#b68cff','#ff5fa2','#ffc94a','#3fd3d0']
 // Alle Tage zeichnen; sel: Index der hervorgehobenen Strecke; Namen „Montag · …“ entlang der Linie
 function base(fade,sel=-1,names=false){const W=DemoWeek;ShowMap.heat(map,[],false);ShowMap.names(map,names);ShowMap.routes(map,W.WEEK.map((d,i)=>({segs:d.segs,color:LPC[i],name:d.name,sel:i===sel,fade:typeof fade==='function'?fade(i):fade??1})));vis('lp-dop',false);vis('lp-trips',false);vis('lp-trips-glow',false)}
 // Großkreis zwischen zwei Orten (für die Reise-Bögen auf dem Globus)
 function arc(a,b,n=72){const r=Math.PI/180,v=p=>[Math.cos(p[0]*r)*Math.cos(p[1]*r),Math.cos(p[0]*r)*Math.sin(p[1]*r),Math.sin(p[0]*r)],A=v(a),B=v(b),d=Math.acos(Math.min(1,A[0]*B[0]+A[1]*B[1]+A[2]*B[2])),out=[]
  for(let i=0;i<=n;i++){const f=i/n,s1=Math.sin((1-f)*d)/Math.sin(d),s2=Math.sin(f*d)/Math.sin(d),x=s1*A[0]+s2*B[0],y=s1*A[1]+s2*B[1],z=s1*A[2]+s2*B[2];out.push([Math.atan2(y,x)/r,Math.atan2(z,Math.hypot(x,y))/r])}return out}
 const WX={'☀️':'clear','⛅':'rays','🌤️':'rays','🌦️':'showers','☁️':'overcast'}
 const W3=(key,L,pts,c)=>typeof DemoWorld==='object'&&typeof WxFx==='object'?DemoWorld.weather(map,key,L,pts,calm(),c):null
 // Strecke filmisch abfahren (Verfolgerkamera wie im Wetterkapitel), danach kurz innehalten und wiederholen
 async function chaseLoop(t,d,seg,{ms,zoom,hero=false}){const pts=d.segs[seg]
  while(!t.off&&map){if(typeof DemoWorld!=='object'){await playLoop(t,d,{ms,follow:true});return}
   await DemoWorld.chase(map,pts,{ms:calm()?1:ms,zoom,padding:pad(hero),alive:()=>!t.off&&!!map});if(calm()||!(await wait(1600,t)))return}}
 async function playLoop(t,d,o){while(!t.off&&map){await ShowMap.play(map,[d.segs[0]],{ms:o.ms,follow:o.follow,onTick:f=>{if(!t.off)hud(km(d.metres/d.segs.length*f),d.title)}});if(calm()||!(await wait(1400,t)))return}}
 // Satellit und Gelände schon beim Laden nur mit echter Grafikkarte und genug Bildrate, sonst steht die Seite. Alle anderen landen in Oldenburg.
 function strong(){try{if(localStorage.getItem('lh2gpx-sky')==='force')return true}catch{}
  if(typeof Tier==='object'&&Tier.auto()<1)return false
  try{const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info'),r=e?String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)):'';g.getExtension('WEBGL_lose_context')?.loseContext();return !/swiftshader|llvmpipe|software|basic render/i.test(r)}catch{return false}}
 const SCENES={
  // Auftakt: aus dem All aufs Stilfser Joch, echtes Gelände unter Satellitenbild, dann den Weg hinauf.
  async hero(t){let st=null;if(strong())try{st=(await DemoWorld.load()).stations.find(x=>x.id==='stelvio')}catch{}
   if(t.off||!map)return;const pts=st?.pts||DemoWeek.WEEK[5].segs[0],name=st?'Stilfser Joch':DemoWeek.WEEK[5].title,m=st?.m||DemoWeek.WEEK[5].metres/2
   const cam={center:LL(pts[0]),zoom:st?(wide()?13.6:13.2):wide()?15.2:14.8,pitch:66,bearing:st?200:-38}
   ShowMap.heat(map,[],false);ShowMap.names(map,false);ShowMap.routes(map,[{segs:[pts],color:'#ffb347',name,sel:true,fade:.85}]);vis('lp-dop',false);vis('lp-trips',false);vis('lp-trips-glow',false)
   if(!introDone){introDone=true;hud('Weltall','Gleich landest du am '+name)
    if(calm())map.jumpTo({center:[-25,28],zoom:wide()?1.7:.55,pitch:0,bearing:0,padding:pad(true)})
    else{W3('clear',{sun:34,sat:!!st},pts);await dive(cam,t);if(t.off)return}}
   if(calm()||map.getZoom()<12)await move({...cam,duration:4600,curve:1.7},true);if(t.off)return
   W3('clear',{sun:26,temp:14,sat:!!st,dem:!!st},pts,'#ffb347');hud(km(m),name)
   await chaseLoop(t,{segs:[pts]},0,{ms:46000,zoom:cam.zoom,hero:true})},
  async week(t){const W=DemoWeek;base(0);W3(null,{sun:30});const fr=frame(W.WEEK.filter((d,i)=>i!==5).flatMap(d=>d.segs),{pitch:55,bearing:-12})
   for(let i=0;i<7;i++){base(j=>j<=i?1:0);hud(km(W.WEEK.slice(0,i+1).reduce((a,x)=>a+x.metres,0)),W.WEEK[i].name+' importiert');if(!(await wait(520,t)))return}
   base(1,-1,true);hud(km(W.total),'7 Tage · jeder Tag eine Farbe');await fr;if(!t.off)orbit(18,10000)},
  async play(t){const d=DemoWeek.WEEK[playPick];base(i=>i===playPick?.4:.06,playPick,true);W3(WX[d.wx[0]]||'clear',{sun:16,temp:d.wx[1]},d.segs[0])
   hud(km(d.metres/2),d.name+' · '+d.title);await move({center:LL(d.segs[0][0]),zoom:16.3,pitch:66,bearing:-50,duration:2600});if(t.off)return
   await chaseLoop(t,d,0,{ms:24000,zoom:16.3})},
  async heat(t){const W=DemoWeek;base(.12);W3('night',{sun:-20});ShowMap.heat(map,W.allSegs,true);hud('Heatmap','Je heller, desto öfter warst du da')
   await frame(W.WEEK.filter((d,i)=>i!==5).flatMap(d=>d.segs),{pitch:45,bearing:10});if(!t.off)orbit(-14,11000)},
  async city(t){const d=DemoWeek.WEEK[6],w=CITY.find(x=>x[0]===cityPick);base(i=>i===6?.45:.25,6,true);W3(w[0],{sun:w[2],temp:w[3]},d.segs[0],LPC[6]);hud('3D','Altstadt Oldenburg · '+w[4])
   await move({center:LL(d.segs[0][0]),zoom:17,pitch:66,bearing:-30,duration:3200});if(t.off)return
   await chaseLoop(t,d,0,{ms:26000,zoom:17.2})},
  // Beispielwoche als Balken in der Karte des Kapitels: Ein Tipp hebt den Tag auf der Karte hervor.
  async stats(t){const W=DemoWeek,i=dayPick,d=W.WEEK[i];base(j=>j===i?1:.14,i,true);W3('night',{sun:-20});weekBars()
   hud(km(d.metres),d.name+' · '+d.title);await frame(d.segs,{pitch:52,bearing:-18,duration:2200});if(!t.off)orbit(10,12000)},
  // Amtliches Gelände unter dem Luftbild. Die Sonne zieht einmal über den Berg.
  async relief(t){base(0);W3('clear',{sun:24,temp:16,sat:true});vis('lp-dop',true);try{map.moveLayer('lp-sat','lp-dop')}catch{} // Satellit füllt die Fläche jenseits der Landesgrenze
   const ok=dgm(true);hud(ok?'DGM1':'Luftbild','Wurmberg, Harz · DGM1 und DOP20 © LGLN')
   sunHand=false;sunClock(6);await move({center:[10.6125,51.7566],zoom:wide()?14.9:14.3,pitch:68,bearing:150,duration:4600,curve:1.5});if(t.off)return
   if(sunHand)return;if(calm()){sunClock(15);return}
   orbit(26,14000);let last=0,q=0
   await new Promise(r=>Motion.loop((dt,n)=>{if(t.off||!map||sunHand){r();return false}q+=dt;const f=Math.min(1,q/13000);if(n-last>90){last=n;sunClock(6+f*13)}if(f>=1){r();return false}}))},
  async aerial(t){base(i=>i===6?1:.6,6);vis('lp-dop',true);dopMix(mix);W3('clear',{sun:42,temp:22});hud('20 cm','Luftbild LGLN · Schlossgarten')
   await move({center:LL(P().garten),zoom:16.9,pitch:42,bearing:20,duration:3000});if(!t.off)orbit(12,12000)},
  async world(t){base(0);vis('lp-trips',false);if(typeof DemoWorld!=='object'||typeof WxFx!=='object')return hud('Weltreise','Bei jedem Wetter');await DemoWorld.scene(map,t,{pad,hud,wait,calm})},
  async trips(t){base(1);vis('lp-trips',true);vis('lp-trips-glow',true);hud(TRIPS.length+' Reisen','Dein Jahr auf dem Globus')
   const home=P().schloss,arcs=TRIPS.map(x=>arc(home,x[1])),src=map.getSource('lp-trips'),fc=f=>({type:'FeatureCollection',features:arcs.map((a,i)=>{const n=Math.max(2,Math.round(a.length*Math.min(1,Math.max(0,f*1.6-i*.15))));return{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:a.slice(0,n)}}})})
   src.setData(fc(calm()?1:0))
   await move({center:[8,47],zoom:wide()?3:2.4,pitch:25,bearing:0,duration:4200});if(t.off)return
   if(!calm()){let q=0;await new Promise(r=>Motion.loop(dt=>{if(t.off||!map){r();return false}q+=dt;const f=Math.min(1,q/3200);src.setData(fc(f));if(f>=1){r();return false}}))}
   if(!t.off)drift()}
 }
 let dayPick=5,playPick=0,cityPick='showers',mix=1,sunHand=false
 // Wetter-Vorschau der Altstadt: Kennung, Schalter, Sonnenhöhe, Temperatur, Text
 const CITY=[['showers','Schauer',12,13,'Schauer mit Regenbogen'],['clear','Sonne',38,22,'klarer Himmel'],['thunder','Gewitter',14,19,'Gewitter'],['blizzard','Schnee',10,-4,'Schneesturm'],['fog','Nebel',9,6,'dichter Nebel'],['night','Nacht',-20,8,'nach Sonnenuntergang']]
 function dopMix(v){mix=v;try{map.setPaintProperty('lp-dop','raster-opacity',['interpolate',['linear'],['zoom'],12,0,13.2,v])}catch{}}
 function sunClock(h){const f=(h-6)/13;sunAt(95+f*175,.62-.34*Math.sin(f*Math.PI));const i=$('[data-lp-sun]');if(i&&document.activeElement!==i)i.value=h
  hud(String(Math.floor(h)).padStart(2,'0')+':'+String(Math.floor((h%1)*4)*15).padStart(2,'0')+' Uhr','Wurmberg, Harz · DGM1 © LGLN · Licht gestaltet')}
 // Bedienung in den Kapitelkarten: Tag der Wiedergabe, Wetter der Altstadt, Luftbild gegen Karte, Sonne über dem Berg
 function picks(){const group=(sel,list,get,set,name)=>{const el=$(sel);if(!el)return;const paint=()=>{for(const b of el.children)b.setAttribute('aria-pressed',String(b.dataset.k===String(get())))}
   el.innerHTML=list.map(([k,n])=>'<button type="button" class="lp-wxb" data-k="'+k+'">'+n+'</button>').join('');el.onclick=e=>{const b=e.target.closest('button');if(!b)return;set(b.dataset.k);paint();if(cur!==name)return;if(paused)pause(false);else again()};paint()}
  group('[data-lp-play]',DemoWeek.WEEK.map((d,i)=>[i,d.name.slice(0,2)]),()=>playPick,k=>{playPick=+k},'play')
  group('[data-lp-city]',CITY.map(x=>[x[0],x[1]]),()=>cityPick,k=>{cityPick=k},'city')
  const a=$('[data-lp-mix]');if(a)a.oninput=()=>dopMix(a.value/100)
  const s=$('[data-lp-sun]');if(s)s.oninput=()=>{sunHand=true;sunClock(+s.value)}
  for(const el of $$('.lp-pick'))el.hidden=false}
 function weekBars(){const pc=$('[data-lp-points]');if(pc&&typeof DemoWeek!=='undefined')pc.textContent='7 Tage · '+DemoWeek.allSegs.reduce((a,s)=>a+s.length,0).toLocaleString('de-DE')+' Punkte'
  const el=$('[data-lp-week]');if(!el||typeof DemoWeek==='undefined')return
  if(!el.childElementCount){const mx=Math.max(...DemoWeek.WEEK.map(d=>d.metres))
   el.innerHTML=DemoWeek.WEEK.map((d,i)=>'<button type="button" data-i="'+i+'" style="--h:'+(d.metres/mx).toFixed(3)+';--c:'+LPC[i]+';--i:'+i+'" aria-label="'+d.name+', '+km(d.metres)+', '+d.title+'"><b>'+km(d.metres)+'</b><i></i><span>'+d.name.slice(0,2)+'</span></button>').join('')
   el.onclick=e=>{const b=e.target.closest('button');if(!b)return;dayPick=+b.dataset.i;weekBars();if(map&&cur==='stats')again();else{const d=DemoWeek.WEEK[dayPick];hud(km(d.metres),d.name+' · '+d.title)}}}
  for(const b of el.children)b.setAttribute('aria-pressed',String(+b.dataset.i===dayPick))}
 // Gelände des Pilotgebiets: lokale DGM1-Kacheln, außerhalb das weltweite Modell (gemeinsames Protokoll in demo-world.js).
 function dgm(on){if(!map||typeof DemoWorld!=='object'||!DemoWorld.relief)return false;return DemoWorld.relief(map,on)}
 function sunAt(az,shade){try{if(map.getLayer('lp-hill')){map.setPaintProperty('lp-hill','hillshade-illumination-direction',Math.round(az));map.setPaintProperty('lp-hill','hillshade-exaggeration',shade)}}catch{}}
 const again=()=>{const n=cur;cur='';scene(n)}
 function pause(on){paused=on;const b=$('[data-lp-ctl="pause"]');b?.setAttribute('aria-pressed',String(on));b?.setAttribute('aria-label',on?'Bewegung fortsetzen':'Bewegung anhalten')
  if(!map)return;if(on)freeze();else thaw()}
 function controls(){const box=$('.lp-ctl');if(!box)return;box.hidden=false
  box.onclick=e=>{const k=e.target.closest('[data-lp-ctl]')?.dataset.lpCtl;if(!k)return;if(k==='pause')return pause(!paused)
   const chs=$$('[data-ch]'),i=chs.findIndex(c=>c.classList.contains('on')),n=chs[Math.max(0,Math.min(chs.length-1,(i<0?0:i)+(k==='next'?1:-1)))];n?.scrollIntoView({behavior:still()?'auto':'smooth',block:'center'})}}
 function scene(name){if(!map||name===cur)return;dgm(false);if(typeof DemoWorld==='object')DemoWorld.stop(SKY);cur=name;const st=$('.lp-stage');side=$('[data-ch="'+name+'"]')?.classList.contains('lp-ch--r')?'r':'l';if(st){st.dataset.scene=name;st.dataset.side=side};tok.off=true;tok={};spinId++;ShowMap.stop(map)
  $$('[data-lp-dot]').forEach(b=>{const on=b.dataset.lpDot===name;b.setAttribute('aria-current',String(on));const p=b.parentNode;if(on&&p.scrollWidth>p.clientWidth)p.scrollTo({left:b.offsetLeft-p.clientWidth/2+b.offsetWidth/2,behavior:still()?'auto':'smooth'})})
  SCENES[name]?.(tok).catch(e=>console.warn(e))}
 function chapters(){const chs=$$('[data-ch]');chIO=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){chs.forEach(c=>c.classList.toggle('on',c===e.target));scene(e.target.dataset.ch)}}),{rootMargin:'-48% 0px -48% 0px'})
  chs.forEach(c=>chIO.observe(c));chs[0]?.classList.add('on')
  for(const b of $$('[data-lp-dot]'))b.onclick=()=>document.querySelector('[data-ch="'+b.dataset.lpDot+'"]')?.scrollIntoView({behavior:still()?'auto':'smooth',block:'center'})}
 function flat(){$('.lp-stage')?.classList.add('lp-flat');hud('Beispielwoche','Oldenburg · 7 Tage')}
 function stage(){const el=$('[data-lp-map]');if(!el)return
  if(typeof ShowMap==='undefined'||typeof maplibregl==='undefined'||typeof DemoWeek==='undefined')return flat()
  const r=ShowMap.create(el,P().schloss,{dark:true});map=r.map
  map.on('style.load',()=>{try{map.setProjection({type:'globe'})}catch{}})
  map.scrollZoom.disable()
  if(!wide()||!matchMedia('(pointer:fine)').matches){map.dragPan.disable();map.touchZoomRotate.disable();map.touchPitch?.disable();map.dragRotate.disable();map.doubleClickZoom.disable()}
  const stop=e=>{if(e.originalEvent){spinId++}};map.on('dragstart',stop);map.on('rotatestart',stop);map.on('pitchstart',stop)
  r.ready.then(()=>{if(!map)return
   try{map.setSky(SKY)}catch{}
   for(const l of map.getStyle().layers)if(l.type==='symbol'&&l.layout?.['text-field'])try{map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:'+Lang.lang],['get','name']])}catch{}
   try{const sym=map.getStyle().layers.find(l=>l.type==='symbol')?.id
    map.addSource('lp-dop',{type:'raster',tiles:[DOP],tileSize:256,minzoom:12,maxzoom:19,bounds:[6.6,51.28,11.6,53.9],attribution:'Luftbild © <a href="https://ni-lgln-opengeodata.hub.arcgis.com/" target="_blank" rel="noopener">LGLN ('+new Date().getFullYear()+')</a> · CC BY 4.0'})
    map.addLayer({id:'lp-dop',type:'raster',source:'lp-dop',minzoom:12,layout:{visibility:'none'},paint:{'raster-opacity':['interpolate',['linear'],['zoom'],12,0,13.2,1],'raster-fade-duration':250}},map.getLayer('b3d')?'b3d':sym)}catch(e){console.warn(e)}
   try{map.addSource('lp-trips',{type:'geojson',lineMetrics:true,data:{type:'FeatureCollection',features:[]}})
    map.addLayer({id:'lp-trips-glow',type:'line',source:'lp-trips',layout:{visibility:'none','line-cap':'round'},paint:{'line-width':12,'line-blur':8,'line-color':'#ff8a3d','line-opacity':.45}})
    map.addLayer({id:'lp-trips',type:'line',source:'lp-trips',layout:{visibility:'none','line-cap':'round'},paint:{'line-width':3,'line-gradient':['interpolate',['linear'],['line-progress'],0,'#8fe0a8',.6,'#ffd27a',1,'#ff8a3d']}})
    map.addSource('lp-pins',{type:'geojson',data:{type:'FeatureCollection',features:[[P().schloss,'Oldenburg'],...TRIPS.map(x=>[x[1],x[0]])].map(([p,n])=>({type:'Feature',properties:{n},geometry:{type:'Point',coordinates:LL(p)}}))}})
    map.addLayer({id:'lp-pins',type:'circle',source:'lp-pins',maxzoom:9,paint:{'circle-radius':['interpolate',['linear'],['zoom'],1,3,6,6],'circle-color':'#ffd27a','circle-stroke-color':'#ff8a3d','circle-stroke-width':2,'circle-blur':.15}})}catch(e){console.warn(e)}
   map.getContainer().querySelector('.maplibregl-compact-show')?.classList.remove('maplibregl-compact-show')
   $('.lp-stage')?.classList.add('lp-ready');controls();weekBars();picks();chapters()
   // Außerhalb des Bildes ruht die Bühne: kein Gelände, kein Satellit, kein neues Bild. Rechenzeit und Akku gehören dann dem App-Fenster.
   new IntersectionObserver(es=>rest(!es.at(-1).isIntersecting)).observe($('.lp-story'))})}
 let resting=false
 function rest(on){if(on===resting||!map)return;resting=on;if(paused)return;if(on){freeze();if(typeof DemoWorld==='object')DemoWorld.stop(SKY);map.triggerRepaint=()=>{}}else{delete map.triggerRepaint;map.triggerRepaint();thaw()}}
 function freeze(){tok.off=true;spinId++;ShowMap.stop(map);if(typeof DemoWorld==='object')DemoWorld.hold?.(true);map.stop()}
 function thaw(){if(typeof DemoWorld==='object')DemoWorld.hold?.(false);if(cur)again()}
 /* ---------- iPhone-Modell: Tracks der Demo-Woche zeichnen sich ---------- */
 function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.async=false;s.src=src;s.onload=res;s.onerror=rej;document.head.append(s)})}
 function phone(){const svg=$('[data-lp-tracks]');if(!svg)return
  const build=()=>{
   if(typeof DemoWeek==='undefined'||typeof ShowMap==='undefined')return
   const all=DemoWeek.WEEK.filter((d,i)=>i!==5).flatMap(d=>d.segs).flat(),la=all.map(p=>p[0]),lo=all.map(p=>p[1]),[a,b,c,d]=[Math.min(...la),Math.max(...la),Math.min(...lo),Math.max(...lo)]
   const cos=Math.cos(53.15*Math.PI/180),k=Math.min(260/((d-c)*cos),420/(b-a)),cx=(c+d)/2,cy=(a+b)/2,xy=p=>[150+(p[1]-cx)*cos*k,280-(p[0]-cy)*k]
   let h='';for(let i=0;i<=300;i+=30)h+='<line class="grid" x1="'+i+'" y1="0" x2="'+i+'" y2="560"/>';for(let j=0;j<=560;j+=30)h+='<line class="grid" x1="0" y1="'+j+'" x2="300" y2="'+j+'"/>'
   weekBars();DemoWeek.WEEK.forEach((day,i)=>day.segs.forEach(sg=>{h+='<path class="t" style="color:'+ShowMap.COLORS[i]+';stroke:'+ShowMap.COLORS[i]+'" d="M'+sg.map(p=>xy(p).map(v=>v.toFixed(1)).join(' ')).join('L')+'"/>'}))
   svg.innerHTML=h;const paths=[...svg.querySelectorAll('path.t')];if(still())return
   let ran=0;const total=DemoWeek.total
   paths.forEach(p=>{const L=p.getTotalLength();p.style.strokeDasharray=L;p.style.strokeDashoffset=L;p.dataset.l=L})
   Motion.loop(dt=>{ran+=dt;const f=(ran/9000)%1.15,n=paths.length;paths.forEach((p,i)=>{const g=Math.min(1,Math.max(0,f*n-i));p.style.strokeDashoffset=p.dataset.l*(1-g)})
    const e=$('[data-lp-pkm]');if(e)e.textContent='Woche · '+(Math.min(1,f)*total/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
    if(!root.classList.contains('landing-mode'))return false})
  }
  const ensureAndBuild=async()=>{
   if(typeof DemoWeek!=='undefined'&&typeof ShowMap!=='undefined')return build()
   if(window.appReady){await Promise.resolve(window.appReady);return build()}
   try{
    if(typeof ShowMap==='undefined')await loadScript('showmap.js')
    if(typeof DemoRoutes==='undefined')await loadScript('demo-week-routes.js')
    if(typeof DemoWeek==='undefined')await loadScript('demo-week.js')
    build()
   }catch{}
  }
  const io=new IntersectionObserver(es=>{if(!es[0].isIntersecting)return;io.disconnect();ensureAndBuild()},{rootMargin:'200px'})
  io.observe(svg)}
 /* ---------- OIDC-Schnellanmeldung (Google & Apple) ---------- */
 function oidc(){const boxes=$$('[data-lp-oidc]');if(!boxes.length)return
  const logos={google:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.8H1.8v3A11.5 11.5 0 0 0 12 23.5Z"/><path fill="#FBBC05" d="M5.6 14.1a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z"/><path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.7l3.8 3C6.5 6.6 9 4.6 12 4.6Z"/></svg>',apple:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8 2.3-1.3 3.1-2.5c1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1ZM13.9 5c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z"/></svg>'}
  const names={google:'Mit Google',apple:'Mit Apple'}
  fetch('auth/providers',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(p=>{
   const list=(p&&Array.isArray(p.providers)?p.providers:[]).filter(k=>logos[k])
   if(!list.length)return
   const html=list.map(k=>'<a class="lp-oidc-btn" href="auth/oidc/'+encodeURIComponent(k)+'/start?next=%2F%23karte">'+logos[k]+'<span>'+(names[k]||k)+'</span></a>').join('')
   for(const box of boxes){box.innerHTML=html;box.hidden=false}
  }).catch(()=>{})}
 /* ---------- Echte App im Fenster, Datei-Test, Endpunktschutz: erst laden, wenn der Abschnitt näher kommt ---------- */
 function real(){const win=$('[data-lp-win]'),test=$('[data-lp-test]'),safe=$('[data-lp-safe]');if(!win)return
  if(window.lightLanding){win.classList.add('off');return}
  let lib=null;const load=()=>lib??=Promise.resolve(window.appReady).then(()=>typeof LandingApp==='object'?0:loadScript('landing-app.js'))
  const near=(el,fn)=>{if(!el)return;const io=new IntersectionObserver(es=>{if(!es.some(e=>e.isIntersecting))return;io.disconnect();load().then(()=>root.classList.contains('landing-mode')&&fn()).catch(e=>{console.warn(e);if(el===win)win.classList.add('off')})},{rootMargin:'500px 0px'});io.observe(el)}
  // Kapitel und Kacheln springen ins Fenster und lösen dort die genannte Funktion aus.
  document.addEventListener('click',e=>{const a=e.target.closest('#landing [data-lp-app]');if(a)load().then(()=>LandingApp.open(win,a.dataset.lpApp)).catch(err=>console.warn(err))})
  near(win,()=>LandingApp.mount(win));near(test,()=>LandingApp.files(test));near(safe,()=>LandingApp.privacy(safe))}
 addEventListener('DOMContentLoaded',()=>{
  if(!root.classList.contains('landing-mode'))return
  if(typeof Cloud!=='undefined'&&Cloud.state()==='account'){try{localStorage.setItem('lh2gpx-acct','1')}catch{};leave();return}
  reveal();counters();spotlight();jumps();head();phone();oidc();real()
  if(window.lightLanding){
   flat()
   fetch('/auth/me',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(me=>{
    if(me?.user&&!location.hash)leave()
   }).catch(()=>{})
   return
  }
  // Karte erst nach dem ersten Bild starten (LCP bleibt die Überschrift); Stufe 0 bekommt das Standbild.
  const start=()=>Promise.resolve(window.appReady).then(()=>(typeof Tier==='object'?Tier.ready.then(()=>Tier.level()):Promise.resolve(2))).then(l=>{if(!root.classList.contains('landing-mode'))return;l===0||!document.createElement('canvas').getContext('webgl2')?flat():stage()})
  'requestIdleCallback' in window?requestIdleCallback(start,{timeout:900}):setTimeout(start,300)
 })
 return {leave}
})()
