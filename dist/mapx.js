'use strict'
/* LH2GPX · Karte (Neugestaltung Dez. 2026)
   Kartenstile (Raster + OpenFreeMap-Vektor), 3D-Modus mit Gelände, Gebäuden, Licht und Himmel,
   Wege-Darstellung (Leuchten, Färbung nach Tempo/Höhe/Zeit, Pfeile, Start/Ziel, Wiedergabe-Fortschritt),
   Heatmap (Paletten, Fläche oder 3D-Hexsäulen, Legende), Wetterkarte und die Seite „Kartenstil“.
   Alle Einstellungen liegen in cfg und wirken sofort. */
const eox='https://tiles.maps.eox.at/wmts/1.0.0/',credits='© <a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless by EOX IT Services GmbH</a> (modified Copernicus Sentinel data 2016) · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>'
const TRACK='<path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#ff7a3d" stroke-width="3.2" stroke-linecap="round"/><circle cx="8" cy="50" r="3.4" fill="#fff" stroke="#ff7a3d" stroke-width="2"/><circle cx="90" cy="14" r="3.4" fill="#ff7a3d"/>'
const PREVIEW0={
 local:'<rect width="96" height="64" fill="#10211a"/><path d="M0 16H96M0 32H96M0 48H96M24 0V64M48 0V64M72 0V64" stroke="#ffffff10"/><path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#6fd08f" stroke-width="7" opacity=".25" stroke-linecap="round"/><path d="M8 50C20 44 22 30 34 30s18 14 30 10 16-22 26-26" fill="none" stroke="#8fe0a8" stroke-width="3" stroke-linecap="round"/>',
 osm:'<rect width="96" height="64" fill="#f2efe9"/><path d="M60 0h36v26C80 30 66 20 60 0Z" fill="#cde8b8"/><path d="M0 52c18-6 30 4 46-2v14H0Z" fill="#aad3df"/><path d="M-4 20 100 34M30 -4 44 70" stroke="#fff" stroke-width="5"/><path d="M-4 20 100 34" stroke="#f7d27a" stroke-width="3"/><path d="M70 -4 58 70" stroke="#fff" stroke-width="3"/>'+TRACK,
 sat:'<rect width="96" height="64" fill="#3a4a2c"/><path d="M0 0h40l-8 26H0Z" fill="#556b35"/><path d="M44 0h52v20L56 30Z" fill="#7a7a4a"/><path d="M0 30l34-2 10 36H0Z" fill="#2c3d24"/><path d="M50 36l46-10v38H58Z" fill="#6b5a3a"/><path d="M0 47c20-5 40 7 60 0s28-6 36-4" stroke="#24423f" stroke-width="5" fill="none"/>'+TRACK,
 hybrid:'<rect width="96" height="64" fill="#3a4a2c"/><path d="M0 0h40l-8 26H0Z" fill="#556b35"/><path d="M44 0h52v20L56 30Z" fill="#7a7a4a"/><path d="M50 36l46-10v38H58Z" fill="#6b5a3a"/><path d="M-4 20 100 34M30 -4 44 70" stroke="#ffffffcc" stroke-width="2"/><rect x="58" y="44" width="26" height="5" rx="2" fill="#fff"/><rect x="10" y="6" width="18" height="4" rx="2" fill="#ffffffd0"/>'+TRACK,
 topo:'<rect width="96" height="64" fill="#f4f1e4"/><path d="M48 0h48v40C80 36 60 20 48 0Z" fill="#d6e7c3"/><g fill="none" stroke="#c49a6c" stroke-width="1"><ellipse cx="66" cy="26" rx="34" ry="22"/><ellipse cx="66" cy="26" rx="25" ry="15"/><ellipse cx="66" cy="26" rx="16" ry="9"/><ellipse cx="66" cy="26" rx="7" ry="4"/><path d="M0 40c14-4 24 8 40 4"/></g>'+TRACK
}
const PREVIEW={...PREVIEW0,
 vector:'<rect width="96" height="64" fill="#f6f3ec"/><path d="M0 44c16-6 28 2 44-4s30-2 52-8v32H0Z" fill="#b9d9ea"/><path d="M58 0h38v22C82 24 66 14 58 0Z" fill="#d3e8c6"/><g fill="#e4ddd0"><rect x="10" y="8" width="10" height="8" rx="1"/><rect x="24" y="6" width="8" height="12" rx="1"/><rect x="36" y="10" width="12" height="7" rx="1"/></g><path d="M-4 24 100 30M46 -4 40 70" stroke="#fff" stroke-width="4"/><path d="M-4 24 100 30" stroke="#f3c969" stroke-width="2"/>'+TRACK,
 night:'<rect width="96" height="64" fill="#1a2128"/><path d="M0 44c16-6 28 2 44-4s30-2 52-8v32H0Z" fill="#0f2a3a"/><g fill="#26303a"><rect x="10" y="8" width="10" height="8" rx="1"/><rect x="24" y="6" width="8" height="12" rx="1"/><rect x="36" y="10" width="12" height="7" rx="1"/></g><path d="M-4 24 100 30M46 -4 40 70" stroke="#3a4652" stroke-width="3"/>'+TRACK.replaceAll('#ff7a3d','#6fd08f')
}
const BASES=[['vector','Modern','Klar und scharf, empfohlen'],['night','Nacht','Dunkle Karte, schont die Augen'],['osm','Straßenkarte','Klassisch mit allen Straßen'],['sat','Satellit','Fotos mit Orten und Grenzen'],['hybrid','Hybrid','Fotos mit Orten und Straßen'],['topo','Topografie','Wanderkarte mit Höhenlinien'],['local','Nur deine Wege','Ohne Karte, geht auch offline']]
Object.assign(paths,{
 wind:'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
 drop:'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z',
 building:'M4 21V7l8-4v18M12 21V9l8 3v9M2 21h20M7 10v.01M7 14v.01M16 14v.01M16 17v.01',
 palette:'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.4-4-8-9-8ZM7.5 11h.01M10 7h.01M15 7h.01',
 gear:'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 14H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10 3.1V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 10h.1a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1Z',
 flag:'M5 21V4m0 0h11l-2 4 2 4H5',
 minus:'M5 12h14',
 image:'M4 5h16v14H4ZM4 16l5-5 4 4 3-3 4 4M15 9h.01',
 swap:'m8 7-5 5 5 5M16 7l5 5-5 5',
 info:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 8v.01',
 alert:'M12 4 2.8 20h18.4ZM12 10v4.5M12 17.2v.01',
 chev:'m6 9 6 6 6-6'
})
const MX=(()=>{
 const OFM='https://tiles.openfreemap.org/',OFM_ATTR='<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> · Daten © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
 const D={appPhotos:true,density:'Punkten',trackMode:'solid',allColorMode:'vivid',trackWidth:1,trackOpacity:.94,trackCasing:true,trackFocus:'low',corridorWidth:false,arrows:true,ends:true,pauses:true,glow:true,googleLines:false,heatMode:'2d',heatPalette:'glut',heatRadius:1,heatIntensity:1,buildings:true,exag:1.4,pitch:62,camPreset:'oblique',light:'auto',lightHour:15,shadow:'mid',wxConsent:false,fx:'2',fxManual:'2',hill:'mid',haze:'mid',bStyle:'natur',bOpacity:1,windows:true,trees:true,grain:true,flyLen:'mid',flyDist:'mid',wx3d:true,tilt3d:true,dop:true,wxFx:'mid',wxDeep:true,wxVol:true,wxRain:true,wxWind:true,wxClouds:true,wxFog:true,wxSky:true,wxRun:true,forest:true,water:true,lights:true,wxFlash:true,wxPreview:'real',autoNight:true,seasons:true,keepMap:true,safeColors:false,slope:false,radar:true,warnings:true,fireworks:true,radarBolts:true,radarOpacity:.85}
 const CAM_PRESETS={flat:{pitch:0,zoomDelta:0,label:'Flach'},bird:{pitch:35,zoomDelta:-.4,label:'Vogel'},oblique:{pitch:60,zoomDelta:0,label:'Schräg'},chase:{pitch:72,zoomDelta:.5,label:'Verfolger'}}
 const opt=k=>cfg[k]??D[k],rad=Math.PI/180,root=document.documentElement
 const calm=()=>!cfg.motion||matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.webdriver
 const dark=()=>root.dataset.theme==='dark'||(root.dataset.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)
 const chosen=()=>cfg.online?(cfg.layer||'vector'):'local'
 /* Nachtkarte: „Modern“ wird nach Sonnenuntergang (Sonne unter −6°, am Kartenmittelpunkt, jetzt) von selbst „Nacht“. */
 // Wetter-Vorschau und Sonnenlauf zeigen eine andere Stunde als jetzt: Sie laufen auf der hellen Karte und dunkeln sie selbst ab.
 // Dasselbe gilt in 3D, wenn unter „Tageszeit“ fest eine helle Stunde gewählt ist: kein Mittagshimmel über einer Nachtkarte.
 let otherHour=false,dayLight=false
 const nightNow=()=>{if(otherHour||dayLight||!opt('autoNight'))return false;let c=null;try{c=map.getCenter()}catch{};return sun(Date.now(),c?c.lat:52.2,c?c.lng:8.2).alt<-6}
 const hourOf=(on,day=dayLight)=>{const was=base();otherHour=on;dayLight=day;if(base()!==was)mapBase()}
 const base=()=>{const b=chosen();return b==='vector'&&nightNow()?'night':b}
 const darkBase=()=>['sat','hybrid','night'].includes(base())||(base()==='local'&&dark())
 const before=()=>map.getLayer('trk-focus')?'trk-focus':map.getLayer('heat-dim')?'heat-dim':'heat'
 const hav=(a,b)=>{const dLa=(b[0]-a[0])*rad,dLo=(b[1]-a[1])*rad,s=Math.sin(dLa/2)**2+Math.cos(a[0]*rad)*Math.cos(b[0]*rad)*Math.sin(dLo/2)**2;return 12742e3*Math.asin(Math.sqrt(s))}
 const bearing=(a,b)=>{const y=Math.sin((b[0]-a[0])*rad)*Math.cos(b[1]*rad),x=Math.cos(a[1]*rad)*Math.sin(b[1]*rad)-Math.sin(a[1]*rad)*Math.cos(b[1]*rad)*Math.cos((b[0]-a[0])*rad);return (Math.atan2(y,x)/rad+360)%360}

 /* ---------- Paletten ---------- */
 const PAL={
  glut:['Glut',['rgba(20,8,40,0)','#3b0f70','#8c2981','#de4968','#fe9f6d','#fcfdbf']],
  aurora:['Aurora',['rgba(8,40,30,0)','#0d4f3c','#1f9d5c','#6fd08f','#d9f99d','#ffffff']],
  ozean:['Ozean',['rgba(8,24,48,0)','#0b3a6e','#1d6fa8','#2fc7e6','#a8f0ff','#ffffff']],
  klassisch:['Klassisch',['rgba(47,199,230,0)','rgba(47,199,230,.55)','#35e08a','#e6e035','#f49a39','#e4452f']]
 }
 const RAMP={
  speed:['#00b4ff','#00ff87','#ffe600','#ff2442'],
  ele:['#00c8ff','#2dff9f','#ffb700','#ff2442'],
  grade:['#00a6ff','#00f5d4','#00ff7b','#ffd000','#ff1e42'],
  time:['#b53bff','#00e5ff','#a3ff00','#ffea00']
 }
 /* Zweite Farbreihe für Farbsehschwäche: Helligkeit steigt gleichmäßig, Gegensätze laufen über Blau und Orange statt Rot und Grün. */
 const RAMP_SAFE={
  speed:['#1b2f9c','#3f8fd2','#f0b429','#fff15c'],
  ele:['#1b2f9c','#3f8fd2','#f0b429','#fff15c'],
  grade:['#0b4fb3','#6fb1e8','#f2f2f2','#f5a742','#a84300'],
  time:['#3b0f8f','#2f7fb8','#63c7a0','#ffe45c']
 }
 const ramp=m=>(opt('safeColors')?RAMP_SAFE:RAMP)[m]
 const stops=(cols,from=0)=>cols.flatMap((c,i)=>[from+(1-from)*i/(cols.length-1),c])
 const grad=cols=>'linear-gradient(90deg,'+cols.join(',')+')'

 /* ---------- Basiskarte ---------- */
 const styleCache={}
 const ofmStyle=n=>styleCache[n]??=fetch(OFM+'styles/'+n,{signal:AbortSignal.timeout?.(12000)}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{delete styleCache[n];throw e})
 const ensureOfm=()=>{if(!map.getSource('ofm'))map.addSource('ofm',{type:'vector',url:OFM+'planet',attribution:OFM_ATTR})}
 const deLabel=tf=>JSON.stringify(tf||'').includes('"name')?['coalesce',['get','name:'+Lang.lang],['get','name:latin'],['get','name']]:tf
 let baseEpoch=0,ofmWarned=false
 const gaps=new Map()
 function clearBase(){
  const st=map.getStyle()
  for(const l of st.layers)if(l.id.startsWith('base-'))map.removeLayer(l.id)
  for(const id of Object.keys(st.sources))if(id.startsWith('base-'))map.removeSource(id)
 }
 async function vector(name,ep,hybrid){
  for(const k in seasonSrc)delete seasonSrc[k];seasonKey=''
  const st=await ofmStyle(name);if(ep!==baseEpoch)return
  try{map.setGlyphs(st.glyphs)}catch{}
  try{map.setSprite(st.sprite)}catch{}
  ensureOfm()
  for(const [id,src] of Object.entries(st.sources))if(id!=='openmaptiles'&&!hybrid)map.addSource('base-v-'+id,src)
  for(const l of st.layers){
   if(l.type==='fill-extrusion'||isGuide(l))continue
   if(hybrid&&!(l.type==='symbol'||(l.type==='line'&&/^(road|bridge|tunnel|highway)/.test(l.id))))continue
   const n={...l,id:'base-v-'+l.id}
   if(l.type==='fill'&&!hybrid&&/wood|forest|grass|park|meadow|farm|scrub|heath|landcover|orchard|vineyard|cemetery|pitch|golf|garden/.test(l.id)&&!/residential|industrial|commercial|ice|glacier|sand|water|wetland|rock/.test(l.id))seasonSrc[n.id]={c:(name==='dark'&&NIGHT[l.id]?.[0]==='fill-color'?NIGHT[l.id][1]:l.paint?.['fill-color']),wood:/wood|forest|orchard/.test(l.id)}
   if(!hybrid&&(l.type==='background'||l.type==='fill'&&/residential|suburb|neighbourhood/.test(l.id))&&l.paint?.[l.type+'-color'])seasonSrc[n.id]={c:l.paint[l.type+'-color'],ground:l.type+'-color'}
   if(n.paint?.['fill-pattern']==='wood-pattern'){const p={...n.paint};delete p['fill-pattern'];n.paint=p}
   if(l.source)n.source=l.source==='openmaptiles'?'ofm':'base-v-'+l.source
   if(l.layout?.['text-field'])n.layout={...l.layout,'text-field':deLabel(l.layout['text-field'])}
   if(hybrid&&l.type==='line')n.paint={...l.paint,'line-opacity':.5}
   if(l.type==='symbol'&&(hybrid||name==='dark'))n.paint={...l.paint,'text-color':hybrid?'#ffffff':'#d3dcd8','text-halo-color':'rgba(5,10,14,.9)','text-halo-width':1.5}
   // Papierkörbe, Bänke und Ähnliches überladen die schräge Ansicht.
   if(l['source-layer']==='poi'&&l.filter)n.filter=['all',l.filter,['!',['in',['coalesce',['get','subclass'],''],['literal',['waste_basket','bench','recycling','vending_machine','bicycle_parking','post_box','telephone','toilets','information','picnic_site','bollard','gate','lift_gate','cycle_barrier','atm','parking','drinking_water','motorcycle_parking']]]]]
   const nt=name==='dark'&&NIGHT[l.id];if(nt)n.paint={...n.paint,[nt[0]]:nt[1]}
   if(name==='liberty'&&!hybrid&&l['source-layer']==='water')n.paint={...n.paint,'fill-color':'#8cc3ea'}
   try{map.addLayer(n,l.type==='symbol'?upper():before())}catch(e){console.warn(e)}
  }
  guide()
 }
 /* Orientierung: Ortsnamen, Grenzen und Ufer kommen auf allen Online-Karten aus einer Hand. Sie liegen über Geländeschatten,
    Regenradar, Warnflächen und Abdunklung, aber unter den Wegen. Die Farben hängen nur davon ab, ob die Karte darunter dunkel ist. */
 const upper=()=>map.getLayer('heat')?'heat':undefined
 const GUIDE=/^(boundary|water|waterway|place|water_name|aerodrome_label)$/,isGuide=l=>l.type==='symbol'?GUIDE.test(l['source-layer']):l['source-layer']==='boundary'
 const NIGHT={background:['background-color','#222b29'],water:['fill-color','#17506f'],waterway:['line-color','#2b7396'],landuse_residential:['fill-color','#343c3a'],landcover_wood:['fill-color','#1f3a2b'],landuse_park:['fill-color','#22402f'],highway_minor:['line-color','#414b49'],highway_major_subtle:['line-color','#55605d'],highway_major_inner:['line-color','#59645f'],highway_motorway_subtle:['line-color','#6b7470'],highway_motorway_inner:['line-color','#747d78']}
 const zoomed=(...a)=>['interpolate',['linear'],['zoom'],...a]
 function guide(){
  ensureOfm();const dk=darkBase(),at=upper()
  const add=(id,l)=>{try{map.addLayer({id:'base-n-'+id,source:'ofm',...l},at)}catch(e){console.warn(e)}}
  // Ufer und Flüsse
  const shore=dk?'#7cc6ea':'#2f7fb8',wet=['!=',['get','brunnel'],'tunnel']
  add('shore',{type:'line','source-layer':'water',filter:wet,layout:{'line-join':'round'},paint:{'line-color':shore,'line-width':zoomed(3,.6,8,1,14,1.6),'line-opacity':zoomed(3,.7,8,.85,16,.6)}})
  add('river',{type:'line','source-layer':'waterway',filter:['all',wet,['in',['get','class'],['literal',['river','canal']]]],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':shore,'line-width':zoomed(6,.7,10,1.3,14,2.2),'line-opacity':zoomed(6,.55,9,.8,16,.5)}})
  // Grenzen: auf dunklen Karten leuchtet der Saum in der Grenzfarbe, auf hellen ist er weiß
  const lvl=['to-number',['get','admin_level'],99],land=['!=',['get','maritime'],1]
  // fade: Zoomstufen, zwischen denen die Linie erscheint. Weltweit wären Landesgrenzen nur Gewimmel.
  const border=(id,f,w,c,dash,minzoom,fade)=>{const op=v=>fade?zoomed(fade[0],0,fade[1],v):v;const filter=['all',land,...f],o={'source-layer':'boundary',type:'line',filter,...(minzoom?{minzoom}:{})},wide=w.map((v,i)=>i%2?v+(dk?4:2):v)
   add(id+'-edge',{...o,layout:{'line-join':'round'},paint:{'line-color':dk?c:'#ffffff','line-opacity':op(dk?.28:.85),'line-blur':dk?2:0,'line-width':zoomed(...wide)}})
   add(id,{...o,layout:{'line-join':'round'},paint:{'line-color':c,'line-width':zoomed(...w),'line-opacity':op(1),...(dash?{'line-dasharray':dash}:{})}})}
  border('district',[['>=',lvl,5],['<=',lvl,8]],[8,.6,14,1.4],dk?'#b9a9c9':'#8a7a9c',[2,2],8)
  border('state',[['>=',lvl,3],['<=',lvl,4]],[3,.8,7,2,12,3.2],dk?'#e6ccff':'#7d4fa8',[5,1.5],3,[3,4.4])
  border('country',[['==',lvl,2]],[2,1.1,6,2.6,12,4.5],dk?'#ffcf70':'#a3324f')
  const font=(b,i)=>['Noto Sans '+(b?'Bold':i?'Italic':'Regular')],name=['coalesce',['get','name:'+Lang.lang],['get','name:latin'],['get','name']]
  const ink=dk?'#ffffff':'#101c17',halo=dk?'rgba(5,10,14,.95)':'rgba(255,255,255,.96)',cls=(...c)=>['in',['get','class'],['literal',c]],rank=['to-number',['get','rank'],99]
  const label=(id,src,filter,size,o={})=>add(id+'-name',{type:'symbol','source-layer':src,filter,...(o.min?{minzoom:o.min}:{}),...(o.max?{maxzoom:o.max}:{}),
   layout:{'text-field':name,'text-font':font(o.bold,o.italic),'text-size':zoomed(...size),'text-max-width':o.wide||8,'text-padding':o.pad??3,...(o.line?{'symbol-placement':'line','symbol-spacing':350}:{'symbol-sort-key':rank}),...(o.caps?{'text-transform':'uppercase','text-letter-spacing':.12}:{})},
   paint:{'text-color':o.color||ink,'text-halo-color':halo,'text-halo-width':o.halo||1.9,'text-halo-blur':.3}})
  const point=['==',['geometry-type'],'Point'],sea=dk?'#a9dcf7':'#0f4f80'
  // Was zuletzt kommt, hat bei Platzmangel Vorrang: Länder vor Städten vor Dörfern.
  label('river','waterway',['!=',['geometry-type'],'Point'],[10,12,15,14],{min:10,italic:true,line:true,color:sea})
  label('lake-line','water_name',['!=',['geometry-type'],'Point'],[6,12,14,15],{italic:true,line:true,color:sea})
  label('lake','water_name',point,[0,11,8,14,14,16],{italic:true,color:sea,wide:6})
  label('airport','aerodrome_label',['has','iata'],[10,11,14,13],{min:10})
  label('hamlet','place',cls('hamlet','isolated_dwelling','neighbourhood','quarter','island','islet'),[11,11,15,14],{min:11})
  label('suburb','place',cls('suburb'),[10,11,15,15],{min:10})
  label('village','place',cls('village'),[9,11.5,12,14,15,17],{min:9})
  label('state','place',cls('state','province'),[4,10.5,8,14],{min:4,max:8.5,caps:true,color:dk?'#ead6ff':'#5f3587'})
  label('town','place',cls('town'),[6,12,9,14,13,18],{min:6,bold:true})
  label('city','place',cls('city'),[3,12,7,15.5,11,21],{min:3,bold:true,halo:2.2})
  label('country','place',cls('country'),[1,10.5,4,15,7,20],{max:9,bold:true,halo:2.2,color:dk?'#ffe2a6':'#7a1f38'})
 }
 // Straßenkarte und Topografie haben eigene Ortsnamen im Bild. In 3D liegen die flach im Gelände, dann stehen unsere darüber.
 function guideNames(){
  const v=['osm','topo'].includes(base())&&!tilted?'none':'visible'
  for(const l of map.getStyle().layers)if(l.type==='symbol'&&l.id.startsWith('base-n-')&&(l.layout?.visibility||'visible')!==v)map.setLayoutProperty(l.id,'visibility',v)
 }
 // Straßennamen liegen in 3D sonst verzerrt am Boden und wiederholen sich alle paar Meter.
 function streetNames(){for(const id of ['path','minor','major'].map(k=>'base-v-highway-name-'+k))if(map.getLayer(id)){
  if(map.getLayoutProperty(id,'text-pitch-alignment')===(tilted?'viewport':'map'))continue
  map.setLayoutProperty(id,'text-pitch-alignment',tilted?'viewport':'map');map.setLayoutProperty(id,'symbol-spacing',tilted?900:250)}}
 const glyphs=()=>{try{map.setGlyphs(OFM+'fonts/{fontstack}/{range}.pbf')}catch{}}
 function raster(id,url,o){map.addSource('base-'+id,{type:'raster',tiles:[url],tileSize:256,...o});map.addLayer({id:'base-'+id,type:'raster',source:'base-'+id,paint:{'raster-fade-duration':200}},before())}
 function image(id,url,b){map.addSource('base-'+id,{type:'image',url,coordinates:[[b[0][1],b[1][0]],[b[1][1],b[1][0]],[b[1][1],b[0][0]],[b[0][1],b[0][0]]]});map.addLayer({id:'base-'+id,type:'raster',source:'base-'+id,paint:{'raster-fade-duration':0}},before())}
 const osm=()=>raster('osm','https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxzoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'})
 function ofmFail(){if(!ofmWarned){ofmWarned=true;say('OpenFreeMap ist gerade nicht erreichbar. Eine andere Karte wird gezeigt.')}}
 // Grundkarte nur neu aufbauen, wenn sich etwas an ihr ändert. Vorher wurde sie bei jedem Neuzeichnen
 // (Tageswechsel, Webkonto-Abgleich, Live-Punkte) komplett entfernt und neu geladen: die Karte „lud neu“.
 let baseKey=''
 // Zuletzt angesehene Kartenteile (sw.js). Der leere Speicher „off“ sagt dem Service Worker auch nach einem Neustart, dass nichts behalten werden soll.
 async function keepMap(){if(typeof caches!=='object')return
  try{if(opt('keepMap'))await caches.delete('lh2gpx-map-off');else{await caches.open('lh2gpx-map-off');await caches.delete('lh2gpx-map-1')}navigator.serviceWorker?.controller?.postMessage('map')}catch{}}
 /* Jahreszeiten: Wiesen und Wälder der Vektorkarte färben sich nach dem Monat des gewählten Wegs (sonst heute).
    Südhalbkugel um ein halbes Jahr versetzt. Nur auf hellen Vektorkarten; Farbausdrücke werden rekursiv getönt. */
 const seasonSrc={};let seasonKey=''
 const cc=document.createElement('canvas').getContext('2d')
 const rgba=c=>{cc.fillStyle='#000';cc.fillStyle=c;const v=cc.fillStyle;if(v[0]==='#')return [parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16),1];const m=v.match(/[\d.]+/g)||[0,0,0,1];return [+m[0],+m[1],+m[2],m[3]!=null?+m[3]:1]}
 const toned=(c,to,t)=>{if(typeof c==='string'&&/^(#|rgb|hsl)/.test(c)){const a=rgba(c),b=rgba(to);return 'rgba('+[0,1,2].map(i=>Math.round(a[i]+(b[i]-a[i])*t)).join(',')+','+a[3]+')'}return Array.isArray(c)?c.map(x=>toned(x,to,t)):c}
 function seasonNow(){
  const a=replay&&series&&!Array.isArray(series)?series.at(percent):null,p=a?.p||selected?.pts?.[0],t=a?.time??p?.[2]??Date.now()
  let m=new Date(t).getMonth();const lat=p?p[0]:(map.getCenter?.().lat??50);if(lat<0)m=(m+6)%12
  return m===11||m<2?'winter':m<5?'spring':m<8?'summer':'autumn'
 }
 const SNOW={grass:['#eaf1f6',.88],wood:['#c3d0d1',.62],ground:['#eef3f7',.8]}
 const SEASON={winter:{grass:['#e4e8e0',.5],wood:['#8d9a8e',.45]},spring:{grass:['#9fdc7c',.28],wood:['#7fcf6a',.25]},summer:null,autumn:{grass:['#d2c27a',.38],wood:['#c8702a',.6]}}
 function seasons(){
  // Liegt am angezeigten Ort Schnee, wird der Boden weiß. Weit herausgezoomt nicht: Das Wetter gilt nur für die Umgebung.
  const se=opt('seasons')&&base()==='vector'?seasonNow():'summer',sn=opt('seasons')&&base()==='vector'&&!darkBase()&&snowy(),key=se+'|'+sn+'|'+Object.keys(seasonSrc).length
  if(key===seasonKey)return;seasonKey=key;const S=SEASON[se]
  const lay=(c,far,near)=>{const a=far?toned(c,far[0],far[1]):c;if(!sn||!near)return a;const b=toned(c,near[0],near[1]);return /"zoom"/.test(JSON.stringify(c))?b:zoomed(8,a,10.5,b)}
  for(const [id,o] of Object.entries(seasonSrc)){if(!map.getLayer(id)||o.c==null)continue;if(o.ground){try{map.setPaintProperty(id,o.ground,lay(o.c,null,SNOW.ground))}catch{}continue}const k=o.wood?'wood':'grass';try{map.setPaintProperty(id,'fill-color',lay(o.c,S&&S[k],SNOW[k]))}catch{}}
  if(map.getLayer('wood3d'))forest(true)
 }
 setInterval(()=>{if(cfg.online&&chosen()==='vector'&&opt('autoNight')&&!document.hidden&&base()!==baseKey.split('|')[0])mapBase()},120000)
 function mapBase(force){
  const key=[base(),darkBase(),cfg.online,cfg.lines,opt('slope'),cfg.area,!records.length&&!draft].join('|')
  if(!force&&key===baseKey&&map.getStyle?.()?.layers?.some(l=>l.id.startsWith('base-'))){ready.then(()=>{paintTracks();seasons();radar.moved();warn.moved();radarFollow()});return}
  const ep=++baseEpoch
  ready.then(async()=>{
   if(ep!==baseEpoch)return
   baseKey=key;clearBase();gaps.clear()
   map.setPaintProperty('bg','background-color',darkBase()?'#222b29':'#e7efe4')
   const L=base()
   try{
    if(L==='vector'||L==='night')await vector(L==='night'?'dark':'liberty',ep).catch(()=>{if(ep===baseEpoch){ofmFail();osm()}})
    else if(L==='topo')raster('topo','https://tile.opentopomap.org/{z}/{x}/{y}.png',{maxzoom:17,attribution:'© OpenStreetMap contributors, SRTM · <a href="https://opentopomap.org" target="_blank" rel="noopener">OpenTopoMap</a> (CC BY-SA)'})
    else if(L==='sat'||L==='hybrid'){
     raster('sat',eox+'s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',{maxzoom:13,attribution:credits})
     if(L==='hybrid')await vector('liberty',ep,true).catch(()=>{if(ep===baseEpoch)raster('overlay',eox+'overlay_bright_3857/default/g/{z}/{y}/{x}.png',{maxzoom:13,attribution:'Data © OpenStreetMap contributors, Rendering © EOX and MapServer'})})
    }else if(L==='osm')osm()
    else if(!records.length&&!draft)image('sample','sample.webp',[[47.4,11],[47.476,11.133]])
    else{const area=cfg.areas.find(a=>a.id===cfg.area);if(area?.img)image('area',area.img,area.bounds)}
    if(ep!==baseEpoch)return
    if(cfg.online&&!map.getLayer('base-n-shore')&&(L==='sat'||L==='osm'||L==='topo')){glyphs();guide()}
    if(cfg.online&&cfg.lines){map.addSource('base-lines',DEM.contours({dark:darkBase()}));map.addLayer({id:'base-lines',type:'raster',source:'base-lines'},before())}
    if(cfg.online&&opt('slope')){map.addSource('base-steep',DEM.steep());map.addLayer({id:'base-steep',type:'raster',source:'base-steep',minzoom:10,paint:{'raster-opacity':.62,'raster-fade-duration':200}},before())}
   }catch(e){console.warn(e)}
   paintTracks();apply3D();seasons();radar.moved();radar.rebuild();warn.rebuild()
  })
 }
 map.setMissingStyleImageResolver(id=>{if(!map.hasImage(id))map.addImage(id,{width:1,height:1,data:new Uint8Array(4)})})
 /* Kacheln, die wegen einer Störung fehlen, holt die Karte von selbst nach: nach 4, 15 und 60 s und sobald das Internet zurück ist.
    Eine einzelne fehlende Kachel ist keine Meldung wert, erst wenn auch der zweite Versuch scheitert. */
 const HEAL=/^(base-|account-)|^(ofm|dop20|dem3d|dem3dh)$/,WAIT=[4e3,15e3,6e4];let healT=0,healN=0,healSaid=false
 function heal(){
  clearTimeout(healT);healT=0;const list=[...gaps];gaps.clear()
  for(const [id,tiles] of list){if(!map.getSource(id))continue
   // MapLibre hält eine neu angeforderte Fehlkachel für zeichenbar (Zustand „expired“) und stürzt ohne Bild ab: bis zum Eintreffen gilt sie als ladend.
   const bad=[...tiles.values()].filter(t=>t?.state==='errored')
   try{if(tiles.has(''))map.getSource(id).setUrl?.(OFM+'planet');else if(bad.length)map.refreshTiles(id,bad.map(t=>{const {z,x,y}=t.tileID.canonical;return{z,x,y}}))}catch(e){console.warn(e)}
   for(const t of bad)if(t.state==='expired')t.state='loading'}
 }
 map.on('error',e=>{
  const id=String(e.sourceId||''),code=e.error?.status,c=e.tile?.tileID?.canonical
  if(!HEAL.test(id)||code>=400&&code<500&&code!==429||e.error?.name==='AbortError'||!c&&id!=='ofm')return
  if(id==='account-vectors'&&!waysDown){waysDown=true;paintTracks()}
  if(!gaps.has(id))gaps.set(id,new Map());gaps.get(id).set(c?[c.z,c.x,c.y].join():'',c&&e.tile)
  if(healT)return
  if(healN>=1&&!healSaid&&navigator.onLine){healSaid=true;say('Der Kartendienst antwortet gerade nicht. Fehlende Teile der Karte werden nachgeladen.')}
  if(healN<WAIT.length)healT=setTimeout(heal,WAIT[healN++])
 })
 // Ruht die Karte ohne Lücken, beginnt die Zählung von vorn.
 map.on('idle',()=>{if(!healT&&!gaps.size){healN=0;healSaid=false;if(waysDown){waysDown=false;paintTracks()}}})
 addEventListener('online',()=>{healN=0;heal()})

 /* ---------- Eigene Ebenen ---------- */
 const R=()=>map.getLayer('pts')?'pts':undefined
 function layers(){
  map.setMaxPitch?.(85)
  for(const id of ['selseg','prog','hex'])if(!map.getSource(id))map.addSource(id,{type:'geojson',data:emptyFC})
  const round={'line-cap':'round','line-join':'round'}
  map.addLayer({id:'trk-focus',type:'background',paint:{'background-color':'#f8f5ee','background-opacity':0,'background-opacity-transition':{duration:350}}},'heat')
  map.addLayer({id:'heat-dim',type:'background',paint:{'background-color':'#05090c','background-opacity':0,'background-opacity-transition':{duration:500}}},'heat')
  map.addLayer({id:'hex3d',type:'fill-extrusion',source:'hex',layout:{visibility:'none'},paint:{'fill-extrusion-color':['to-color',['get','c']],'fill-extrusion-height':['to-number',['get','h'],0],'fill-extrusion-opacity':.88,'fill-extrusion-vertical-gradient':true}},'trk-halo')
  map.addLayer({id:'trk-casing',type:'line',source:'tracks',filter:['==',['get','dash'],0],layout:round,paint:{'line-color':'#ffffff','line-width':6,'line-opacity':.92}},'trk-halo')
  map.addLayer({id:'trk-glow',type:'line',source:'tracks',filter:['==',['get','sel'],1],layout:round,paint:{'line-color':'#6fd08f','line-width':18,'line-blur':12,'line-opacity':0}},'trk-halo')
  map.addLayer({id:'trk-hover',type:'line',source:'tracks',filter:['==',['get','id'],''],layout:round,paint:{'line-color':'#facc15','line-width':7,'line-opacity':.95}},R())
  map.addLayer({id:'trk-hit',type:'line',source:'tracks',filter:['==',['get','dash'],0],layout:round,paint:{'line-color':'#000000','line-width':18,'line-opacity':0}},R())
  map.addLayer({id:'selseg-glow',type:'line',source:'selseg',layout:round,paint:{'line-color':'#fff','line-width':18,'line-blur':10,'line-opacity':0}},R())
  map.addLayer({id:'selseg',type:'line',source:'selseg',layout:round,paint:{'line-color':'#fff','line-width':6}},R())
  map.addLayer({id:'prog-glow',type:'line',source:'prog',layout:round,paint:{'line-color':'#ffffff','line-width':16,'line-blur':10,'line-opacity':.6}},R())
  map.addLayer({id:'prog',type:'line',source:'prog',layout:round,paint:{'line-color':'#ffffff','line-width':3.8}},R())
  // Kometenschweif der Wiedergabe (Phase 3, statt deck.gl TripsLayer: liegt auf dem Gelände, kein Zusatzpaket)
  map.addSource('trail',{type:'geojson',lineMetrics:true,data:emptyFC})
  map.addLayer({id:'trail-glow',type:'line',source:'trail',layout:round,paint:{'line-width':['interpolate',['linear'],['zoom'],8,10,16,22],'line-blur':8,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(255,170,60,0)',.6,'rgba(255,140,50,.25)',1,'rgba(255,220,120,.85)']}},R())
  map.addLayer({id:'trail',type:'line',source:'trail',layout:round,paint:{'line-width':['interpolate',['linear'],['zoom'],8,3,16,7],'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(255,122,61,0)',.5,'rgba(255,122,61,.6)',.9,'#ffb36b',1,'#fff6d8']}},R())
  ShowMap.endLayer(map,{id:'way-ends'})
  map.addImage('mx-arrow',arrowImage(),{sdf:true,pixelRatio:2})
  map.addLayer({id:'trk-arrows',type:'symbol',source:'tracks',filter:['==',['get','sel'],1],layout:{'symbol-placement':'line','symbol-spacing':95,'icon-image':'mx-arrow','icon-size':['interpolate',['linear'],['zoom'],8,.65,16,1.05],'icon-allow-overlap':true,'icon-ignore-placement':true,'icon-rotation-alignment':'map'},paint:{'icon-color':'#ffffff','icon-halo-color':'#000b','icon-halo-width':1.4}},R())
  map.addSource('trk-rests',{type:'geojson',data:emptyFC})
  map.addLayer({id:'trk-rests',type:'circle',source:'trk-rests',paint:{'circle-radius':['interpolate',['linear'],['zoom'],8,3,16,6.5],'circle-color':'#ffffff','circle-stroke-color':'#7c3aed','circle-stroke-width':['interpolate',['linear'],['zoom'],8,2,16,3.4]}},R())
  map.addLayer({id:'trk-rests-label',type:'symbol',source:'trk-rests',minzoom:9,layout:{'text-field':['get','t'],'text-font':['Noto Sans Bold'],'text-size':['interpolate',['linear'],['zoom'],9,10.5,16,13],'text-variable-anchor':['left','right','top','bottom'],'text-radial-offset':.9,'text-justify':'auto','symbol-sort-key':['get','k'],'text-padding':4},paint:{'text-color':'#4c1d95','text-halo-color':'#fffffff2','text-halo-width':1.8}},R())
  map.addLayer({id:'live-halo',type:'line',source:'live',layout:round,paint:{'line-color':'#ffffff','line-width':['interpolate',['linear'],['zoom'],6,7,15,11],'line-opacity':.92}},'live')
  map.addLayer({id:'loc-halo',type:'circle',source:'loc',paint:{'circle-radius':22,'circle-color':'#246ee3','circle-opacity':.18,'circle-stroke-color':'#246ee3','circle-stroke-opacity':.35,'circle-stroke-width':1}},'loc')
  map.setPaintProperty('replay','circle-opacity',0);map.setPaintProperty('replay','circle-stroke-opacity',0)
  map.setPaintProperty('live','line-color','#ff4526');map.setPaintProperty('live','line-width',['interpolate',['linear'],['zoom'],6,3.8,15,6.8])
  map.setPaintProperty('pts','circle-stroke-color','#fff');map.setPaintProperty('pts','circle-stroke-width',1.8);map.setPaintProperty('pts','circle-radius',4.5)
  map.on('click','selseg',e=>{const f=e.features?.[0];if(f&&selected)pick(selected)})
  map.on('click','trk-hit',e=>{const r=trackIndex.get(e.features?.[0]?.properties?.id);if(r)pick(r)})
  let hoverId=''
  map.on('mousemove','trk-hit',e=>{
   const id=e.features?.[0]?.properties?.id||''
   if(id!==hoverId){hoverId=id;if(map.getLayer('trk-hover'))map.setFilter('trk-hover',['==',['get','id'],hoverId])}
   map.getCanvas().style.cursor=id?'pointer':''
  })
  map.on('mouseleave','trk-hit',()=>{
   if(hoverId){hoverId='';if(map.getLayer('trk-hover'))map.setFilter('trk-hover',['==',['get','id'],''])}
   map.getCanvas().style.cursor=''
  })
  paintTracks();applyHeat()
 }
 /* Pfeil als Abstandsfeld, wie MapLibre es für einfärbbare Bilder erwartet: Rand bei 3/4 Deckkraft, 8 Pixel Verlauf.
    Ein gewöhnliches Bild ergab ausgefranste Pfeile mit schwarzen Punkten. */
 function arrowImage(){
  const s=40,P=[[10,8],[32,20],[10,32],[16,20]],data=new Uint8Array(s*s*4)
  for(let y=0;y<s;y++)for(let x=0;x<s;x++){let d=Infinity,inside=false
   for(let i=0,j=3;i<4;j=i++){const [ax,ay]=P[j],[bx,by]=P[i],px=x+.5,py=y+.5,u=bx-ax,v=by-ay,t=Math.max(0,Math.min(1,((px-ax)*u+(py-ay)*v)/(u*u+v*v)))
    d=Math.min(d,Math.hypot(px-ax-t*u,py-ay-t*v));if(ay>py!==by>py&&px<ax+(py-ay)*u/v)inside=!inside}
   data[(y*s+x)*4+3]=Math.max(0,Math.min(255,Math.round(255*(.75+(inside?d:-d)/8))))}
  return {width:s,height:s,data}}
 ready.then(layers)

 /* ---------- Wege ---------- */
 const valid=c=>/^#[0-9a-f]{3,8}$/i.test(c||'')
 const zw=(a,b,c)=>['interpolate',['linear'],['zoom'],4,a,10,b,16,c]
 const DAY_COLS=['#ff4d00','#0077ff','#00b85c','#a200ff','#ff9500','#00b8d4','#ff006e','#4c3aff']
 const DAY_COLS_DK=['#ff621f','#26a9ff','#00ff87','#cf5cff','#ffd000','#00f0ff','#ff3b9a','#7c6bff']
 const DAY_SAFE=['#0072b2','#e69f00','#009e73','#cc79a7','#56b4e9','#d55e00','#5b3fa8','#7a6a00']
 const DAY_SAFE_DK=['#56b4e9','#e69f00','#2fd6a3','#e79ac6','#f0e442','#ff8a2b','#b9a5ff','#ffffff']
 // Farben je Fortbewegung, gleich für Karte und Legende: Zu Fuß, Rad, Auto, ÖPNV, Flug
 const actCols=dk=>opt('safeColors')?dk?['#2fd6a3','#56b4e9','#ff8a2b','#e79ac6','#f0e442']:['#009e73','#0072b2','#d55e00','#cc79a7','#3d3d3d']:dk?['#00ff87','#00d4ff','#ff6b00','#d05cff','#ff3b9a']:['#00b85c','#0088ff','#ff4d00','#a200ff','#ff006e']
 // Beim Jahresvergleich (maptools.js) treten die eigenen Wege zurück, dort zeichnet der Regler je Seite ein Jahr.
 const WAYS=['trk','trk-casing','trk-halo','trk-glow','trk-hover','trk-hit','pts','prog','prog-glow','trail','trail-glow','trk-dash','trk-arrows','trk-rests','trk-rests-label','selseg','selseg-glow','account-vectors','account-vectors-casing'];let waysOff=false
 const showWays=v=>{for(const id of WAYS)if(map.getLayer(id))map.setLayoutProperty(id,'visibility',v?'visible':'none')}
 function hideWays(on){waysOff=on;if(!on)showWays(true);paintTracks()}
 let waysDown=false // Serverkacheln der Wege fehlen gerade: dann zeichnet die Karte ihre eigenen, ausgedünnten Wege
 function paintTracks(){
  if(!map.getLayer('trk-glow'))return
  const sel=['==',['get','sel'],1],w=+opt('trackWidth')||1,seg=opt('trackMode')!=='solid'&&cache.seg,cw=!!opt('corridorWidth')
  const dk=darkBase(),op=Math.max(.2,Math.min(1,Number(opt('trackOpacity'))||.94)),casingOn=opt('trackCasing')!==false
  const colMode=opt('allColorMode')||'vivid',safe=opt('safeColors'),act=actCols(dk)
  const baseCol=valid(cfg.trackColor)&&colMode==='custom'?cfg.trackColor:safe?dk?'#4fa8ff':'#e07b00':dk?'#00f5b8':'#ff4d00'
  const otherCol=colMode==='activity'
   ?['match',['get','cat'],...['walk','bike','car','transit','air'].flatMap((k,i)=>[k,act[i]]),baseCol]
   :colMode==='day'
    ?['match',['get','dcol'],...(safe?dk?DAY_SAFE_DK:DAY_SAFE:dk?DAY_COLS_DK:DAY_COLS).flatMap((c,i)=>[i,c]),baseCol]
    :baseCol
  const selCol=safe?dk?'#ffe14d':'#0057d9':dk?'#00ff87':'#00b85c',halo=dk?'#040a07':'#ffffff'
  // Wege, die schon als Serverkacheln in voller Genauigkeit daliegen, zeichnet die Karte nicht noch einmal ausgedünnt darüber.
  const tiles=!!map.getLayer('account-vectors')&&!cw&&!waysDown,twice=['all',['==',['get','srv'],1],['!',sel]]
  const otherW=cw?['*',zw(2.2*w,3.6*w,5.6*w),['to-number',['get','cw'],1]]:zw(2.2*w,3.6*w,5.6*w)
  const casingW=cw?['+',['*',zw(2.2*w,3.6*w,5.6*w),['to-number',['get','cw'],1]],3.4]:zw(4.2*w,6.4*w,9.2*w)
  const focusMap={off:0,low:.11,mid:.26,high:.46}
  const fOp=heat?0:(focusMap[opt('trackFocus')]??.11)
  if(map.getLayer('trk-focus')){
   map.setPaintProperty('trk-focus','background-color',dk?'#050a07':'#faf7f0')
   map.setPaintProperty('trk-focus','background-opacity',fOp)
  }
  if(map.getLayer('trk-casing')){
   map.setPaintProperty('trk-casing','line-color',halo)
   map.setPaintProperty('trk-casing','line-width',casingW)
   const o=casingOn&&!heat?Math.min(1,op*(dk?.88:.95)):0
   map.setPaintProperty('trk-casing','line-opacity',tiles&&o?['case',twice,0,o]:o)
  }
  for(const id of ['trk','trk-dash']){
   map.setPaintProperty(id,'line-color',['case',sel,selCol,otherCol])
   map.setPaintProperty(id,'line-width',['case',sel,zw(4.0*w,6.2*w,9.0*w),otherW])
   map.setPaintProperty(id,'line-opacity',heat?tiles?['case',twice,0,.14]:.14:['case',sel,seg?0:1,...(tiles?[twice,0]:[]),op])
  }
  map.setPaintProperty('trk-halo','line-color',halo)
  map.setPaintProperty('trk-halo','line-width',zw(7.6*w,11.2*w,15.6*w))
  map.setPaintProperty('trk-halo','line-opacity',heat?.08:dk?.88:.98)
  map.setPaintProperty('trk-glow','line-color',selCol)
  map.setPaintProperty('trk-glow','line-width',zw(15*w,26*w,36*w))
  map.setPaintProperty('trk-glow','line-opacity',opt('glow')&&!heat?(dk?.78:.46):0)
  if(map.getLayer('trk-hover')){
   map.setPaintProperty('trk-hover','line-color',dk?'#fde047':'#f59e0b')
   map.setPaintProperty('trk-hover','line-width',zw(5.2*w,7.6*w,11*w))
  }
  if(map.getLayer('live-halo'))map.setPaintProperty('live-halo','line-color',halo)
  if(map.getLayer('account-vectors')){
   map.setPaintProperty('account-vectors','line-color',otherCol)
   map.setPaintProperty('account-vectors','line-width',zw(2.0*w,3.4*w,5.2*w))
   map.setPaintProperty('account-vectors','line-opacity',heat?.14:op)
   if(map.getLayer('account-vectors-casing')){map.setPaintProperty('account-vectors-casing','line-color',halo);map.setPaintProperty('account-vectors-casing','line-width',zw(4*w,6.2*w,8.4*w));map.setPaintProperty('account-vectors-casing','line-opacity',casingOn&&!heat?Math.min(1,op*(dk?.88:.95)):0)}
   // Bei Breite nach Häufigkeit zeichnet die Karte selbst: Die Kacheln kennen sie nicht.
   for(const id of ['account-vectors','account-vectors-casing'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility',cw?'none':'visible')
  }
  if(map.getLayer('account-vectors-casing')){
   map.setPaintProperty('account-vectors-casing','line-color',halo)
   map.setPaintProperty('account-vectors-casing','line-width',zw(4.0*w,6.0*w,8.6*w))
   map.setPaintProperty('account-vectors-casing','line-opacity',casingOn&&!heat?Math.min(1,op*(dk?.85:.92)):0)
  }
  const cols=ramp(opt('trackMode'))||ramp('speed')
  const rampExpr=['interpolate',['linear'],['to-number',['get','s'],0],...stops(cols)]
  map.setPaintProperty('selseg','line-color',rampExpr)
  map.setPaintProperty('selseg','line-width',zw(4.2*w,6.4*w,9.2*w))
  map.setPaintProperty('selseg','line-opacity',heat?.14:1)
  map.setLayoutProperty('selseg','visibility',seg?'visible':'none')
  if(map.getLayer('selseg-glow')){
   map.setPaintProperty('selseg-glow','line-color',rampExpr)
   map.setPaintProperty('selseg-glow','line-width',zw(12*w,20*w,28*w))
   map.setPaintProperty('selseg-glow','line-opacity',opt('glow')&&seg&&!heat?(dk?.68:.36):0)
   map.setLayoutProperty('selseg-glow','visibility',seg?'visible':'none')
  }
  map.setLayoutProperty('trk-arrows','visibility',opt('arrows')&&!heat?'visible':'none')
  for(const id of ['trk-rests','trk-rests-label'])if(map.getLayer(id))map.setLayoutProperty(id,'visibility',opt('pauses')&&!heat?'visible':'none')
  map.setLayoutProperty('trk-dash','visibility',opt('googleLines')&&!heat?'visible':'none')
  map.setPaintProperty('prog','line-color',dk?'#ffffff':'#064e3b');map.setPaintProperty('prog-glow','line-color',dk?'#ffffff':selCol)
  if(waysOff)showWays(false)
  legend()
 }

 /* Wiedergabe: Fortschritt, Marker mit Richtung, Start/Ziel, farbige Abschnitte */
 let syncMini=null
 const cache={r:null,c:[],i:[],holes:[],seg:false,lo:0,hi:0,unit:''}
 const mk=(cls,html)=>{const el=document.createElement('div');el.className=cls;el.innerHTML=html;return el}
 const runner=new maplibregl.Marker({element:mk('mx-runner','<span class="mx-cone"></span><span class="mx-dot"></span>'),rotationAlignment:'map',pitchAlignment:'map'})
 const startM=new maplibregl.Marker({element:mk('mx-end mx-start',icon('play')),anchor:'center'})
 const endM=new maplibregl.Marker({element:mk('mx-end mx-finish',icon('flag')),anchor:'center'})
 for(const m of [startM,endM])m.getElement().title=m===startM?'Start':'Ziel'
 let runnerOn=false
 function hideDeco(){cache.r=null;cache.seg=false;setData('prog',[]);setData('trail',[]);setData('selseg',[]);setData('trk-rests',[]);runner.remove();startM.remove();endM.remove();runnerOn=false}
 function build(){
  const r=replay;cache.r=r;if(!r)return
  const pts=r.pts,n=pts.length,step=Math.max(1,Math.ceil(n/2500))
  cache.c=[];cache.i=[];cache.holes=Playback.cuts(pts)
  for(let i=0;i<n;i+=step){cache.c.push(ll(nearMap(pts[i])));cache.i.push(i)}
  if(cache.i.at(-1)!==n-1){cache.c.push(ll(nearMap(pts[n-1])));cache.i.push(n-1)}
  startM.setLngLat(cache.c[0]).addTo(map);endM.setLngLat(cache.c.at(-1)).addTo(map)
  rests()
  segments()
 }
 // Wo du länger gestanden hast: Punkt und Dauer am gewählten Weg, die längste Pause behält ihre Schrift zuerst
 const restSpan=ms=>{const m=Math.round(ms/60000);return m<60?m+' min':Math.floor(m/60)+' h'+(m%60?' '+m%60+' min':'')}
 function rests(){
  const r=cache.r;setData('trk-rests',r&&opt('pauses')&&series?.timed?Playback.pauses(series,r.pts).map(s=>({type:'Feature',properties:{t:Lang.t('Pause')+' '+restSpan(s.ms),k:-s.ms},geometry:{type:'Point',coordinates:ll(nearMap(s.p))}})):[])
 }
 function segments(){
  const r=cache.r,mode=opt('trackMode');cache.seg=false;setData('selseg',[])
  if(!r||mode==='solid')return paintTracks()
  const pts=r.pts,n=pts.length,step=Math.max(1,Math.ceil(n/3000)),raw=[]
  const t0=pts[0][2],t1=pts.at(-1)[2]
  const gr=mode==='grade'?Engine.grades(pts):null
  for(let i=step;i<n;i+=step){
   const a=pts[i-step],b=pts[i];if(Engine.gap(a,b))continue
   let v=null
   if(mode==='speed'){if(a[2]==null||b[2]==null||b[2]<=a[2])continue;v=hav(a,b)/((b[2]-a[2])/1000)*3.6;if(v>400)continue}
   else if(mode==='ele'){if(a[3]==null||b[3]==null)continue;v=(a[3]+b[3])/2}
   else if(mode==='grade'){if(gr[i]==null)continue;v=gr[i]}
   else{if(t0==null||b[2]==null){v=i/n}else v=(b[2]-t0)/((t1-t0)||1)}
   raw.push([ll(nearMap(a)),ll(nearMap(b)),v])
  }
  if(raw.length<2){say(mode==='speed'?'Für Tempo-Farben fehlen Zeitstempel.':(mode==='ele'||mode==='grade')?'Für Höhen- und Steigungsfarben fehlen Höhenwerte.':'Zu wenige Punkte.');return paintTracks()}
  const vs=raw.map(x=>x[2]).sort((x,y)=>x-y)
  const lo=mode==='time'?0:mode==='grade'?-12:vs[Math.floor(vs.length*.05)]
  const hi=mode==='time'?1:mode==='grade'?12:vs[Math.floor(vs.length*.95)]
  cache.lo=lo;cache.hi=hi;cache.seg=true
  setData('selseg',raw.map(([a,b,v])=>({type:'Feature',properties:{s:Math.max(0,Math.min(1,(v-lo)/((hi-lo)||1)))},geometry:{type:'LineString',coordinates:[a,b]}})))
  paintTracks()
 }
 function onSeek(f){
  if(!replay||$('#player').hidden)return
  if(cache.r!==replay)build()
  const a=series.at(f),idx=a.index??0
  let lo=0,hi=cache.i.length-1
  while(lo<hi){const m=(lo+hi+1)>>1;if(cache.i[m]<=idx)lo=m;else hi=m-1}
  if(a.p){
   const here=ll(nearMap(a.p))
   setData('prog',f>0?{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:Playback.lines(cache.c,cache.i,cache.holes,0,lo,here,idx)}}:[])
   const T=typeof Tier==='object'?Tier.level():2,tail=Math.max(6,Math.round(cache.c.length*.07))
   const tip=f>0&&f<1&&T>0?Playback.lines(cache.c,cache.i,cache.holes,Math.max(0,lo-tail),lo,here,idx).at(-1):null
   setData('trail',tip?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:tip}}:[])
   if(map.getLayer('trail-glow'))map.setLayoutProperty('trail-glow','visibility',T>1?'visible':'none')
   const nx=cache.c[Math.min(lo+1,cache.c.length-1)],pv=cache.c[lo]
   runner.setLngLat(here);if(nx&&pv&&(nx[0]!==pv[0]||nx[1]!==pv[1]))runner.setRotation(bearing(pv,nx))
   if(!runnerOn){runner.addTo(map);runnerOn=true}
   runner.getElement().classList.toggle('moving',playing)
  }else if(runnerOn){runner.remove();runnerOn=false}
  wxSought(f);cardSync(a);wx3Follow();radarFollow()
 }
 const _seek=seek;seek=function(f){_seek(f);onSeek(f)}
 const _setup=setupReplay;setupReplay=function(r){cache.r=null;_setup(r);syncMini?.();if(cache.r!==replay)build()}
 const _draw=drawMap;drawMap=async function(...a){hideDeco();const out=await _draw.apply(this,a);applyHeat();if(heat&&opt('heatMode')==='3d')hexUpdate(true);ends();return out}
 // Jeder gezeigte Weg bekommt Start und Ziel. Der gewählte trägt seine eigenen, größeren Marken (startM, endM).
 function ends(){
  if(!map?.getLayer?.('way-ends'))return
  const on=!heat&&opt('ends'),rows=on?active.filter(r=>r.kind==='track'&&r.pts.length>1&&(r.m||0)>=80).sort((a,b)=>(a.start||0)-(b.start||0)):[],q=!$('#player').hidden&&replay?.pts,at=p=>nearMap(p)
  ShowMap.setEnds(map,rows.map(r=>[at(r.pts[0]),at(r.pts.at(-1))]),{id:'way-ends',skip:q?.length>1?[at(q[0]),at(q.at(-1))]:[]})
  map.setLayerZoomRange('way-ends',rows.length>60?9:0,24)
 }
 let heatFeats=[]
 const _heatData=heatData;heatData=function(){heatFeats=_heatData();return heatFeats}

 /* ---------- Heatmap ---------- */
 function applyHeat(){
  if(!map.getLayer('heat'))return
  const p=PAL[opt('heatPalette')]?.[1]||PAL.glut[1],r=+opt('heatRadius')||1,k=+opt('heatIntensity')||1,hex=opt('heatMode')==='3d'
  map.setPaintProperty('heat','heatmap-color',['interpolate',['linear'],['heatmap-density'],0,p[0],.12,p[1],.3,p[2],.55,p[3],.8,p[4],1,p[5]])
  map.setPaintProperty('heat','heatmap-radius',['interpolate',['exponential',1.6],['zoom'],0,4*r,9,14*r,16,38*r])
  map.setPaintProperty('heat','heatmap-intensity',['interpolate',['linear'],['zoom'],0,.6*k,15,2.4*k])
  map.setPaintProperty('heat','heatmap-opacity',['interpolate',['linear'],['zoom'],0,.92,17,.78])
  const tiled=!!map.getLayer('account-heat')
  if(tiled){
   for(const prop of ['heatmap-color','heatmap-radius','heatmap-intensity','heatmap-opacity']){
    map.setPaintProperty('account-heat',prop,map.getPaintProperty('heat',prop))
   }
   map.setLayoutProperty('account-heat','visibility',heat&&!hex?'visible':'none')
  }
  map.setLayoutProperty('heat','visibility',heat&&!hex&&!tiled?'visible':'none')
  map.setLayoutProperty('hex3d','visibility',heat&&hex?'visible':'none')
  map.setPaintProperty('heat-dim','background-opacity',heat?(darkBase()?.42:.28):0)
  if(heat&&hex){if(map.getPitch()<25)map.easeTo({pitch:52,duration:calm()?0:1100});enableRotate(true);hexTilt=true}
  else if(hexTilt&&!tilted){hexTilt=false;enableRotate(false);map.easeTo({pitch:0,bearing:0,duration:calm()?0:900})}
  paintTracks();paintPhotos()
 }
 let hexZoom=null,hexTilt=false
 function hexUpdate(force){
  if(!heat||opt('heatMode')!=='3d')return
  const z=Math.round(map.getZoom()*2)/2;if(!force&&z===hexZoom)return;hexZoom=z
  const feats=heatFeats;if(!feats.length)return setData('hex',[])
  const lat0=map.getCenter().lat,mpp=156543.03*Math.cos(lat0*rad)/2**z,S=mpp*15,kx=111320*Math.cos(lat0*rad),ky=110540,s3=Math.sqrt(3)
  const cells=new Map(),stride=Math.max(1,Math.ceil(feats.length/250000))
  for(let i=0;i<feats.length;i+=stride){
   const [lng,lat]=feats[i].geometry.coordinates,x=lng*kx,y=lat*ky
   let q=(s3/3*x-y/3)/S,r=(2/3*y)/S,cx=-q-r,rq=Math.round(q),rr=Math.round(r),rs=Math.round(cx)
   const dq=Math.abs(rq-q),dr=Math.abs(rr-r),ds=Math.abs(rs-cx)
   if(dq>dr&&dq>ds)rq=-rr-rs;else if(dr>ds)rr=-rq-rs
   const key=rq+','+rr;cells.set(key,(cells.get(key)||0)+feats[i].properties.w*stride)
  }
  let peak=0;for(const v of cells.values())peak=Math.max(peak,v)
  const p=PAL[opt('heatPalette')]?.[1]||PAL.glut[1],cols=p.slice(1),out=[]
  const color=t=>{const f=t*(cols.length-1),i=Math.min(cols.length-2,Math.floor(f));return mix(cols[i],cols[i+1],f-i)}
  for(const [key,v] of cells){
   const [q,r]=key.split(',').map(Number),cx=S*s3*(q+r/2),cy=S*1.5*r,t=Math.pow(v/peak,.55),ring=[]
   for(let j=0;j<=6;j++){const a=(60*j-30)*rad;ring.push([(cx+S*.88*Math.cos(a))/kx,(cy+S*.88*Math.sin(a))/ky])}
   out.push({type:'Feature',properties:{h:Math.max(mpp*4,t*S*9),c:color(t)},geometry:{type:'Polygon',coordinates:[ring]}})
  }
  setData('hex',out)
 }
 const hex2=c=>{const m=c.match(/^#(..)(..)(..)/);return m?m.slice(1).map(x=>parseInt(x,16)):[255,255,255]}
 const mix=(a,b,t)=>{const x=hex2(a),y=hex2(b);return 'rgb('+x.map((v,i)=>Math.round(v+(y[i]-v)*t)).join(',')+')'}
 map.on('zoomend',()=>hexUpdate(false))

 /* ---------- Legende ---------- */
 const lg=document.createElement('div');lg.id='mapLegend';lg.className='mx-legend';lg.hidden=true;$('#geo').append(lg)
 // Das Feld „3D-Gelände“ steht über der Legende, wenn beide sichtbar sind.
 new ResizeObserver(()=>$('#geo').style.setProperty('--legend-h',lg.offsetHeight?lg.offsetHeight+12+'px':'0px')).observe(lg)
 const legendMini=()=>cfg.legendMini??(innerWidth<=840||innerHeight<=500)
 function place(){const pl=$('#player'),live=$('#liveHud'),mini=$('#geo').classList.contains('time-mini'),a=live.offsetHeight?live:mini?chip:pl,lowest=parseFloat(getComputedStyle(chip).bottom)||16
  lg.style.bottom=(a.offsetHeight?$('#geo').clientHeight-a.offsetTop+10:lowest)+'px'}
 const chip=document.createElement('button');chip.id='timeChip';chip.className='mx-chip';chip.innerHTML=icon('clock')+'<span>Zeitachse</span>';chip.title=chip.ariaLabel='Zeitachse einblenden';$('#geo').append(chip)
 {const ro=new ResizeObserver(place);ro.observe($('#player'));ro.observe($('#liveHud'))}
 window.lhLegend=()=>legend()
 function legend(){
  let html=''
  if(heat){const p=PAL[opt('heatPalette')]||PAL.glut;html='<b>'+(opt('heatMode')==='3d'?'3D-Säulen':'Heatmap')+' · '+esc(cfg.density||'Punkten')+'</b><i style="background:'+grad(p[1].slice(1))+'"></i><span><small>selten</small><small>häufig</small></span>'}
  else if(cache.seg){const m=opt('trackMode'),u=m==='speed'?' km/h':m==='ele'?' m':m==='grade'?' %':'',f=v=>m==='time'?'':(m==='grade'&&v>0?'+':m==='grade'&&v<0?'−':'')+num(m==='grade'?Math.abs(v):v,0)+u
   html='<b>'+({speed:'Tempo',ele:'Höhe',grade:'Steigung',time:'Zeitverlauf'}[m])+'</b><i style="background:'+grad(ramp(m))+'"></i><span><small>'+(m==='time'?'Start':f(cache.lo))+'</small><small>'+(m==='time'?'Ziel':f(cache.hi))+'</small></span>'}
  else if(!heat&&opt('allColorMode')==='activity'){
   const act=actCols(darkBase()),items=['Zu Fuß','Rad','Auto','ÖPNV','Flug'].map((l,i)=>[l,act[i]])
   html='<b>Aktivitäten</b><span style="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">'+items.map(([l,c])=>'<small style="display:inline-flex;align-items:center;gap:4px"><i style="width:9px;height:9px;border-radius:50%;background:'+c+';display:inline-block"></i>'+l+'</small>').join('')+'</span>'
  }
  if(!heat&&window.lhDash&&opt('googleLines'))html+='<small class="mx-dash"><i aria-hidden="true"></i>Gestrichelt: grobe Fahrt laut Google, ohne GPS-Punkte</small>'
  if(opt('slope')&&cfg.online)html+='<small class="mx-steep">Hangneigung, sichtbar ab nahem Zoom<span>'+DEM.STEEP.map(([d,c])=>'<span><i style="background:'+c+'"></i>ab '+d+'°</span>').join('')+'</span></small>'
  if(html&&!html.startsWith('<b>'))html='<b>Legende</b>'+html
  lg.hidden=!html;place();if(html){lg.innerHTML=html+'<button class="icon mx-lg-set" aria-label="Darstellung anpassen" title="Darstellung anpassen">'+icon('gear')+'</button>';lg.querySelector('button').onclick=()=>styles(heat?'heat':'wege')
   const head=lg.querySelector('b');head.tabIndex=0;head.setAttribute('role','button');lg.classList.toggle('compact',legendMini());head.setAttribute('aria-expanded',String(!legendMini()));head.title=legendMini()?'Legende ausklappen':'Legende einklappen'
   head.onclick=async()=>{cfg.legendMini=!legendMini();legend();await save()};head.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();head.onclick()}}}
 }

 /* ---------- 3D ---------- */
 function localRoofs(enabled){
  if(!Region3D.roofs)return
  if(!enabled){
   if(map.getLayer('local-roofs'))map.removeLayer('local-roofs')
   if(map.getSource('local-roofs'))map.removeSource('local-roofs')
   return
  }
  if(!map.getSource('local-roofs'))map.addSource('local-roofs',{type:'geojson',data:new URL('region-roofs.json',location.href).href,attribution:Region3D.credit})
  if(!map.getLayer('local-roofs'))map.addLayer({id:'local-roofs',type:'fill-extrusion',source:'local-roofs',minzoom:15,paint:{
   'fill-extrusion-height':['get','render_height'],'fill-extrusion-base':['get','base'],
   'fill-extrusion-color':['case',['>', ['get','base'],0],'#af7051','#ccb7a3'],
   'fill-extrusion-opacity':1
  }},before())
 }
 let demReady=false,compass=null,tilted=false
 const sceneHud=document.createElement('section')
 sceneHud.className='mx-scenehud'
 sceneHud.setAttribute('aria-label','3D-Kartenstatus')
 sceneHud.hidden=true
 sceneHud.innerHTML='<button type="button" class="mx-scenehud-toggle" aria-controls="sceneHudBody"><i aria-hidden="true"></i><strong class="mx-scenehud-height">– <small>m</small></strong><span class="mx-scenehud-kicker">3D-Gelände</span><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg></button><div class="mx-scenehud-body" id="sceneHudBody"><span class="mx-scenehud-source">Geländehöhe wird geladen</span><button type="button" class="mx-scenehud-view" aria-label="Kameraperspektive wechseln">Perspektive <b>60°</b></button><button type="button" class="mx-scenehud-view" id="reliefOpen">Messen &amp; Höhe</button></div>'
 // Auf kleinen Bildschirmen beginnt das Feld als schmale Zeile. Die eigene Wahl gilt je Gerät.
 const HUD='lh2gpx-hud3d',hudOpen=v=>{sceneHud.classList.toggle('compact',!v);sceneHud.querySelector('.mx-scenehud-toggle').setAttribute('aria-expanded',String(v))}
 {let v=null;try{v=localStorage.getItem(HUD)}catch{};hudOpen(v?v==='open':innerWidth>840&&innerHeight>560)}
 sceneHud.querySelector('.mx-scenehud-toggle').onclick=()=>{const v=sceneHud.classList.contains('compact');hudOpen(v);try{localStorage.setItem(HUD,v?'open':'min')}catch{}}
 $('#geo').append(sceneHud)
 let hudKey='',hudWait=0
 function updateSceneHud(){
  sceneHud.hidden=!tilted
  if(sceneHud.hidden)return
  // Gezeigt wird immer die Höhe aus den Daten. MapLibre liefert hier die verstärkte Höhe der Darstellung.
  const show=h=>{sceneHud.querySelector('.mx-scenehud-height').innerHTML=Number.isFinite(h)?num(Math.round(h))+' <small>m</small>':'– <small>m</small>'}
  if(cfg.online&&opt('realTerrain')!==false){const p=map.getCenter(),key=p.lat.toFixed(5)+','+p.lng.toFixed(5)+demFine
   if(key!==hudKey){hudKey=key;clearTimeout(hudWait);hudWait=setTimeout(()=>DEM.sample([[p.lat,p.wrap().lng]],{regional:!!demFine}).then(r=>{if(hudKey===key)show(r.heights[0])},()=>{if(hudKey===key){hudKey='';show(NaN)}}),180)}
  }else{hudKey='';show(NaN)}
  const c=map.getCenter(),coverage=typeof Region3D==='object'&&Region3D.coverage?Region3D.coverage(c.lng,c.lat):null
  const tier=typeof Tier==='object'?Tier.level():2
  sceneHud.querySelector('.mx-scenehud-source').textContent=!cfg.online||tier===0?'3D-Gelände nicht verfügbar':opt('realTerrain')===false?'Relief ausgeschaltet':demFine&&coverage?.regionalDgm?'Amtliches DGM1 · LGLN · Raster bis 1,5 m':'Weltweit · ca. 30 m, mit Bewuchs'
  sceneHud.querySelector('.mx-scenehud-view').innerHTML='Perspektive <b>'+Math.round(map.getPitch())+'°</b>'
 }
 sceneHud.querySelector('#reliefOpen').onclick=()=>ReliefTool.open()
 sceneHud.querySelector('.mx-scenehud-view').onclick=()=>{
  const order=['oblique','bird','chase'],current=cfg.camPreset||'oblique',next=order[(order.indexOf(current)+1)%order.length]
  applyPreset(next)
 }
 map.on('moveend',updateSceneHud);map.on('idle',updateSceneHud)
 /* Zwei Betriebsarten: weltweit (Zoom 14, '') oder amtliches DGM (Zoom 16, Name des Gebiets). Umschalten mit Abstand
    (rein bei 0,02°, raus bei 0,06°), damit an der Grenze nichts pendelt. */
 let demFine=''
 const exagNow=()=>{const v=+opt('exag');return Number.isFinite(v)?Math.max(0,Math.min(3,v)):1.4}
 function demWanted(){if(typeof Region3D!=='object'||opt('fineTerrain')===false||map.getZoom()<(demFine?10:11))return ''
  const c=map.getCenter().wrap();return Region3D.fine(c.lng,c.lat,demFine?.06:.02)}
 async function demCheck(){if(!tilted||!cfg.online)return
  const c=map.getCenter().wrap();if(typeof Region3D==='object'&&map.getZoom()>=11)await Region3D.load(c.lng,c.lat)
  if(tilted&&cfg.online&&demWanted()!==demFine)apply3D()}
 map.on('moveend',demCheck)
 function demProtocol(){
  if(demReady)return;demReady=true
  maplibregl.addProtocol('demterrain',async(params,ac)=>{
   const [mode,z,x,y]=params.url.slice('demterrain://'.length).split('/').map((v,i)=>i?+v:v)
   const h=await DEM.tile(z,x,y,mode==='fine'),c=document.createElement('canvas');c.width=c.height=256
   if(ac?.signal?.aborted)throw Object.assign(Error('Aborted'),{name:'AbortError'})
   const g=c.getContext('2d'),img=g.createImageData(256,256),d=img.data
   for(let k=0;k<65536;k++){const v=Math.round((h[k]+32768)*256);d[4*k]=v>>16;d[4*k+1]=v>>8&255;d[4*k+2]=v&255;d[4*k+3]=255}
   g.putImageData(img,0,0)
   const b=await new Promise(ok=>c.toBlob(ok,'image/png'));if(!b)throw Error('Höhenkachel leer.')
   return {data:await b.arrayBuffer()}
  })
 }
 const demSource=()=>({type:'raster-dem',tiles:['demterrain://'+(demFine?'fine':'world')+'/{z}/{x}/{y}'],tileSize:256,encoding:'terrarium',maxzoom:demFine?Region3D.maxzoom:14,attribution:(demFine?Region3D.groundCredit(demFine)+' · ':'')+'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a>'})
 function enableRotate(on){
  if(on){map.dragRotate.enable();map.touchZoomRotate.enableRotation();map.touchPitch?.enable?.();map.keyboard.enable()
   if(!compass){compass=new maplibregl.NavigationControl({showZoom:false});map.addControl(compass,'top-right')}}
  else{if(compass){map.removeControl(compass);compass=null};map.dragRotate.disable();map.touchZoomRotate.disableRotation()}
 }
 const sun=Core.sun
 function lightNow(){
  const m=opt('light')
  if(lapse)return sun(lapse.t,lapse.lat,lapse.lon)
  if(m==='auto'&&opt('wx3d')&&!wx3?.preview&&!wxWay())return sun(Date.now(),...wxNow())
  if(wx3?.preview&&wx3.night)return {alt:-14,az:30}
  if(m==='now'||m==='hour'){const c=map.getCenter(),t=new Date();if(m==='hour'){const h=+opt('lightHour'),d=replay?.pts?.[0]?.[2]??selected?.pts?.[0]?.[2];if(d!=null)t.setTime(d);t.setHours(Math.floor(h),Math.round(h%1*60),0,0)}
   return sun(t.getTime(),c.lat,c.wrap().lng)}
  if(m==='morning')return {alt:9,az:110}
  if(m==='day')return {alt:55,az:200}
  if(m==='golden')return {alt:7,az:250}
  if(m==='night')return {alt:-12,az:0}
  const a=replay&&series&&!Array.isArray(series)?series.at(percent):null,p=a?.p||selected?.pts?.[0],t=a?.time??p?.[2]
  if(t==null||!p)return {alt:45,az:210}
  return sun(t,p[0],p[1])
 }
 function sky(s){
  const night=s.alt<-4,gold=!night&&s.alt<12,dk=dark()||night,o=skyBase(s,night,gold,dk),hz={off:.25,low:.6,mid:1,high:1.35}[opt('haze')]||1
  o['horizon-fog-blend']=Math.min(.85,o['horizon-fog-blend']*hz)
  // Keep ground fog very low so tracks remain vivid and crisp in all weather conditions.
  o['fog-ground-blend']=Math.min(.16,o['fog-ground-blend']*hz)
  const w=wx3?.kind
  if(w&&w!=='clear'){const grey=night?'#14181f':dk?'#2a3138':w==='snow'?'#dfe4ea':w==='fog'?'#cfd4d6':w==='storm'?'#4f5863':wx3.gale?'#6c7580':'#9aa3ab'
   o['sky-color']=w==='cloud'?mix(o['sky-color'],grey,.55):grey;o['horizon-color']=mix(o['horizon-color'],grey,.65);o['fog-color']=mix(o['fog-color'],grey,.55)
   o['fog-ground-blend']=w==='fog'?.24:w==='cloud'?Math.min(.18,o['fog-ground-blend']+.02):Math.min(.20,o['fog-ground-blend']+.04)
   o['horizon-fog-blend']=w==='fog'?.88:Math.min(.9,o['horizon-fog-blend']+.12)}
  return o
 }
 function skyBase(s,night,gold,dk){
  return {'sky-color':night?'#060b16':gold?'#f2a15f':dk?'#0c1a24':'#7fb5e6','horizon-color':night?'#1a2438':gold?'#ffd3a1':dk?'#24413a':'#e8efe6','fog-color':night?'#0a0f18':gold?'#f6d7b3':dk?'#0f1611':'#eef2ea','sky-horizon-blend':.55,'horizon-fog-blend':.5,'fog-ground-blend':gold?.10:.14}
 }
 /* Weicher Himmelswechsel: Farben und Nebel gleiten in 1,8 s zum neuen Wetter statt zu springen. */
 let skyCur=null,skyRaf=null
 const mixC=(a,b,t)=>{const x=rgba(a),y=rgba(b);return 'rgba('+[0,1,2].map(i=>Math.round(x[i]+(y[i]-x[i])*t)).join(',')+','+(x[3]+(y[3]-x[3])*t).toFixed(3)+')'}
 function skyTo(o){
  skyRaf?.();skyRaf=null
  if(calm()||!skyCur||lapse){skyCur=o;try{map.setSky(o)}catch{};return}
  const from=skyCur;let t=0
  skyRaf=Motion.loop(dt=>{t+=dt;const k=Math.min(1,t/1800),e=k*k*(3-2*k),m={}
   for(const key in o){const a=from[key],b=o[key];m[key]=typeof a==='number'&&typeof b==='number'?a+(b-a)*e:typeof a==='string'&&typeof b==='string'&&a!==b?mixC(a,b,e):b}
   skyCur=k<1?m:o;try{map.setSky(skyCur)}catch{};if(k>=1)return false})
 }
 /* Wetterleiste in der Zeitachse: wie sich das Wetter während des Wegs ändert (alle 10 min aus den Stundenwerten). */
 const KC={clear:'#f6c445',cloud:'#a9b4bf',fog:'#c9cfd2',rain:'#4f8fd8',snow:'#e8eef6',storm:'#5b4a8a'}
 function wxStrip(){
  let el=$('#wxStrip');const tb=$('#timeBody');if(!tb)return
  const ok=tilted&&wx3H&&!wx3?.preview&&wxWay()
  const tm=a=>a?.time??a?.p?.[2]??null,t0=ok?tm(series.at(0)):null,t1=ok?tm(series.at(1)):null
  if(!ok||t0==null||t1==null||t1-t0<12e5){if(el)el.hidden=true;return}
  const key=t0+'|'+t1+'|'+wx3H.t[0];if(el&&el.dataset.key===key){el.hidden=false;return}
  if(!el){tb.insertAdjacentHTML('afterbegin','<div id="wxStrip" class="mx-wxstrip" role="img"></div>');el=$('#wxStrip')}
  const n=Math.min(60,Math.max(6,Math.round((t1-t0)/6e5))),seg=[],marks=[];let last=null
  for(let i=0;i<n;i++){const t=t0+(t1-t0)*(i+.5)/n,w=Wx.pick(wx3H,t),k=w.thunder?'storm':w.kind;seg.push(KC[k]||KC.cloud);if(k!==last){marks.push([i/n,k,w,t]);last=k}}
  el.dataset.key=key;el.hidden=false
  el.style.setProperty('--wx',seg.map((c,i)=>c+' '+(i/n*100).toFixed(2)+'% '+((i+1)/n*100).toFixed(2)+'%').join(','))
  el.setAttribute('aria-label','Wetter während des Wegs: '+marks.map(m=>hh(m[3])+' '+m[2].label).join(', '))
  el.innerHTML='<i class="mx-wxstrip-bar"></i>'+marks.filter((m,i)=>i===0||m[0]-marks[i-1][0]>.08).map(m=>'<span style="left:'+(m[0]*100).toFixed(1)+'%" title="'+hh(m[3])+' Uhr: '+m[2].label+'">'+wxIcon(m[1]==='storm'?'storm':m[1],false)+'</span>').join('')
 }
 const snowy=()=>!!wx3&&(wx3.kind==='snow'||wx3.snowDepth>.01)
 const noRoofs=()=>{if(typeof Lod2==='object')for(const L of [Lod2,OsmHouses])L.sync(map,false,{},undefined,()=>{})}
 const noTrees=()=>{if(typeof Nature3D==='object')Nature3D.sync(map,false)}
 // Häuser aus OSM brauchen Geländehöhen und Farbwerte.
 if(typeof OsmHouses==='object')OsmHouses.setup(()=>({ground:async p=>(await DEM.sample(p,{maxTiles:16,regional:!!demFine})).heights,rgb:c=>rgba(c).slice(0,3)}))
 // Farben von Himmel und Dunst für Häuser und Bäume (0 bis 1), damit Fernes wie die Karte im Dunst verschwindet.
 function air(s){const k=sky(s),c=v=>rgba(v).slice(0,3).map(x=>x/255),w=wx3?.kind,hz={off:0,low:.45,mid:.75,high:.95}[opt('haze')]??.75
  return {sky:c(k['sky-color']),fog:c(mixC(k['fog-color'],k['horizon-color'],.5)),haze:Math.min(1,w==='fog'?hz*1.4:w&&w!=='clear'?hz*1.15:hz),lamp:Math.max(0,Math.min(1,(5-s.alt)/9))}}
 function apply3D(){
  if(!map.getLayer('heat'))return
  {const l=opt('light'),day=tilted&&!lapse&&(['morning','day','golden'].includes(l)||l==='hour'&&lightNow().alt>-6);if(day!==dayLight&&!lapse)hourOf(otherHour,day)}
  guideNames();streetNames();seasons()
  localRoofs(tilted&&cfg.online&&opt('buildings')&&(typeof Tier!=='object'||Tier.level()>0))
  if(!tilted){
   try{if(map.getTerrain?.())map.setTerrain(null)}catch{}
   for(const id of ['hill3d','b3d','wood3d','lake3d','water3d','glow3d','glowres3d'])if(map.getLayer(id))map.removeLayer(id)
   waves(false);noRoofs();noTrees();grain(false);Shade.sync(map,false)
   for(const s of ['dem3d','dem3dh'])if(map.getSource(s))map.removeSource(s)
   party();return
  }
  for(const id of ['hill3d','b3d'])if(map.getLayer(id)){const L=map.getStyle().layers.map(l=>l.id),at=L.indexOf(before()),i=L.indexOf(id);if(L.slice(i+1,at).some(x=>x.startsWith('base-')))map.moveLayer(id,before())}
  const s=lightNow(),dk=dark()||s.alt<-4
  const wk=wx3?.kind;wx3L={anchor:'map',position:[1.4,s.az,Math.max(15,Math.min(62,90-Math.max(s.alt,6)))],color:s.alt<-4?'#9fb4ff':s.alt<12?'#ffd2a0':'#ffffff',intensity:(s.alt<-4?.2+.15*(wx3Moon?.illum??0)*(wx3Moon?.alt>0?1:0):s.alt<12?.5:.4)*(!wk||wk==='clear'?1:wk==='cloud'?.75:wk==='storm'?.4:wx3.gale?.45:.55)}
  try{map.setLight(wx3L)}catch{}
  skyTo(sky(s))
  const T=typeof Tier==='object'?Tier.level():2
  const rich=typeof Tier!=='object'||Tier.rich(map.painter?.context?.gl)
  if(cfg.online&&T>0){
   const terrainOn=opt('realTerrain')!==false
   if(terrainOn){
    demProtocol()
    const fine=demWanted()
    if(fine!==demFine){demFine=fine;try{map.setTerrain(null)}catch{};if(map.getLayer('hill3d'))map.removeLayer('hill3d');for(const id of ['dem3d','dem3dh'])if(map.getSource(id))map.removeSource(id)}
    demCheck()
    if(!map.getSource('dem3d'))map.addSource('dem3d',demSource())
    if(!map.getSource('dem3dh'))map.addSource('dem3dh',(({attribution,...d})=>d)(demSource()))
   }else{
    try{map.setTerrain(null)}catch{}
    for(const id of ['hill3d','dem3d','dem3dh'])if(map.getLayer(id))map.removeLayer(id);else if(map.getSource(id))map.removeSource(id)
   }
   if(!terrainOn||T<2||opt('hill')==='off'){if(map.getLayer('hill3d'))map.removeLayer('hill3d')}else{
   if(!map.getLayer('hill3d'))map.addLayer({id:'hill3d',type:'hillshade',source:'dem3dh',paint:{}},before())
   const exVal=exagNow(),exScale=0.85+Math.max(0,exVal-1)*0.22
   const hx=Math.min(1,(dk?.6:.5)*({low:.6,mid:1,high:1.5}[opt('hill')]||1)*exScale)
   // Weit herausgezoomt ist jeder Hang nur wenige Pixel breit. Volle Stärke würde die Karte dort mit Schatten zudecken.
   map.setPaintProperty('hill3d','hillshade-exaggeration',zoomed(6,hx*.25,9,hx*.45,12.5,hx));map.setPaintProperty('hill3d','hillshade-shadow-color',dk?'rgba(0,0,0,.7)':'rgba(11,32,20,.62)');map.setPaintProperty('hill3d','hillshade-highlight-color',s.alt<-4?'rgba(150,180,205,.14)':snowy()?'rgba(255,255,255,.55)':s.alt<12?'rgba(255,217,168,.35)':'rgba(255,248,232,.4)');map.setPaintProperty('hill3d','hillshade-illumination-direction',s.az);map.setPaintProperty('hill3d','hillshade-illumination-anchor','map');try{map.setPaintProperty('hill3d','hillshade-method','multidirectional')}catch{}}
   if(terrainOn){try{map.setTerrain({source:'dem3d',exaggeration:exagNow()});if(map.getPitch?.()>1&&!map.isMoving())map.jumpTo({pitch:map.getPitch()})}catch(e){console.warn(e)}}
   dop20(opt('dop'))
   if(opt('buildings')){
    ensureOfm()
    const h=['coalesce',['get','render_height'],8],bs=opt('bStyle'),c=s.alt<-4&&bs==='natur'&&!snowy()?['#2b2a33','#6a5636','#ffd27a']:snowy()&&bs==='natur'?['#dfe5ea','#eef2f5','#ffffff']:wx3&&(wx3.kind==='rain'||wx3.kind==='storm')&&bs==='natur'&&!dk?['#9f978a','#bcb4a6','#d9d1c4']:bs==='glas'?['#1d2b3a','#2f4f6f','#8fd3ff']:bs==='hoehe'?['#f4d7a1','#e98a4f','#8b3fa8']:bs==='hell'?['#eeeae3','#f6f3ee','#ffffff']:dk?['#26303a','#394856','#6f93b8']:darkBase()?['#bdb3a2','#dcd3c4','#fbf8f2']:['#c4baa9','#ddd4c5','#f4efe6']
    if(!map.getLayer('b3d'))map.addLayer({id:'b3d',type:'fill-extrusion',source:'ofm','source-layer':'building',minzoom:13,filter:['!=',['get','hide_3d'],true],paint:{'fill-extrusion-height':['interpolate',['linear'],['zoom'],13,0,14.6,h],'fill-extrusion-base':['interpolate',['linear'],['zoom'],13,0,14.6,['coalesce',['get','render_min_height'],0]],'fill-extrusion-opacity':.93,'fill-extrusion-vertical-gradient':true}},before())
    if(map.getLayer('local-roofs'))map.moveLayer('local-roofs',before())
    const ramp=['interpolate',['linear'],h,0,c[0],25,c[1],120,c[2]],real=bs==='natur'&&s.alt>=-4&&!snowy()
    // Wo OSM eine Gebäudefarbe oder ein Material kennt, gilt sie. Sonst eine freie Farbe nach Höhe.
    map.setPaintProperty('b3d','fill-extrusion-color',real?['case',['has','colour'],['to-color',['get','colour'],c[1]],ramp]:ramp);map.setPaintProperty('b3d','fill-extrusion-opacity',+opt('bOpacity')||1)
    // Wo es sie gibt, ersetzen amtliche Dachformen die OSM-Blöcke, nie beide zugleich.
    const paint={style:bs,snow:snowy(),night:s.alt<-4,bright:!darkBase(),alt:s.alt,az:s.az,dull:!wx3?.kind||wx3.kind==='clear'?1:.55,opacity:+opt('bOpacity')||1,shadow:T>1?opt('shadow'):'off',fast:!!lapse,windows:rich&&opt('windows'),...air(s)}
    const sets=typeof Lod2==='object'?[Lod2,...(rich?[OsmHouses]:[])].filter(L=>L.sync(map,true,paint,before(),()=>apply3D())):[];if(!rich&&typeof Lod2==='object')OsmHouses.sync(map,false,{},undefined,()=>{})
    const own=sets.length?{type:'MultiPolygon',coordinates:sets.flatMap(L=>L.area().coordinates)}:null
    map.setFilter('b3d',own?['all',['!=',['get','hide_3d'],true],['>',['distance',own],0]]:['!=',['get','hide_3d'],true])
   }else{if(map.getLayer('b3d'))map.removeLayer('b3d');noRoofs()}
   forest(opt('forest')&&T>1)
   const official=(map.getLayer('lod2')?Lod2.key:'')+(map.getLayer('town3d')?OsmHouses.key:'')
   Shade.sync(map,terrainOn&&T>1,{az:s.az,alt:s.alt,night:s.alt<-4,dull:!wx3?.kind||wx3.kind==='clear'?1:.55,shadow:opt('shadow'),houses:opt('buildings'),official,fine:demFine,fast:!!lapse,before:labelAt()})
   if(typeof Nature3D==='object')Nature3D.sync(map,opt('trees')&&rich,{az:s.az,alt:s.alt,night:s.alt<-4,bright:!darkBase(),dull:!wx3?.kind||wx3.kind==='clear'?1:.55,snow:snowy(),season:opt('seasons')?seasonNow():'summer',fine:demFine,...air(s)},before())
   grain(opt('grain')&&rich&&!darkBase());water3d(opt('water')&&T>0);lights3d(opt('lights')&&T>0&&(s.alt<-4||!!wx3?.night))
  }else{noRoofs();noTrees();grain(false);Shade.sync(map,false);try{map.setTerrain(null)}catch{};for(const id of ['hill3d','b3d','wood3d','lake3d','water3d','glow3d','glowres3d'])if(map.getLayer(id))map.removeLayer(id);for(const id of ['dem3d','dem3dh'])if(map.getSource(id))map.removeSource(id);waves(false);dop20(false)}
  ground()
  updateSceneHud()
  party()
 }
 /* Reihenfolge am Boden. Die Grundkarte wird später geladen als diese Ebenen und legte sich sonst über Luftbild, Wald und Wasser. */
 function ground(){const all=map.getStyle().layers.map(l=>l.id),list=['dop3d','wood3d','grain3d','lake3d','water3d','glowres3d','glow3d','shade3d'].filter(id=>all.includes(id)),at=labelAt();if(!list.length)return
  const i=all.indexOf(at);if(list.every((id,k)=>all[i-list.length+k]===id))return
  for(const id of list)map.moveLayer(id,at)}
 /* Körnung: Wiese, Acker, Wald und Sand bekommen aus der Nähe eine Struktur statt einer glatten Farbfläche. Luftbilder haben sie schon. */
 function grainImage(kind){const N=128,d=new Uint8Array(N*N*4),R=(x,y,k)=>{x=(x%N+N)%N;y=(y%N+N)%N;const n=Math.sin(x*127.1+y*311.7+k*74.7)*43758.5453;return n-Math.floor(n)}
  const soft=(x,y,s,k)=>{const n=N/s,X=x/s,Y=y/s,i=Math.floor(X),j=Math.floor(Y),u=X-i,v=Y-j,q=(a,b)=>R((a%n+n)%n,(b%n+n)%n,k);return (q(i,j)*(1-u)+q(i+1,j)*u)*(1-v)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*v}
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=(y*N+x)*4,row=kind==='field'?Math.sin((x+y)*Math.PI/8)*.5:0,v=(soft(x,y,32,1)-.5)*.9+(soft(x,y,8,2)-.5)*.6+(R(x,y,3)-.5)*(kind==='field'?.35:.7)+row*.45
   d[i]=v>0?255:30;d[i+1]=v>0?250:55;d[i+2]=v>0?200:25;d[i+3]=Math.min(110,Math.abs(v)*95)}
  return {width:N,height:N,data:d}}
 function grain(on){
  if(!on||map.getLayer('dop3d')){if(map.getLayer('grain3d'))map.removeLayer('grain3d');return}
  ensureOfm();for(const k of ['meadow','field'])if(!map.hasImage('grain-'+k))map.addImage('grain-'+k,grainImage(k),{pixelRatio:2})
  if(!map.getLayer('grain3d'))map.addLayer({id:'grain3d',type:'fill',source:'ofm','source-layer':'landcover',minzoom:13,filter:['in',['get','class'],['literal',['grass','farmland','wood','sand','wetland']]],paint:{'fill-pattern':['match',['get','class'],'farmland','grain-field','grain-meadow'],'fill-opacity':zoomed(13,0,14.5,.9)}},labelAt())
 }
 /* Waldflächen im 3D-Modus: als hangfolgende Fläche (fill statt fill-extrusion), damit Wälder an Bergen nicht als flache Platten schweben. */
 function forest(on){
  if(!on){if(map.getLayer('wood3d'))map.removeLayer('wood3d');return}
  ensureOfm();const sn=snowy(),dk=dark()||lightNow().alt<-4
  if(!map.getLayer('wood3d'))map.addLayer({id:'wood3d',type:'fill',source:'ofm','source-layer':'landcover',minzoom:12,filter:['in',['get','class'],['literal',['wood','forest']]],paint:{}},labelAt())
  const se=opt('seasons')?seasonNow():'summer';map.setPaintProperty('wood3d','fill-color',sn?(darkBase()?'#4c5d63':dk?'#a9b8bc':'#e3e9e7'):dk?'#25402c':se==='autumn'?'#b07a3a':se==='winter'?'#76857a':se==='spring'?'#6fae58':'#5b8a4f');map.setPaintProperty('wood3d','fill-opacity',['interpolate',['linear'],['zoom'],12,0,13.5,sn?.55:.42])
 }
 // Wald, Wasser, Schatten, Stadtlichter und Luftbild liegen unter Geländeschatten und Gebäuden.
 const labelAt=()=>['hill3d','b3d'].find(id=>map.getLayer(id))||before()
 /* Wasser: Wellenmuster als Bild, das in kleinen Schritten neu gezeichnet wird (bewegte Wellen ohne eigenen Shader).
    Wellenhöhe und Richtung folgen dem Wind aus dem 3D-Wetter, der Glanz dem Sonnenstand. */
 let waveRaf=null,waveT=0,waveLast=0
 function wavePx(t){
  const N=64,d=new Uint8Array(N*N*4),w=wx3?.wind??12,amp=Math.min(1,.25+w/45),s=lightNow(),dk=dark()||s.alt<-4,gl=s.alt>0&&s.alt<25?1:s.alt>=25?.6:.25
  const a=((wx3?.dir??240)+180)*rad,cx=Math.sin(a),cy=-Math.cos(a)
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=(x*cx+y*cy)/N*Math.PI*4,v=(x*-cy+y*cx)/N*Math.PI*2
   const h=Math.sin(u-t*1.6+Math.sin(v+t*.7)*1.2)*.6+Math.sin(u*2.3-t*2.4+v)*.4
   const crest=Math.max(0,h-(1-amp*.55)),i=(y*N+x)*4
   const glint=crest*gl*255*1.8
   d[i]=dk?120:255;d[i+1]=dk?150:250;d[i+2]=dk?190:235;d[i+3]=Math.min(200,glint*amp+ (h>0?18*amp:0))}
  return {width:N,height:N,data:d}
 }
 function waves(on){
  if(!on){waveRaf?.();waveRaf=null;return}
  if(!map.hasImage('wx-waves'))map.addImage('wx-waves',wavePx(0))
  if(waveRaf||calm())return
  waveRaf=Motion.loop((dt,now)=>{if(now-waveLast<90)return;waveLast=now;waveT+=.09;try{map.updateImage('wx-waves',wavePx(waveT))}catch{}})
 }
 function water3d(on){
  if(!on){for(const id of ['water3d','lake3d'])if(map.getLayer(id))map.removeLayer(id);waves(false);return}
  ensureOfm();waves(true)
  // Auf Luftbildern sind Teiche braun oder schwarz. Eine Wasserfarbe darüber macht sie wieder als Wasser erkennbar.
  if(map.getLayer('dop3d')||base()==='sat'||base()==='hybrid'){const night=lightNow().alt<-4
   if(!map.getLayer('lake3d'))map.addLayer({id:'lake3d',type:'fill',source:'ofm','source-layer':'water',filter:['!=',['get','brunnel'],'tunnel'],paint:{}},labelAt())
   map.setPaintProperty('lake3d','fill-color',night?'#1d5f86':'#3f8fbe');map.setPaintProperty('lake3d','fill-opacity',zoomed(12,0,13.2,night?.8:.62))}
  else if(map.getLayer('lake3d'))map.removeLayer('lake3d')
  if(!map.getLayer('water3d'))map.addLayer({id:'water3d',type:'fill',source:'ofm','source-layer':'water',filter:['!=',['get','brunnel'],'tunnel'],paint:{'fill-pattern':'wx-waves','fill-opacity':['interpolate',['linear'],['zoom'],9,0,12,.9]}},labelAt())
 }
 /* Stadtlichter: Straßen leuchten warm, Wohngebiete schimmern, Fenster leuchten (Gebäudefarbe in apply3D). */
 function lights3d(on){
  if(!on){for(const id of ['glow3d','glowres3d'])if(map.getLayer(id))map.removeLayer(id);return}
  ensureOfm();const at=labelAt()
  if(!map.getLayer('glowres3d'))map.addLayer({id:'glowres3d',type:'fill',source:'ofm','source-layer':'landuse',filter:['in',['get','class'],['literal',['residential','commercial','retail','industrial','suburb','neighbourhood']]],paint:{'fill-color':'#ffb347','fill-opacity':['interpolate',['linear'],['zoom'],6,.06,10,.18,14,.2]}},at)
  if(!map.getLayer('glow3d'))map.addLayer({id:'glow3d',type:'line',source:'ofm','source-layer':'transportation',filter:['in',['get','class'],['literal',['motorway','trunk','primary','secondary','tertiary','minor','street']]],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['match',['get','class'],['motorway','trunk'],'#ffd9a0','#ffc46b'],'line-blur':['interpolate',['linear'],['zoom'],8,1.5,16,6],'line-width':['interpolate',['exponential',1.6],['zoom'],8,1,12,3,16,14],'line-opacity':['interpolate',['linear'],['zoom'],8,.7,15,.95]}},at)
 }
 /* Echte Luftbilder Niedersachsen: LGLN DOP20 (20 cm) per WMS, nur im Landesgebiet, unter Beschriftung und Gebäuden.
    Lizenz CC BY 4.0, Quellenvermerk „LGLN (Jahr)“. */
 const DOP='dop20://opendata.lgln.niedersachsen.de/doorman/noauth/dop_wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ni_dop20&STYLES=&CRS=EPSG:3857&BBOX={bbox-epsg-3857}&FORMAT=image/jpeg&TILE={z}/{x}/{y}'
 /* Außerhalb des Landes (Hamburg, Bremen, Nachbarländer) liefert der Dienst weiße Bilder. Sie würden die Karte zudecken:
    weiße Kacheln bleiben leer, bei Grenzkacheln wird nur das Weiße durchsichtig. */
 let dopReady=false,dopOwn=true
 // Zuerst der eigene Server (backend/app/ground.py): gespeicherte Bilder sofort, ältere holt er dabei neu. Sonst das Landesamt selbst.
 async function dopFetch(url,signal){
  const [,tile]=url.match(/&TILE=([\d/]+)/)||[]
  if(tile&&dopOwn)try{const r=await fetch('/api/v1/map/tiles/'+tile+'?ground='+(url.includes('WIDTH=512')?'photo':'photo256'),{headers:{'X-Web1':'1'},signal})
   if(r.ok&&r.headers.get('content-type')==='image/jpeg')return r
   if(r.status<500&&r.status!==429)dopOwn=false}catch(e){if(e.name==='AbortError')throw e}
  return fetch(url.replace('dop20:','https:').replace(/&TILE=[\d/]+/,''),{signal})
 }
 function dopProtocol(){
  if(dopReady)return;dopReady=true
  maplibregl.addProtocol('dop20',async(q,ac)=>{
   const r=await dopFetch(q.url,ac.signal);if(!r.ok)throw Object.assign(Error('Luftbild '+r.status),{status:r.status})
   const b=await r.blob(),n=32,small=await createImageBitmap(b,{resizeWidth:n,resizeHeight:n}),c=document.createElement('canvas');c.width=c.height=n
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(small,0,0);small.close?.();const d=g.getImageData(0,0,n,n).data;let white=0;for(let i=0;i<d.length;i+=4)if(d[i]>252&&d[i+1]>252&&d[i+2]>252)white++
   if(white<20)return {data:await b.arrayBuffer()}
   const img=await createImageBitmap(b);c.width=img.width;c.height=img.height
   if(white<n*n*.995){g.drawImage(img,0,0);const m=g.getImageData(0,0,c.width,c.height),p=m.data;for(let i=0;i<p.length;i+=4)if(p[i]>247&&p[i+1]>247&&p[i+2]>247)p[i+3]=0;g.putImageData(m,0,0)}
   img.close?.();const o=await new Promise(ok=>c.toBlob(ok,'image/png'));return {data:await o.arrayBuffer()}})
 }
 function dop20(on){
  const ni=typeof Region3D==='object'&&Region3D.bounds?.('ni-dop20')||[6.6,51.28,11.6,53.9]
  const b=map.getBounds?.(),inNI=b&&b.getEast()>ni[0]&&b.getWest()<ni[2]&&b.getNorth()>ni[1]&&b.getSouth()<ni[3]
  if(!on||!inNI){if(map.getLayer('dop3d'))map.removeLayer('dop3d');if(map.getSource('dop20'))map.removeSource('dop20');return}
  dopProtocol()
  if(!map.getSource('dop20'))map.addSource('dop20',{type:'raster',tiles:[DOP+(typeof Tier==='object'&&Tier.level()>1&&Tier.pixelRatio()>=2?'&WIDTH=512&HEIGHT=512':'&WIDTH=256&HEIGHT=256')],tileSize:256,minzoom:12,maxzoom:19,bounds:ni,attribution:'Luftbild © <a href="https://ni-lgln-opengeodata.hub.arcgis.com/" target="_blank" rel="noopener">LGLN ('+new Date().getFullYear()+')</a> · CC BY 4.0'})
  const at=labelAt()
  if(!map.getLayer('dop3d'))map.addLayer({id:'dop3d',type:'raster',source:'dop20',minzoom:12,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],12,0,13.2,1],'raster-fade-duration':200}},at)
  grain(false);ground()
 }
 /* ---------- Echtes Wetter im 3D-Modus ---------- */
 let wx3Moon=null,wx3=null,wx3H=null,wx3Key='',wx3Job=0,wx3E=null,wx3Open=false,wx3L=null
 const tr=t=>typeof Lang==='object'?Lang.t(t):t
 const wx3Chip=document.createElement('button');wx3Chip.type='button';wx3Chip.className='mx-wx3';wx3Chip.hidden=true;wx3Chip.setAttribute('aria-expanded','false');$('#geo').append(wx3Chip)
 // Einklappen: Der Knopf liegt neben der Anzeige, weil sie selbst schon ein Knopf ist. Eingeklappt bleibt das Wettersymbol.
 const wxFold=document.createElement('button');wxFold.type='button';wxFold.className='mx-fold mx-wxfold';wxFold.hidden=true;wxFold.innerHTML=icon('minus');wxFold.title=wxFold.ariaLabel='Wetter einklappen';wx3Chip.after(wxFold)
 const foldWx=on=>{Fold.keep('weather',on);wxFolded()}
 function wxFolded(){const on=Fold.get('weather');wx3Chip.classList.toggle('wx-min',on);wxFold.hidden=on||wx3Chip.hidden;if(on){wx3Chip.ariaLabel='Wetter ausklappen'}else wx3Chip.removeAttribute('aria-label')
  if(!wxFold.hidden)wxFold.style.left=wx3Chip.offsetLeft+wx3Chip.offsetWidth-45+'px'}
 new ResizeObserver(wxFolded).observe(wx3Chip)
 wxFold.onclick=()=>{foldWx(true);wx3Chip.focus({preventScroll:true})}
 wx3Chip.onclick=()=>{if(Fold.get('weather'))return foldWx(false);if(wx3Chip.dataset.ask){delete wx3Chip.dataset.ask;wx3Update(true);return}wx3Open=!wx3Open;wx3Paint()}
 let wx3Rot=0
 map.on('rotate',()=>{if(!wx3Open||wx3Rot)return;wx3Rot=requestAnimationFrame(()=>{wx3Rot=0;const g=wx3Chip.querySelector('.wx-wind g');if(g&&wx3)g.style.transform='rotate('+(wx3.dir+180-map.getBearing())+'deg)'})})
 map.on('moveend',()=>{if(tilted&&opt('dop')&&cfg.online)dop20(true)})
 /* Wetter und Tageslicht gelten für jetzt in der Kartenmitte und folgen jedem Ortswechsel, wie Regenradar und Warnungen.
    Nur beim Abspielen oder Verschieben der Zeitachse zeigt die Karte das Wetter von damals am Streckenpunkt,
    bis die Karte den Weg verlässt. „Meine Position“ nimmt den genauen Ort statt der Kartenmitte. */
 let wxPos=null,wxHere=0,wxLeft=false,wxSeek=0,wxArea=null,wxFrom=null
 const wxWay=()=>!wxLeft&&!!replay&&!!series&&!Array.isArray(series)&&(playing||percent>0)&&!root.classList.contains('is-live')
 function wxCenter(){const c=map.getCenter().wrap();return [c.lat,c.lng]}
 const wxNow=()=>wxPos||wxCenter()
 function here(p){wxPos=p;wxHere=Date.now();wxLeft=true;wxSeek=percent;wx3Bad=0;if(tilted)apply3D();wx3Update();cardSync();radar.now(p);warn.now(p)}
 function wxSought(f){if(cast&&playing)cast.close();if(playing||f>0&&f!==wxSeek){wxPos=null;wxLeft=false;wxFrom=wxCenter()}wxSeek=f}
 function wxMoved(){
  if(cast){const c=wxCenter();if(cast.at&&C.meters(c,cast.place())>8000)cast.move(c);return}
  if($('#geo').classList.contains('cine-on')||playing)return
  const c=wxCenter()
  // Der Flug zur eigenen Position beendet eine laufende Bewegung noch am alten Ort: Erst nach der Ankunft zählt Wegschieben.
  if(wxPos){if(C.meters(c,wxPos)<=2000)wxHere=0;else if(Date.now()-wxHere>4000)wxPos=null}
  if(wxWay()){
   // Neuzeichnen und Geländeaufbau melden auch ein Bewegungsende. Verlassen ist der Weg erst, wenn sich die Karte wirklich bewegt hat.
   if(wxFrom&&C.meters(c,wxFrom)<500)return
   if(wxArea?.r!==replay){const a=[90,180,-90,-180];for(const p of replay.pts){a[0]=Math.min(a[0],p[0]);a[1]=Math.min(a[1],p[1]);a[2]=Math.max(a[2],p[0]);a[3]=Math.max(a[3],p[1])}wxArea={r:replay,a}}
   const [s,w,n,e]=wxArea.a,y=.05+(n-s)*.1,x=.08+(e-w)*.1
   if(c[0]>=s-y&&c[0]<=n+y&&c[1]>=w-x&&c[1]<=e+x)return
   wxLeft=true;if(tilted)apply3D();radarFollow()
  }
  wx3Follow();cardSync()
 }
 map.on('moveend',wxMoved)
 setInterval(()=>{if(!wxWay()&&!document.hidden){wx3Update();cardSync()}},6e5)
 // Die Kartenmitte zählt auf etwa 5 km genau: Feiner löst das Wettermodell nicht auf, und kleine Verschiebungen brauchen keine neue Abfrage.
 function wx3Point(){
  if(wxWay()){const a=series.at(percent),p=a?.p||replay.pts[0],t=a?.time??p[2];if(t!=null)return {p,t}}
  return {p:wxPos||wxCenter().map(v=>Math.round(v*20)/20),t:Date.now(),now:true}}
 async function wx3Update(ask){
  if(cast)return
  if(!tilted||!opt('wx3d'))return wx3Off()
  const q=wx3Point(),pv=opt('wxPreview')
  if(pv&&pv!=='real'){wx3Job++;wx3H=null;wx3Key='pv:'+pv;wx3=WxFx.preset(pv,q?.t??Date.now());apply3D();wx3Paint();return}
  const key=q.p[0].toFixed(2)+','+q.p[1].toFixed(2)+','+Math.round(q.t/6e5)+(q.now?wxPos?'h':'m':'');if(key===wx3Key&&wx3&&!wx3.preview)return
  if(!navigator.onLine)return wx3Fail('Offline, kein Wetter')
  // Nach einem Fehler hier eine Minute Pause, danach von selbst neu. An einem anderen Ort gleich ein neuer Versuch.
  if(!ask&&wx3Bad>Date.now()&&key===wx3BadKey)return
  if(!cfg.wxConsent&&!ask){wx3Chip.hidden=false;wx3Chip.dataset.ask='1';wx3Chip.setAttribute('aria-expanded','false');wx3Chip.innerHTML='<span class="wx3-row">'+wxIcon('cloud')+'<span><b data-short="'+tr('Wetter')+'">Echtes Wetter an diesem Ort</b><small>Tippen, um es in 3D zu zeigen</small></span></span>';return}
  if(!cfg.wxConsent&&!await consent())return
  delete wx3Chip.dataset.ask
  const job=++wx3Job
  let h,w;try{h=await Wx.day(q.p[0],q.p[1],q.t);w=Wx.pick(h,q.t)}
  catch(e){if(job!==wx3Job)return;wx3Bad=Date.now()+6e4;wx3BadKey=key;clearTimeout(wx3Again);wx3Again=setTimeout(()=>{if(wx3Bad&&!document.hidden)wx3Update()},61e3);wx3Fail('Wetter gerade nicht abrufbar');return}
  if(job!==wx3Job||!tilted)return
  const dusk=lightNow().alt<-4,big=!wx3||wx3.kind!==w.kind||wx3.gale!==w.gale||dusk!==wx3Dusk;wx3Dusk=dusk;wx3Key=key;wx3=w;wx3H=h;wx3Bad=0;
  // Ein Fehler beim Zeichnen ist kein fehlendes Wetter: Die Anzeige stimmt trotzdem, der Fehler wird gemeldet.
  try{if(big)apply3D();else skyTo(sky(lightNow()))}finally{wx3Paint()}
 }
 // Ohne Daten bleibt der Himmel neutral. Das Wetter vom vorigen Ort stehen zu lassen wäre falsch.
 function wx3Fail(t){wx3Off();wx3Chip.hidden=false;wx3Chip.dataset.ask='1';wx3Chip.setAttribute('aria-expanded','false');wx3Chip.innerHTML='<span class="wx3-row">'+wxIcon('cloud')+'<span><b data-short="'+tr('Wetter')+'">'+t+'</b><small>Tippen für neuen Versuch</small></span></span>'}
 let wx3T=0,wx3Bad=0,wx3BadKey='',wx3Again=0,wx3Dusk=null
 function wx3Follow(){if(!tilted||!opt('wx3d')||wx3T)return;wx3T=setTimeout(()=>{wx3T=0;wx3Update()},250)}
 /* Regenradar: Daten, Zeichnung und Leiste in radar.js. Es zeigt jetzt; nur beim Abspielen oder Verschieben der Zeitachse die Zeit des Wegs. */
 const radar=Radar.create({map,host:$('#geo'),icon,before,calm,ready,
  on:()=>opt('radar')&&cfg.online&&navigator.onLine&&!cast,
  track(){if(!wxWay())return null;const a=series.at(percent);return a?.time??a?.p?.[2]??null},point:()=>series.at(percent)?.p,
  opacity:()=>opt('radarOpacity'),bolts:()=>opt('radarBolts'),safe:()=>opt('safeColors'),fine:()=>typeof Tier!=='object'||Tier.level()>1,place:()=>arrange()})
 Fold.add(radar.el,{key:'radar',name:'Regenradar',icon:'drop'})
 const radarFollow=()=>radar.follow()
 /* Wetterwarnungen (warn.js). Offen ist immer nur eine der beiden Leisten. */
 const warn=Warn.create({map,host:$('#geo'),icon,before,ready,on:()=>opt('warnings')&&cfg.online&&navigator.onLine,place:()=>arrange(),opened:()=>{if(radar.el.classList.contains('is-open'))radar.el.querySelector('.rd-head').click()}})
 warn.el.fold=Fold.add(warn.el,{key:'warnings',name:'Wetterwarnungen',icon:'alert'})
 radar.el.querySelector('.rd-head').addEventListener('click',()=>{if(radar.el.classList.contains('is-open'))warn.close()})
 // Wetter, Regenradar und Warnung stehen in einer Zeile: auf dem Handy kurz gefasst, auf breiten Karten in voller Länge.
 // Antippen öffnet eines davon; dann stehen sie auf dem Handy (und wo der Platz fehlt) untereinander, bis es wieder zu ist.
 const duo=document.createElement('button');duo.type='button';duo.className='mx-duo';duo.innerHTML=icon('drop');duo.title=duo.ariaLabel='Regenradar öffnen';radar.el.append(duo)
 duo.onclick=e=>{e.stopPropagation();const h=radar.el.querySelector('.rd-head');h.click();h.focus({preventScroll:true})}
 function arrange(){
  const g=$('#geo'),W=g.offsetWidth,els=[wx3Chip,radar.el,warn.el],on=els.filter(x=>!x.hidden),narrow=innerWidth<560
  const open=wx3Chip.getAttribute('aria-expanded')==='true'&&!wx3Chip.hidden||[radar.el,warn.el].some(x=>!x.hidden&&x.classList.contains('is-open')&&!x.classList.contains('is-folded'))
  g.classList.toggle('wx-row',narrow&&!open&&on.length>1)
  const set=(x,k,v)=>{if(x.style[k]!==v)x.style[k]=v},line=g.classList.contains('wx-row')||!narrow&&on.reduce((a,x)=>a+x.offsetWidth+8,4)<=W-88
  let x=12,top=0
  for(const e of on){
   set(e,'left',line?x+'px':'');set(e,'top',!line&&top?top+'px':'')
   if(e===warn.el)set(e,'maxWidth',narrow&&line?Math.max(56,W-x-76)+'px':'')
   x+=e.offsetWidth+8;top=e.offsetTop+e.offsetHeight+8}
  if(!wxFold.hidden)set(wxFold,'left',wx3Chip.offsetLeft+wx3Chip.offsetWidth-45+'px')
  const low=$('#player'),end=low?.offsetHeight&&low.offsetParent===g?low.offsetTop:g.offsetHeight-90,most=Math.max(120,end-warn.el.offsetTop-warn.el.querySelector('.wn-head').offsetHeight-30)+'px'
  if(warn.el.style.getPropertyValue('--wn-max')!==most)warn.el.style.setProperty('--wn-max',most)
 }
 {const sized=new ResizeObserver(arrange),seen=new MutationObserver(arrange);for(const e of [wx3Chip,radar.el,warn.el,$('#geo')])sized.observe(e)
  // Erscheint oder verschwindet die Tagesleiste, rückt alles nach (--mx-top), ohne seine Größe zu ändern.
  seen.observe($('#geo'),{attributes:true,attributeFilter:['style']});for(const e of [wx3Chip,radar.el,warn.el])seen.observe(e,{attributes:true,attributeFilter:['hidden','class','aria-expanded']})}
 function wx3Off(){wx3Job++;const st=$('#wxStrip');if(st)st.hidden=true;const had=!!wx3;wx3=null;wx3H=null;wx3Key='';wx3Chip.hidden=true;wx3E?.destroy();wx3E=null;if(had&&tilted)apply3D()}
 function wx3Flash(i){if(!wx3L)return;try{map.setLight({...wx3L,color:'#e4ecff',intensity:Math.min(1,wx3L.intensity+.55*i)});clearTimeout(wx3Flash.t);wx3Flash.t=setTimeout(()=>{try{map.setLight(wx3L)}catch{}},90)}catch{}}
 const wsvg=(d,b)=>'<svg class="wx-wind" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><text x="20" y="8.5">N</text><g style="transform:rotate('+(d-b)+'deg)"><path d="M20 7v22m-6-6 6 6 6-6"/></g></svg>'
 function wx3Paint(){
  const w=wx3;if(!w)return
  const T=typeof Tier==='object'?Tier.level():2,s=lightNow(),q=wx3Point(),c=map.getCenter(),la=q?.p?.[0]??c.lat,lo=q?.p?.[1]??c.lng,mt=lapse?.t??(w.preview?Date.now():w.t??q?.t??Date.now())
  const mo=WxFx.moon(mt,la,lo),au=w.preview&&w.kp?1:WxFx.aurora(w.kp,la);wx3Moon=mo
  // Vorschau „Regenbogen“: Die Sonne steht dafür im Rücken der Kamera. Sonst gilt immer der echte Stand.
  const bow=w.preview&&w.shower&&w.kind==='rain'
  if(T>0){wx3E||=WxFx.create(map,{clear:true,vol:opt('wxVol'),sunAz:()=>lightNow().az,tier:()=>typeof Tier==='object'?Tier.level():2,still:()=>calm()||!opt('wxRun'),deep:opt('wxDeep')&&T>0,onFlash:wx3Flash});wx3E.set(w,{amount:opt('wxFx'),flashes:opt('wxFlash'),hide:{rain:!opt('wxRain'),wind:!opt('wxWind'),clouds:!opt('wxClouds'),fog:!opt('wxFog'),sky:!opt('wxSky')},dark:dark()||s.alt<-4,time:mt,dim:cast&&!darkBase()?Math.max(0,Math.min(1,(-s.alt-1)/9)):0,sunAlt:w.night?-20:bow?17:s.alt,sunAz:bow?(map.getBearing()+200)%360:null,moon:w.preview&&w.night?{phase:.5,illum:1,alt:9,az:(map.getBearing()+10+360)%360}:mo,aurora:au})}
  wx3Chip.hidden=false;wx3Chip.setAttribute('aria-expanded',wx3Open);wxStrip()
  const no=k=>!!w.miss?.includes(k)
  const bar=(l,v)=>v==null?'':'<span class="wx3-bar"><small>'+l+'</small><i style="--v:'+Math.round(v)+'%"></i></span>'
  const warn=w.thunder?'Gewitter':w.gale?(w.gust>=118?'Orkanböen':w.gust>=103?'Schwere Sturmböen':'Sturmböen')+' bis '+f0(w.gust)+' km/h':''
  wx3Chip.innerHTML='<span class="wx3-row">'+wxIcon(w.kind,s.alt<-2)+'<span><b data-short="'+(w.temp!=null?f0(w.temp)+'°':tr('Wetter'))+'">'+(w.temp!=null?f0(w.temp)+'° ':'')+w.label+'</b><small>'+(w.precip>0?f1(w.precip)+' mm/h · ':'')+(no('wind')?'Wind unbekannt':w.compass+' '+f0(w.wind)+' km/h')+(w.gust>w.wind+8?', Böen '+f0(w.gust):'')+' · '+(w.preview?'Vorschau':q.now&&!cast?(wxPos?'jetzt, hier':'jetzt, Kartenmitte'):hh(w.time)+' Uhr')+'</small></span>'+(warn?'<em class="wx3-warn">'+warn+'</em>':'')+'</span>'+
   (wx3Open?'<span class="wx3-card">'+wsvg(w.dir+180,map.getBearing())+'<span class="wx3-grid">'+
    (no('wind')?'':'<span><small>Wind</small><b>Bft '+w.bft+'</b><small>'+w.bftLabel+'</small></span>')+
    (no('wind')?'':'<span><small>Böen</small><b>'+f0(w.gust)+' km/h</b><small>Bft '+w.gustBft+'</small></span>')+
    '<span><small>Gefühlt</small><b>'+f0(w.feel)+'°</b><small>Feuchte '+f0(w.hum)+' %</small></span>'+
    '<span><small>Sicht</small><b>'+(w.vis==null?'–':w.vis<1000?f0(w.vis)+' m':f0(w.vis/1000)+' km')+'</b><small>'+(w.pressure?f0(w.pressure)+' hPa':'')+'</small></span>'+
    ((s.alt<-2||w.night)?'<span><small>Mond</small><b>'+f0((w.preview&&w.night?1:mo.illum)*100)+' %</b><small>'+WxFx.moonName(w.preview&&w.night?.5:mo.phase)+'</small></span>':'')+
    (w.kp!=null?'<span><small>Polarlicht</small><b>Kp '+f1(w.kp)+'</b><small>'+(au>.05?(s.alt<-6||w.night?'Sichtbar':'Nachts sichtbar'):'Hier nicht sichtbar')+'</small></span>':'')+
    (w.snowDepth>0.005?'<span><small>Schneedecke</small><b>'+f0(w.snowDepth*100)+' cm</b><small></small></span>':'')+
    '</span><span class="wx3-clouds"><small>Wolken</small>'+bar('tief',w.low)+bar('mittel',w.mid)+bar('hoch',w.high)+(w.low==null&&!no('cloud')?bar('gesamt',w.cloud):'')+'</span>'+
    (wx3H?chart(wx3H,wx3H.t.findIndex(t=>t===w.time)):'')+'<small class="wx3-src">'+(w.preview?'Vorschau, keine echten Daten':'Open-Meteo: '+Wx.ORIGIN[Wx.origin(w.time)]+', stündlich'+(wx3H?.fetched?', abgerufen '+hh(wx3H.fetched)+' Uhr':'')+'. Berechnet, nicht am Ort gemessen.')+'</small></span>':'')
 }
 /* Silvesterfeuerwerk (fireworks.js): am 31. Dezember und 1. Januar, heute oder am Tag des gezeigten Wegs. Sonst wird nichts geladen. */
 let fire=null,fireJob=null
 const partyDay=()=>{const at=t=>{const d=new Date(t);return d.getMonth()===11&&d.getDate()===31||d.getMonth()===0&&d.getDate()===1?d:null},p=replay?.pts?.[0]??selected?.pts?.[0],now=at(Date.now());return now?{date:now,live:true}:p?.[2]&&at(p[2])?{date:at(p[2]),live:false}:null}
 const partyForce=()=>{try{return localStorage.getItem('lh2gpx-fire')==='force'}catch{return false}}
 function party(){
  const f=partyForce(),day=tilted&&opt('fireworks')&&(f||!calm()&&(typeof Tier!=='object'||Tier.level()>0))?partyDay()||(f?{date:new Date(),live:true}:null):null
  if(!day){fire?.destroy();fire=null;return}
  if(typeof Fireworks!=='object'){fireJob||=new Promise((ok,no)=>{const js=document.createElement('script');js.src='fireworks.js';js.onload=ok;js.onerror=()=>{fireJob=null;js.remove();no(Error('fireworks.js'))};document.head.append(js)}).then(party,e=>console.warn(e));return}
  fire||=Fireworks.create(map,{low:matchMedia('(pointer:coarse)').matches&&navigator.deviceMemory<=4||(typeof Tier==='object'&&Tier.level()<2)});fire?.set({...day,night:darkBase()||lightNow().alt<-4})
 }
 setInterval(()=>{if(!document.hidden)party()},30000)
 /* Wetter-Vorschau (wxcast.js): die nächsten 72 Stunden zum Abspielen. Sie stellt Licht (lapse) und Wetter der 3D-Karte. */
 let cast=null,castJob=null
 const castCode=()=>castJob||=new Promise((ok,no)=>{const js=document.createElement('script');js.src='wxcast.js';js.onload=()=>ok(WxCast);js.onerror=()=>{castJob=null;js.remove();no(Error('wxcast.js'))};document.head.append(js)})
 async function forecast(){
  if(cast)return cast.close()
  if(!cfg.online||!navigator.onLine)return say('Für die Wetter-Vorschau werden eine Internetverbindung und eine Online-Karte benötigt.')
  if(!await consent())return
  let M;try{M=await castCode()}catch{return say('Das Werkzeug ließ sich nicht laden. Prüfe die Verbindung.')}
  if(cast)return
  lapse?.stop();if(playing)stop();if(!opt('wx3d'))cfg.wx3d=true
  closeCard();wx3Job++;const mine=cast={close(){},place:()=>wxCenter()};hourOf(true);radarFollow()
  if(!tilted){setTilt(true);await new Promise(ok=>setTimeout(ok,calm()?0:1500))}
  let last=0,night=null,kind=''
  const my=await M.open({host:$('#geo'),icon,wxIcon,wx:Wx,sun,tr,say,still:calm,place:()=>wxNow(),
   show(w,h,t,p,seek){
    lapse={t,lat:p[0],lon:p[1],stop(){cast?.close()}};wx3H=null;wx3Key='';wx3=w
    const now=performance.now(),n=sun(t,p[0],p[1]).alt<-4,k=w.kind+w.gale
    if(seek||now-last>220||n!==night||k!==kind){last=now;night=n;kind=k;try{apply3D()}finally{wx3Paint()}}},
   end(focus){lapse=null;cast=null;wx3Key='';hourOf(false);if(tilted){apply3D();wx3Update()}radarFollow();if(focus)$('#sky')?.focus({preventScroll:true})}})
  // Schon während des Ladens geschlossen oder gescheitert: Dann hat end() alles zurückgestellt.
  if(cast===mine)cast=my
 }
 /* Sonnenlauf: der Tag des gewählten Wegs (sonst heute) von vor Sonnenaufgang bis nach Sonnenuntergang in 24 s.
    Licht, Himmel, Schatten, Stadtlichter und Wasserglanz folgen dem Sonnenstand. */
 let lapse=null
 function sunLapse(){
  if(cast){cast.close();return}
  if(lapse){lapse.stop();return}
  const a=replay&&series&&!Array.isArray(series)?series.at(percent):null,p=a?.p||selected?.pts?.[0],c=map.getCenter(),lat=p?p[0]:c.lat,lon=p?p[1]:c.lng
  const d=new Date(a?.time??p?.[2]??Date.now()),noon=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate(),12)-lon/15*36e5
  let rise=noon-6*36e5,set=noon+6*36e5
  for(let t=noon;t>noon-12*36e5;t-=3e5)if(sun(t,lat,lon).alt<-.8){rise=t;break}
  for(let t=noon;t<noon+12*36e5;t+=3e5)if(sun(t,lat,lon).alt<-.8){set=t;break}
  const t0=rise-50*6e4,t1=set+80*6e4,dur=24000
  const hud=document.createElement('div');hud.className='mx-lapse chrome';hud.setAttribute('role','status')
  hud.innerHTML='<span class="mx-lapse-ico" aria-hidden="true"></span><b></b><small>'+d.toLocaleDateString('de-DE',{day:'numeric',month:'long'})+'</small><button class="ui-btn ui-btn--secondary ui-btn--icon icon" aria-label="Sonnenlauf beenden">'+icon('close')+'</button>'
  $('#geo').append(hud)
  let halt=null,ran=0,lastA=0,wasNight=null
  const cv=map.getCanvas(),f0=cv.style.filter,tr0=cv.style.transition;cv.style.transition='filter .3s linear'
  hourOf(true);lapse={t:t0,lat,lon,stop(){halt?.();hud.remove();lapse=null;hourOf(false);cv.style.filter=f0;setTimeout(()=>{cv.style.transition=tr0},400);apply3D()}}
  hud.querySelector('button').onclick=()=>lapse?.stop()
  const step=(dt,now)=>{if(!lapse)return false;ran+=dt;const k=Math.min(1,ran/dur),e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2
   lapse.t=t0+(t1-t0)*e;const s=sun(lapse.t,lat,lon),night=s.alt<-4
   // Farbstimmung der ganzen Karte: Nacht blau und dunkel, Dämmerung warm, Mittag neutral
   const n=Math.max(0,Math.min(1,(-s.alt-1)/9)),gd=s.alt>-4&&s.alt<12?1-Math.abs(s.alt-4)/8:0
   cv.style.filter='brightness('+(1-.28*n-.06*gd).toFixed(3)+') saturate('+(1-.35*n+.25*gd).toFixed(3)+') sepia('+(.35*gd).toFixed(3)+') hue-rotate('+(-18*n).toFixed(1)+'deg) contrast('+(1+.08*n).toFixed(3)+')'
   hud.querySelector('b').textContent=new Date(lapse.t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});hud.dataset.phase=night?'night':s.alt<10?'gold':'day'
   if(now-lastA>200||night!==wasNight){lastA=now;wasNight=night;apply3D();if(wx3)wx3Paint()}
   if(k>=1){setTimeout(()=>lapse?.stop(),1800);return false}}
  const go=()=>{if(lapse)halt=Motion.loop(step)}
  if(!tilted){setTilt(true);setTimeout(go,calm()?0:1600)}else go()
 }
 async function setTilt(on){
  await ready;tilted=on;$('#tilt').setAttribute('aria-pressed',on)
  const anim=!calm()
  if(on){
   enableRotate(true);apply3D();wx3Update()
   if(!cfg.online)say('Die Karte ist geneigt. Für Gelände und Gebäude wähle eine Online-Karte.')
   map.easeTo({pitch:+opt('pitch')||62,bearing:map.getBearing()||-20,zoom:Math.max(map.getZoom(),opt('buildings')&&cfg.online?Math.min(15,map.getZoom()+.6):map.getZoom()),duration:anim?1800:0,easing:t=>1-Math.pow(1-t,3)},{refit:true})
  }else{
   cast?.close();apply3D();wx3Off();enableRotate(heat&&opt('heatMode')==='3d')
   map.easeTo({pitch:0,bearing:0,duration:anim?900:0},{refit:true})
  }
 }
 $('#tilt').onclick=()=>{cfg.tilt3d=!tilted;save();setTilt(!tilted)}
 // 3D ist Standard: erst kippen, wenn die Karte sichtbar ist (auf der Landingpage ist sie 0 px hoch).
 // Automatisierte Browser (Tests, Lighthouse) bleiben flach: das Laden von Gelände und Gebäuden verzögert dort sonst den Seitenaufbau.
 ready.then(()=>{const c=map.getContainer(),go=()=>{if(opt('tilt3d')&&!tilted&&!navigator.webdriver)setTilt(true)};if(c.clientHeight>0&&c.clientWidth>0)go();else{const ro=new ResizeObserver(()=>{if(c.clientHeight>0&&c.clientWidth>0){ro.disconnect();setTimeout(go,50)}});ro.observe(c)}})
 new MutationObserver(()=>{mapBase()}).observe(root,{attributes:true,attributeFilter:['data-theme']})
 matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',()=>mapBase())

 /* ---------- Wetter ---------- */
 const CLOUD='<path class="wx-c" d="M7 18.5h10a4 4 0 0 0 .4-8A6 6 0 0 0 6.1 12 3.3 3.3 0 0 0 7 18.5Z"/>'
 function wxIcon(k,night){
  const svg=b=>'<svg class="wx-ico wx-'+k+(night?' wx-night':'')+'" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+b+'</svg>'
  const sunG=night?'<path class="wx-moon" d="M17 14.5A6.5 6.5 0 0 1 9.5 7a6.5 6.5 0 1 0 7.5 7.5Z"/>':'<g class="wx-rays"><path d="M12 2.5v2m0 15v2M4.6 4.6 6 6m12 12 1.4 1.4M2.5 12h2m15 0h2M4.6 19.4 6 18M18 6l1.4-1.4"/></g><circle class="wx-sun" cx="12" cy="12" r="4.2"/>'
  if(k==='clear')return svg(sunG)
  if(k==='cloud')return svg('<g transform="translate(3 -3) scale(.7)">'+(night?'':'<circle class="wx-sun" cx="12" cy="12" r="4.2"/>')+'</g>'+CLOUD)
  if(k==='rain')return svg('<g transform="translate(0 -3)">'+CLOUD+'</g>'+'<path class="wx-drop" d="M9 18l-1 3M13 18l-1 3M17 18l-1 3"/>')
  if(k==='snow')return svg('<g transform="translate(0 -3)">'+CLOUD+'</g>'+'<g class="wx-flake"><circle cx="9" cy="19.5" r=".7"/><circle cx="13" cy="21" r=".7"/><circle cx="16.5" cy="19" r=".7"/></g>')
  if(k==='storm')return svg('<g transform="translate(0 -3)">'+CLOUD+'</g>'+'<path class="wx-bolt" d="m12.5 15-2.5 4h3l-2 4"/>')
  return svg('<path class="wx-fog" d="M4 9h16M3 13h18M5 17h14"/>')
 }
 const dirName=d=>['N','NO','O','SO','S','SW','W','NW'][Math.round(((d%360)+360)%360/45)%8]
 const localDay=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
 const hh=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
 const f0=v=>v==null||!isFinite(v)?'–':num(v,0),f1=v=>v==null||!isFinite(v)?'–':num(v,1)
 function chart(h,mark,W=320,H=96){
  const T=h.temperature_2m.map(Number),ok=T.filter(Number.isFinite);if(!ok.length)return ''
  const lo=Math.min(...ok)-1,hi=Math.max(...ok)+1,n=T.length,x=i=>8+(W-16)*i/(n-1),y=v=>12+(H-40)*(1-(v-lo)/(hi-lo))
  const P=(h.precipitation||[]).map(v=>+v||0),pk=Math.max(1,...P)
  let line='',area='';T.forEach((v,i)=>{if(!isFinite(v))return;line+=(line?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1)});area=line+'L'+x(n-1)+' '+(H-26)+'L'+x(0)+' '+(H-26)+'Z'
  const bars=P.map((v,i)=>v>0?'<rect x="'+(x(i)-3)+'" y="'+(H-26-18*v/pk)+'" width="6" height="'+(18*v/pk)+'" rx="2"/>':'').join('')
  const ticks=[0,6,12,18,n-1].filter(i=>i<n).map(i=>'<text x="'+x(i)+'" y="'+(H-8)+'" text-anchor="middle">'+hh(h.t[i]).slice(0,2)+'</text>').join('')
  const mi=T.indexOf(Math.max(...ok)),ma=T.indexOf(Math.min(...ok))
  const m=mark!=null?'<g class="wx-now"><line x1="'+x(mark)+'" x2="'+x(mark)+'" y1="6" y2="'+(H-26)+'"/><circle cx="'+x(mark)+'" cy="'+y(T[mark])+'" r="4.5"/></g>':''
  return '<svg class="wx-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Temperatur und Niederschlag im Tagesverlauf"><defs><linearGradient id="wxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f59e0b" stop-opacity=".45"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></linearGradient></defs><g class="wx-bars">'+bars+'</g><path class="wx-area" d="'+area+'"/><path class="wx-line" d="'+line+'" pathLength="100"/><text class="wx-lbl" x="'+x(mi)+'" y="'+(y(T[mi])-6)+'" text-anchor="middle">'+f0(T[mi])+'°</text><text class="wx-lbl" x="'+x(ma)+'" y="'+(y(T[ma])+14)+'" text-anchor="middle">'+f0(T[ma])+'°</text>'+ticks+m+'</svg>'
 }
 function consent(){
  if(opt('wxConsent'))return Promise.resolve(true)
  return new Promise(ok=>{
   show('Wetter anzeigen?','<div class="mx-consent">'+wxIcon('cloud')+'<p>Für das Wetter an deinem Weg, an deiner Position und im Kartenausschnitt fragt unser Server bei <b>Open-Meteo</b> stündliche Modellwerte ab. Übertragen werden nur der Ort (auf etwa 1 km gerundet) und das Datum. Deine IP-Adresse sieht Open-Meteo nicht.</p><p class="muted">Du kannst das jederzeit unter Kartenstil → Wetter wieder abschalten.</p><div class="row wrap"><button class="ui-btn ui-btn--primary" id="wxYes">Erlauben</button><button id="wxNo">Abbrechen</button></div></div>')
   let done=false;const fin=v=>{if(done)return;done=true;ok(v)}
   $('#wxYes').onclick=async()=>{cfg.wxConsent=true;await save();$('#modal').close();fin(true)}
   $('#wxNo').onclick=()=>{$('#modal').close();fin(false)}
   setTimeout(()=>$('#modal').addEventListener('close',()=>fin(false),{once:true}),0)
  })
 }
 const card=document.createElement('section');card.id='wxCard';card.className='mx-wx';card.hidden=true;card.setAttribute('aria-live','polite');card.setAttribute('aria-label','Wetter');$('#geo').append(card)
 let wxState=null
 async function load(p){const t=p[2]??Date.parse(selected?.day+'T12:00Z');return {h:await Wx.day(p[0],p[1],t),t,p}}
 function hourIdx(h,t){let i=0,b=Infinity;h.t.forEach((x,k)=>{const d=Math.abs(x-t);if(d<b){b=d;i=k}});return i}
 function paintCard(){
  if(!wxState)return
  const {h,t,p}=wxState,i=hourIdx(h,t),w=Wx.pick(h,h.t[i]),night=sun(h.t[i],p[0],p[1]).alt<-2
  card.innerHTML='<button class="icon mx-x" aria-label="Wetter schließen">'+icon('close')+'</button>'+
   '<div class="wx-head">'+wxIcon(w.kind,night)+'<div><b class="wx-temp">'+f0(w.temp)+'°</b><span>'+w.label+(h.apparent_temperature?' · gefühlt '+f0(h.apparent_temperature[i])+'°':'')+'</span><small>'+date(localDay(h.t[i]))+' · '+hh(h.t[i])+' Uhr</small></div></div>'+
   '<div class="wx-grid"><span title="Wind">'+'<svg class="wx-arrow" viewBox="0 0 24 24" style="--r:'+((w.dir+180)%360)+'deg" aria-hidden="true"><path d="M12 3l5 16-5-4-5 4Z" fill="currentColor"/></svg>'+f0(w.wind)+' km/h '+dirName(w.dir)+'</span><span>'+icon('drop')+f1(w.precip)+' mm</span>'+(h.relative_humidity_2m?'<span>'+icon('drop')+f0(h.relative_humidity_2m[i])+' % Feuchte</span>':'')+'<span>'+icon('cloud')+f0(w.cloud)+' % Wolken</span></div>'+
   sunArc(h.t[i],p)+chart(h,i)+(wxState.now?'<div class="wx-days"'+(wxState.days?'':' hidden')+'>'+(wxState.days||'')+'</div>':'')+'<button type="button" class="ui-btn ui-btn--primary wx-go">'+icon('play')+'<span>3 Tage in 3D vorspulen</span></button><small class="wx-src">Modellwerte · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a>'+(wxState.now?wxPos?' · jetzt an deiner Position':' · jetzt in der Kartenmitte':' · folgt der Zeitachse')+'</small>'
  card.querySelector('.mx-x').onclick=closeCard;card.querySelector('.wx-go').onclick=forecast
  if(wxState.now)daysAhead()
  card.dataset.kind=w.kind;card.classList.toggle('night',night)
 }
 // Sonnenbogen: Auf- und Untergang am Ort, Punkt = Sonnenstand der gezeigten Stunde. Null, wenn die Sonne an dem Tag nicht auf- oder untergeht.
 function sunDay(t,p){const noon=Math.round((t+p[1]/15*36e5)/864e5-.5)*864e5+432e5-p[1]/15*36e5;let up=null,down=null
  for(let k=0;k<144;k++){const a=noon-k*3e5,b=noon+k*3e5;if(up==null&&sun(a,p[0],p[1]).alt<-.8)up=a;if(down==null&&sun(b,p[0],p[1]).alt<-.8)down=b}
  return sun(noon,p[0],p[1]).alt<-.8?{noon,low:true}:up==null||down==null?{noon,high:true}:{noon,up,down}}
 function sunArc(t,p){const d=sunDay(t,p);if(d.low||d.high)return '<small class="wx-src">'+(d.low?'Polarnacht: Die Sonne geht heute nicht auf.':'Mitternachtssonne: Die Sonne geht heute nicht unter.')+'</small>'
  const W=320,H=58,x0=40,x1=280,k=(t-d.up)/(d.down-d.up),in_=k>=0&&k<=1,X=k=>x0+(x1-x0)*k,Y=k=>44-34*Math.sin(Math.PI*k),path=(a,b)=>{let s='';for(let i=0;i<=24;i++){const q=a+(b-a)*i/24;s+=(i?'L':'M')+X(q).toFixed(1)+' '+Y(q).toFixed(1)}return s},len=Math.round((d.down-d.up)/6e4)
  return '<svg class="wx-arc" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Sonne von '+hh(d.up)+' bis '+hh(d.down)+' Uhr"><line class="a-hor" x1="14" x2="306" y1="44" y2="44"/><path class="a-line" d="'+path(0,1)+'"/>'+(in_?'<path class="a-run" d="'+path(0,k)+'"/><circle class="a-sun" cx="'+X(k).toFixed(1)+'" cy="'+Y(k).toFixed(1)+'" r="6"/>':'')+'<text class="a-t" x="'+x0+'" y="56" text-anchor="middle">'+hh(d.up)+'</text><text x="160" y="40" text-anchor="middle">'+Math.floor(len/60)+' h '+len%60+' min</text><text class="a-t" x="'+x1+'" y="56" text-anchor="middle">'+hh(d.down)+'</text></svg>'}
 // Ausblick auf die nächsten Tage: erst wenn die Karte kurz ruht, damit Verschieben keine Abfragen stapelt.
 let aheadT=0
 function daysAhead(){clearTimeout(aheadT);const s=wxState;if(s.days)return;aheadT=setTimeout(async()=>{try{const M=await castCode(),h=await M.load(Wx,s.p);if(wxState?.h!==s.h)return
   wxState.days=M.outlook(Wx,h).slice(0,4).map((o,i)=>'<div><small>'+(new Date(o.t).toDateString()===new Date().toDateString()?'Heute':new Date(o.t).toLocaleDateString('de-DE',{weekday:'short'}))+'</small>'+wxIcon(o.kind,false)+'<b>'+f0(o.max)+'° / '+f0(o.min)+'°</b><small>'+(o.mm>=.1?f1(o.mm)+' mm':'trocken')+'</small></div>').join('')
   const el=card.querySelector('.wx-days');if(el){el.innerHTML=wxState.days;el.hidden=false}}catch{}},900)}
 function closeCard(){card.hidden=true;wxBusy++;wxState=null;$('#sky')?.setAttribute('aria-pressed','false')}
 let wxBusy=0
 // Die Wetterkarte folgt wie die 3D-Karte dem Ausschnitt oder beim Abspielen dem Weg.
 async function cardSync(a){
  if(!wxState)return
  if(wxWay()){if(wxState.now)wxState.t=0;return wxFollow(a||series.at(percent))}
  const job=++wxBusy,q=wx3Point();try{const s=await load([...q.p,q.t]);if(job===wxBusy&&wxState){const o=wxState,stay=o.now&&o.days&&C.meters(o.p,s.p)<2000;wxState={...s,now:true,days:stay?o.days:''};paintCard()}}
  catch{if(job===wxBusy){closeCard();say('Wetter an diesem Ort gerade nicht abrufbar.')}}
 }
 async function wxFollow(a){
  if(!wxState||!a?.p)return
  const t=a.time??a.p[2];if(t==null)return
  if(new Date(t).toISOString().slice(0,10)!==new Date(wxState.t).toISOString().slice(0,10)){
   const job=++wxBusy;try{const s=await load(a.p);if(job===wxBusy&&wxState){wxState=s;paintCard()}}catch{}
   return
  }
  const before=hourIdx(wxState.h,wxState.t);wxState.t=t;wxState.p=a.p
  if(hourIdx(wxState.h,t)!==before)paintCard()
 }
 async function weather(d,onMap=false){
  if(onMap&&!card.hidden){closeCard();return}
  if(!onMap&&(!d||d.day==='Undatiert'))return say('Dafür wird ein datierter Weg benötigt.')
  const q=onMap&&wx3Point(),r=!onMap&&(d.items.find(r=>r.kind==='track')||d.items[0])
  if(!onMap&&!r)return say('Dafür wird ein datierter Weg benötigt.')
  const p=onMap?[q.p[0],q.p[1],q.t]:r.pts[0]
  if(!p)return say('In einer GPS-Lücke ist kein Wetterpunkt verfügbar.')
  if(!navigator.onLine)return say('Für Wetter wird eine Internetverbindung benötigt.')
  if(!await consent())return
  try{
   if(onMap){
    card.hidden=false;card.innerHTML='<div class="wx-load"><span class="spin"></span>Wetter wird geladen …</div>';$('#sky')?.setAttribute('aria-pressed','true')
    const job=++wxBusy,s=await load(p);if(job!==wxBusy||card.hidden)return;wxState={...s,now:!!q.now};paintCard();return
   }
   const {h}=await load([p[0],p[1],Date.parse(d.day+'T12:00Z')]),T=h.temperature_2m.filter(Number.isFinite),P=(h.precipitation||[]).reduce((a,b)=>a+(+b||0),0),W=Math.max(...(h.wind_speed_10m||[0]).map(v=>+v||0))
   const mid=Wx.pick(h,h.t[12]??h.t[0])
   show('Tageswetter','<div class="mx-wx mx-wx-day"><div class="wx-head">'+wxIcon(mid.kind)+'<div><b class="wx-temp">'+f0(Math.max(...T))+'° <small>/ '+f0(Math.min(...T))+'°</small></b><span>'+mid.label+' · '+date(d.day)+'</span></div></div>'+
    '<div class="wx-grid"><span>'+icon('drop')+f1(P)+' mm Regen</span><span>'+icon('wind')+'bis '+f0(W)+' km/h</span><span>'+icon('pin')+(+p[0]).toFixed(2)+', '+(+p[1]).toFixed(2)+'</span></div>'+chart(h,null,360,110)+
    '<div class="wx-hours" role="list">'+h.t.map((t,i)=>{const w=Wx.pick(h,t);return '<div role="listitem"><small>'+hh(t).slice(0,2)+'</small>'+wxIcon(w.kind,sun(t,p[0],p[1]).alt<-2)+'<b>'+f0(w.temp)+'°</b><small>'+(w.precip>0?f1(w.precip)+' mm':'&nbsp;')+'</small></div>'}).join('')+'</div>'+
    '<small class="wx-src">Stündliche Modellwerte · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> · Uhrzeiten dieses Geräts</small></div>')
  }catch{if(onMap){if(card.hidden)return;closeCard()}say('Wetter für diesen Ort und Tag nicht verfügbar.')}
 }
 $('#style').insertAdjacentHTML('afterend','<button id="sky" data-icon="cloud" aria-pressed="false" title="Wetter im Kartenausschnitt" aria-label="Wetter im Kartenausschnitt">'+icon('cloud')+'Wetter</button>')
 $('#sky').onclick=()=>weather(null,true)

 /* ---------- Fotos aus der App am Aufnahmeort (geclustert, nach Zeitraum/Tag gefiltert) ---------- */
 let photoMarks=[],photoList=[],photoEpoch=0,photoLoaded=false,photoBlobUrl='',photoModalEpoch=0
 function clearPhotoMarks(){for(const m of photoMarks)m.remove();photoMarks=[]}
 function photoRange(){
  if(scope){const [from,to=from]=scope.split('..');return {from,to}}
  if(!days.length)return null
  const p=typeof period==='function'?period():days
  if(!p||!p.length)return {empty:true}
  const ds=p.map(d=>d.day).filter(x=>/^\d{4}-/.test(x)).sort()
  return ds.length?{from:ds[0],to:ds.at(-1)}:{empty:true}
 }
 function photoLocalDay(taken){
  const ms=Date.parse(taken)
  if(!Number.isFinite(ms))return ''
  const tz=cfg.timezone==='local'?Intl.DateTimeFormat().resolvedOptions().timeZone:'UTC'
  if(typeof Engine!=='undefined'&&typeof Engine.calendarDay==='function')return Engine.calendarDay(ms,tz)
  return String(taken).slice(0,10)
 }
 // Fotos aus der App, die zeitlich und örtlich zu einem Weg gehören: [{id,f}] mit f = Stelle im Weg (0…1).
 function photosFor(r,s){
  if(!r||!opt('appPhotos'))return []
  return Playback.match(photoList,r.pts,s)
 }
 function openPhotoModal(p){
  const ep=++photoModalEpoch
  show(p.name||'Foto','<p class="muted" role="status">Foto wird geladen …</p>')
  fetch('/api/v1/photos/'+p.id,{headers:{'X-Web1':'1'}}).then(r=>{if(!r.ok)throw Error('Foto konnte nicht geladen werden ('+r.status+').');return r.blob()}).then(b=>{
   if(ep!==photoModalEpoch||!modal.open)return
   if(photoBlobUrl)URL.revokeObjectURL(photoBlobUrl)
   photoBlobUrl=URL.createObjectURL(b)
   show(p.name||'Foto','<img class="bigPhoto" alt="Foto am Aufnahmeort" src="'+photoBlobUrl+'"><p class="muted">'+(p.taken?new Date(p.taken).toLocaleString('de-DE'):'')+'</p>')
  }).catch(err=>{
   if(ep!==photoModalEpoch||!modal.open)return
   show(p.name||'Foto','<p class="error">'+esc(err.message||'Foto konnte nicht geladen werden.')+'</p>')
  })
 }
 function paintPhotos(){
  clearPhotoMarks()
  if(!opt('appPhotos')||heat||!photoList.length||!map.getBounds)return
  const range=photoRange()
  if(range?.empty)return
  const b=map.getBounds(),visible=[]
  for(const p of photoList){
   if(!Number.isFinite(p?.lat)||!Number.isFinite(p?.lon))continue
   if(range&&p.taken){const day=photoLocalDay(p.taken);if(/^\d{4}-/.test(day)&&(day<range.from||day>range.to))continue}
   if(p.lat<b.getSouth()-.02||p.lat>b.getNorth()+.02||p.lon<b.getWest()-.02||p.lon>b.getEast()+.02)continue
   visible.push(p)
  }
  const clusters=[],grid=new Map(),cell=38
  for(const p of visible){
   const pt=map.project([p.lon,p.lat]),k=Math.round(pt.x/cell)+','+Math.round(pt.y/cell)
   let g=grid.get(k);if(!g){g=[];grid.set(k,g);clusters.push(g)}
   g.push(p)
  }
  for(const g of clusters.slice(0,250)){
   const first=g[0]
   const el=mk('mx-photo',g.length>1?'<span>'+g.length+'</span>':icon('pin'))
   el.title=g.length>1?g.length+' Fotos an diesem Ort':(first.name||'Foto')
   el.setAttribute('role','button');el.tabIndex=0
   el.setAttribute('aria-label',g.length>1?g.length+' Fotos an diesem Ort öffnen':('Foto ansehen'+(first.taken?' vom '+new Date(first.taken).toLocaleString('de-DE'):'')))
   const open=()=>{
    if(g.length===1)return openPhotoModal(first)
    if(map.getZoom()<16){map.easeTo({center:[first.lon,first.lat],zoom:Math.min(17,map.getZoom()+2.5),duration:calm()?0:350});return}
    show(g.length+' Fotos an diesem Ort','<div class="list">'+g.map((p,idx)=>'<button class="item" data-pidx="'+idx+'"><b>'+esc(p.name||'Foto')+'</b><small>'+(p.taken?new Date(p.taken).toLocaleString('de-DE'):'')+'</small></button>').join('')+'</div>')
    for(const btn of all('[data-pidx]'))btn.onclick=()=>openPhotoModal(g[+btn.dataset.pidx])
   }
   el.onclick=open;el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open()}}
   photoMarks.push(new maplibregl.Marker({element:el,anchor:'center'}).setLngLat([first.lon,first.lat]).addTo(map))
  }
 }
 async function appPhotos(force=false){
  const ep=++photoEpoch
  if(!opt('appPhotos')||typeof Cloud==='undefined'||Cloud.state()!=='account'){photoList=[];photoLoaded=false;clearPhotoMarks();return}
  if(!force&&photoLoaded){paintPhotos();return}
  let list=[]
  try{const r=await fetch('/api/v1/photos?located=true',{headers:{'X-Web1':'1'},cache:'no-store'});if(r.ok)list=await r.json()}catch{}
  if(ep!==photoEpoch||!opt('appPhotos')||!Array.isArray(list))return
  photoList=list;photoLoaded=true;paintPhotos()
 }
 modal.addEventListener('close',()=>{if(photoBlobUrl){URL.revokeObjectURL(photoBlobUrl);photoBlobUrl=''}})
 map.on('moveend',()=>{if(photoList.length&&opt('appPhotos'))paintPhotos()})
 document.addEventListener('lh2gpx:cloud',e=>{if(e.detail?.state==='account')appPhotos(true);else{photoList=[];photoLoaded=false;clearPhotoMarks()}})
 document.addEventListener('lh2gpx:photos-changed',()=>appPhotos(true))
 if(typeof Cloud!=='undefined'&&Cloud.state()==='account')appPhotos(true)
 /* ---------- Seite „Kartenstil“ ---------- */
 let tab='karte'
 const sw=(k,t,d,on,dis)=>'<label class="switch"><span><b>'+t+'</b><small>'+d+'</small></span><input type="checkbox" role="switch" data-mx="'+k+'" '+(on?'checked':'')+(dis?' disabled':'')+'></label>'
 const seg=(k,t,list,d)=>'<div class="setting"><span><b>'+t+'</b>'+(d?'<small>'+d+'</small>':'')+'</span><div class="seg-group" role="radiogroup" aria-label="'+t+'">'+list.map(([v,l])=>'<button class="seg" role="radio" data-seg="'+k+'" data-v="'+v+'" aria-checked="'+(String(opt(k))===String(v))+'">'+l+'</button>').join('')+'</div></div>'
 const rng=(k,t,min,max,step,fmt,d)=>'<label class="mx-range"><span><b>'+t+'</b><output data-out="'+k+'">'+fmt(+opt(k))+'</output></span>'+(d?'<small class="mx-range-d">'+d+'</small>':'')+'<input type="range" min="'+min+'" max="'+max+'" step="'+step+'" value="'+opt(k)+'" data-rng="'+k+'"></label>'
 // Automatische Stufenwechsel erst anwenden, wenn die Karte ruht: kein Sprung während einer Geste oder Fahrt.
 if(typeof Tier==='object'){Tier.watch(map);let due=false
  addEventListener('lh2gpx-tier',()=>{if(Tier.pref()!=='auto'||due)return;due=true
   const go=()=>{due=false;try{map.setPixelRatio(Tier.pixelRatio())}catch{};if(tilted)apply3D();const n=$('#fxNote');if(n)n.textContent=fxNote()}
   map.isMoving()?map.once('moveend',()=>setTimeout(go,0)):setTimeout(go,0)})}
 const fxNote=()=>typeof Tier!=='object'?'':(Tier.pref()==='auto'?'Adaptiv aktiv · automatisch erkannt: '+Tier.LABELS[Tier.level()]+' ('+Tier.reason()+').':'Feste Stufe aktiv: '+Tier.LABELS[Tier.level()]+' (Standard: Alle Effekte). Adaptive Anpassung ist ausgeschaltet.')
 const SCENES={
  relief:{label:'Relief',set:{layer:'vector',exag:1.8,hill:'high',buildings:false,dop:false,lines:false},cam:'oblique'},
  stadt:{label:'Stadt',set:{layer:'vector',exag:1,hill:'low',buildings:true,dop:false,lines:false},cam:'chase'},
  hybrid:{label:'Hybrid',set:{layer:'hybrid',exag:1.2,hill:'mid',buildings:true,dop:true,lines:false},cam:'oblique'},
  topo:{label:'Topografie',set:{layer:'topo',exag:1.4,hill:'mid',buildings:false,dop:false,lines:true},cam:'bird'}}
 async function applyScene(key){const s=SCENES[key];if(!s||!cfg.online)return;Object.assign(cfg,s.set);applyPreset(s.cam);await save();mapBase(true);styles('3d')}
 function applyPreset(key){
  const p=CAM_PRESETS[key]||CAM_PRESETS.oblique
  cfg.camPreset=key
  if(key==='flat'){cfg.tilt3d=false;save();setTilt(false);return}
  cfg.pitch=p.pitch;cfg.tilt3d=true;save()
  if(!tilted)setTilt(true)
  else map.easeTo({pitch:p.pitch,zoom:Math.max(2,Math.min(18,map.getZoom()+(p.zoomDelta||0))),duration:calm()?0:750})
 }
 const FMT={radarOpacity:v=>num(v*100,0)+' %',lightHour:v=>{const m=Math.round(v*60);return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')+' Uhr'},bOpacity:v=>num(v*100,0)+' %',exag:v=>num(v,1)+'×',pitch:v=>num(v,0)+'°',trackWidth:v=>num(v*100,0)+' %',trackOpacity:v=>num(v*100,0)+' %',heatRadius:v=>num(v*100,0)+' %',heatIntensity:v=>num(v*100,0)+' %'}
 const COLORS=['#ff4d00','#00c853','#0091ff','#b517ff','#00e5ff','#ff1777','#ffc400','#00f5a0']
 function styles(start){
  if(typeof start==='string')tab=start
  if(typeof Tier==='object'){cfg.fx=Tier.pref();cfg.fxAdaptive=cfg.fx==='auto';cfg.fxLevel=cfg.fx==='auto'?String(cfg.fxManual??'2'):String(cfg.fx)}
  const cur=chosen()
  const card=([k,t,d])=>'<button class="style-card" role="radio" data-base="'+k+'" aria-checked="'+(cur===k)+'"><svg viewBox="0 0 96 64" aria-hidden="true" preserveAspectRatio="xMidYMid slice">'+PREVIEW[k]+'</svg><span class="style-meta"><b>'+t+'</b><small>'+d+'</small></span><span class="style-tick" aria-hidden="true">'+icon('check')+'</span></button>'
  const TABS=[['karte','Karte','layers'],['3d','3D','cube'],['wege','Wege','route'],['heat','Heatmap','heat'],['wetter','Wetter','cloud']]
  show('Kartenstil','<div class="mx-tabs" role="tablist">'+TABS.map(([k,l,i])=>'<button role="tab" data-tab="'+k+'" aria-selected="'+(tab===k)+'">'+icon(i)+'<span>'+l+'</span></button>').join('')+'<span class="mx-tab-ink" aria-hidden="true"></span></div>'+
  '<section class="mx-pane" data-pane="karte"><h3 class="sub">Hintergrund</h3><p class="muted mx-note">Die Karte unter deinen Wegen. Tippe auf einen Stil, um ihn zu wählen.</p><div class="style-grid" role="radiogroup" aria-label="Hintergrundkarte">'+BASES.map(card).join('')+'</div>'+
   '<h3 class="sub">Zusätzlich anzeigen</h3><div class="settings-list">'+sw('autoNight','Nachts automatisch dunkel','Nach Sonnenuntergang wird „Modern“ von selbst zur dunklen Nachtkarte, morgens wieder hell.',opt('autoNight'),!cfg.online)+sw('seasons','Jahreszeiten','Wiesen und Wälder färben sich passend zum Monat deines Wegs: frisch im Frühling, bunt im Herbst, blass im Winter und weiß, wo gerade Schnee liegt.',opt('seasons'),!cfg.online)+sw('lines','Höhenlinien','Linien gleicher Höhe, wie auf Wanderkarten. Ab mittlerem Zoom, nur mit Internet.',cfg.lines,!cfg.online)+sw('slope','Steilheit der Hänge','Färbt Hänge ab 15° nach ihrer Neigung, ab nahem Zoom. Hilft beim Planen von Wanderungen. Kleine Steilstufen fehlen im Höhenmodell. Kein Ersatz für den Lawinenlagebericht.',opt('slope'),!cfg.online)+sw('safeColors','Farben für Farbsehschwäche','Wege, Tempo und Regenradar in Farben, die sich auch bei Rot-Grün-Schwäche unterscheiden. Eigene Wegfarben bleiben.',opt('safeColors'))+'</div>'+
   '<h3 class="sub">Ohne Internet</h3><div class="settings-list">'+sw('keepMap','Zuletzt angesehene Karten behalten','Kartenteile, die du dir angesehen hast, bleiben auf diesem Gerät und sind auch ohne Netz da. Ausschalten löscht sie.',opt('keepMap'))+'</div><h3 class="sub">Offline-Gebiete</h3><p class="muted mx-note">Speichert den gerade sichtbaren Kartenausschnitt, damit du ihn ohne Internet ansehen kannst.</p><div class="stack">'+cfg.areas.map((a,i)=>'<div class="row"><button class="ui-btn grow" data-area="'+i+'">'+esc(a.name)+'</button><button data-rm="'+i+'" class="ui-btn icon" aria-label="Gebiet entfernen">'+icon('close')+'</button></div>').join('')+'<button class="ui-btn mx-wide" id="area">'+icon('plus')+'Sichtbaren Ausschnitt sichern</button></div></section>'+
  '<section class="mx-pane" data-pane="3d"><div class="mx-hero mx-hero-3d" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>'+
   '<button class="ui-btn ui-btn--primary mx-wide" id="mx3d">'+icon('cube')+(tilted?'3D-Karte ausschalten':'3D-Karte einschalten')+'</button>'+
   '<h3 class="sub">Ansicht und Leistung</h3><div class="settings-list">'+
   sw('fxAdaptive','Adaptive Qualitätsstufe','Passt Gelände und Effekte optional automatisch an Gerät und Bildrate an. Standardmäßig aus (immer „Alle“).',typeof Tier==='object'&&Tier.pref()==='auto')+
   seg('fxLevel','Qualitätsstufe',[['2','Alle'],['1','Reduziert'],['0','Flach']],'Feste Stufe (Standard: Alle). Wird genutzt, solange „Adaptive Qualitätsstufe“ aus ist.')+
   '<p class="muted mx-note" id="fxNote">'+fxNote()+'</p>'+
   '<div class="setting"><span><b>Szene</b><small>Stellt Karte, Gelände und Gebäude passend zusammen. Danach kannst du alles einzeln ändern.</small></span><div class="seg-group" role="group" aria-label="Szene">'+Object.entries(SCENES).map(([k,v])=>'<button class="seg" type="button" data-scene-preset="'+k+'">'+v.label+'</button>').join('')+'</div></div>'+
   seg('camPreset','Perspektive',[['flat','Flach'],['bird','Vogel'],['oblique','Schräg'],['chase','Verfolger']],'1-Klick-Kamerawinkel für 3D-Ansicht und Kameraflug.')+
   rng('pitch','Neigung',30,85,1,FMT.pitch,'Feinabstimmung für den schrägen Blickwinkel.')+'</div>'+
   '<h3 class="sub">Gelände</h3><div class="settings-list">'+sw('realTerrain','Echtes Gelände','Berge und Täler in ihrer echten Höhe.',cfg.realTerrain!==false)+rng('exag','Höhen verstärken',0,3,.1,FMT.exag,'Nur Darstellung, gemessene Höhen bleiben gleich. 1× ist naturgetreu, 0× flach.')+'<button class="ui-btn ui-btn--sm" id="mxExag1">Naturgetreu (1×)</button>'+(typeof Region3D==='object'?sw('fineTerrain','Amtliches Gelände','Oldenburg, Wesermarsch, Ammerland und Braunlage im Harz: Höhen aus dem 1-Meter-Modell des LGLN statt des weltweiten Modells.',opt('fineTerrain')!==false,!cfg.online):'')+seg('hill','Schattierung',[['off','Aus'],['low','Leicht'],['mid','Normal'],['high','Kräftig']],'Schatten an Hängen, damit man die Form der Landschaft sieht.')+sw('dop','Luftbilder Niedersachsen','Echte Fotos aus der Luft (20 cm genau), ab nahem Zoom. Quelle: LGLN.',opt('dop'),!cfg.online)+'</div>'+
   '<h3 class="sub">Gebäude und Natur</h3><div class="settings-list">'+sw('buildings','3D-Gebäude','Häuser stehen in ihrer echten Höhe auf der Karte.',opt('buildings'),!cfg.online)+seg('bStyle','Gebäudefarbe',[['natur','Natur'],['hell','Hell'],['glas','Glas'],['hoehe','Nach Höhe']],'„Nach Höhe“ färbt hohe Gebäude kräftiger.')+sw('windows','Fenster und Fassaden','Häuser bekommen Fenster, Putz und Dachziegel, nachts brennt Licht. Weltweit entstehen passende Dachformen. Umriss und Höhe sind echt, der Rest ist frei gestaltet (nur bei Effekte „Alle“).',opt('windows'),!cfg.online)+rng('bOpacity','Durchsichtigkeit der Gebäude',.4,1,.05,FMT.bOpacity,'Weniger Deckkraft lässt deinen Weg zwischen den Häusern durchscheinen.')+sw('trees','Bäume','In Wäldern, Parks und Gärten stehen 3D-Bäume, passend zur Jahreszeit. Die Flächen stammen aus der Karte, der einzelne Baum nicht. Deine Wege bleiben frei (nur bei Effekte „Alle“).',opt('trees'),!cfg.online)+sw('forest','Waldflächen','Wälder folgen dem Gelände und färben sich nach Jahreszeit und Schnee (nur bei Effekte „Alle“).',opt('forest'),!cfg.online)+sw('water','Wasser mit Wellen','Seen und Flüsse glänzen in der Sonne, Wellen folgen dem Wind.',opt('water'),!cfg.online)+'</div>'+
   '<h3 class="sub">Licht und Himmel</h3><div class="settings-list">'+seg('light','Tageszeit',[['auto','Echt'],['now','Jetzt'],['morning','Morgen'],['day','Mittag'],['golden','Abend'],['night','Nacht'],['hour','Uhrzeit']],'„Echt“ nimmt den Sonnenstand von jetzt im Kartenausschnitt und beim Abspielen den zur Zeit deines Wegs, „Jetzt“ den von diesem Moment.')+'<div id="mxHour"'+(opt('light')==='hour'?'':' hidden')+'>'+rng('lightHour','Uhrzeit',0,23.75,.25,FMT.lightHour,'Am Tag deines Wegs, sonst heute. Zeitzone dieses Geräts: '+esc(Intl.DateTimeFormat().resolvedOptions().timeZone||'lokal')+'.')+'</div>'+seg('shadow','Schatten',[['off','Aus'],['low','Leicht'],['mid','Normal'],['high','Stark']],'Berge und Häuser werfen Schatten passend zum Sonnenstand. Angenähert.')+seg('haze','Dunst',[['off','Aus'],['low','Leicht'],['mid','Normal'],['high','Stark']],'Leichter Nebel am Horizont, wie bei weiter Sicht in der Natur.')+sw('lights','Stadtlichter','Nachts leuchten Straßen, Orte und Fenster.',opt('lights'),!cfg.online)+'</div><button class="ui-btn mx-wide" id="mxLapse">'+icon('sun')+'Sonnenlauf abspielen</button><p class="muted mx-note">Zeigt den Tag deines Wegs im Zeitraffer: vom Morgengrauen über den Sonnenuntergang bis in die Nacht.</p>'+
   '<h3 class="sub">Kameraflug</h3><div class="settings-list">'+seg('flyLen','Dauer',[['short','Kurz'],['mid','Normal'],['long','Lang']],'Wie lange der Flug über deinen Weg dauert (Knopf „Flug“).')+seg('flyDist','Abstand',[['near','Nah'],['mid','Mittel'],['far','Weit']],'Wie nah die Kamera deinem Weg folgt.')+'</div>'+
   (()=>{const c=map.getCenter?.(),cov=typeof Region3D==='object'&&Region3D.coverage?Region3D.coverage(c?.lng,c?.lat):null;if(!cov)return ''
    const row=(k,s,badge)=>s?'<div class="setting"><span><b>'+k+(badge?' <small class="ui-badge">'+esc(badge)+'</small>':'')+'</b><small>'+esc(s.label)+' · '+esc(s.provider)+' ('+esc(s.license)+')</small></span><a class="ui-btn ui-btn--ghost" href="'+esc(s.url)+'" target="_blank" rel="noopener">Quelle</a></div>':''
    const air=cov.aerial?row('Luftbild',cov.aerial,'Aktiv · 20 cm'):'<div class="setting"><span><b>Luftbild (DOP20)</b><small>Außerhalb Niedersachsens · amtliches 20-cm-Luftbild nur im LGLN-Gebiet</small></span></div>'
    return '<h3 class="sub">3D-Datenquellen &amp; Abdeckung</h3><div class="settings-list">'+row('Gelände',cov.terrain,cov.regionalDgm?'Aktiv · 1 m':'Weltweit · ca. 30 m')+row('Gebäude',cov.buildings,cov.regionalRoofs?'LoD2 aktiv':'OSM 3D')+air+'</div>'})()+
   '<p class="muted mx-note">Wetter in 3D findest du im Bereich „Wetter“.</p></section>'+
  '<section class="mx-pane" data-pane="wege"><h3 class="sub">Sichtbarkeit &amp; Kontrast</h3><div class="settings-list">'+
   seg('trackFocus','Hintergrund abblenden',[['off','Aus'],['low','Leicht'],['mid','Mittel'],['high','Stark']],'Tönt die Basiskarte dezent ab, damit deine Tracks sofort hervorstechen.')+
   sw('trackCasing','Kontrast-Rahmen','Zeichnet eine scharfe Umrandung hinter jede Strecke – ideal über Luftbildern, Straßen und 3D-Gelände.',opt('trackCasing'))+
   rng('trackOpacity','Deckkraft der Wege',.3,1,.05,FMT.trackOpacity,'Wie kräftig die Strecken über der Karte liegen.')+
   rng('trackWidth','Linienstärke',.6,2.2,.1,FMT.trackWidth,'Wie dick die Wege gezeichnet werden.')+'</div>'+
   '<h3 class="sub">Farben</h3><div class="settings-list">'+
   seg('trackMode','Ausgewählter Weg',[['solid','Signal'],['speed','Tempo'],['ele','Höhe'],['grade','Steigung'],['time','Uhrzeit']],'Färbt den gewählten Weg nach Signal-Farbe, Tempo, Höhe, Steigung (%) oder Uhrzeit.')+
   seg('allColorMode','Übrige Wege färben',[['vivid','Kontrast'],['activity','Aktivität'],['day','Nach Tag'],['custom','Eigene']],'„Kontrast“ wählt gut sichtbare Signalfarben, „Aktivität“ unterscheidet Fuß, Rad, Auto &amp; Zug.')+
   '<div class="setting"><span><b>Eigene Wegfarbe</b><small>Wählt eine feste Wunschfarbe für alle übrigen Wege.</small></span><div class="mx-swatches" role="radiogroup" aria-label="Wegfarbe">'+['',...COLORS].map(c=>'<button role="radio" data-color="'+c+'" aria-checked="'+((cfg.trackColor||'')===c)+'" aria-label="'+(c||'Automatisch')+'" style="--c:'+(c||'conic-gradient(#e85d2a 0 50%,#38e8b0 0)')+'"></button>').join('')+'</div></div></div>'+
   '<h3 class="sub">Aussehen</h3><div class="settings-list">'+sw('corridorWidth','Häufige Wege betonen','Oft genutzte Korridore werden breiter gezeichnet, damit Hauptrouten sofort auffallen.',opt('corridorWidth'))+sw('arrows','Richtungspfeile','Kleine Pfeile zeigen, in welche Richtung du unterwegs warst.',opt('arrows'))+sw('ends','Start und Ziel','Jeder gezeigte Weg bekommt ein Zeichen für Anfang (grün) und Ende (dunkel).',opt('ends'))+sw('pauses','Pausen','Zeigt am gewählten Weg, wo du mindestens 5 Minuten gestanden hast und wie lange.',opt('pauses'))+sw('glow','Leuchten','Ein weicher Schein macht den gewählten Weg besser sichtbar.',opt('glow'))+'</div>'+
   '<h3 class="sub">Was angezeigt wird</h3><div class="settings-list">'+sw('googleLines','Ungenaue Google-Fahrten','Gestrichelte Linien für Fahrten, bei denen Google nur Start und Ziel kennt. Sie zeigen nicht die echte Strecke.',opt('googleLines'))+sw('appPhotos','Fotos aus der App','Deine Fotos aus der iPhone-App erscheinen dort, wo du sie gemacht hast.',opt('appPhotos'))+'</div></section>'+
  '<section class="mx-pane" data-pane="heat"><p class="muted mx-note">Die Heatmap zeigt, wo du am häufigsten warst: je wärmer die Farbe, desto öfter.</p><button class="ui-btn ui-btn--primary mx-wide" id="mxHeat">'+icon('heat')+(heat?'Heatmap ausblenden':'Heatmap anzeigen')+'</button>'+
   '<h3 class="sub">Darstellung</h3><div class="settings-list">'+seg('heatMode','Form',[['2d','Fläche'],['3d','3D-Säulen']],'„3D-Säulen“ zeigt Häufigkeit als Höhe, am schönsten in der 3D-Karte.')+
   '<div class="setting"><span><b>Farben</b><small>Von selten (links) bis sehr oft (rechts).</small></span><div class="mx-pals" role="radiogroup" aria-label="Farbpalette">'+Object.entries(PAL).map(([k,[n,c]])=>'<button role="radio" data-pal="'+k+'" aria-checked="'+(opt('heatPalette')===k)+'"><i style="background:'+grad(c.slice(1))+'"></i>'+n+'</button>').join('')+'</div></div>'+
   rng('heatRadius','Größe der Flecken',.5,2,.1,FMT.heatRadius,'Größer verbindet nahe Orte zu einer Fläche.')+rng('heatIntensity','Stärke',.4,2.5,.1,FMT.heatIntensity,'Höher lässt auch seltene Orte kräftiger leuchten.')+'</div>'+
   '<h3 class="sub">Berechnung</h3><div class="settings-list">'+seg('density','Zählen nach',[['Punkten','Punkten'],['Dauer','Zeit'],['Wegen','Wegen']],'„Zeit“: wo du lange warst. „Wegen“: wie oft du vorbeigekommen bist. „Punkten“: jede GPS-Messung zählt.')+'</div></section>'+
  '<section class="mx-pane" data-pane="wetter"><div class="mx-hero mx-hero-wx" aria-hidden="true">'+wxIcon('clear')+wxIcon('rain')+wxIcon('snow')+'</div>'+
   (partyDay()?'<h3 class="sub">Silvester</h3><div class="settings-list">'+sw('fireworks','Feuerwerk','Am 31. Dezember und 1. Januar steigen Raketen über der 3D-Karte auf. Orte und Zeiten sind erfunden. Bei „Bewegung reduzieren“ immer aus.',opt('fireworks'))+'</div>':'')+
   '<h3 class="sub">Wetter in der 3D-Karte</h3><button type="button" class="ui-btn ui-btn--primary mx-wide" id="mxCast">'+icon('play')+'<span>3 Tage in 3D vorspulen</span></button><div class="settings-list">'+sw('wx3d','Wetter zeigen','Regen, Schnee, Sturm, Gewitter, Nebel und Wind so, wie es gerade im Kartenausschnitt ist. Spielst du einen Weg ab, siehst du das Wetter von damals.',opt('wx3d'))+'<label class="setting"><span><b>Wetterlage</b><small>„Echt“ zeigt das Wetter deines Wegs. Die anderen Lagen kannst du zum Ausprobieren ansehen.</small></span><select class="mx-select" data-sel="wxPreview">'+[['real','Echt (Ort und Zeit des Wegs)'],...Object.entries(WxFx.PRESETS).map(([k,p])=>[k,'Vorschau: '+p.label])].map(([v,l])=>'<option value="'+v+'"'+(opt('wxPreview')===v?' selected':'')+'>'+l+'</option>').join('')+'</select></label>'+seg('wxFx','Stärke',[['low','Dezent'],['mid','Normal'],['high','Kräftig']],'Wie dicht Regen, Schnee und Wind dargestellt werden.')+sw('wxFlash','Blitze','Helle Blitze bei Gewitter. Bei „Bewegung reduzieren“ immer aus.',opt('wxFlash'))+sw('wxRun','Wetter bewegen','Ausgeschaltet bleibt das Wetter als ruhiges Bild stehen.',opt('wxRun'))+sw('wxDeep','Räumliches Wetter','Regen, Schnee und Wolken stehen in der Landschaft und drehen sich mit der Karte. Wolkenform und Höhe sind gestaltet, die Menge stammt aus den Wetterdaten.',opt('wxDeep'))+sw('wxVol','Plastische Wolken','Wolken mit Licht und Schatten, Regenschleier, Nebel in den Tälern und Blitze zwischen den Bergen. Braucht mehr Leistung; auf langsamen Geräten schaltet es sich selbst zurück.',opt('wxVol'))+sw('wxRain','Regen und Schnee','Niederschlag samt Hagel zeigen.',opt('wxRain'))+sw('wxWind','Wind','Schlieren und fliegendes Laub bei Sturm.',opt('wxWind'))+sw('wxClouds','Wolken','Wolken und ihre Schatten am Boden.',opt('wxClouds'))+sw('wxFog','Nebel','Dunst und Nebelbänke.',opt('wxFog'))+sw('wxSky','Himmel','Sterne, Mond, Polarlicht und Regenbogen.',opt('wxSky'))+'</div>'+
   '<h3 class="sub">Weitere Wetteranzeigen</h3><div class="settings-list">'+sw('radar','Regenradar','Zeigt weltweit, wo es gerade regnet, schneit oder hagelt, mit Vorhersage für die nächsten Stunden. Ohne Radar am Ort schätzt ein Satellit den Regen. Spielst du einen Weg ab, siehst du den Regen von damals, zurück bis Juni 2000.',opt('radar'),!cfg.online)+rng('radarOpacity','Deckkraft des Radars',.3,1,.05,FMT.radarOpacity,'Niedriger lässt die Karte unter dem Regen besser erkennen.')+sw('radarBolts','Blitze im Radar','Gemessene Blitze der letzten 15 Minuten als kleine gelbe Zeichen.',opt('radarBolts'))+sw('warnings','Wetterwarnungen','Färbt die Gebiete, für die der Deutsche Wetterdienst gerade warnt, und nennt die Warnung für deinen Ort oder die Kartenmitte. Nur in Deutschland und an seiner Küste.',opt('warnings'),!cfg.online)+sw('wxConsent','Wetter am Weg erlauben','Erlaubt das Abrufen echter Wetterdaten. Nötig für Wetterkarte und echtes Wetter in 3D.',opt('wxConsent'))+sw('weather3d','Wetter in Reliefs und Touren','Regen, Schnee und Wolken auch in den kleinen 3D-Modellen deiner Wege.',cfg.weather3d!==false)+'</div><p class="muted mx-note">Das Wetter kommt von Open-Meteo, der Kp-Index für Polarlichter vom GFZ Potsdam. Beide sehen nur unseren Server: den Ort auf etwa 1 km gerundet und das Datum. Regenradar für Deutschland und Warnungen lädt dein Browser direkt beim Deutschen Wetterdienst, den Regen im Rest der Welt und auf älteren Wegen über unseren Server.</p></section>'+
  '<small class="privacy">'+icon('lock')+'<span>Bei Online-Karten sieht der Anbieter (OpenFreeMap, OSM, EOX oder OpenTopoMap) den Kartenausschnitt und deine IP-Adresse. Für Höhenlinien und 3D-Gelände lädt die Karte Daten von Amazon S3, für Luftbilder in Niedersachsen vom LGLN. „Nur lokale Spuren“ kommt ohne diese Dienste aus.</span></small>')
  const showTab=k=>{tab=k;for(const b of all('[data-tab]'))b.setAttribute('aria-selected',b.dataset.tab===k);for(const p of all('[data-pane]'))p.hidden=p.dataset.pane!==k
   const b=$('[data-tab="'+k+'"]'),ink=$('.mx-tab-ink');if(b&&ink){ink.style.width=b.offsetWidth+'px';ink.style.transform='translateX('+b.offsetLeft+'px)'}}
  for(const b of all('[data-tab]'))b.onclick=()=>{const k=b.dataset.tab;if(k===tab)return;Motion.swap(()=>showTab(k))}
  requestAnimationFrame(()=>showTab(tab));showTab(tab)
  const after=k=>{
   if(k==='light'&&$('#mxHour'))$('#mxHour').hidden=opt('light')!=='hour'
   if(k==='lines'||k==='slope'||k==='autoNight')mapBase()
   else if(k==='safeColors'){segments();paintTracks();radar.recolor()}
   else if(k==='radar'||k==='radarBolts'||k==='radarOpacity')radar.refresh()
   else if(k==='warnings')warn.refresh()
   else if(k==='keepMap')keepMap()
   else if(k==='fireworks')party()
   else if(k==='seasons'){seasonKey='';seasons();apply3D()}
   else if(['fineTerrain','buildings','exag','light','lightHour','shadow','hill','haze','bStyle','bOpacity','windows','trees','dop','forest','water','lights'].includes(k))apply3D()
   else if(k==='wx3d'){if(!cfg.wx3d)wx3Off();else if(opt('wxConsent')||opt('wxPreview')!=='real')wx3Update(true);else{$('#modal').close();setTimeout(()=>wx3Update(true),80)}}
   else if(k==='wxPreview'){wx3Key='';if(!cfg.wx3d){cfg.wx3d=true;save();const el=$('[data-mx="wx3d"]');if(el)el.checked=true}if(cfg.wxPreview==='real'&&!opt('wxConsent')){$('#modal').close();setTimeout(()=>wx3Update(true),80)}else wx3Update(true)}
   else if(['wxFx','wxFlash','wxDeep','wxVol','wxRain','wxWind','wxClouds','wxFog','wxSky','wxRun'].includes(k)){wx3E?.destroy();wx3E=null;wx3Paint()}
   else if(k==='fxAdaptive'){
    const on=!!cfg.fxAdaptive
    cfg.fx=on?'auto':String(cfg.fxManual??'2')
    Tier.set(cfg.fx);try{map.setPixelRatio(Tier.pixelRatio())}catch{};apply3D()
    const n=$('#fxNote');if(n)n.textContent=fxNote()
   }
   else if(k==='fxLevel'){
    cfg.fxManual=String(cfg.fxLevel);cfg.fxAdaptive=false;cfg.fx=cfg.fxManual
    const ad=$('[data-mx="fxAdaptive"]');if(ad)ad.checked=false
    Tier.set(cfg.fx);try{map.setPixelRatio(Tier.pixelRatio())}catch{};apply3D()
    const n=$('#fxNote');if(n)n.textContent=fxNote()
   }
   else if(k==='camPreset'){
    applyPreset(cfg.camPreset)
    const pSlider=$('[data-rng="pitch"]'),pOut=$('[data-out="pitch"]')
    if(pSlider&&pOut&&cfg.camPreset!=='flat'){pSlider.value=cfg.pitch;pOut.textContent=FMT.pitch(cfg.pitch)}
   }
   else if(k==='trackMode')segments()
   else if(k==='pauses'){rests();paintTracks()}
   else if(['trackWidth','trackOpacity','trackCasing','trackFocus','allColorMode','corridorWidth','arrows','glow','trackColor','googleLines'].includes(k))paintTracks()
   else if(['heatPalette','heatRadius','heatIntensity','heatMode'].includes(k)){applyHeat();hexUpdate(true);if(k==='heatMode'&&!heat)$('#heat').click()}
   else if(k==='density')drawMap(false)
   else if(k==='ends')ends()
   else if(k==='appPhotos')appPhotos()
   else if(k==='weather3d'||k==='realTerrain'){apply3D();syncLocal();for(const c of [...Scene3D.live])c.dispose();render()}
   else if(k==='wxConsent'&&!cfg.wxConsent)closeCard()
  }
  const set=async(k,v)=>{cfg[k]=v;await save();after(k)}
  const pick=async k=>{if(k==='local'){cfg.online=false;cfg.lines=false}else{cfg.online=true;cfg.layer=k}cfg.area=undefined;await save();for(const b of all('[data-base]'))b.setAttribute('aria-checked',b.dataset.base===k);for(const k2 of ['lines','slope','buildings','autoNight','seasons']){const el=$('[data-mx="'+k2+'"]');if(el)el.disabled=!cfg.online}const ln=$('[data-mx="lines"]');if(ln)ln.checked=!!cfg.lines;mapBase()}
  for(const el of all('[data-scene-preset]')){el.disabled=!cfg.online;el.onclick=()=>applyScene(el.dataset.scenePreset)}
  if($('#mxExag1'))$('#mxExag1').onclick=async()=>{cfg.exag=1;await save();apply3D();const r=$('[data-rng="exag"]'),o=$('[data-out="exag"]');if(r)r.value=1;if(o)o.textContent=FMT.exag(1)}
  for(const el of all('[data-base]'))el.onclick=()=>pick(el.dataset.base)
  for(const el of all('[data-mx]'))el.onchange=()=>set(el.dataset.mx,el.checked)
  for(const el of all('[data-sel]'))el.onchange=()=>set(el.dataset.sel,el.value)
  for(const el of all('[data-seg]'))el.onclick=()=>{for(const b of all('[data-seg="'+el.dataset.seg+'"]'))b.setAttribute('aria-checked',b===el);set(el.dataset.seg,el.dataset.v)}
  for(const el of all('[data-pal]'))el.onclick=()=>{for(const b of all('[data-pal]'))b.setAttribute('aria-checked',b===el);set('heatPalette',el.dataset.pal)}
  for(const el of all('[data-color]'))el.onclick=()=>{for(const b of all('[data-color]'))b.setAttribute('aria-checked',b===el);cfg.allColorMode=el.dataset.color?'custom':'vivid';for(const b of all('[data-seg="allColorMode"]'))b.setAttribute('aria-checked',b.dataset.v===cfg.allColorMode);set('trackColor',el.dataset.color||undefined)}
  for(const el of all('[data-rng]')){const k=el.dataset.rng,out=$('[data-out="'+k+'"]');let t
   el.oninput=()=>{cfg[k]=+el.value;out.textContent=FMT[k](+el.value);clearTimeout(t);t=setTimeout(()=>after(k),60)};el.onchange=()=>save()}
  $('#mx3d').onclick=()=>{$('#modal').close();setTilt(!tilted)}
  $('#mxLapse').onclick=()=>{$('#modal').close();setTimeout(sunLapse,120)}
  $('#mxCast').onclick=()=>{$('#modal').close();setTimeout(forecast,120)}
  $('#mxHeat').onclick=()=>{$('#modal').close();$('#heat').click()}
  for(const el of all('[data-area]'))el.onclick=async()=>{const a=cfg.areas[+el.dataset.area];cfg.online=false;cfg.area=a.id;await save();$('#modal').close();mapBase();map.fitBounds([[a.bounds[0][1],a.bounds[0][0]],[a.bounds[1][1],a.bounds[1][0]]])}
  for(const el of all('[data-rm]'))el.onclick=async()=>{cfg.areas.splice(+el.dataset.rm,1);await save();styles()}
  $('#area').onclick=areaForm
 }
 $('#style').onclick=()=>styles()

 /* Zeitachse: eingeklappt starten, Kopf zeigt Kurzinfo */
 const pl=$('#player'),geo=$('#geo')
 pl.querySelector('.row.spread').insertAdjacentHTML('beforeend','<button id="miniTime" class="icon mx-min" aria-label="Zeitachse minimieren" title="Zeitachse minimieren">'+icon('minus')+'</button>')
 const setMini=async(on,store=true)=>{geo.classList.toggle('time-mini',on);place();if(store){cfg.timeMini=on;await save()}}
 $('#miniTime').onclick=()=>setMini(true);chip.onclick=()=>setMini(false)
 syncMini=()=>setMini(!!cfg.timeMini,false)
 const ft=$('#foldTime');ft.setAttribute('aria-expanded','false');ft.setAttribute('aria-label','Zeitachse ausklappen');$('#timeBody').hidden=true

 return {here,mapBase,ofmStyle,deLabel,hideWays,base,isTilted:()=>tilted,paintTracks(){paintTracks();paintPhotos()},styles,weather,apply3D,setTilt,applyPreset,opt,sunLapse,forecast,cast:()=>cast,seasons(){seasonKey='';seasons()},snowTest(w){wx3=w;seasons()},refreshPhotos:()=>appPhotos(true),wxAdvance:dt=>wx3E?.advance(dt),wxRelease:()=>wx3E?.release(),fire:()=>fire,wxLevel:()=>wx3E?.sky?.level?.()||0,photosFor,radar,warn}
})()
function mapBase(){MX.mapBase()}
function paintTracks(){MX.paintTracks()}
function styles(t){MX.styles(t)}
function weather(d,onMap){return MX.weather(d,onMap)}
