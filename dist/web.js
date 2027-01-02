'use strict'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],C=Core,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={bell:'M18 9a6 6 0 0 0-12 0c0 6-2 7-2 8h16c0-1-2-2-2-8ZM10 20.5h4',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',plus:'M4 12h16M12 4v16',heat:'M12 22c-9 0-11-8-5-14l1 5Q15 8 12 2c13 10 9 20 0 20z',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12h0v5M1 12h5m12 0h5',play:'M6 3v18l15-9Z',pause:'M7 4v16m10-16v16',close:'M5 5l14 14M5 19 19 5',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',route:'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h9M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',record:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',mountain:'M2 20 9 7l4 6 3-4 6 11ZM7.5 11l1.5 1.5L11 10',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',moon:'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18',spark:'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z',user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c1-4 4.5-6 8-6s7 2 8 6',walk:'M13 4.5a1.5 1.5 0 1 0 0-.01M10 21l2-6 3 3v3M9 11l3-3 3 3 3 1M12 8l-1 5',bike:'M9 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM23 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 17l4-8h6l4 8M9 9 7 5H5m10 4-3 8',car:'M3 17v-5l2-5h14l2 5v5zM3 12h18M7 17v2m10-2v2M7 14.5h1m8 0h1',train:'M6 3h12v13H6zM6 10h12M9 20l-2 2m8-2 2 2M9 13.5h.5m5 0h.5',bus:'M4 4h16v13H4zM4 11h16M7 17v3m10-3v3M7 14h1m8 0h1',plane:'M2 13l20-8-6 16-3-7zM13 14l9-9',boat:'M3 16l2 4h14l2-4zM12 4v12M12 4l6 9h-6',pin:'M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',home:'M3 11l9-7 9 7v10H3zM9 21v-6h6v6',check:'M5 12.5l4.5 4.5L19 7.5',cloud:'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18Z',live:'M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const modal=$('#modal'),body=$('#body'),close=()=>modal.close()
modal.addEventListener('close',()=>{if(!modal.open)body.innerHTML=''}) // „close“ kommt verspätet: Ein schon wieder geöffnetes Fenster behält seinen Inhalt
$('#close').onclick=close
function show(title,html){$('#heading').textContent=title;body.innerHTML=html;if(!$('#curtain').hidden)return;if(!modal.open){modal.showModal();modal.focus({preventScroll:true})}modal.scrollTop=0}
let toastId
function say(msg){const t=$('#toast');t.hidden=false;t.textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>t.hidden=true,5200)}
function fail(e){e=e instanceof Error?e:Error(String(e));if(modal.open){let p=document.createElement('p');p.className='error';p.textContent=e.message;body.prepend(p)}else say(e.message)}
window.addEventListener('unhandledrejection',e=>fail(e.reason))
let db,records=[],days=[],cfg={unit:'km',gap:10,mode:'Zu Fuß',zones:[],radius:0,areas:[],motion:true,timezone:'local',theme:'system',range:'30',realTerrain:true,weather3d:true,online:true,layer:'vector',memory:true,noticeMemory:true,noticeMonth:true,hideOutliers:true,roads:true},log=[],selected=null,scope=null,selectedDay=null,year='',filter={},mapFilter={kind:'all',source:'all',limit:30},page=0,historyAll=false
function openDB(){return new Promise((ok,no)=>{const r=indexedDB.open('lh2gpx-web-v1',3)
 r.onupgradeneeded=()=>{
  ['routes','prefs','photos','pending','bridge','journal','gps','stats','geometry','gallery','queued'].forEach(n=>{if(!r.result.objectStoreNames.contains(n))r.result.createObjectStore(n)})
  const routes=r.transaction.objectStore('routes')
  for(const name of ['day','source','kind','start'])if(!routes.indexNames.contains(name))routes.createIndex(name,name)
 }
 r.onblocked=()=>say('Bitte ältere LH2GPX-Tabs schließen und neu laden.');r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();ok()};r.onerror=()=>no(r.error)})}
function tx(names,write,fn){return new Promise((ok,no)=>{const t=db.transaction(names,write?'readwrite':'readonly')
 t.onabort=()=>no(t.error||Error('Speichern abgebrochen.'));let out;try{out=fn(n=>t.objectStore(n))}catch(e){t.abort();no(e);return}t.oncomplete=()=>ok(out?.result)})}
const get=(k,s='prefs')=>tx(s,false,o=>o(s).get(k)),put=(k,v,s='prefs')=>tx(s,true,o=>o(s).put(v,k)),readAll=s=>tx(s,false,o=>o(s).getAll()),save=()=>put('settings',cfg)
const num=(n,d=1)=>n.toLocaleString('de-DE',{maximumFractionDigits:d}).replace(/^-(0(,0*)?)$/,'$1'),dist=m=>num(m/(cfg.unit==='mi'?1609.344:1000),2)+' '+cfg.unit, date=s=>s?.includes('..')?s.split('..').map(date).join(' – '):/^\d{4}-/.test(s)?new Date(s+'T12:00Z').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):s,clock=t=>t!=null?cfg.timezone==='local'?new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZoneName:'short'}):new Date(t).toISOString().slice(11,16)+' UTC':'Ohne Zeit',sum=(list,key)=>list.reduce((v,r)=>v+r[key],0)
const demo=[]
function makeDemo(){
 const path=[[.32,.16],[.27,.23],[.25,.31],[.29,.36],[.23,.4],[.27,.51],[.31,.57],[.28,.6],[.34,.66],[.44,.68],[.48,.75],[.56,.74],[.62,.81],[.71,.78],[.72,.72],[.78,.66],[.7,.58],[.72,.51],[.63,.47],[.65,.39],[.57,.35],[.54,.27],[.46,.26],[.41,.2],[.32,.16]]
 const pts=[]
 for(let i=0;i<=480;i++){
  const j=Math.min(23,Math.floor(i/20)),f=i/20-j
  let [x,y]=path[j].map((v,k)=>v*(1-f)+path[j+1][k]*f+.006*Math.sin(f*12+j+k*4)*Math.sin(f*Math.PI))
  pts.push([47.4+y*.076,11+x*.133,Date.UTC(2026,5,16,7)+i*26000,Math.round(1130+455*Math.sin(i/480*Math.PI)**2+40*Math.sin(i/19))])
 }
 const r=C.record('track',pts,'Grünsee-Runde','Demo',null,null,0,'Wandern');r.id='demo';demo.push(r)
 for(let [i,name] of [[0,'Talstation'],[160,'Grünsee'],[240,'Seekopf']])demo.push({...C.record('visit',[pts[i]],name,'Demo'),id:'demo'+i})
}
makeDemo()
/* Ohne Konto oder mit leerem Konto: zwei erfundene Beispieljahre statt der einen Runde, nur im Speicher dieser Seite.
   Auf der Landingpage erst beim Wechsel in die App. Klappt das Laden nicht, bleibt die Grünsee-Runde. */
let sampled=false
// Nur einmal laden, auch wenn Karte und Landingpage gleichzeitig danach fragen. Nach einem Fehler ist ein neuer Versuch möglich.
let demoYear=null
const loadDemoYear=()=>typeof DemoYear!=='undefined'?Promise.resolve():demoYear??=new Promise((ok,no)=>{const s=document.createElement('script');s.src='demo-year.js';s.onload=ok;s.onerror=()=>{demoYear=null;s.remove();no(Error('Beispieldaten fehlen.'))};document.head.append(s)})
async function sampleYears(){
 if(sampled||document.documentElement.classList.contains('landing-mode'))return
 try{
  await loadDemoYear()
  const list=await DemoYear.load(C.record);if(!sampled){demo.splice(0,demo.length,...list);sampled=true}
 }catch(e){console.warn(e)}
}
const SAMPLES=[['Stilfser Joch','Stilfser'],['Radtour ans Meer','Radtour'],['Golden Gate','Golden'],['Island','Südküste'],['Amalfiküste','Amalfi']]
function sampleNote(name){
 let n=$('#sampleNote');const on=!records.length&&sampled&&['start','tage','reisen','statistik','monat','jahr'].includes(name)
 if(!on){if(n)n.hidden=true;return}
 if(!n){n=document.createElement('aside');n.id='sampleNote';n.className='sample-note';n.setAttribute('aria-label','Beispieldaten');n.innerHTML='<span><b>Beispieljahre.</b> Alle Tage hier sind erfunden, die Wege und Höhen echt.</span>'+(Cloud.state()==='account'?'<button type="button" class="ui-btn ui-btn--primary ui-btn--sm" data-action="import">Daten importieren</button>':'<a class="ui-btn ui-btn--primary ui-btn--sm" href="login.html?next=%2F%23mehr">Eigene Wege ansehen</a>')}
 n.hidden=false;$('#'+name).before(n)
}
const current=()=>records.length?records:demo
Cloud.onupdate=()=>{if(typeof DaysPage==='object')DaysPage.hold();return reload(true)}
async function recompute(version=reloadVersion){const next=await cachedDays(current());if(version!==reloadVersion)return;days=next;if(!days.some(d=>d.day===selectedDay))selectedDay=days[0]?.day}
let reloadVersion=0
async function reload(keepHeight=false){
 const version=++reloadVersion
 if(keepHeight!==true)heightView.clear()
 const next=await Cloud.records().catch(e=>{if(version===reloadVersion)say(e.message);return []})
 if(!next.length&&!Cloud.failed())await sampleYears() // Bei einem Ausfall keine erfundenen Jahre: die könnte man für eigene halten.
 const history=await get('history')
 if(version!==reloadVersion)return
 records=next.map(r=>heightView.get(r.id)||r)
 log=history||[];page=0;await recompute(version)
 if(version!==reloadVersion)return
 // Gewählter Tag oder offene Reise bleiben auf der Karte, wenn ältere Jahre nachladen. Sonst spränge sie auf die letzten 30 Tage.
 const keep=keepHeight===true?scope:null,was=selected?.id;selected=null;scope=null
 if(keep?.includes('..')){scope=keep;selected=Trips.record(keep)}
 else{const d=days.find(d=>d.day===keep);if(d){scope=keep;selected=d.items.find(r=>r.id===was)||null}}
 // Erster Start: auf heute fokussieren (sonst den letzten Tag mit Daten) und hinfliegen. Noch einmal, sobald nach den Beispielen eigene Daten da sind.
 const own=records.length?'own':'demo'
 if(days.length&&firstFocus!=='own'&&firstFocus!==own&&!scope?.includes('..')){firstFocus=own;const t=new Date(),k=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0'),ds=dated();const d=ds.find(x=>x.day===k)||ds.reduce((a,b)=>!a||b.day>a.day?b:a,null);const first=!records.length&&sampled&&DemoYear.best(demo,'Stilfser');if(first)scope=first.day;else if(d)scope=d.day;if(scope)flyNext=true}
 // Nicht zwischen Drücken und Loslassen neu aufbauen, sonst geht der Klick verloren (höchstens 5 s warten).
 if(pressing)await Promise.race([pressing,new Promise(ok=>setTimeout(ok,5000))])
 if(version===reloadVersion)render()}
let pressing=null
addEventListener('pointerdown',()=>{pressing=new Promise(ok=>{const up=()=>{for(const t of ['pointerup','pointercancel'])removeEventListener(t,up,true);pressing=null;setTimeout(ok)};for(const t of ['pointerup','pointercancel'])addEventListener(t,up,true)})},true)
let firstFocus='',flyNext=false
const ll=p=>[p[1],p[0]],emptyFC={type:'FeatureCollection',features:[]},trackIndex=new Map()
let viewSet=false,popup=null,liveParts=[]
// Ohne WebGL 2 (alte Geräte, abgeschaltete Grafikbeschleunigung) wirft MapLibre beim Anlegen. Dann tritt ein
// Platzhalter an die Stelle der Karte: Liste, Tage, Statistik, Import und Export laufen weiter, „ready“ bleibt offen.
let mapOff=false
function noMap(){
 mapOff=true;document.documentElement.classList.add('no-map')
 const el=document.createElement('div'),off=()=>false,part=new Proxy({},{get:()=>off}),center=()=>new maplibregl.LngLat(10,51)
 const known={getContainer:()=>document.querySelector('#map'),getCanvas:()=>el,getCanvasContainer:()=>el,getCenter:center,unproject:center,
  getZoom:()=>4,getMinZoom:()=>1,getMaxZoom:()=>18,getBearing:()=>0,getPitch:()=>0,getPixelRatio:()=>1,project:()=>({x:0,y:0}),
  getBounds:()=>new maplibregl.LngLatBounds([5,47],[15,55]),getStyle:()=>({sources:{},layers:[]}),getPadding:()=>({top:0,left:0,right:0,bottom:0}),
  queryRenderedFeatures:()=>[],querySourceFeatures:()=>[]}
 for(const k of ['touchZoomRotate','touchPitch','dragRotate','dragPan','scrollZoom','keyboard'])known[k]=part
 const map=new Proxy(known,{get:(o,k)=>k in o?o[k]:typeof k!=='string'||k==='then'?undefined:/^(get|query|has|is|loaded|are|cameraFor)/.test(k)?()=>undefined:()=>map})
 return map
}
function createMap(){try{return new maplibregl.Map({container:'map',
  transformRequest:url=>url.startsWith(location.origin+'/api/v1/map/')?{url,headers:{'X-Web1':'1'},credentials:'same-origin'}:{url},
  style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#e7efe4'}}]},center:[10,51],zoom:4,minZoom:1,maxZoom:18,maxPitch:82,attributionControl:false,canvasContextAttributes:{antialias:!navigator.webdriver||localStorage.getItem('lh2gpx-rich')==='force'},pixelRatio:typeof Tier==='object'?Tier.pixelRatio():undefined,maxTileCacheSize:typeof Tier==='object'?(Tier.level()===0?32:Tier.level()===1?64:140):(matchMedia('(pointer:coarse)').matches?64:140),dragRotate:false,pitchWithRotate:false,locale:{'Map.Title':'Karte. Pfeiltasten verschieben, Plus und Minus zoomen','NavigationControl.ZoomIn':'Vergrößern','NavigationControl.ZoomOut':'Verkleinern'}})}catch(e){console.warn(e);dispatchEvent(new CustomEvent('lh2gpx-error',{detail:e}));return noMap()}}
const map=createMap()
map.touchZoomRotate.disableRotation()
if(!mapOff)CamGuard.install(map)
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
// MapLibre opens the compact attribution until the first drag. On phones the
// open box covers the locator buttons, so fold it after it was visible for 5 s.
{let seen=null;map.on('idle',function fold(){const c=document.querySelector('#map .maplibregl-ctrl-attrib.maplibregl-compact-show');if(!c||!matchMedia('(max-width:840px),(max-width:1000px) and (max-height:500px)').matches)return
 seen??=setTimeout(()=>{if(c.classList.contains('maplibregl-compact-show'))c.querySelector('.maplibregl-ctrl-attrib-button')?.click();map.off('idle',fold)},5000)})}
const setData=(id,f)=>map.getSource(id)?.setData(Array.isArray(f)?{type:'FeatureCollection',features:f}:f)
const pointFeature=p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:ll(p)}})
const setMarker=p=>setData('replay',pointFeature(p)),clearMarker=()=>setData('replay',[])
const drawLive=()=>setData('live',{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:liveParts}})
function showPopup(p,html){if(mapOff)return null;popup?.remove();popup=new maplibregl.Popup({maxWidth:'260px'}).setLngLat(ll(p)).setHTML(html).addTo(map);return popup}
function clearOverlays(){if(typeof clearAccountHeat==='function')clearAccountHeat();for(const id of ['tracks','pts','heat','replay'])setData(id,[])}
function initLayers(){
 for(const id of ['tracks','pts','heat','replay','live','loc'])map.addSource(id,{type:'geojson',data:emptyFC})
 const round={'line-cap':'round','line-join':'round'}
 map.addLayer({id:'heat',type:'heatmap',source:'heat',paint:{'heatmap-weight':['to-number',['get','w'],1],'heatmap-intensity':['interpolate',['linear'],['zoom'],0,.6,15,2.2],'heatmap-radius':['interpolate',['linear'],['zoom'],0,5,9,14,15,30],'heatmap-opacity':.85,'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(47,199,230,0)',.2,'rgba(47,199,230,.5)',.45,'#35e08a',.7,'#e6e035',.88,'#f49a39',1,'#e4452f']}})
 map.addLayer({id:'trk-halo',type:'line',source:'tracks',filter:['==',['get','sel'],1],layout:round,paint:{'line-color':'#ffffff','line-width':9}})
 map.addLayer({id:'trk',type:'line',source:'tracks',filter:['==',['get','dash'],0],layout:{...round,'line-sort-key':['get','sel']},paint:{'line-color':'#4379a3','line-width':3}})
 map.addLayer({id:'trk-dash',type:'line',source:'tracks',filter:['==',['get','dash'],1],layout:{'line-join':'round',visibility:cfg.googleLines?'visible':'none'},paint:{'line-color':'#4379a3','line-width':3,'line-dasharray':[2,2.5]}})
 map.addLayer({id:'pts',type:'circle',source:'pts',paint:{'circle-radius':3,'circle-color':'#0c6341'}})
 map.addLayer({id:'live',type:'line',source:'live',layout:round,paint:{'line-color':'#db492c','line-width':5}})
 map.addLayer({id:'replay',type:'circle',source:'replay',paint:{'circle-radius':8,'circle-color':'#1673f4','circle-stroke-color':'#ffffff','circle-stroke-width':3}})
 map.addLayer({id:'loc',type:'circle',source:'loc',paint:{'circle-radius':8,'circle-color':'#246ee3','circle-stroke-color':'#ffffff','circle-stroke-width':3}})
 const hit=e=>{const r=trackIndex.get(e.features?.[0]?.properties.id);if(r)pick(r)}
 for(const id of ['trk','trk-dash']){map.on('click',id,hit);map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',id,()=>map.getCanvas().style.cursor='')}
 drawLive()
}
const ready=new Promise(ok=>map.once('load',()=>{initLayers();ok()}))
let heat=false,bounds,active=[],timer=0,marker,percent=0,rate=1,playing=false,series=[],shown,visits=[],visibleCount=30
function latlon(p){return [p[0],p[1]]}
const MODES={walking:'Zu Fuß',on_foot:'Zu Fuß',walk:'Zu Fuß',running:'Laufen',hiking:'Wandern',cycling:'Fahrrad',on_bicycle:'Fahrrad',in_passenger_vehicle:'Auto',in_vehicle:'Fahrzeug',driving:'Auto',in_car:'Auto',in_taxi:'Taxi',motorcycling:'Motorrad',in_bus:'Bus',in_train:'Zug',in_subway:'U-Bahn',in_tram:'Straßenbahn',in_ferry:'Fähre',boating:'Boot',sailing:'Segeln',kayaking:'Kajak',flying:'Flug',in_cable_car:'Seilbahn',in_gondola_lift:'Gondel',skiing:'Ski',snowboarding:'Snowboard',skating:'Skaten',swimming:'Schwimmen',horseback_riding:'Reiten',in_wheelchair:'Rollstuhl',still:'Stillstand',unknown_activity_type:'Unbekannt',unknown:'Unbekannt',zu_fuß:'Zu Fuß'}
const PLACES={unknown:'Aufenthalt',home:'Zuhause',inferred_home:'Zuhause',work:'Arbeit',inferred_work:'Arbeit',searched_address:'Gesuchte Adresse',aliased_location:'Gespeicherter Ort'}
const modeKey=s=>String(s||'').trim().toLowerCase().replace(/[\s-]+/g,'_')
const modeName=s=>MODES[modeKey(s)]||String(s||'')
function label(r){
 if(r.title)return r.title // vom Nutzer vergeben, auf allen Geräten gleich
 if(r.kind==='visit')return PLACES[modeKey(r.name)]||r.name||'Aufenthalt'
 if(r.kind==='activity')return modeName(r.mode||r.name)||'Aktivität'
 if(r.mode)return modeName(r.mode)
 return r.name==='Zeitachsenpfad'?'Zeitachse':r.name||'Track'
}
function modeIcon(r){
 if(r.kind==='visit'){const k=modeKey(r.name);return /home/.test(k)?'home':'pin'}
 const k=modeKey(r.mode||(r.kind==='activity'?r.name:''))
 if(/walk|foot|run|hik|wander|fuß/.test(k))return 'walk'
 if(/cycl|bicycle/.test(k))return 'bike'
 if(/train|subway|tram/.test(k))return 'train'
 if(/bus/.test(k))return 'bus'
 if(/fly/.test(k))return 'plane'
 if(/ferry|boat|sail|kayak/.test(k))return 'boat'
 if(/vehicle|car|driv|taxi|motor/.test(k))return 'car'
 return 'route'
}
const span=r=>r.start!=null?(r.end!=null&&r.end-r.start>=60000?clock(r.start).replace(/ \S+$/,'')+'–'+clock(r.end):clock(r.start)):'Ohne Zeit'
const RANGES=[['today','Heute'],['7','7 Tage'],['30','30 Tage'],['90','90 Tage'],['365','1 Jahr'],['all','Alle']]
const dated=()=>days.filter(d=>d.day!=='Undatiert')
function period(){
 const r=cfg.range||'30'
 if(r==='all')return days
 if(r==='today'){const t=new Date(),k=t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0');return dated().filter(d=>d.day===k)}
 if(r.includes('..')){const [a,b]=r.split('..');return dated().filter(d=>d.day>=a&&d.day<=b)}
 const last=dated()[0]?.day;if(!last)return days
 const from=new Date(Date.parse(last+'T00:00:00Z')-(+r-1)*864e5).toISOString().slice(0,10)
 return dated().filter(d=>d.day>=from)
}
function periodTitle(){const r=cfg.range||'30';if(r==='all')return 'Alle Daten';if(r==='today')return 'Heute';if(r.includes('..')){const [a,b]=r.split('..'),y=a.slice(0,4);if(a===y+'-01-01'&&b===y+'-12-31')return y;if(a.endsWith('-01')&&a.slice(0,7)===b.slice(0,7)&&+b.slice(8)===new Date(Date.UTC(y,+a.slice(5,7),0)).getUTCDate())return new Date(a+'T12:00Z').toLocaleDateString('de-DE',{month:'long',year:'numeric',timeZone:'UTC'});return a===b?date(a):date(a)+' – '+date(b)}return (RANGES.find(x=>x[0]===r)?.[1]||r+' Tage').replace(/^/,'Letzte ').replace('Letzte 1 Jahr','Letztes Jahr')}
function periodNote(ds){const d=ds.filter(x=>x.day!=='Undatiert').map(x=>x.day).sort();return ds.length+(ds.length===1?' Tag':' Tage')+' mit Daten'+(d.length?' · '+(d[0]===d.at(-1)?date(d[0]):date(d[0])+' – '+date(d.at(-1))):'')}
async function setRange(r){cfg.range=r;scope=null;selected=null;visibleCount=30;await save();drawMap()}
function rangeDialog(){
 const ds=dated(),first=ds.at(-1)?.day||'',last=ds[0]?.day||'',cur=(cfg.range||'').includes('..')?cfg.range.split('..'):[first,last]
 const years=[...new Set(ds.map(d=>d.day.slice(0,4)))].map(y=>{const yd=ds.filter(d=>d.day.startsWith(y));return '<button class="range-year" data-y="'+y+'"><b>'+y+'</b><small>'+yd.length+(yd.length===1?' Tag':' Tage')+' · '+dist(sum(yd,'m'))+'</small></button>'}).join('')
 show('Zeitraum','<p>'+(ds.length?'Daten vorhanden vom '+date(first)+' bis '+date(last)+'.':'Noch keine datierten Daten.')+'</p><div class="grid two"><label>Von<input type="date" id="rgFrom" min="'+first+'" max="'+last+'" value="'+esc(cur[0])+'"></label><label>Bis<input type="date" id="rgTo" min="'+first+'" max="'+last+'" value="'+esc(cur[1])+'"></label></div><div class="row wrap gap-s"><button id="rgApply" class="ui-btn ui-btn--primary">Zeitraum anzeigen</button><button class="ui-btn ui-btn--secondary" id="rgAll">Alle Daten</button></div>'+(years?'<h3>Nach Jahr</h3><div class="range-years">'+years+'</div>':''))
 $('#rgApply').onclick=()=>{let a=$('#rgFrom').value||first,b=$('#rgTo').value||last;if(a>b)[a,b]=[b,a];close();setRange(a+'..'+b)}
 $('#rgAll').onclick=()=>{close();setRange('all')}
 for(const b of all('.range-year'))b.onclick=()=>{close();setRange(b.dataset.y+'-01-01..'+b.dataset.y+'-12-31')}
}
function periodBar(){const r=cfg.range||'30',custom=r.includes('..')
 return '<div class="period" role="group" aria-label="Zeitraum">'+RANGES.map(([k,t])=>'<button class="seg" data-range="'+k+'" aria-pressed="'+(r===k)+'">'+t+'</button>').join('')+'<button class="seg seg-live" id="rangeLive" aria-pressed="'+(typeof Live!=='undefined'&&Live.state.on)+'"><i></i>Live</button><button class="seg" id="rangeCustom" aria-pressed="'+custom+'" aria-label="Eigener Zeitraum" title="Eigener Zeitraum">'+icon('calendar')+'<span>'+(custom?'Eigener':'Zeitraum')+'</span></button></div>'}
function chosen(){
 if(scope?.includes('..')){const r=Trips.record(scope);return r?[r]:[]}
 let items=scope?days.filter(d=>d.day===scope):period()
 return items.flatMap(d=>d.items.slice().sort((a,b)=>a.start-b.start)).filter(r=>(mapFilter.kind==='all'||r.kind===mapFilter.kind)&&(mapFilter.source==='all'||r.source===mapFilter.source))
}

// Keep fitted tracks clear of the floating controls (mapbar, player, locator),
// measured instead of fixed: on phones they cover almost half of the map.
function overlayPadding(){
 const g=$('#geo').getBoundingClientRect()
 if(!g.height)return {top:80,left:46,right:60,bottom:$('#player').hidden?60:164}
 const ds=$('#dayStrip'),bar=(ds&&!ds.hidden?ds:$('.mapbar')).getBoundingClientRect(),loc=$('.locator').getBoundingClientRect(),pl=$('#player')
 let top=Math.max(60,bar.bottom-g.top+18),right=Math.max(50,g.right-loc.left+14),left=40
 let bottom=!pl.hidden&&pl.offsetHeight?g.bottom-pl.getBoundingClientRect().top+18:56
 if(g.width<520)right=Math.min(right,70)
 const mem=g.width<840&&$('#memory')?.getBoundingClientRect();if(mem?.height)bottom=Math.max(bottom,g.bottom-mem.top+14)
 const room=g.height-top-bottom-90;if(room<0){top=Math.max(40,top+room/2);bottom=Math.max(40,bottom+room/2)}
 return {top,left,right,bottom}
}
function fitBounds(animated=false){
 if(bounds&&!bounds.isEmpty()){const anim=!!animated&&cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;map.fitBounds(bounds,{padding:overlayPadding(),maxZoom:15,animate:anim,duration:850},{refit:true})}else map.jumpTo({center:[10,51],zoom:4})
 viewSet=true;settle=bounds&&!bounds.isEmpty()?4:0;clearTimeout(settleTimer);settleTimer=setTimeout(fitTilted,3500)
}
/* In 3D rechnet MapLibre den Ausschnitt ohne Gelände. In den Bergen läge der Weg sonst halb außerhalb oder die Kamera klebte am Hang.
   Sobald alles geladen ist, prüft fitTilted, wo der Weg wirklich im Bild liegt, und rückt nach. Eine Berührung beendet das. */
let settle=0,settleTimer=0,spot=null
const here=()=>({c:map.getCenter(),z:map.getZoom(),b:map.getBearing(),p:map.getPitch()})
// Fährt etwas anderes die Kamera weg (Suche, Freiflug, Tastatur), bleibt sie dort. Kleine Schritte zählen zusammen.
function moved(e){
 if(e.refit||!spot){spot=here();return}
 if(!settle)return
 const n=here(),px=512*2**n.z/360
 if(Math.hypot(n.c.lng-spot.c.lng,n.c.lat-spot.c.lat)*px>8||Math.abs(n.z-spot.z)>.05||Math.abs(n.b-spot.b)>2||Math.abs(n.p-spot.p)>2)settle=0
}
function fitTilted(){
 if(!settle||heat||map.getPitch()<5||map.isMoving()||!map.getTerrain?.()||$('#karte').hidden)return
 const box=map.getContainer(),pad=overlayPadding(),W=box.clientWidth,H=box.clientHeight,pts=[],n=active.reduce((a,r)=>a+r.pts.length,0),step=Math.max(1,Math.ceil(n/400));let k=0
 for(const r of active)for(const p of r.pts)if(!(k++%step))pts.push(map.project(ll(nearMap(p))))
 if(!pts.length||pts.some(p=>!Number.isFinite(p.x+p.y))){settle=0;return}
 settle--
 const x0=Math.min(...pts.map(p=>p.x)),x1=Math.max(...pts.map(p=>p.x)),y0=Math.min(...pts.map(p=>p.y)),y1=Math.max(...pts.map(p=>p.y)),w=Math.max(60,W-pad.left-pad.right),h=Math.max(60,H-pad.top-pad.bottom)
 const f=Math.min(w/Math.max(1,x1-x0),h/Math.max(1,y1-y0)),dx=(x0+x1)/2-(pad.left+w/2),dy=(y0+y1)/2-(pad.top+h/2)
 if(f>=.97&&x0>=pad.left-6&&x1<=W-pad.right+6&&y0>=pad.top-6&&y1<=H-pad.bottom+6){settle=0;return}
 // Nur verkleinern, nie heranrücken: nahe am Hang ist der Maßstab zu ungenau. Höchstens zwei Stufen je Schritt.
 const zoom=map.getZoom()+Math.max(-2,Math.min(0,Math.log2(f*.96))),calm=!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches
 map.easeTo({center:map.unproject([W/2+Math.max(-W,Math.min(W,dx)),H/2+Math.max(-H*.4,Math.min(H*.4,dy))]),zoom,duration:calm?0:700},{refit:true})
 clearTimeout(settleTimer);settleTimer=setTimeout(fitTilted,calm?150:900)
}
ready.then(()=>{if(!map?.on)return;map.on('idle',fitTilted);map.on('moveend',moved);for(const t of ['mousedown','touchstart','wheel','dragstart','rotatestart','pitchstart'])map.on(t,e=>{if(e.originalEvent)settle=0})})
$('#fit').onclick=()=>fitBounds(true)
$('#heat').onclick=e=>{heat=!heat;e.currentTarget.setAttribute('aria-pressed',heat);drawMap(false)}
function pick(r){if(!r)return;mapFilter.kind=mapFilter.source='all';scope=r.day;selected=days.flatMap(d=>d.items).find(x=>x.id===r.id)||days.flatMap(d=>d.items).find(x=>x.originalId===r.id)||r;scope=selected.day;visibleCount=30;if(location.hash!=='#karte')location.hash='karte';else drawMap();window.scrollTo(0,0)}
function item(r){const k=r.kind==='visit'?'visit':r.kind==='activity'?'activity':'track'
 return '<button class="item k-'+k+' '+(r===selected?'selected':'')+'" data-key="'+r.id+'">'+icon(modeIcon(r))+'<span class="grow"><b>'+esc(label(r))+'</b><small>'+span(r)+' · '+esc(r.source)+(r.kind==='activity'?' · geschätzt':'')+'</small></span><span class="end">'+(r.kind==='visit'?(r.end!=null&&r.start!=null&&r.end-r.start>=60000?dur(r.end-r.start):'Ort'):dist(r.m))+'</span></button>'}
const dur=ms=>{const m=Math.round(ms/60000);return m<60?m+' min':Math.floor(m/60)+' h '+(m%60?String(m%60).padStart(2,'0')+' min':'')}
const tiny=r=>r.kind==='track'&&!r.mode&&(r.m||0)<20
// Kleine Routen-Silhouette des längsten Tracks eines Tages
const glyphs=new WeakMap()
function dayGlyph(d){
 if(glyphs.has(d))return glyphs.get(d)
 const r=d.items.filter(x=>x.kind==='track'&&x.pts?.length>1).sort((a,b)=>(b.m||0)-(a.m||0))[0]
 let out=icon('calendar')
 if(r){const step=Math.max(1,Math.floor(r.pts.length/40)),q=r.pts.filter((_,i)=>i%step===0);let a=Infinity,b=-Infinity,c=Infinity,e=-Infinity
  for(const p of q){a=Math.min(a,p[0]);b=Math.max(b,p[0]);c=Math.min(c,p[1]);e=Math.max(e,p[1])}
  const k=Math.cos((a+b)/2*Math.PI/180),s=Math.max((e-c)*k,b-a)||1e-6
  const pts=q.map(p=>[(12+((p[1]-(c+e)/2)*k)/s*16).toFixed(1),(12-((p[0]-(a+b)/2))/s*16).toFixed(1)])
  out='<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><polyline pathLength="100" points="'+pts.join(' ')+'" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/><circle cx="'+pts[0][0]+'" cy="'+pts[0][1]+'" r="1.8" fill="currentColor"/><circle cx="'+pts.at(-1)[0]+'" cy="'+pts.at(-1)[1]+'" r="1.8" fill="var(--heat)"/></svg>'}
 glyphs.set(d,out);return out
}
function list(items){
 const totals=new Map()
 for(const r of items){
  const day=totals.get(r.day)||{count:0,metres:0}
  day.count++
  if(r.kind!=='visit')day.metres+=r.m||0
  totals.set(r.day,day)
 }
 let out='',last=null
 for(const r of items){
  if(r.day!==last){
   last=r.day
   const {count,metres}=totals.get(last)
   out+='<div class="day-head"><b>'+date(last)+'</b><small>'+count+(count===1?' Eintrag':' Einträge')+' · '+dist(metres)+'</small></div>'
  }
  out+=item(r)
 }
 return out
}
function wire(el){el.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>detail(days.flatMap(d=>d.items).find(r=>r.id===b.dataset.key)||current().find(r=>r.id===b.dataset.key)))}
function numbers(ds){return '<div class="numbers">'+[[dist(sum(ds,'m')),'Strecke'],[ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m':'–','Aufstieg'],[ds.length,ds.length===1?'Tag':'Tage'],[sum(ds,'visits'),'Aufenthalte']].map(([n,k])=>'<div><strong>'+n+'</strong><small>'+k+'</small></div>').join('')+'</div>'}
// Wer angemeldet ist, soll die Beispieldaten nicht für seine eigenen halten.
function intro(){
 if(Cloud.failed())return '<h2>Webkonto nicht erreichbar.</h2><p>Deine Daten lassen sich gerade nicht laden. Bis dahin siehst du ein Beispiel.</p><button class="ui-btn ui-btn--primary" id="cloudRetry">Erneut laden</button>'
 const text=Cloud.state()==='account'?'Dein Webkonto ist noch leer. Lade deine Google-Zeitachse, GPX-, FIT- oder KML-Datei hoch, dann erscheinen hier deine eigenen Wege.':'Melde dich an und lade deine Google-Zeitachse, GPX-, FIT- oder KML-Datei in dein Webkonto.'+(sampled?' Bis dahin probierst du alles mit zwei erfundenen Jahren auf echten Wegen aus.':'')
 return '<h2>Deine Wege.<br>In 3D.</h2><p>'+text+'</p><button class="ui-btn ui-btn--primary" data-action="import">Daten importieren</button>'
}
function side(){
 const ds=scope?.includes('..')?Trips.inside(scope):scope?days.filter(d=>d.day===scope):period(),shownItems=active.filter(r=>!tiny(r)),hidden=active.length-shownItems.length
 $('#side').innerHTML=(!records.length?'<div class="hero"><div class="relief"><canvas data-scene="side" aria-hidden="true"></canvas></div><span class="tag">Beispieldaten</span>'+intro()+'</div>'+(sampled?'<div class="sample-picks" role="group" aria-label="Beispieltage">'+SAMPLES.map(([t,n])=>{const r=DemoYear.best(demo,n);return r?'<button type="button" class="seg" data-sample="'+esc(r.id)+'" aria-pressed="'+(scope===r.day)+'">'+t+'</button>':''}).join('')+'<a class="seg" href="#reisen">Alle Reisen</a><a class="seg" href="#statistik">Statistik</a></div>'+(scope?'':periodBar()):''):'<div class="tag">Webkonto</div><h2>'+(scope?date(scope):'Meine Wege')+'</h2>'+(scope?'':periodBar())+'<p>'+(scope?'Ausgewählter Tag':periodNote(ds))+'</p><div class="relief-card"><div class="relief"><canvas data-scene="side" aria-hidden="true"></canvas></div><button type="button" class="rv-open" data-relief-big hidden aria-label="Relief in der Großansicht öffnen" title="Großansicht">'+icon('fit')+'</button><div class="caption"><b data-scene-name></b><span>'+icon('cube')+'3D · ziehen</span></div></div>')+
 (scope?'<button id="unscope" class="ui-btn ui-btn--secondary ui-btn--block">Alle Tage auf der Karte</button>':'')+numbers(ds)+
 (records.length&&!cfg.online?'<button class="ui-btn ui-btn--secondary ui-btn--block" id="tiles">Hintergrundkarte wählen</button>':'')+
 '<div class="row spread"><h3>Wege & Orte</h3><button class="ui-btn ui-btn--secondary ui-btn--sm" id="mapFilters">Filter</button><button class="ui-btn ui-btn--secondary ui-btn--sm" id="exportMap">GPX</button><button class="ui-btn ui-btn--secondary ui-btn--sm" data-share>Teilen</button></div>'+(selected?.cloud&&selected.kind==='track'?'<div class="row"><button class="ui-btn ui-btn--secondary ui-btn--sm" id="renameSel">Strecke umbenennen</button></div>':'')+'<div class="list">'+(shownItems.length?list(shownItems.slice(0,visibleCount)):'<div class="ui-empty"><strong class="ui-empty__title">Keine Einträge</strong><p>In diesem Zeitraum gibt es nichts. Wähle oben einen anderen Zeitraum.</p></div>')+'</div>'+(shownItems.length>visibleCount?'<button id="loadMore" class="ui-btn ui-btn--secondary ui-btn--block">Weitere '+Math.min(50,shownItems.length-visibleCount)+' anzeigen'+(shownItems.length-visibleCount>50?' · noch '+(shownItems.length-visibleCount):'')+'</button>':'')+(hidden?'<small class="hint">'+hidden+' Zeitachsenpfade unter 20 m ausgeblendet (auf der Karte sichtbar).</small>':'')+
 '<div class="row wrap gap"><a href="#tage">Tage öffnen</a><a href="tour.html">3D-Streckenlabor</a></div>'
 wire($('#side'));$('#mapFilters').onclick=mapFilterDialog;$('#exportMap').onclick=()=>exportDialog(active)
 if($('#renameSel'))$('#renameSel').onclick=()=>renameForm(selected,close)
 for(const b of all('[data-sample]'))b.onclick=()=>pick(demo.find(r=>r.id===b.dataset.sample))
 if($('#unscope'))$('#unscope').onclick=()=>{scope=null;selected=null;drawMap()}
 if($('#tiles'))$('#tiles').onclick=styles
 if($('#cloudRetry'))$('#cloudRetry').onclick=e=>{e.currentTarget.disabled=true;Cloud.clear();reload()}
 if($('#loadMore'))$('#loadMore').onclick=()=>{visibleCount+=50;side()}
 for(const b of all('[data-range]'))b.onclick=()=>setRange(b.dataset.range)
 if($('#rangeCustom'))$('#rangeCustom').onclick=rangeDialog
 if($('#rangeLive'))$('#rangeLive').onclick=()=>{if(Live.state.on)return Live.stop();location.hash='karte';Live.start(cfg.liveSource==='feed'?'feed':cfg.liveSource||'tracker')}
}
function stop(){playing=false;cancelAnimationFrame(timer);$('#play').innerHTML=icon('play');$('#play').setAttribute('aria-label','Abspielen')}
// Der Name gehört zur ganzen Aufnahme, also auch zu ihren Abschnitten an anderen Tagen.
function renameForm(r,done=()=>detail(r)){
 show('Strecke umbenennen','<form id="renameForm"><label>Name der Strecke<input id="trackName" maxlength="80" autocomplete="off" value="'+esc(r.title||'')+'"></label><small>Gilt im Webkonto und in den Apps. Leer lassen, um den Namen zu entfernen.</small><p id="renameState" role="status"></p><button class="ui-btn ui-btn--primary">Speichern</button></form>')
 $('#trackName').focus()
 $('#renameForm').onsubmit=async e=>{
  e.preventDefault();const name=$('#trackName').value.trim(),b=e.submitter||$('#renameForm button');b.disabled=true
  try{
   const q=await fetch('/api/v1/settings?tz='+encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC'),{method:'POST',headers:{'X-Web1':'1','Content-Type':'application/json'},body:JSON.stringify({names:[{track:r.cloud.track,name}]}),cache:'no-store'})
   if(!q.ok||!(await q.json()).renamed?.length)throw 0
   for(const x of new Set([r,...records,...days.flatMap(d=>d.items)]))if(x.cloud?.track===r.cloud.track&&x.kind==='track'){if(name)x.title=name;else delete x.title}
   render();done()
  }catch{b.disabled=false;$('#renameState').textContent='Der Name konnte nicht gespeichert werden. Bitte später noch einmal versuchen.'}
 }
}
function detail(r){
 const p=r.pts[0]
 show('Details','<div class="tag">'+date(r.day)+' · '+esc(r.source)+'</div><h2>'+esc(label(r))+'</h2><p>'+clock(r.start)+' – '+clock(r.end)+'</p><p>'+dist(r.m)+' · '+num(r.count||r.pts.length)+' Punkte · '+num(r.up,0)+' m Aufstieg</p><p>'+p[0].toFixed(5)+', '+p[1].toFixed(5)+'</p>'+(r.kind==='activity'?'<p>Gestrichelte Verbindung aus Aktivitätsdaten. Kein GPS-Track.</p>':'')+'<div class="row wrap"><button id="focus" class="ui-btn ui-btn--primary">Auf Karte</button><button class="ui-btn ui-btn--secondary" id="single">GPX prüfen</button>'+(records.length?'<button class="ui-btn ui-btn--secondary" id="zone">Privatzone hier</button><button id="remove" class="ui-btn ui-btn--danger">Entfernen</button>':'')+'</div>')
 $('#focus').onclick=()=>{close();pick(r)}
 if(r.cloud){
  $('#remove')?.remove()
  if(r.kind==='track'){
   const n=document.createElement('button');n.className='ui-btn ui-btn--secondary';n.id='rename';n.textContent='Umbenennen'
   $('#focus').parentNode.append(n);n.onclick=()=>renameForm(r)
  }
  if(r.kind==='track'&&r.cloud.segment!=null){
   const b=document.createElement('button');b.className='ui-btn ui-btn--secondary';b.textContent='GPS-Qualität'
   $('#focus').parentNode.append(b);b.onclick=()=>qualityView(r)
  }
 }
 $('#single').onclick=()=>exportDialog([r])
 if($('#zone'))$('#zone').onclick=()=>zoneForm(p)
 if($('#remove'))$('#remove').onclick=async()=>{if(confirm(r.originalId?'Den ganzen Weg löschen? Das betrifft auch Abschnitte an anderen Tagen.':'Diesen Eintrag lokal löschen?')){await tx(['routes','geometry'],true,o=>{o('routes').delete(r.originalId||r.id);o('geometry').delete(r.originalId||r.id)});close();await reload()}}
}
async function qualityView(r){
 show('GPS-Qualität','<p id="qualityStatus" role="status">Messungen werden analysiert …</p><canvas id="qualityRoute" width="640" height="360" style="width:100%;height:auto;background:#182722;border-radius:12px" aria-label="Originalstrecke und aufbereitete Strecke"></canvas><div class="row wrap"><label><input id="qualityOriginal" type="checkbox" checked> Original (hellblau)</label><label><input id="qualityDerived" type="checkbox" checked> Aufbereitet (grün)</label><label><input id="qualityFlags" type="checkbox" checked> Hinweise (orange)</label></div><p id="qualityNotes"></p>')
 const status=$('#qualityStatus'),canvas=$('#qualityRoute')
 try{
  const c=r.cloud
  const res=await fetch('/api/v1/tracks/'+encodeURIComponent(c.track)+'?quality=true&segment='+c.segment+'&first='+c.first+'&last='+c.last,{cache:'no-store',redirect:'error',headers:{'X-Web1':'1'},signal:AbortSignal.timeout(30000)})
  if(!res.ok)throw Error(res.status===413?'Dieser Abschnitt ist zu groß (maximal 50.000 Punkte).':'Analyse konnte nicht geladen werden.')
  const data=await res.json()
  if(!status.isConnected||!modal.open)return
  const q=data.summary
  status.textContent=num(q.points)+' Punkte · '+num(q.low_accuracy)+' ungenau · '+num(q.high_acceleration)+' Beschleunigungshinweise · '+num(q.high_speed)+' hohe Geschwindigkeiten · '+num(q.visits)+' erkannte Aufenthalte'
  $('#qualityNotes').textContent='Hinweise, keine Löschregeln. '+num(q.accuracy_known)+' Punkte mit Genauigkeitswert. Fehlende Höhen ggf. aus Geländedaten. '+(data.smoothing?'Aufbereitete Strecke lokal bis 10 m geglättet.':'Positionsglättung bei Privatzonen deaktiviert.')+' Keine Straßenanpassung. Schematische Streckenansicht, keine Basiskarte.'
  const all=data.groups.flat()
  if(!all.length)return
  const ref=all[0].original[1],x=p=>((p[1]-ref+540)%360-180)*Math.max(.01,Math.cos(all[0].original[0]*Math.PI/180))
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity
  for(const p of all)for(const v of [p.original,p.derived]){
   xmin=Math.min(xmin,x(v));xmax=Math.max(xmax,x(v));ymin=Math.min(ymin,v[0]);ymax=Math.max(ymax,v[0])
  }
  const scale=Math.min(600/Math.max(1e-8,xmax-xmin),320/Math.max(1e-8,ymax-ymin))
  const pos=p=>[320+(x(p)-(xmin+xmax)/2)*scale,180-(p[0]-(ymin+ymax)/2)*scale]
  function paint(){
   const ctx=canvas.getContext('2d');ctx.clearRect(0,0,640,360)
   for(const [key,color,id] of [['original','#b5ddff','qualityOriginal'],['derived','#79e0a9','qualityDerived']]){
    if(!$('#'+id).checked)continue
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=key==='original'?4:2
    for(const g of data.groups){
     ctx.beginPath();g.forEach((p,i)=>{const [a,b]=pos(p[key]);if(i)ctx.lineTo(a,b);else ctx.moveTo(a,b)});ctx.stroke()
     if(g.length===1){const [a,b]=pos(g[0][key]);ctx.fillRect(a-2,b-2,4,4)}
    }
   }
   if($('#qualityFlags').checked){ctx.fillStyle='#ffae70';for(const p of all)if(p.flags.length){const [a,b]=pos(p.original);ctx.fillRect(a-2,b-2,4,4)}}
  }
  for(const id of ['qualityOriginal','qualityDerived','qualityFlags'])$('#'+id).onchange=paint
  paint()
 }catch(e){if(status.isConnected)status.textContent=e.message}
}
function download(blob,name){let link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
function exportDialog(items){
 const dates=items.map(r=>r.day).filter(d=>d!=='Undatiert').sort()
 show('Export prüfen','<div class="grid"><label>Format<select id="format"><option value="gpx">GPX</option><option value="kml">KML (Google Earth)</option><option value="geojson">GeoJSON</option></select></label></div><div class="grid"><label>Von<input type="date" id="from" value="'+(dates[0]||'')+'"></label><label>Bis<input type="date" id="to" value="'+(dates.at(-1)||'')+'"></label></div><label class="row"><input id="undated" type="checkbox" checked>Undatierte einbeziehen</label><label class="row"><input id="includeEstimates" type="checkbox">Geschätzte Höhen übernehmen</label><p>Endpunktschutz · '+cfg.radius+' m · '+cfg.zones.length+' Privatzonen</p><div id="preview"></div><div class="row wrap"><button class="ui-btn ui-btn--primary" id="saveFile">Datei sichern</button><button class="ui-btn ui-btn--secondary" id="share">Teilen</button><button class="ui-btn ui-btn--secondary" id="protection">Schutz ändern</button></div>')
 let file,generation=0
 async function preview(){
  const id=++generation,button=$('#saveFile');button.disabled=true;$('#share').hidden=true
  const a=$('#from').value,b=$('#to').value
  let list=items.filter(r=>r.day==='Undatiert'?$('#undated').checked:(!a||r.day>=a)&&(!b||r.day<=b))
  const fmt=$('#format').value,fmtName=fmt.toUpperCase()
  const pBox=$('#preview');pBox.replaceChildren()
  const prog=typeof LH2GPXKit!=='undefined'&&LH2GPXKit.progress?LH2GPXKit.progress({
   title:'Export wird vorbereitet ('+fmtName+')',
   steps:['1. Originalpunkte','2. Datenschutz','3. '+fmtName+' erzeugen'],
   phase:0,ratio:0.05,
   detail:'Lade '+list.length+' Abschnitte in voller Auflösung …',
   meta:[['Abschnitte','0 / '+list.length],['Format',fmtName]]
  }):null
  if(prog)pBox.append(prog.el);else pBox.textContent='Originalpunkte werden geladen …'
  const out=C.exportXML([],cfg.zones,cfg.radius),parts=[out.xml.slice(0,-6)]
  list.sort((a,b)=>(b.kind==='visit')-(a.kind==='visit')||a.source.localeCompare(b.source)||a.name.localeCompare(b.name)||(a.start??0)-(b.start??0))
  let carry=null
  function emit(r){
   const data=$('#includeEstimates').checked?r:{...r,pts:r.pts.map(p=>p[4]==='GLO-30'||p[4]==='GLO-90'?[...p.slice(0,3),null]:p)}
   const result=C.exportXML([data],cfg.zones,cfg.radius)
   out.count+=result.count;out.dropped+=result.dropped
   const xml=result.xml.slice(out.xml.length-6,-6)
   if(xml)parts.push(new Blob([xml]))
  }
  try{
   for(let i=0;i<list.length;i+=8){
    const rows=await Promise.all(list.slice(i,i+8).map(loadRoute))
    if(id!==generation||button!==$('#saveFile')||!modal.open)return
    const merged=C.stitch(carry?[carry,...rows]:rows)
    carry=merged.at(-1)?.kind==='track'?merged.pop():null
    for(const r of merged)emit(r)
    const doneCnt=Math.min(list.length,i+8)
    prog?.update({
     phase:doneCnt<list.length?0:1,
     ratio:0.08+(doneCnt/Math.max(1,list.length))*0.72,
     detail:doneCnt<list.length?'Lade Originalpunkte und prüfe Privatzonen ('+doneCnt+' / '+list.length+') …':'Wende Endpunktschutz & Privatzonen an …',
     meta:[['Abschnitte',doneCnt+' / '+list.length],['Punkte',num(out.count)],['Ausgelassen',num(out.dropped)]]
    })
   }
   if(carry)emit(carry)
   parts.push('</gpx>')
   prog?.update({phase:2,ratio:0.88,detail:'Erzeuge '+fmtName+'-Datei aus '+num(out.count)+' Punkten …',meta:[['Punkte',num(out.count)],['Format',fmtName]]})
   file=fmt==='gpx'?new File(parts,'LH2GPX.gpx',{type:'application/gpx+xml'})
    :new File([C.convertGPX(await new Blob(parts).text(),fmt)],'LH2GPX.'+fmt,{type:fmt==='kml'?'application/vnd.google-earth.kml+xml':'application/geo+json'})
   if(id!==generation)return
   const kb=file.size>=1048576?num(file.size/1048576,2)+' MiB':num(file.size/1024,1)+' KiB'
   $('#preview').innerHTML='<div class="card"><strong>'+num(out.count)+' Punkte</strong> · '+num(out.dropped)+' ausgelassen · '+kb+'<p>'+(out.protect?'Orte, Namen, Zeiten und Höhen entfernt. Übrige Koordinaten bleiben sichtbar.':'Ohne Schutz. Genaue Koordinaten, Namen, Zeiten und Höhen können enthalten sein.')+'</p><small>Einzelne Punkte und Verbindungen ohne aufgezeichneten Weg lassen wir aus.</small></div><br>'
   $('#saveFile').disabled=!out.count;$('#share').hidden=!out.count||!navigator.canShare?.({files:[file]})
  }catch(err){
   if(id!==generation)return
   prog?.fail(err?.message||'Originalpunkte konnten nicht geladen werden.')
   if(!prog)$('#preview').innerHTML='<p class="error">'+esc(err?.message||'Export fehlgeschlagen.')+'</p>'
  }
 }
 body.querySelectorAll('input,select').forEach(i=>i.onchange=preview);preview()
 $('#saveFile').onclick=()=>download(file,file.name)
 $('#share').onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')fail(e)})
 $('#protection').onclick=()=>{close();location.hash='mehr'}
}
function areaForm(){let b=map.getBounds();show('Offline-Gebiet','<div class="stack"><label>Name<input id="areaName" value="Gebiet '+(cfg.areas.length+1)+'"></label><label>Optionales Kartenbild für den sichtbaren Bereich<input id="areaImg" type="file" accept="image/png,image/jpeg,image/webp"></label><button id="addArea" class="ui-btn ui-btn--primary">Ausschnitt sichern</button></div>')
 $('#addArea').onclick=async()=>{let file=$('#areaImg').files[0],img=''
 if(file){if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>4000000)throw Error('PNG, JPEG oder WebP bis 4 MB wählen.');img=await new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('Bild konnte nicht gelesen werden.'));r.readAsDataURL(file)})}
 let a={id:Date.now(),name:$('#areaName').value,bounds:[[b.getSouth(),b.getWest()],[b.getNorth(),b.getEast()]],img};cfg.areas.push(a);await choose(false,a)}}
async function choose(online,a){cfg.online=online;cfg.layer=cfg.layer||'vector';if(!online)cfg.lines=false;cfg.area=a?.id;await save();close();mapBase();if(a)map.fitBounds([[a.bounds[0][1],a.bounds[0][0]],[a.bounds[1][1],a.bounds[1][0]]])}

let prefsVersion=0
async function pullServerAccountPrefs(){
 const version=++prefsVersion
 const current=()=>version===prefsVersion&&Cloud.state()==='account'
 const pending=new Set(pendingSettings.keys())
 if(typeof Cloud==='undefined'||Cloud.state()!=='account')return
 const h={'X-Web1':'1'}
 let tzChanged=false,uiChanged=false
 try{
  const r=await fetch('/api/v1/privacy',{headers:h,cache:'no-store'})
  if(r.ok){
   const zs=await r.json()
   if(!current())return
   if(Array.isArray(zs)){
    const names=new Map((cfg.zones||[]).filter(z=>z.id&&z.name).map(z=>[z.id,z.name]))
    cfg.zones=zs.map((z,i)=>({id:z.id,name:names.get(z.id)||('Privatzone '+(i+1)),lat:z.lat,lon:z.lon,radius:z.radius}))
    await save()
    uiChanged=true
   }
  }
 }catch{}
 try{
  const r=await fetch('/api/v1/settings',{headers:h,cache:'no-store'})
  if(r.ok){const s=(await r.json())?.data;if(!current())return
  if(s&&typeof s==='object'){
   let changed=false
   if(!pending.has('unit')&&(s.units==='km'||s.units==='mi')&&cfg.unit!==s.units){cfg.unit=s.units;changed=uiChanged=true}
   if(!pending.has('theme')&&['system','light','dark'].includes(s.theme)&&cfg.theme!==s.theme){cfg.theme=s.theme;applyTheme();changed=true}
   if(!pending.has('timezone')&&(s.timezone==='local'||s.timezone==='UTC')&&cfg.timezone!==s.timezone){cfg.timezone=s.timezone;changed=tzChanged=true}
   if(typeof s.outliers==='boolean'&&!pending.has('hideOutliers')&&cfg.hideOutliers!==!s.outliers){cfg.hideOutliers=!s.outliers;changed=uiChanged=true}
   if(typeof s.roads==='boolean'&&!pending.has('roads')&&(cfg.roads!==false)!==s.roads){cfg.roads=s.roads;changed=uiChanged=true}
   for(const [k,key] of [['noticeMemory','notice_memory'],['noticeMonth','notice_month']])if(typeof s[key]==='boolean'&&!pending.has(k)&&(cfg[k]!==false)!==s[key]){cfg[k]=s[key];changed=uiChanged=true}
   if(changed)await save()
  }}
 }catch{}
 if(tzChanged){Cloud.clear();await reload()}
 else if(uiChanged)render()
}
document.addEventListener('lh2gpx:cloud',e=>{if(e.detail?.state==='account')pullServerAccountPrefs()})
const pendingSettings=new Map()
function pushServerSetting(k){
 if(typeof Cloud==='undefined'||Cloud.state()!=='account')return
 const patch={}
 if(k==='unit')patch.units=cfg.unit
 else if(k==='theme')patch.theme=cfg.theme
 else if(k==='timezone')patch.timezone=cfg.timezone
 else if(k==='hideOutliers')patch.outliers=!cfg.hideOutliers
 else if(k==='roads')patch.roads=cfg.roads
 else if(k==='noticeMemory')patch.notice_memory=cfg.noticeMemory
 else if(k==='noticeMonth')patch.notice_month=cfg.noticeMonth
 else return
 // Serialize edits per setting. Never retry a stale value after another edit.
 const previous=pendingSettings.get(k)||Promise.resolve()
 const task=previous.then(async()=>{
  for(let attempt=0;attempt<2;attempt++){
   if(Cloud.state()!=='account'||pendingSettings.get(k)!==task)return
   try{
    const r=await fetch('/api/v1/settings',{method:'PUT',headers:{'X-Web1':'1','Content-Type':'application/json'},body:JSON.stringify(patch)})
    if(r.ok)return
    if(r.status<500)break
   }catch{}
   if(!attempt)await new Promise(resolve=>setTimeout(resolve,1200))
  }
  if(pendingSettings.get(k)===task)say('Einstellung nur lokal gespeichert. Bitte erneut auswählen.')
 }).finally(()=>{if(pendingSettings.get(k)===task)pendingSettings.delete(k)})
 pendingSettings.set(k,task)
 return task
}
function zoneForm(p){
 show('Privatzone hinzufügen','<form id="zoneForm" class="stack"><p>Eine Privatzone ist ein Kreis um einen Ort, z. B. dein Zuhause. Strecken und Karten-Koordinaten von Fotos darin werden im Webkonto und auf allen Geräten ausgeblendet.</p><label>Bezeichnung auf diesem Gerät<input id="zoneName" required maxlength="70" value="Privatzone"></label><div class="grid"><label>Breitengrad<input type="number" step="any" min="-90" max="90" id="lat" value="'+p[0]+'" required></label><label>Längengrad<input type="number" step="any" min="-180" max="180" id="lon" value="'+p[1]+'" required></label></div><label>Radius in Metern<input id="rad" type="number" min="1" max="100000" required value="200"></label><button class="ui-btn ui-btn--primary">Speichern</button></form>')
 $('#zoneForm').onsubmit=async e=>{
  e.preventDefault()
  const submit=e.currentTarget.querySelector('button')
  if(submit.disabled)return
  submit.disabled=true
  try{
  const z={name:$('#zoneName').value,lat:+$('#lat').value,lon:+$('#lon').value,radius:+$('#rad').value}
  if(typeof Cloud!=='undefined'&&Cloud.state()==='account'){
   const r=await fetch('/api/v1/privacy',{method:'POST',headers:{'X-Web1':'1','Content-Type':'application/json'},body:JSON.stringify({lat:z.lat,lon:z.lon,radius:z.radius})})
   if(!r.ok)throw Error(r.status===409?'Höchstzahl an Privatzonen erreicht.':'Privatzone konnte im Webkonto nicht gespeichert werden ('+r.status+').')
   const d=await r.json();if(!d?.id)throw Error('Bestätigung fehlt. Bitte Webdaten neu laden.')
   z.id=d.id;prefsVersion++
   document.dispatchEvent(new CustomEvent('lh2gpx:photos-changed'))
   Cloud.clear()
  }
  const existing=z.id?cfg.zones.findIndex(item=>item.id===z.id):-1
  if(existing<0)cfg.zones.push(z)
  else cfg.zones[existing]=z
  await save();close();if(typeof Cloud!=='undefined'&&Cloud.state()==='account')await reload();if(location.hash==='#mehr')more();say('Privatzone gespeichert.')
  }catch(err){say(err.message||'Privatzone konnte nicht gespeichert werden.')}
  finally{submit.disabled=false}
 }
}
function more(){
 $('#mehr').innerHTML=MyData.view()+Settings.view()
 Settings.bind()
 $('#heightLookup').onclick=heightsDialog
 MyData.bind();extraSettings()
 $('#newZone').onclick=()=>zoneForm(records.length?(selected||records[0]).pts[0]:[0,0])
 all('[data-zone]').forEach(b=>b.onclick=async()=>{
  const idx=+b.dataset.zone,z=cfg.zones[idx]
  if(z?.id&&typeof Cloud!=='undefined'&&Cloud.state()==='account'){
   if(!confirm('Privatzone entfernen? Verborgene Standorte können auf allen verbundenen Geräten wieder sichtbar werden.'))return
   let r
   try{r=await fetch('/api/v1/privacy/'+encodeURIComponent(z.id),{method:'DELETE',headers:{'X-Web1':'1'}})}
   catch{return say('Verbindung unterbrochen. Bitte Webdaten neu laden.')}
   if(!r.ok)return say('Privatzone konnte im Webkonto nicht entfernt werden ('+r.status+').')
   document.dispatchEvent(new CustomEvent('lh2gpx:photos-changed'))
   Cloud.clear()
  }
  prefsVersion++
  cfg.zones=cfg.zones.filter(item=>z.id?item.id!==z.id:item!==z)
  await save();if(typeof Cloud!=='undefined'&&Cloud.state()==='account')await reload();more()
 })
 if($('#clear'))$('#clear').onclick=async()=>{if(working||draft)return say('Import oder Aufnahme zuerst beenden.');if(!confirm('Alle lokalen Wege, Tagesfotos, Importvorschauen und den Importverlauf löschen? Einstellungen bleiben erhalten.'))return
 await tx(['routes','photos','pending','bridge','prefs','geometry','queued','stats','journal','gallery'],true,o=>{for(let k of ['routes','photos','pending','bridge','geometry','queued','stats','journal','gallery'])o(k).clear();for(let k of ['history','pendingInfo'])o('prefs').delete(k)})
 await reload()}
 $('#pin').onclick=()=>{show('Sichtschutz','<form id="pinForm" class="stack">'+(cfg.pin?'<label>Alte PIN<input type="password" id="old" required></label>':'')+'<label>Neue PIN · mindestens vier Ziffern<input inputmode="numeric" pattern="[0-9]{4,}" type="password" id="new"></label><p>Lass das Feld leer, um die PIN zu entfernen. Eine vergessene PIN kannst du nicht zurücksetzen.</p><button class="ui-btn ui-btn--primary">Speichern</button></form>')
 $('#pinForm').onsubmit=async e=>{e.preventDefault();if(cfg.pin&&await pinHash($('#old').value)!==cfg.pin)throw Error('Alte PIN stimmt nicht.');cfg.salt=crypto.randomUUID();cfg.pin=$('#new').value?await pinHash($('#new').value):null;await save();close();more()}}
}
async function pinHash(s){
 const enc=new TextEncoder(),key=await crypto.subtle.importKey('raw',enc.encode(s),'PBKDF2',false,['deriveBits'])
 return Array.from(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(cfg.salt),iterations:200000},key,256))).join('.')
}
function lock(){
 if(modal.open)close();stop()
 $('#curtain').hidden=false;$('#code').hidden=!cfg.pin
 for(let el of all('main,header,#session'))el.inert=true
 $('#code').value='';$('#code').focus()
}
$('#shield').onclick=lock
$('#unlock').onsubmit=async e=>{e.preventDefault();if(cfg.pin&&await pinHash($('#code').value)!==cfg.pin){$('#code').value='';$('#code').placeholder='PIN falsch';return}
 $('#curtain').hidden=true;for(let el of all('main,header,#session'))el.inert=false
 if(location.hash==='#mehr'&&new URLSearchParams(location.search).get('tracker')==='link')more()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&cfg.autoLock)lock()})
let draft,watch=null,loc=null,auto=false
const gpsOpts={enableHighAccuracy:true,maximumAge:2000,timeout:20000}
function gpsError(e){say(e.code===1?'Standortfreigabe fehlt. Prüfe die Browser-Einstellungen.':'Kein GPS-Signal verfügbar.')}
function locate(p){setData('loc',pointFeature(p));map.easeTo({center:ll(p),zoom:15,animate:cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches,duration:600})}
$('#locate').onclick=()=>{if(!navigator.geolocation)return say('Kein Standortzugriff.');navigator.geolocation.getCurrentPosition(p=>{const at=[p.coords.latitude,p.coords.longitude];locate(at);if(typeof MX==='object')MX.here(at)},gpsError,gpsOpts)}
function applyTheme(){document.documentElement.dataset.theme=cfg.theme||'system'}
// Ohne Ziel in der Adresse sehen Angemeldete die Übersicht (abschaltbar unter „Mehr“), Gäste die Karte mit den Beispielwegen.
const firstPage=()=>{try{return cfg.homePage!==false&&localStorage.getItem('lh2gpx-acct')==='1'?'start':'karte'}catch{return 'karte'}}
const TITLES={start:'Übersicht',karte:'Karte',tage:'Deine Tage',reisen:'Deine Reisen',statistik:'Statistik',monat:'Monatsbericht',jahr:'Jahresbericht',mehr:'Mehr'}
function render(){
 releaseImages();revisionMap++
 stop();let name=location.hash.slice(1)||firstPage();if(name.startsWith('reise='))name='reisen';if(name.startsWith('monat='))name='monat';if(name.startsWith('jahr='))name='jahr';if(!Object.hasOwn(TITLES,name))name='karte'
 if(!document.documentElement.classList.contains('landing-mode'))document.title=TITLES[name]+' · LH2GPX';sampleNote(name);if(name!=='reisen')Trips.leave();if(name!=='monat')Monthly.leave();if(name!=='jahr')Yearly.leave()
 all('main').forEach(el=>el.hidden=el.id!==name)
 all('nav a').forEach(a=>{const active=a.hash==='#'+(name==='reisen'?'tage':name==='monat'||name==='jahr'?'statistik':name);a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
 if(cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('#'+name).animate([{opacity:.78,transform:'translateX('+(name==='karte'?0:(+document.documentElement.style.getPropertyValue('--dir')||0)*16)+'px)'},{opacity:1,transform:'none'}],{duration:260,easing:'cubic-bezier(.16,1,.3,1)'})
 ;({start:Home.mount,karte:drawMap,tage:dayView,reisen:Trips.mount,statistik:stats,monat:Monthly.mount,jahr:Yearly.mount,mehr:more})[name]()
}
document.addEventListener('click',e=>{if(e.target.closest('[data-action="import"]'))importDialog();const share=e.target.closest('[data-share]')
 if(share){
  const track=share.closest('#side')?selected?.cloud?.track:share.dataset.share
  location.href='freigaben.html'+(track?'#'+encodeURIComponent(track):'')
 }
 if(cfg.haptic&&e.target.closest('button'))navigator.vibrate?.(10)})
// Von der Startseite in die App gewechselt (landing.js): Dort fehlen die Beispieljahre noch. Seitenwechsel selbst: ui.js.
function entered(){if(records.length||sampled||Cloud.failed())return;early();reload()}
// Direkt auf „Tage“ oder „Statistik“ geöffnet: sofort diese Seite zeigen, nicht die Karte, bis die Jahre geladen sind.
function early(){
 const name=(location.hash.slice(1)||firstPage()).replace(/^(reise|monat|jahr)=.*/,(m,k)=>k==='reise'?'reisen':k);if(name==='karte'||!Object.hasOwn(TITLES,name)||document.documentElement.classList.contains('landing-mode'))return
 all('main').forEach(el=>el.hidden=el.id!==name);$('#'+name).innerHTML='<div class="row spread"><h1>'+TITLES[name]+'</h1></div><p class="muted" role="status">Deine Daten werden geladen …</p><div class="ui-skeleton ui-skeleton--card" aria-hidden="true"></div><div class="ui-skeleton ui-skeleton--card" aria-hidden="true"></div>'
 all('nav a').forEach(a=>a.classList.toggle('active',a.hash==='#'+(name==='reisen'?'tage':name==='monat'||name==='jahr'?'statistik':name)))
}
async function init(){
 early()
 try{await openDB();Object.assign(cfg,await get('settings'))
 try{
  const theme=localStorage.getItem('lh2gpx-theme')
  if(['system','light','dark'].includes(theme))cfg.theme=theme
 }catch{}
 if(cfg.tzv!==2){cfg.timezone='local';cfg.tzv=2;await save()}syncLocal();applyTheme();draft=await restoreGPS();Motion.setApp(cfg.motion)
 if(cfg.pin)lock()
 await reload();session()
 if(await get('pendingInfo')||await get('job','journal'))say('Eine Importvorschau wartet unter „Importieren“.')
 }catch(e){if(!days.length){days=C.summary(demo).map(d=>({...d,...Engine.summarize(d.items.map(Engine.metrics))}));render()}say('Lokaler Speicher nicht verfügbar. '+e.message)}
 // Selten bleibt eine neue Version trotz skipWaiting im Wartezustand hängen (Chromium). Eine Sekunde später noch einmal anstoßen.
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').then(reg=>{
  const nudge=()=>setTimeout(()=>reg.waiting?.postMessage('skip'),1000),follow=()=>reg.installing?.addEventListener('statechange',nudge)
  reg.addEventListener('updatefound',follow);follow();nudge()
 }).catch(()=>say('Offline-Start hier nicht unterstützt.'))
}
