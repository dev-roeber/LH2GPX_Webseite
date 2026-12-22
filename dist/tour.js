'use strict'
/* LH2GPX · 3D-Streckenlabor. Nutzt dieselbe Engine (Scene3D) wie alle 3D-Ansichten der Seite.
   Eigene Strecken: aus der Karte („3D“ im Player) oder als GPX-Datei; Gelände aus echten Höhenkacheln,
   wenn erlaubt (Einstellung „Echtes Gelände in 3D-Ansichten“). Beispieltouren: fiktives Alpengelände. */
;(()=>{
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)]
const P={map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',moon:'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18',dusk:'M3 18h18M6 14a6 6 0 0 1 12 0M12 4v3M4.2 8.2l2 2M19.8 8.2l-2 2',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',plus:'M4 12h16M12 4v16',minus:'M5 12h14',reset:'M4 4v6h6M4 10a8 8 0 1 1 1 7',mountain:'M2 20 9 7l4 6 3-4 6 11ZM7.5 11l1.5 1.5L11 10',play:'M6 3v18l15-9Z',pause:'M7 4v16m10-16v16',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12h0v5M1 12h5m12 0h5',close:'M5 5l14 14M5 19 19 5',cloud:'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18Z'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+P[k]+'"/></svg>'
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const {sin,cos,hypot,floor,max,min,abs,round,PI}=Math,clamp=(n,a,b)=>max(a,min(n,b))
const fmt=(n,d=1)=>n.toLocaleString('de-DE',{maximumFractionDigits:d,minimumFractionDigits:d?1:0})
const root=document.documentElement,still=()=>Motion.still()

/* ---------- Design wie die Hauptseite ---------- */
const themes=['system','light','dark'],tIcons={system:'auto',light:'sun',dark:'moon'}
let theme=localStorage.getItem('lh2gpx-theme')||'system'
function paintTheme(){root.dataset.theme=theme;$('#themeToggle').innerHTML=icon(tIcons[theme]);$('#themeToggle').title='Design: '+{system:'System',light:'Hell',dark:'Dunkel'}[theme]+' · wechseln'}
$('#themeToggle').onclick=()=>{theme=themes[(themes.indexOf(theme)+1)%3];try{localStorage.setItem('lh2gpx-theme',theme)}catch{}paintTheme()}
paintTheme()
const nav=$('nav'),ink=$('.nav-ink')
function moveInk(){const a=$('nav a.active');if(!a)return;const n=nav.getBoundingClientRect(),b=a.getBoundingClientRect();ink.style.width=b.width+'px';ink.style.transform='translateX('+(b.left-n.left)+'px)'}
new ResizeObserver(moveInk).observe(nav)
addEventListener('scroll',()=>root.classList.toggle('scrolled',scrollY>4),{passive:true})
const allowDEM=()=>{try{return localStorage.getItem('lh2gpx-real-terrain')!=='0'&&navigator.onLine}catch{return false}}

/* ---------- Fiktives Alpengelände für Beispieltouren ---------- */
let seed=9753
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const DN=256,noiseT=Float32Array.from({length:65536},rand)
function smooth(x,z){let i=floor(x),j=floor(z),a=x-i,b=z-j;a*=a*(3-2*a);b*=b*(3-2*b);const n=(p,q)=>noiseT[(p&255)+(q&255)*256];return (1-b)*((1-a)*n(i,j)+a*n(i+1,j))+b*((1-a)*n(i,j+1)+a*n(i+1,j+1))}
let demo=null
function demoTerrain(){
 if(demo)return demo
 const H=new Float32Array(DN*DN);let hi=0
 for(let k=0;k<H.length;k++){
  const x=k%DN*2/(DN-1)-1,z=floor(k/DN)*2/(DN-1)-1,peak=(px,pz,s)=>max(0,1-hypot(x-px,z-pz)/s)
  const ridge=max(.92*peak(.23,-.68,.78),.7*peak(-.52,-.72,.69),.65*peak(.8,-.35,.67),.45*peak(-.85,.04,.48),.32*peak(.82,.5,.5),.23*peak(-.64,.8,.44))
  let m=0;for(let f=3;f<250;f*=2)m+=(.6-abs(smooth(x*f+43,z*f+15)-.5)*2)*(.29/(f**.8))
  const lake=hypot((x+.22+.05*sin(10*z))/.33,(z-.14)/.42)
  H[k]=max(0,.082+ridge*(.8+1.3*m)+m*(.51+ridge)-.24*max(0,1-lake*.72));hi=max(hi,H[k])
 }
 for(let k=0;k<H.length;k++)H[k]/=hi
 demo={H,at:(x,z)=>H[clamp(round((x+1)*(DN-1)/2),0,DN-1)+DN*clamp(round((z+1)*(DN-1)/2),0,DN-1)]}
 return demo
}
const tours=[
 ['Grünsee-Runde',12.4,642,[[-.24,.64],[-.48,.57],[-.63,.19],[-.57,-.19],[-.38,-.34],[-.05,-.27],[.22,-.12],[.37,.13],[.28,.39],[.03,.59],[-.24,.64]],['Start','Seeufer','Passhöhe','Ziel'],[0,.28,.61,1]],
 ['Am Gipfelgrat',8.6,935,[[-.68,.61],[-.61,.39],[-.72,.12],[-.57,-.21],[-.38,-.44],[-.22,-.48],[-.06,-.62],[.03,-.53],[.22,-.68]],['Hütte','Wald','Grat','Gipfel'],[0,.3,.7,1]],
 ['Durch das Tal',6.2,218,[[-.76,.7],[-.35,.73],[.05,.64],[.36,.41],[.58,.2],[.4,.03],[.56,-.1],[.71,-.25]],['Brücke','Wiese','Bach','Alm'],[0,.3,.65,1]]
]
function demoPath(knots){const out=[]
 for(let i=0;i<=500;i++){const q=i/500*(knots.length-1),k=min(knots.length-2,floor(q)),f=q-k
  const [x,z]=[0,1].map(j=>knots[k][j]*(1-f)+knots[k+1][j]*f+.019*sin(i*.27+j*7)*sin(PI*f));out.push([x,z,null])}
 return out}

/* ---------- GPX ---------- */
function parseGPX(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Diese Datei enthält nicht unterstützte XML-Deklarationen.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(doc.documentElement.localName!=='gpx'||doc.getElementsByTagName('parsererror').length)throw Error('Die Datei ist kein lesbares GPX-Dokument.')
 const segs=[...doc.getElementsByTagNameNS('*','trkseg')];if(!segs.length)segs.push(...doc.getElementsByTagNameNS('*','rte'))
 const pts=[],dist=[];let total=0,up=0,last=null,missing=false
 const rad=PI/180
 for(const seg of segs){let prev=null
  for(const p of seg.children){
   if(!['rtept','trkpt'].includes(p.localName))continue
   const lat=Number(p.getAttribute('lat')?.trim()||NaN),lon=Number(p.getAttribute('lon')?.trim()||NaN)
   if(!(abs(lat)<=90&&abs(lon)<=180))throw Error('Mindestens ein Wegpunkt hat ungültige Koordinaten.')
   let ele=Number([...p.children].find(c=>c.localName==='ele')?.textContent.trim()||NaN);if(!Number.isFinite(ele)||abs(ele)>20000){ele=null;missing=true}
   const t=Date.parse([...p.children].find(c=>c.localName==='time')?.textContent.trim()||'')
   if(last){const a=sin((lat-last[0])*rad/2)**2+cos(lat*rad)*cos(last[0]*rad)*sin((lon-last[1])*rad/2)**2;if(prev)total+=12742000*Math.asin(min(1,Math.sqrt(a)))}
   if(prev&&ele!=null&&prev[3]!=null)up+=max(0,ele-prev[3])
   const q=[lat,lon,isFinite(t)?t:null,ele];pts.push(q);dist.push(total);prev=last=q
  }}
 if(pts.length<2||!total)throw Error('Keine Strecke gefunden. Wähle eine GPX-Datei mit Track oder Route.')
 return {pts,dist,km:total/1000,up:missing&&!pts.some(p=>p[3]!=null)?null:round(up),count:pts.length,missing}
}

/* ---------- Zustand ---------- */
let sel=0,scene=null,local=null,pct=0,playing=false,rate=1,follow=false,orbit=!still(),light=0,iso=false,profile=[],totalKm=0,stopsAt=[],playRaf=0,then=0
const stage=$('.lab-stage'),legendDemo='Die Beispiele zeigen erfundene Landschaften. Für deine Wege laden wir echte Geländehöhen.'
function freshCanvas(){const old=$('#relief'),c=old.cloneNode();old.replaceWith(c);return c}
function applyState(){if(!scene)return;scene.setOrbit(orbit);scene.setLight(light);scene.setContours(iso);scene.setFollow(follow);scene.setProgress(pct)}
// Höhenprofil (300 Werte über die Distanz)
function resampleBy(dist,vals,n=300){const out=[],T=dist.at(-1)||1;let k=0
 for(let i=0;i<n;i++){const d=T*i/(n-1);while(k<dist.length-2&&dist[k+1]<d)k++;const a=vals[k],b=vals[k+1],f=clamp((d-dist[k])/((dist[k+1]-dist[k])||1),0,1);out.push(a==null||b==null?(a??b):a+(b-a)*f)}
 return out}
function select(n){
 if(n===3&&!local)return
 stopPlay();sel=n;pct=0
 all('.trackList button').forEach((b,i)=>b.setAttribute('aria-pressed',i===n))
 scene?.dispose()
 const c=freshCanvas(),opts={interactive:true,detail:150,orbit,light}
 $('#dem').hidden=true
 if(n===3){
  const d=local
  $('#kind').textContent='Eigene Strecke';$('#legend').textContent=d.missing?'Fehlen Höhen in der Datei, berechnen wir das Höhenprofil und den Aufstieg aus dem Gelände.':'Höhenprofil aus der Datei.'
  totalKm=d.km;profile=resampleBy(d.dist,d.pts.map(p=>p[3]))
  stopsAt=[0,.25,.75,1];setInfo(d.name||'Meine Tour',d.km,d.up,['Start','25 %','75 %','Ziel'])
  scene=Scene3D.mount(c,d.pts,{...opts,stops:stopsAt,dem:allowDEM,key:d.pts})
  $('#terrainNote').innerHTML=allowDEM()?icon('mountain')+'Gelände wird geladen …':'Stilisiertes Gelände'
  if(!allowDEM()){$('#dem').hidden=false}
  if(scene)scene.onReal=g=>{$('#terrainNote').innerHTML=icon('mountain')+'Echtes Gelände';$('#legend').innerHTML='Gelände: '+(g.regional?Region3D.pilot.attribution+' · ':'')+'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a> (AWS), überhöht dargestellt. '+(d.missing?'Profil aus dem Gelände.':'Profil aus der Datei.')
   if(d.missing){const prep=Scene3D.prepare(d.pts),path=prep.path,dist=[0];for(let i=1;i<path.length;i++)dist.push(dist[i-1]+hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
    const vals=path.map(([x,z])=>{const i=clamp(round((x+1)/2*96),0,96),j=clamp(round((z+1)/2*96),0,96);return g.lo+g.heights[j*97+i]*(g.hi-g.lo)})
    profile=resampleBy(dist,vals);let up=0;for(let i=1;i<profile.length;i++)up+=max(0,profile[i]-profile[i-1]);setInfo(d.name||'Meine Tour',d.km,round(up),['Start','25 %','75 %','Ziel']);paint()}}
 }else{
  const [name,km,up,knots,names,stops]=tours[n],T=demoTerrain(),path=demoPath(knots)
  $('#kind').textContent='Beispieltour';$('#legend').textContent=legendDemo
  const dist=[0];for(let i=1;i<path.length;i++)dist.push(dist[i-1]+hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]))
  profile=resampleBy(dist,path.map(([x,z])=>1040+T.at(x,z)*1250));totalKm=km;stopsAt=stops
  setInfo(name,km,up,names)
  scene=Scene3D.mount(c,null,{...opts,path,heights:T.H,hn:DN,relief:.95,water:.0175,stops,key:'demo'+n,dem:false})
  $('#terrainNote').innerHTML=icon('mountain')+'Fiktives Gelände'
 }
 stage.dataset.renderer=scene?.kind||'none'
 wxKey='';applyState();paint();weather()
}
function setInfo(name,km,up,names){
 $('#trailname').textContent=$('#trailname2').textContent=name
 $('#numbers').innerHTML='<div><strong>'+fmt(km)+' km</strong><small>Strecke</small></div><div><strong>'+(up==null?'–':fmt(up,0)+' m')+'</strong><small>Aufstieg</small></div>'
 $('.stops').replaceChildren(...stopsAt.map((v,j)=>{const b=document.createElement('button');b.className='stop';b.innerHTML='<i></i><b>'+names[j]+'</b><span>'+fmt(v*km)+' km</span>';b.onclick=()=>seek(v);return b}))
}

/* ---------- Höhenprofil + Wiedergabe ---------- */
const graph=$('#profile'),gc=graph.getContext('2d')
function paint(){
 const r=graph.getBoundingClientRect(),d=min(2,devicePixelRatio||1),W=graph.width=max(1,round(r.width*d)),H=graph.height=max(1,round(r.height*d))
 const vals=profile.filter(v=>v!=null),lo=min(...vals),hi=max(...vals),css=getComputedStyle(root)
 const acc=css.getPropertyValue('--accent').trim()||'#6fd08f'
 gc.clearRect(0,0,W,H)
 if(vals.length>1&&hi-lo>.5){
  const y=v=>H-6*d-(v-lo)/(hi-lo)*(H-16*d)
  const fill=gc.createLinearGradient(0,0,0,H);fill.addColorStop(0,acc+'66');fill.addColorStop(1,acc+'00')
  gc.beginPath();profile.forEach((v,i)=>gc.lineTo(W*i/(profile.length-1),y(v??lo)));gc.lineTo(W,H);gc.lineTo(0,H);gc.fillStyle=fill;gc.fill()
  gc.beginPath();profile.forEach((v,i)=>gc.lineTo(W*i/(profile.length-1),y(v??lo)));gc.lineWidth=2*d;gc.strokeStyle=acc;gc.stroke()
 }else{gc.fillStyle=css.getPropertyValue('--ink-2');gc.font=13*d+'px DM,system-ui';gc.fillText('Keine Höhendaten',10*d,H/2+4*d)}
 $('.lab-player .profile').style.setProperty('--p',pct)
 $('#position').value=round(pct*1000)
 const alt=profile[round(pct*(profile.length-1))]
 $('#kilometers').textContent=fmt(pct*totalKm)+' / '+fmt(totalKm)+' km'
 $('#altitude').textContent=alt!=null&&isFinite(alt)?fmt(alt,0)+' m Höhe':'– Höhe'
 for(const [i,b] of $('.stops').children.length?[...$('.stops').children].entries():[])b.classList.toggle('passed',pct>=stopsAt[i]-.001)
}
function seek(v){pct=clamp(v,0,1);scene?.setProgress(pct);paint();weather()}
// Wetter zur Zeit und zum Ort der aktuellen Position (nur eigene Strecken mit Zeitstempeln)
const wxAllowed=()=>typeof Wx!=='undefined'&&Wx.allowed()
let wxKey=''
function weather(){
 const note=$('#wxNote')
 if(sel!==3||!local||!wxAllowed()){note.hidden=true;scene?.setWeather(null);wxKey='';return}
 const T=local.dist.at(-1)*pct;let i=local.dist.findIndex(d=>d>=T);if(i<0)i=local.pts.length-1
 let p=local.pts[i];if(p[2]==null)p=local.pts.find(q=>q[2]!=null)
 if(!p||p[2]==null){note.hidden=true;return}
 const key=p[0].toFixed(1)+','+p[1].toFixed(1)+','+Math.floor(p[2]/36e5);if(key===wxKey)return;wxKey=key
 Wx.at(p[0],p[1],p[2]).then(w=>{if(key!==wxKey)return;scene?.setWeather(w);note.hidden=false;note.innerHTML=icon(w.kind==='clear'?'sun':'cloud')+Wx.chip(w)+' · '+new Date(w.time).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})}).catch(()=>{note.hidden=true})
}
function stopPlay(){playing=false;cancelAnimationFrame(playRaf);$('#go').innerHTML=icon('play');$('#go').setAttribute('aria-label','Tour abspielen')}
function play(){if(pct>=1)pct=0;playing=true;then=performance.now();$('#go').innerHTML=icon('pause');$('#go').setAttribute('aria-label','Pause')
 const step=now=>{if(!playing)return;pct=min(1,pct+(now-then)/1000*rate/40);then=now;scene?.setProgress(pct);paint();weather();if(pct>=1)return stopPlay();playRaf=requestAnimationFrame(step)};playRaf=requestAnimationFrame(step)}
$('#go').onclick=()=>playing?stopPlay():play()
$('#rate').onclick=()=>{rate=rate>=8?1:rate*2;$('#rate').textContent=rate+'×'}
$('#position').oninput=e=>{stopPlay();seek(e.target.value/1000)}
$('#follow').onclick=()=>{follow=!follow;$('#follow').setAttribute('aria-pressed',follow);scene?.setFollow(follow)}
$('#orbit').onclick=()=>{orbit=!orbit;$('#orbit').setAttribute('aria-pressed',orbit);scene?.setOrbit(orbit)}
const lightNames=['Tag','Abend','Nacht'],lightIcons=['sun','dusk','moon']
$('#light').onclick=()=>{light=(light+1)%3;stage.dataset.light=light;$('#light').innerHTML=icon(lightIcons[light])+lightNames[light];scene?.setLight(light)}
$('#iso').onclick=()=>{iso=!iso;$('#iso').setAttribute('aria-pressed',iso);scene?.setContours(iso)}
$('#zin').onclick=()=>scene?.zoom(1.25);$('#zout').onclick=()=>scene?.zoom(.8);$('#zreset').onclick=()=>{scene?.reset();follow=false;$('#follow').setAttribute('aria-pressed',false)}
function wide(on){document.body.classList.toggle('lab-wide',on);$('#wide').setAttribute('aria-pressed',on);$('#wide').setAttribute('aria-label',on?'Großansicht schließen':'Großansicht');if(!on)stage.scrollIntoView({block:'center'})}
$('#wide').onclick=()=>wide(!document.body.classList.contains('lab-wide'))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('lab-wide'))wide(false)})
$('#dem').onclick=()=>{try{localStorage.setItem('lh2gpx-real-terrain','1')}catch{}select(sel)}
all('.trackList button').forEach((b,i)=>b.onclick=()=>select(i))
new ResizeObserver(paint).observe(graph)

/* ---------- Eigene Strecke ---------- */
let revision=0
async function openFile(file,name){
 if(!file)return
 const id=++revision
 try{
  if(file.size>8*1024*1024)throw Error('Die Datei ist größer als 8 MB. Bitte wähle einen kürzeren Track.')
  if(!/\.gpx$/i.test(file.name))throw Error('Bitte wähle eine Datei mit der Endung .gpx.')
  const xml=await file.text();if(id!==revision)return
  local={...parseGPX(xml),name:name||'Meine Tour'}
  $('#mine').hidden=$('#forget').hidden=false
  $('#result').textContent=local.count.toLocaleString('de-DE')+' Punkte eingelesen. Die Datei bleibt auf deinem Gerät.'
  select(3);stage.scrollIntoView({block:'center',behavior:still()?'auto':'smooth'})
 }catch(e){$('#result').textContent=e.message}
}
$('#pick').onclick=()=>$('#gpx').click()
$('#gpx').onchange=e=>{openFile(e.target.files[0]);e.target.value=''}
function bridge(fn){try{const r=indexedDB.open('lh2gpx-web-v1');r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>db.close();if(!db.objectStoreNames.contains('bridge'))return db.close();fn(db)}}catch{}}
$('#forget').onclick=()=>{bridge(db=>{const t=db.transaction('bridge','readwrite');t.objectStore('bridge').delete('track');t.oncomplete=t.onabort=()=>db.close()});revision++;local=null;$('#mine').hidden=$('#forget').hidden=true;$('#result').textContent='Die eigene Tour wurde entfernt.';select(0)}
const upload=$('#upload')
upload.ondragover=e=>{e.preventDefault();upload.classList.add('drag')}
upload.ondragleave=()=>upload.classList.remove('drag')
upload.ondrop=e=>{e.preventDefault();upload.classList.remove('drag');openFile(e.dataTransfer.files[0])}

select(0)
// Aus der Karte übergebene Strecke: bleibt erhalten, bis eine neue kommt oder „Tour entfernen“.
if(new URLSearchParams(location.search).get('track')==='local')bridge(db=>{
 const t=db.transaction('bridge','readonly'),q=t.objectStore('bridge').get('track')
 t.oncomplete=t.onabort=()=>db.close()
 q.onsuccess=()=>{if(q.result?.xml)openFile(new File([q.result.xml],'Tour.gpx'),q.result.name)}
})
})()
