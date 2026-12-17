'use strict'
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],C=Core,esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const paths={map:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',chart:'M3 21v-8h4v8zM10 21V8h4v13zM17 21V3h4v18Z',more:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12h.6m4 0h.6m4 0h.6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 14v3',plus:'M4 12h16M12 4v16',heat:'M12 22c-9 0-11-8-5-14l1 5Q15 8 12 2c13 10 9 20 0 20z',fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 1v5m0 12h0v5M1 12h5m12 0h5',play:'M6 3v18l15-9Z',pause:'M7 4v16m10-16v16',close:'M5 5l14 14M5 19 19 5',cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',route:'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9a4 4 0 0 1 0 8H7a3 3 0 0 0 0 6h9M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',record:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',mountain:'M2 20 9 7l4 6 3-4 6 11ZM7.5 11l1.5 1.5L11 10',globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',moon:'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',auto:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 3v18',spark:'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z',user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21c1-4 4.5-6 8-6s7 2 8 6',walk:'M13 4.5a1.5 1.5 0 1 0 0-.01M10 21l2-6 3 3v3M9 11l3-3 3 3 3 1M12 8l-1 5',bike:'M9 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM23 17a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM5 17l4-8h6l4 8M9 9 7 5H5m10 4-3 8',car:'M3 17v-5l2-5h14l2 5v5zM3 12h18M7 17v2m10-2v2M7 14.5h1m8 0h1',train:'M6 3h12v13H6zM6 10h12M9 20l-2 2m8-2 2 2M9 13.5h.5m5 0h.5',bus:'M4 4h16v13H4zM4 11h16M7 17v3m10-3v3M7 14h1m8 0h1',plane:'M2 13l20-8-6 16-3-7zM13 14l9-9',boat:'M3 16l2 4h14l2-4zM12 4v12M12 4l6 9h-6',pin:'M12 22s7-6.5 7-12a7 7 0 1 0-14 0c0 5.5 7 12 7 12ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',home:'M3 11l9-7 9 7v10H3zM9 21v-6h6v6',check:'M5 12.5l4.5 4.5L19 7.5',cloud:'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.5 1.5A3.3 3.3 0 0 0 7 18Z',live:'M12 12h.01M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.5 5.5a9 9 0 0 0 0 13M18.5 5.5a9 9 0 0 1 0 13',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2'}
const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)))
const modal=$('#modal'),body=$('#body'),close=()=>modal.close()
modal.addEventListener('close',()=>{body.innerHTML=''})
$('#close').onclick=close
function show(title,html){$('#heading').textContent=title;body.innerHTML=html;if(!$('#curtain').hidden)return;if(!modal.open){modal.showModal();modal.focus({preventScroll:true})}modal.scrollTop=0}
let toastId
function say(msg){const t=$('#toast');t.hidden=false;t.textContent=msg;clearTimeout(toastId);toastId=setTimeout(()=>t.hidden=true,5200)}
function fail(e){e=e instanceof Error?e:Error(String(e));if(modal.open){let p=document.createElement('p');p.className='error';p.textContent=e.message;body.prepend(p)}else say(e.message)}
window.addEventListener('unhandledrejection',e=>fail(e.reason))
let db,records=[],days=[],cfg={unit:'km',gap:10,mode:'Zu Fuß',zones:[],radius:0,areas:[],motion:true,timezone:'local',theme:'system',range:'30',realTerrain:true,weather3d:true},log=[],selected=null,scope=null,selectedDay=null,year='',filter={},mapFilter={kind:'all',source:'all',limit:30},page=0,historyAll=false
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
const num=(n,d=1)=>n.toLocaleString('de-DE',{maximumFractionDigits:d}),dist=m=>num(m/(cfg.unit==='mi'?1609.344:1000),2)+' '+cfg.unit, date=s=>/^\d{4}-/.test(s)?new Date(s+'T12:00Z').toLocaleDateString('de-DE',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):s,clock=t=>t!=null?cfg.timezone==='local'?new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZoneName:'short'}):new Date(t).toISOString().slice(11,16)+' UTC':'Ohne Zeit',sum=(list,key)=>list.reduce((v,r)=>v+r[key],0)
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
const current=()=>records.length?records:demo
async function recompute(){days=await cachedDays(current());if(!days.some(d=>d.day===selectedDay))selectedDay=days[0]?.day}
async function reload(keepHeight=false){if(keepHeight!==true)heightView.clear();records=(await readAll('routes')).map(r=>heightView.get(r.id)||r);log=await get('history')||[];selected=null;scope=null;page=0;await recompute();render()}
const ll=p=>[p[1],p[0]],emptyFC={type:'FeatureCollection',features:[]},trackIndex=new Map()
let viewSet=false,popup=null,liveParts=[],tileFail=false
maplibregl.setWorkerUrl(new URL('maplibre-gl-csp-worker.js',location.href).href)
const map=new maplibregl.Map({container:'map',style:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#e7efe4'}}]},center:[10,51],zoom:4,minZoom:1,maxZoom:18,maxPitch:76,attributionControl:false,dragRotate:false,pitchWithRotate:false,locale:{'NavigationControl.ZoomIn':'Vergrößern','NavigationControl.ZoomOut':'Verkleinern'}})
map.touchZoomRotate.disableRotation()
map.addControl(new maplibregl.NavigationControl({showCompass:false}),'top-right')
map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
// MapLibre opens the compact attribution until the first drag. On phones the
// open box covers the locator buttons, so fold it after it was visible for 5 s.
{let seen=null;map.on('idle',function fold(){const c=document.querySelector('#map .maplibregl-ctrl-attrib.maplibregl-compact-show');if(!c||!matchMedia('(max-width:840px)').matches)return
 seen??=setTimeout(()=>{if(c.classList.contains('maplibregl-compact-show'))c.querySelector('.maplibregl-ctrl-attrib-button')?.click();map.off('idle',fold)},5000)})}
const setData=(id,f)=>map.getSource(id)?.setData(Array.isArray(f)?{type:'FeatureCollection',features:f}:f)
const pointFeature=p=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates:ll(p)}})
const setMarker=p=>setData('replay',pointFeature(p)),clearMarker=()=>setData('replay',[])
const drawLive=()=>setData('live',{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:liveParts}})
function showPopup(p,html){popup?.remove();popup=new maplibregl.Popup({maxWidth:'260px'}).setLngLat(ll(p)).setHTML(html).addTo(map);return popup}
function clearOverlays(){for(const id of ['tracks','pts','heat','replay'])setData(id,[])}
function initLayers(){
 for(const id of ['tracks','pts','heat','replay','live','loc'])map.addSource(id,{type:'geojson',data:emptyFC})
 const round={'line-cap':'round','line-join':'round'}
 map.addLayer({id:'heat',type:'heatmap',source:'heat',paint:{'heatmap-weight':['get','w'],'heatmap-intensity':['interpolate',['linear'],['zoom'],0,.6,15,2.2],'heatmap-radius':['interpolate',['linear'],['zoom'],0,5,9,14,15,30],'heatmap-opacity':.85,'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(47,199,230,0)',.2,'rgba(47,199,230,.5)',.45,'#35e08a',.7,'#e6e035',.88,'#f49a39',1,'#e4452f']}})
 map.addLayer({id:'trk-halo',type:'line',source:'tracks',filter:['==',['get','sel'],1],layout:round,paint:{'line-color':'#ffffff','line-width':9}})
 map.addLayer({id:'trk',type:'line',source:'tracks',filter:['==',['get','dash'],0],layout:round,paint:{'line-color':'#4379a3','line-width':3}})
 map.addLayer({id:'trk-dash',type:'line',source:'tracks',filter:['==',['get','dash'],1],layout:{'line-join':'round'},paint:{'line-color':'#4379a3','line-width':3,'line-dasharray':[2,2.5]}})
 map.addLayer({id:'pts',type:'circle',source:'pts',paint:{'circle-radius':3,'circle-color':'#0c6341'}})
 map.addLayer({id:'live',type:'line',source:'live',layout:round,paint:{'line-color':'#db492c','line-width':5}})
 map.addLayer({id:'replay',type:'circle',source:'replay',paint:{'circle-radius':8,'circle-color':'#1673f4','circle-stroke-color':'#ffffff','circle-stroke-width':3}})
 map.addLayer({id:'loc',type:'circle',source:'loc',paint:{'circle-radius':8,'circle-color':'#246ee3','circle-stroke-color':'#ffffff','circle-stroke-width':3}})
 const hit=e=>{const r=trackIndex.get(e.features?.[0]?.properties.id);if(r)pick(r)}
 for(const id of ['trk','trk-dash']){map.on('click',id,hit);map.on('mouseenter',id,()=>map.getCanvas().style.cursor='pointer');map.on('mouseleave',id,()=>map.getCanvas().style.cursor='')}
 drawLive()
}
const ready=new Promise(ok=>map.once('load',()=>{initLayers();ok()}))
map.on('error',e=>{if(String(e.sourceId||'').startsWith('base-')&&!tileFail){tileFail=true;say('Kartendienst nicht erreichbar. Andere Ebene wählen.')}})
let heat=false,bounds,active=[],timer=0,marker,percent=0,rate=1,playing=false,series=[],shown,visits=[],visibleCount=30
function latlon(p){return [p[0],p[1]]}
const MODES={walking:'Zu Fuß',on_foot:'Zu Fuß',walk:'Zu Fuß',running:'Laufen',hiking:'Wandern',cycling:'Fahrrad',on_bicycle:'Fahrrad',in_passenger_vehicle:'Auto',in_vehicle:'Fahrzeug',driving:'Auto',in_car:'Auto',in_taxi:'Taxi',motorcycling:'Motorrad',in_bus:'Bus',in_train:'Zug',in_subway:'U-Bahn',in_tram:'Straßenbahn',in_ferry:'Fähre',boating:'Boot',sailing:'Segeln',kayaking:'Kajak',flying:'Flug',in_cable_car:'Seilbahn',in_gondola_lift:'Gondel',skiing:'Ski',snowboarding:'Snowboard',skating:'Skaten',swimming:'Schwimmen',horseback_riding:'Reiten',in_wheelchair:'Rollstuhl',still:'Stillstand',unknown_activity_type:'Unbekannt',unknown:'Unbekannt',zu_fuß:'Zu Fuß'}
const PLACES={unknown:'Aufenthalt',home:'Zuhause',inferred_home:'Zuhause',work:'Arbeit',inferred_work:'Arbeit',searched_address:'Gesuchte Adresse',aliased_location:'Gespeicherter Ort'}
const modeKey=s=>String(s||'').trim().toLowerCase().replace(/[\s-]+/g,'_')
const modeName=s=>MODES[modeKey(s)]||String(s||'')
function label(r){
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
const RANGES=[['7','7 Tage'],['30','30 Tage'],['90','90 Tage'],['365','1 Jahr'],['all','Alle']]
const dated=()=>days.filter(d=>d.day!=='Undatiert')
function period(){
 const r=cfg.range||'30'
 if(r==='all')return days
 if(r.includes('..')){const [a,b]=r.split('..');return dated().filter(d=>d.day>=a&&d.day<=b)}
 const last=dated()[0]?.day;if(!last)return days
 const from=new Date(Date.parse(last+'T00:00:00Z')-(+r-1)*864e5).toISOString().slice(0,10)
 return dated().filter(d=>d.day>=from)
}
function periodTitle(){const r=cfg.range||'30';if(r==='all')return 'Alle Daten';if(r.includes('..')){const [a,b]=r.split('..');return a===b?date(a):date(a)+' – '+date(b)}return (RANGES.find(x=>x[0]===r)?.[1]||r+' Tage').replace(/^/,'Letzte ').replace('Letzte 1 Jahr','Letztes Jahr')}
function periodNote(ds){const d=ds.filter(x=>x.day!=='Undatiert').map(x=>x.day).sort();return ds.length+(ds.length===1?' Tag':' Tage')+' mit Daten'+(d.length?' · '+(d[0]===d.at(-1)?date(d[0]):date(d[0])+' – '+date(d.at(-1))):'')}
async function setRange(r){cfg.range=r;scope=null;selected=null;visibleCount=30;await save();drawMap()}
function rangeDialog(){
 const ds=dated(),first=ds.at(-1)?.day||'',last=ds[0]?.day||'',cur=(cfg.range||'').includes('..')?cfg.range.split('..'):[first,last]
 const years=[...new Set(ds.map(d=>d.day.slice(0,4)))].map(y=>{const yd=ds.filter(d=>d.day.startsWith(y));return '<button class="range-year" data-y="'+y+'"><b>'+y+'</b><small>'+yd.length+' Tage · '+dist(sum(yd,'m'))+'</small></button>'}).join('')
 show('Zeitraum','<p>'+(ds.length?'Daten vorhanden vom '+date(first)+' bis '+date(last)+'.':'Noch keine datierten Daten.')+'</p><div class="grid two"><label>Von<input type="date" id="rgFrom" min="'+first+'" max="'+last+'" value="'+esc(cur[0])+'"></label><label>Bis<input type="date" id="rgTo" min="'+first+'" max="'+last+'" value="'+esc(cur[1])+'"></label></div><div class="row wrap gap-s"><button id="rgApply" class="primary">Zeitraum anzeigen</button><button id="rgAll">Alle Daten</button></div>'+(years?'<h3>Nach Jahr</h3><div class="range-years">'+years+'</div>':''))
 $('#rgApply').onclick=()=>{let a=$('#rgFrom').value||first,b=$('#rgTo').value||last;if(a>b)[a,b]=[b,a];close();setRange(a+'..'+b)}
 $('#rgAll').onclick=()=>{close();setRange('all')}
 for(const b of all('.range-year'))b.onclick=()=>{close();setRange(b.dataset.y+'-01-01..'+b.dataset.y+'-12-31')}
}
function periodBar(){const r=cfg.range||'30',custom=r.includes('..')
 return '<div class="period" role="group" aria-label="Zeitraum">'+RANGES.map(([k,t])=>'<button class="seg" data-range="'+k+'" aria-pressed="'+(r===k)+'">'+t+'</button>').join('')+'<button class="seg" id="rangeCustom" aria-pressed="'+custom+'" aria-label="Eigener Zeitraum" title="Eigener Zeitraum">'+icon('calendar')+'<span>'+(custom?'Eigener':'Zeitraum')+'</span></button></div>'}
function chosen(){
 let items=scope?days.filter(d=>d.day===scope):period()
 return items.flatMap(d=>d.items.slice().sort((a,b)=>a.start-b.start)).filter(r=>(mapFilter.kind==='all'||r.kind===mapFilter.kind)&&(mapFilter.source==='all'||r.source===mapFilter.source))
}

// Keep fitted tracks clear of the floating controls (mapbar, player, locator),
// measured instead of fixed: on phones they cover almost half of the map.
function overlayPadding(){
 const g=$('#geo').getBoundingClientRect()
 if(!g.height)return {top:80,left:46,right:60,bottom:$('#player').hidden?60:164}
 const bar=$('.mapbar').getBoundingClientRect(),loc=$('.locator').getBoundingClientRect(),pl=$('#player')
 let top=Math.max(60,bar.bottom-g.top+18),right=Math.max(50,g.right-loc.left+14),left=40
 let bottom=!pl.hidden&&pl.offsetHeight?g.bottom-pl.getBoundingClientRect().top+18:56
 if(g.width<520)right=Math.min(right,70)
 const room=g.height-top-bottom-90;if(room<0){top=Math.max(40,top+room/2);bottom=Math.max(40,bottom+room/2)}
 return {top,left,right,bottom}
}
function fitBounds(animated=false){
 if(bounds&&!bounds.isEmpty()){const anim=!!animated&&cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches;map.fitBounds(bounds,{padding:overlayPadding(),maxZoom:15,animate:anim,duration:850})}else map.jumpTo({center:[10,51],zoom:4})
 viewSet=true
}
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
function list(items){let out='',last=null
 for(const r of items){if(r.day!==last){last=r.day;const same=items.filter(x=>x.day===r.day);out+='<div class="day-head"><b>'+date(r.day)+'</b><small>'+same.length+' Einträge · '+dist(sum(same.filter(x=>x.kind!=='visit'),'m'))+'</small></div>'}out+=item(r)}
 return out}
function wire(el){el.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>detail(days.flatMap(d=>d.items).find(r=>r.id===b.dataset.key)||current().find(r=>r.id===b.dataset.key)))}
function numbers(ds){return '<div class="numbers">'+[[dist(sum(ds,'m')),'Strecke'],[ds.some(d=>d.ele!==false)?num(sum(ds,'up'),0)+' m':'–','Aufstieg'],[ds.length,ds.length===1?'Tag':'Tage'],[sum(ds,'visits'),'Aufenthalte']].map(([n,k])=>'<div><strong>'+n+'</strong><small>'+k+'</small></div>').join('')+'</div>'}
function side(){
 const ds=scope?days.filter(d=>d.day===scope):period(),shownItems=active.filter(r=>!tiny(r)),hidden=active.length-shownItems.length
 $('#side').innerHTML=(!records.length?'<div class="hero"><div class="relief"><canvas data-scene="side" aria-hidden="true"></canvas></div><span class="tag">Beispieldaten</span><h2>Deine Wege.<br>In 3D.</h2><p>Google-Zeitachse oder GPX importieren. Alles bleibt lokal in deinem Browser.</p><button class="primary" data-action="import">Daten importieren</button></div>':'<div class="tag">Lokale Sammlung</div><h2>'+(scope?date(scope):'Meine Wege')+'</h2>'+(scope?'':periodBar())+'<p>'+(scope?'Ausgewählter Tag':periodNote(ds))+'</p><div class="relief-card"><div class="relief"><canvas data-scene="side" aria-hidden="true"></canvas></div><div class="caption"><b data-scene-name></b><span>'+icon('cube')+'3D · ziehen</span></div></div>')+
 (scope?'<button id="unscope" class="full">Alle Tage auf der Karte</button>':'')+numbers(ds)+
 (records.length&&!cfg.online?'<button class="full" id="tiles">Hintergrundkarte wählen</button>':'')+
 '<div class="row spread"><h3>Wege & Orte</h3><button class="mini" id="mapFilters">Filter</button><button class="mini" id="exportMap">GPX</button></div><div class="list">'+(shownItems.length?list(shownItems.slice(0,visibleCount)):'<p class="empty">Keine Einträge in diesem Zeitraum.</p>')+'</div>'+(shownItems.length>visibleCount?'<button id="loadMore" class="full">Weitere '+Math.min(50,shownItems.length-visibleCount)+' anzeigen'+(shownItems.length-visibleCount>50?' · noch '+(shownItems.length-visibleCount):'')+'</button>':'')+(hidden?'<small class="hint">'+hidden+' Zeitachsenpfade unter 20 m ausgeblendet (auf der Karte sichtbar).</small>':'')+
 '<div class="row wrap gap"><a href="#tage">Tage öffnen</a><a href="tour.html">3D-Streckenlabor</a></div>'
 wire($('#side'));$('#mapFilters').onclick=mapFilterDialog;$('#exportMap').onclick=()=>exportDialog(active)
 if($('#unscope'))$('#unscope').onclick=()=>{scope=null;selected=null;drawMap()}
 if($('#tiles'))$('#tiles').onclick=styles
 if($('#loadMore'))$('#loadMore').onclick=()=>{visibleCount+=50;side()}
 for(const b of all('[data-range]'))b.onclick=()=>setRange(b.dataset.range)
 if($('#rangeCustom'))$('#rangeCustom').onclick=rangeDialog
}
function stop(){playing=false;cancelAnimationFrame(timer);$('#play').innerHTML=icon('play');$('#play').setAttribute('aria-label','Abspielen')}
function detail(r){
 const p=r.pts[0]
 show('Details','<div class="tag">'+date(r.day)+' · '+esc(r.source)+'</div><h2>'+esc(label(r))+'</h2><p>'+clock(r.start)+' – '+clock(r.end)+'</p><p>'+dist(r.m)+' · '+num(r.count||r.pts.length)+' Punkte · '+num(r.up,0)+' m Aufstieg</p><p>'+p[0].toFixed(5)+', '+p[1].toFixed(5)+'</p>'+(r.kind==='activity'?'<p>Gestrichelte Verbindung aus Aktivitätsdaten. Kein GPS-Track.</p>':'')+'<div class="row wrap"><button id="focus" class="primary">Auf Karte</button><button id="single">GPX prüfen</button>'+(records.length?'<button id="zone">Privatzone hier</button><button id="remove" class="danger">Entfernen</button>':'')+'</div>')
 $('#focus').onclick=()=>{close();pick(r)}
 $('#single').onclick=()=>exportDialog([r])
 if($('#zone'))$('#zone').onclick=()=>zoneForm(p)
 if($('#remove'))$('#remove').onclick=async()=>{if(confirm(r.originalId?'Gesamten ursprünglichen Track einschließlich anderer Tage löschen?':'Diesen Eintrag lokal löschen?')){await tx(['routes','geometry'],true,o=>{o('routes').delete(r.originalId||r.id);o('geometry').delete(r.originalId||r.id)});close();await reload()}}
}
function download(blob,name){let link=document.createElement('a');link.download=name;link.href=URL.createObjectURL(blob);link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
function exportDialog(items){
 const dates=items.map(r=>r.day).filter(d=>d!=='Undatiert').sort()
 show('GPX prüfen','<div class="grid"><label>Von<input type="date" id="from" value="'+(dates[0]||'')+'"></label><label>Bis<input type="date" id="to" value="'+(dates.at(-1)||'')+'"></label></div><label class="row"><input id="undated" type="checkbox" checked>Undatierte einbeziehen</label><label class="row"><input id="includeEstimates" type="checkbox">Geschätzte Höhen übernehmen</label><p>Endpunktschutz · '+cfg.radius+' m · '+cfg.zones.length+' Privatzonen</p><div id="preview"></div><div class="row wrap"><button class="primary" id="saveFile">Datei sichern</button><button id="share">Teilen</button><button id="protection">Schutz ändern</button></div>')
 let file,generation=0
 async function preview(){
  const id=++generation,button=$('#saveFile');button.disabled=true;$('#share').hidden=true;$('#preview').textContent='Originalpunkte werden geladen …'
  const a=$('#from').value,b=$('#to').value
  let list=items.filter(r=>r.day==='Undatiert'?$('#undated').checked:(!a||r.day>=a)&&(!b||r.day<=b))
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
  for(let i=0;i<list.length;i+=8){
   const rows=await Promise.all(list.slice(i,i+8).map(loadRoute))
   if(id!==generation||button!==$('#saveFile')||!modal.open)return
   const merged=C.stitch(carry?[carry,...rows]:rows)
   carry=merged.at(-1)?.kind==='track'?merged.pop():null
   for(const r of merged)emit(r)
  }
  if(carry)emit(carry)
  parts.push('</gpx>')
  $('#preview').innerHTML='<div class="card"><strong>'+num(out.count)+' Punkte</strong> · '+num(out.dropped)+' ausgelassen<p>'+(out.protect?'Orte, Namen, Zeiten und Höhen entfernt. Übrige Koordinaten bleiben sichtbar.':'Ohne Schutz. Genaue Koordinaten, Namen, Zeiten und Höhen können enthalten sein.')+'</p><small>Reine Aktivitätsverbindungen und einzelne Trackpunkte werden ausgelassen.</small></div><br>'
  file=new File(parts,'LH2GPX.gpx',{type:'application/gpx+xml'})
  $('#saveFile').disabled=!out.count;$('#share').hidden=!out.count||!navigator.canShare?.({files:[file]})
 }
 body.querySelectorAll('input').forEach(i=>i.onchange=preview);preview()
 $('#saveFile').onclick=()=>download(file,file.name)
 $('#share').onclick=()=>navigator.share({files:[file]}).catch(e=>{if(e.name!=='AbortError')fail(e)})
 $('#protection').onclick=()=>{close();location.hash='mehr'}
}
function dayView(){
 $('#tage').innerHTML='<div class="row spread"><h1>Deine Tage</h1><button id="rangeExport" class="primary">GPX-Export</button></div><div class="filters"><label>Ort, Aktivität oder Titel<input type="search" id="query" placeholder="Suchen" value="'+esc(filter.q)+'"></label><label>Von<input id="since" type="date" value="'+esc(filter.s)+'"></label><label>Bis<input type="date" id="until" value="'+esc(filter.u)+'"></label><button id="reset">Zurücksetzen</button></div><div class="grid"><section><div id="results"></div></section><section id="dayDetail" class="card"></section></div>'
 function search(){
  filter={q:$('#query').value,s:$('#since').value,u:$('#until').value}
  const list=days.filter(d=>(!filter.s||d.day>='0'&&d.day!=='Undatiert'&&d.day>=filter.s)&&(!filter.u||d.day<=filter.u)&&(!filter.q||d.items.some(r=>[d.day,r.name,r.mode,r.source].join(' ').toLowerCase().includes(filter.q.toLowerCase()))))
  page=Math.max(0,Math.min(page,Math.ceil(list.length/20)-1))
  const subset=list.slice(page*20,page*20+20)
  if(!subset.some(d=>d.day===selectedDay))selectedDay=subset[0]?.day
  $('#results').innerHTML='<small>'+list.length+' Tage · '+dist(sum(list,'m'))+'</small><div class="list">'+subset.map(d=>'<button class="item '+(selectedDay===d.day?'selected':'')+'" data-day="'+d.day+'">'+dayGlyph(d)+'<span><b>'+date(d.day)+'</b><small>'+d.items.length+' Einträge</small></span><b class="end">'+dist(d.m)+'</b></button>').join('')+'</div><div class="row"><button id="back" '+(!page?'disabled':'')+'>Zurück</button><button id="next" '+(page*20+20>=list.length?'disabled':'')+'>Weiter</button></div>'
  $('#next').onclick=()=>{page++;search();scrollTo(0,0)};$('#back').onclick=()=>{page--;search();scrollTo(0,0)}
  all('[data-day]').forEach(b=>b.onclick=()=>{selectedDay=b.dataset.day;search();if(innerWidth<841)$('#dayDetail').scrollIntoView({block:'start'})})
  $('#rangeExport').disabled=!list.length;$('#rangeExport').onclick=()=>exportDialog(list.flatMap(d=>d.items))
  displayDay(subset.find(d=>d.day===selectedDay))
 }
 for(let id of ['query','since','until'])$('#'+id).oninput=()=>{page=0;search()}
 $('#reset').onclick=()=>{filter={};page=0;dayView()};search()
}
let photoURL
async function displayDay(d){
 releaseImages()
 const el=$('#dayDetail')
 if(!d){el.textContent='Kein passender Tag.';return}
 el.innerHTML='<span class="tag">'+(records.length?'Tagesübersicht · '+(cfg.timezone==='local'?'Gerätezeit':'UTC'):'Beispieldaten')+'</span><h2>'+date(d.day)+'</h2>'+(d.items.some(r=>r.kind==='track')?'<div class="relief-card"><div class="relief"><canvas data-scene="day" data-day="'+esc(d.day)+'" aria-hidden="true"></canvas></div><div class="caption"><b data-scene-name></b><span>'+icon('cube')+'3D · ziehen</span></div></div>':'')+numbers([d])+'<div class="row wrap"><button class="primary" id="dayMap">Auf Karte</button><button id="dayFile">GPX</button><button id="weather">Wetter</button></div><div class="list">'+d.items.slice().sort((a,b)=>a.start-b.start).map(item).join('')+'</div><div id="photo"></div>'
 wire(el);$('#dayMap').onclick=()=>pick(d.items.find(r=>r.kind==='track')||d.items[0]);$('#dayFile').onclick=()=>exportDialog(d.items);$('#weather').onclick=()=>weather(d)
 await dayExtras(d,el)
}
function areaForm(){let b=map.getBounds();show('Offline-Gebiet','<div class="stack"><label>Name<input id="areaName" value="Gebiet '+(cfg.areas.length+1)+'"></label><label>Optionales Kartenbild für den sichtbaren Bereich<input id="areaImg" type="file" accept="image/png,image/jpeg,image/webp"></label><button id="addArea" class="primary">Ausschnitt sichern</button></div>')
 $('#addArea').onclick=async()=>{let file=$('#areaImg').files[0],img=''
 if(file){if(!/^image\/(png|jpeg|webp)$/.test(file.type)||file.size>4000000)throw Error('PNG, JPEG oder WebP bis 4 MB wählen.');img=await new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('Bild konnte nicht gelesen werden.'));r.readAsDataURL(file)})}
 let a={id:Date.now(),name:$('#areaName').value,bounds:[[b.getSouth(),b.getWest()],[b.getNorth(),b.getEast()]],img};cfg.areas.push(a);await choose(false,a)}}
async function choose(online,a){cfg.online=online;cfg.layer=cfg.layer||'osm';if(!online)cfg.lines=false;cfg.area=a?.id;await save();close();mapBase();if(a)map.fitBounds([[a.bounds[0][1],a.bounds[0][0]],[a.bounds[1][1],a.bounds[1][0]]])}

function zoneForm(p){
 show('Privatzone hinzufügen','<form id="zoneForm" class="stack"><label>Bezeichnung<input id="zoneName" required maxlength="70" value="Privatzone"></label><div class="grid"><label>Breitengrad<input type="number" step="any" min="-90" max="90" id="lat" value="'+p[0]+'" required></label><label>Längengrad<input type="number" step="any" min="-180" max="180" id="lon" value="'+p[1]+'" required></label></div><label>Radius in Metern<input id="rad" type="number" min="1" max="100000" required value="200"></label><button class="primary">Speichern</button></form>')
 $('#zoneForm').onsubmit=async e=>{e.preventDefault();cfg.zones.push({name:$('#zoneName').value,lat:+$('#lat').value,lon:+$('#lon').value,radius:+$('#rad').value});await save();close();if(location.hash==='#mehr')more();say('Privatzone für den Export gespeichert.')}
}
const OPT={system:'Wie Gerät',light:'Hell',dark:'Dunkel',UTC:'UTC (Weltzeit)',local:'Ortszeit',km:'Kilometer',mi:'Meilen'};
function hint(t){return '<small class="hint">'+t+'</small>'}
function selectField(k,label,values,h){return '<label>'+label+'<select data-config="'+k+'">'+values.map(v=>'<option value="'+esc(v)+'" '+(cfg[k]===v?'selected':'')+'>'+esc(k==='radius'&&v===0?'Aus':(OPT[v]||v))+((k==='radius'&&v!==0)||k==='gap'?' m':'')+'</option>').join('')+'</select>'+(h?hint(h):'')+'</label>'}
function check(k,label,h){return '<label class="row"><input type="checkbox" data-config="'+k+'" '+(cfg[k]?'checked':'')+'><span>'+label+(h?hint(h):'')+'</span></label>'}
function more(){
 $('#mehr').innerHTML='<h1>Mehr</h1><div class="grid"><section class="card"><h2>Meine Daten</h2><p>'+records.length+' lokale Einträge. Tage nach gewählter Zeitzone. Mehrtägige Tracks werden für die Tagesansicht geteilt; Besuche und Aktivitätsmeldungen zählen zum Starttag.</p><div class="stack"><div class="opt"><button class="primary" data-action="import">Import & Vorschau</button>'+hint('Google-Zeitachse oder GPX laden. Du siehst vorher, was übernommen wird.')+'</div><div class="opt"><button id="web1">Webkonto und Serverimport</button></div><div class="opt"><button id="heightLookup">Geländehöhen ergänzen</button></div><div class="opt"><button id="allGPX">Zeitraum als GPX</button>'+hint('Speichert alle Wege des gewählten Zeitraums als eine GPX-Datei.')+'</div><div class="opt"><button id="persist">Dauerhaften Speicher anfragen</button>'+hint('Bittet den Browser, deine Daten bei Speichermangel nicht automatisch zu löschen.')+'</div><div class="opt"><button class="danger" id="clear">Sammlung löschen</button>'+hint('Löscht alle Wege und den Importverlauf. Einstellungen bleiben.')+'</div></div><p id="quota"></p><h3>Importverlauf</h3>'+log.slice(0,8).map(x=>'<div class="line log"><b>'+new Date(x.when).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'})+'</b><small>'+x.files+' Dateien · '+x.count+' Einträge · '+(x.points!=null?num(x.points)+' Punkte · '+x.duplicates+' Duplikate · '+x.flags+' Auffälligkeiten · '+x.ignored+' unbekannt · '+elapsed(x.ms)+' · ':'')+(x.mode==='merge'?'Zusammengeführt':'Ersetzt')+'</small></div>').join('')+'</section><section class="card"><h2>Darstellung & GPS</h2><div class="stack gap">'+selectField('theme','Design',['system','light','dark'],'Hell, Dunkel oder wie dein Gerät eingestellt ist.')+selectField('timezone','Tagesgrenzen',['local','UTC'],'Wann ein Tag beginnt: Ortszeit ist meist richtig.')+selectField('unit','Einheiten',['km','mi'],'Für Strecken und Tempo.')+selectField('mode','Unterwegs mit',['Zu Fuß','Wandern','Fahrrad','Auto','Bahn','Sonstiges'],'Standard-Art für eigene Aufnahmen.')+selectField('gap','Punktabstand',[5,10,25],'Bei Aufnahmen: kleiner = genauer, größer = weniger Daten.')+check('autoPause','Auto-Pause bei Stillstand','Pausiert die Aufnahme, wenn du stehst.')+check('motion','Kartenanimationen','Kamerafahrten und Übergänge. Aus = ruhiger, spart Akku.')+check('haptic','Vibration, wenn verfügbar','Kurzes Feedback bei Start, Stopp und Pause.')+'</div><p>Die Aufnahme benötigt Standortfreigabe. Halte den Tab im Vordergrund. Bei gesperrtem Bildschirm kann der Browser die Aufnahme unterbrechen.</p><a class="pill" href="#karte">Karte öffnen</a></section><section class="card"><h2>Privatsphäre</h2><p>Die Daten bleiben in diesem Browserprofil. Privatzonen wirken beim Export.</p>'+selectField('radius','Endpunktschutz',[0,100,200,500,1000],'Schneidet beim Export Anfang und Ende jedes Wegs ab, damit z. B. deine Haustür nicht sichtbar ist.')+cfg.zones.map((z,i)=>'<div class="line spread">'+esc(z.name)+' · '+z.radius+' m<button class="mini" data-zone="'+i+'">Entfernen</button></div>').join('')+'<div class="stack gap"><div class="opt"><button id="newZone">Privatzone hinzufügen</button>'+hint('Ein Ort mit Radius (z. B. Zuhause). Punkte darin werden beim Export entfernt.')+'</div><div class="opt"><button id="pin">'+(cfg.pin?'PIN ändern oder entfernen':'Sichtschutz-PIN setzen')+'</button>'+hint('Fragt beim Öffnen eine PIN ab, damit Mitschauende nichts sehen.')+'</div>'+check('autoLock','Beim Tabwechsel ausblenden','Verdeckt die Seite, sobald du den Tab verlässt.')+'</div><small>Der Sichtschutz ist keine Verschlüsselung. Beim Löschen der Browserdaten gehen auch deine gespeicherten Wege verloren.</small></section></div><section class="card"><h2>LH2GPX Web</h2><p>Lokale Browseranwendung. Kein Konto, keine Synchronisierung. Die Straßenkarte und Wetterabfragen sind optional. Für Wetter werden gerundete Ortsdaten an Open-Meteo gesendet, für Karten und Gelände die angeforderten Kacheln an OpenStreetMap, OpenTopoMap, EOX oder AWS. Der Hoster verarbeitet die technischen Aufrufe der Seite.</p><div class="row wrap"><a href="tour.html">3D-Streckenlabor</a><a href="tour.html#tour">3D-Touren</a><a href="MAPLIBRE-LICENSE.txt">MapLibre-Lizenz</a><a href="OFL.txt">DM Sans</a></div></section>'
 all('[data-config]').forEach(el=>el.onchange=async()=>{let k=el.dataset.config;cfg[k]=el.type==='checkbox'?el.checked:typeof cfg[k]==='number'?+el.value:el.value;document.documentElement.classList.toggle('still',!cfg.motion);applyTheme();await save();if(k==='timezone'){await recompute();render()}})
 $('#web1').onclick=openWebAccount
 $('#heightLookup').onclick=heightsDialog
 $('#allGPX').onclick=()=>exportDialog(days.flatMap(d=>d.items));extraSettings()
 $('#newZone').onclick=()=>zoneForm(records.length?(selected||records[0]).pts[0]:[0,0])
 all('[data-zone]').forEach(b=>b.onclick=async()=>{cfg.zones.splice(+b.dataset.zone,1);await save();more()})
 $('#persist').onclick=async()=>say(await navigator.storage?.persist?.()?'Dauerhafter Speicher bestätigt.':'Der Browser hat keine dauerhafte Speicherung zugesagt.')
 navigator.storage?.estimate?.().then(x=>{if($('#quota'))$('#quota').textContent=num(x.usage/1048576)+' MB im Browser belegt.'})
 $('#clear').onclick=async()=>{if(working||draft)return say('Import oder Aufnahme zuerst beenden.');if(!confirm('Alle lokalen Wege, Tagesfotos, Importvorschauen und den Importverlauf löschen? Einstellungen bleiben erhalten.'))return
 await tx(['routes','photos','pending','bridge','prefs','geometry','queued','stats','journal','gallery'],true,o=>{for(let k of ['routes','photos','pending','bridge','geometry','queued','stats','journal','gallery'])o(k).clear();for(let k of ['history','pendingInfo'])o('prefs').delete(k)})
 await reload()}
 $('#pin').onclick=()=>{show('Sichtschutz','<form id="pinForm" class="stack">'+(cfg.pin?'<label>Alte PIN<input type="password" id="old" required></label>':'')+'<label>Neue PIN · mindestens vier Ziffern<input inputmode="numeric" pattern="[0-9]{4,}" type="password" id="new"></label><p>Leer lassen zum Entfernen. Es gibt keine PIN-Wiederherstellung.</p><button class="primary">Speichern</button></form>')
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
 $('#curtain').hidden=true;for(let el of all('main,header,#session'))el.inert=false}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&cfg.autoLock)lock()})
let draft,watch=null,loc=null,auto=false
const gpsOpts={enableHighAccuracy:true,maximumAge:2000,timeout:20000}
function gpsError(e){say(e.code===1?'Standortfreigabe fehlt. Prüfe die Browser-Einstellungen.':'Kein GPS-Signal verfügbar.')}
function locate(p){setData('loc',pointFeature(p));map.easeTo({center:ll(p),zoom:15,animate:cfg.motion,duration:600})}
$('#locate').onclick=()=>{if(!navigator.geolocation)return say('Kein Standortzugriff.');navigator.geolocation.getCurrentPosition(p=>locate([p.coords.latitude,p.coords.longitude]),gpsError,gpsOpts)}
function applyTheme(){document.documentElement.dataset.theme=cfg.theme||'system'}
function render(){
 releaseImages();revisionMap++
 stop();let name=location.hash.slice(1);if(!['tage','statistik','mehr'].includes(name))name='karte'
 all('main').forEach(el=>el.hidden=el.id!==name)
 all('nav a').forEach(a=>{const active=a.hash==='#'+name;a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')})
 if(cfg.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('#'+name).animate([{opacity:.78,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'})
 ;({karte:drawMap,tage:dayView,statistik:stats,mehr:more})[name]()
}
document.addEventListener('click',e=>{if(e.target.closest('[data-action="import"]'))importDialog();if(cfg.haptic&&e.target.closest('button'))navigator.vibrate?.(10)})
window.onhashchange=()=>{scrollTo(0,0);render()}
async function init(){
 try{await openDB();Object.assign(cfg,await get('settings'));if(cfg.tzv!==2){cfg.timezone='local';cfg.tzv=2;await save()}syncLocal();applyTheme();draft=await restoreGPS();document.documentElement.classList.toggle('still',!cfg.motion)
 if(cfg.pin)lock()
 await reload();session()
 if(await get('pendingInfo')||await get('job','journal'))say('Eine Importvorschau wartet unter „Importieren“.')
 }catch(e){if(!days.length){days=C.summary(demo).map(d=>({...d,...Engine.summarize(d.items.map(Engine.metrics))}));render()}say('Lokaler Speicher nicht verfügbar. '+e.message)}
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>say('Offline-Start hier nicht unterstützt.'))
}
