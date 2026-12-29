'use strict'
/* LH2GPX · Globus (Phase 3): MapLibre-Globus mit Atmosphäre statt eigenem WebGL.
   Online mit OpenFreeMap-Stil, offline nur dunkle Kugel mit deinen Wegen.
   Start im Weltall, dann Flug zu deinen Wegen. */
function atlasDialog(){
 show('Deine Welt in 3D','<section class="atlas"><div class="atlas-head"><span class="tag">LH2GPX · Globus</span><h2>Deine Wege. Ein Planet.</h2><p>Ziehen dreht, Zoomen fliegt näher heran</p></div><div id="atlasCanvas" class="atlas-globe" role="region" aria-label="3D-Globus mit deinen Wegen. Pfeiltasten drehen, Plus und Minus zoomen."></div><div class="row wrap atlas-controls"><button id="atlasSpin" aria-pressed="false">Rotation</button><button id="atlasIn" aria-label="Vergrößern">+</button><button id="atlasOut" aria-label="Verkleinern">−</button><button id="atlasReset">Zu meinen Wegen</button><button id="atlasFilm">Lebensfilm</button></div><p id="atlasInfo" role="status">Globus wird vorbereitet …</p></section>')
 const el=$('#atlasCanvas'),info=$('#atlasInfo')
 $('#atlasFilm').onclick=()=>{modal.close();lifeFilm()}
 if(typeof maplibregl!=='object'||!document.createElement('canvas').getContext('webgl2')){info.textContent='WebGL 2 ist nicht verfügbar. Die normale Karte bleibt nutzbar.';return}
 const root=document.documentElement,dk=root.dataset.theme==='dark'||(root.dataset.theme!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)
 const calm=Motion.still()||navigator.webdriver
 // Wege vereinfachen: höchstens ~40 000 Punkte für den Globus.
 const data=current(),budget=40000,per=Math.max(2,Math.floor(budget/Math.max(1,data.length))),lines=[],dots=[]
 let points=0
 const b=new maplibregl.LngLatBounds()
 for(const r of data){
  const pts=r.pts;if(!pts?.length)continue
  if(r.kind==='visit'){dots.push([pts[0][1],pts[0][0]]);b.extend([pts[0][1],pts[0][0]]);continue}
  if(r.kind!=='track')continue
  const step=Math.max(1,Math.ceil(pts.length/per))
  for(const seg of Engine.spans(pts)){
   const s=seg.filter((_,i)=>i%step===0||i===seg.length-1).map(p=>[p[1],p[0]])
   if(s.length<2||points>budget)continue
   points+=s.length-1;lines.push(s);for(const p of s)b.extend(p)
  }
 }
 info.textContent=(records.length?'Webkonto':'Beispieldaten')+' · '+num(points,0)+' Liniensegmente · '+num(dots.length,0)+' Aufenthalte · vereinfachte Geometrie'
 const has=!b.isEmpty(),focus=has?b.getCenter():{lng:10,lat:51}
 const online=cfg.online!==false
 const offline={version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':dk?'#0d2229':'#1d4a52'}}]}
 let map
 try{map=new maplibregl.Map({container:el,style:online?'https://tiles.openfreemap.org/styles/'+(dk?'dark':'liberty'):offline,center:[focus.lng-60,Math.max(-50,Math.min(50,focus.lat))],zoom:.8,attributionControl:false,maxPitch:70,pixelRatio:typeof Tier==='object'?Tier.pixelRatio():undefined,locale:{'Map.Title':'Globus'}})}
 catch(e){info.textContent='Globus nicht verfügbar: '+e.message;return}
 map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
 const space={'sky-color':'#050b18','horizon-color':dk?'#1b3550':'#6fa7d8','fog-color':dk?'#0b1622':'#d9e7ef','sky-horizon-blend':.6,'horizon-fog-blend':.7,'fog-ground-blend':.35,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]}
 map.on('style.load',()=>{try{map.setProjection({type:'globe'})}catch{};try{map.setSky(space)}catch{}
  // Ortsnamen deutsch wie auf der Karte, statt englisch und in Landesschrift
  for(const l of map.getStyle().layers)if(l.type==='symbol'&&JSON.stringify(l.layout?.['text-field']||'').includes('"name'))map.setLayoutProperty(l.id,'text-field',['coalesce',['get','name:'+Lang.lang],['get','name:latin'],['get','name']])
  map.addSource('atlas-lines',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'MultiLineString',coordinates:lines}}})
  map.addSource('atlas-dots',{type:'geojson',data:{type:'Feature',properties:{},geometry:{type:'MultiPoint',coordinates:dots}}})
  map.addLayer({id:'atlas-glow',type:'line',source:'atlas-lines',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#5cffb5','line-width':['interpolate',['linear'],['zoom'],0,4,10,12],'line-blur':6,'line-opacity':.35}})
  map.addLayer({id:'atlas-line',type:'line',source:'atlas-lines',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#8dffc9','line-width':['interpolate',['linear'],['zoom'],0,1.2,10,3]}})
  map.addLayer({id:'atlas-dot',type:'circle',source:'atlas-dots',paint:{'circle-radius':['interpolate',['linear'],['zoom'],0,3,10,5],'circle-color':'#ffb547','circle-stroke-color':'#fff','circle-stroke-width':1}})
  if(has)setTimeout(home,calm?0:600)
 })
 function home(){if(!has||dead)return;// Geneigt nur aus der Nähe: Weit draußen rutscht die ganze Kugel sonst nach unten aus dem Bild.
  const near=(map.cameraForBounds(b,{padding:40})?.zoom??0)>4.5,o={padding:near?40:16,maxZoom:12,pitch:near?35:0,bearing:0}
  calm?map.fitBounds(b,{...o,duration:0}):map.fitBounds(b,{...o,duration:4200,curve:1.6,essential:true})}
 let spin=false,dead=false
 function turn(){if(!spin||dead)return;const c=map.getCenter();map.easeTo({center:[c.lng+20,c.lat],duration:2000,easing:t=>t})}
 map.on('moveend',()=>{if(spin)turn()})
 map.on('dragstart',()=>{if(spin){spin=false;$('#atlasSpin')?.setAttribute('aria-pressed','false')}})
 $('#atlasSpin').onclick=e=>{spin=!spin;e.currentTarget.setAttribute('aria-pressed',String(spin));if(spin){if(map.getZoom()>3)map.easeTo({zoom:1.2,pitch:0,duration:calm?0:1200});else turn()}else map.stop()}
 $('#atlasIn').onclick=()=>map.zoomIn();$('#atlasOut').onclick=()=>map.zoomOut()
 $('#atlasReset').onclick=()=>{spin=false;$('#atlasSpin').setAttribute('aria-pressed','false');home()}
 function cleanup(){if(dead)return;dead=true;observer.disconnect();try{map.remove()}catch{}}
 const observer=new ResizeObserver(()=>{if(!el.isConnected)cleanup();else map.resize()});observer.observe(el)
 modal.addEventListener('close',cleanup,{once:true})
}

$('#atlasMap').onclick=atlasDialog
