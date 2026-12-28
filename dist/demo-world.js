'use strict'
/* LH2GPX · Landingpage-Kapitel „Einmal um die Welt, bei jedem Wetter“.
   Neun erfundene Demo-Strecken auf echten Straßen (vorberechnet in demo-world.json, siehe scripts/build-demo-world.cjs),
   je mit passender Wetterlage aus WxFx. Die Kamera fliegt über den Globus von Ort zu Ort und folgt dann der Strecke
   schräg von hinten. Natur-Orte mit Satellitenbild und Gelände, Städte mit 3D-Gebäuden.
   Gerätestufe 1: ohne Gelände, Effekte gedrosselt (WxFx). Reduzierte Bewegung: kein Flug, keine Fahrt, nichts wechselt
   von selbst; die Orte lassen sich über die Knöpfe anwählen. */
const DemoWorld=(()=>{
 const rad=Math.PI/180,EOX='https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
 const ICON={storm:'🌬️',clear:'☀️',blizzard:'🌨️',heat:'🌡️',rain:'🌧️',fog:'🌫️',thunder:'⛈️',showers:'🌈',night:'🌌'}
 // Natur: Satellitenbild + Gelände; Nacht/Regen in der Stadt: dunkle Vektorkarte mit Gebäuden
 // vis: Sichtweite gedeckelt, damit Strecke und Gelände im Nebel/Schneesturm sichtbar bleiben
 const LOOK={sylt:{sat:1},amalfi:{sat:1,dem:1,sun:40},stelvio:{sat:1,dem:1,sun:22,vis:1500},dubai:{sun:55},tokio:{sun:-15},sf:{sat:1,sun:18,vis:1150},miami:{sun:30},island:{sat:1,dem:1,sun:25},tromso:{sun:-20,snow:.12}}
 const SKY={day:{'sky-color':'#5d93c9','horizon-color':'#cfe0ea','fog-color':'#a9bccb','sky-horizon-blend':.6,'horizon-fog-blend':.6,'fog-ground-blend':.45,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]},
  grey:{'sky-color':'#4b5966','horizon-color':'#8d99a3','fog-color':'#77838c','sky-horizon-blend':.7,'horizon-fog-blend':.8,'fog-ground-blend':.6,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]},
  hot:{'sky-color':'#6a9fd0','horizon-color':'#f3d7a6','fog-color':'#e3c493','sky-horizon-blend':.6,'horizon-fog-blend':.55,'fog-ground-blend':.4,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]},
  night:{'sky-color':'#030812','horizon-color':'#14243a','fog-color':'#08111d','sky-horizon-blend':.5,'horizon-fog-blend':.6,'fog-ground-blend':.3,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,5,1,8,0]}}
 let data=null,fx=null,map=null,run=0,pick=null,demReady=false,el=null
 const tier=()=>typeof Tier==='object'?Tier.level():2
 const load=()=>data||(data=fetch('demo-world.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).catch(e=>{data=null;throw e}))
 const metres=(a,b)=>ShowMap.metres(a,b)
 function brg(a,b){const y=Math.sin((b[1]-a[1])*rad)*Math.cos(b[0]*rad),x=Math.cos(a[0]*rad)*Math.sin(b[0]*rad)-Math.sin(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((b[1]-a[1])*rad);return (Math.atan2(y,x)/rad+360)%360}
 function setup(m){
  if(map===m)return;map=m
  try{if(!demReady&&tier()>0){demReady=true
   maplibregl.addProtocol('lpdem',(p,ac)=>new Promise((ok,no)=>{
    const sig=ac?.signal,aborted=()=>Object.assign(Error('Aborted'),{name:'AbortError'})
    if(sig?.aborted)return no(aborted())
    const im=new Image();im.crossOrigin='anonymous'
    let dead=false
    const clean=()=>{sig?.removeEventListener('abort',stop);im.onload=im.onerror=null}
    const stop=()=>{if(dead)return;dead=true;clean();im.src='';no(aborted())}
    sig?.addEventListener('abort',stop,{once:true})
    im.onload=()=>{
     im.onload=im.onerror=null
     if(dead||sig?.aborted)return
     const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(im,0,0)
     c.toBlob(b=>{
      if(dead||sig?.aborted)return
      if(!b){dead=true;clean();return no(Error('leer'))}
      b.arrayBuffer().then(data=>{if(dead||sig?.aborted)return;dead=true;clean();ok({data})},e=>{if(dead||sig?.aborted)return;dead=true;clean();no(e)})
     },'image/png')
    }
    im.onerror=()=>{if(dead||sig?.aborted)return;dead=true;clean();no(Error('Höhendaten nicht verfügbar'))}
    const [z,x,y]=p.url.slice(8).split('/').map(Number);im.src=typeof Region3D==='object'&&Region3D.has?.(z,x,y)?Region3D.url(z,x,y):'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png'
   }))}
   if(tier()>0&&!map.getSource('lp-dem'))map.addSource('lp-dem',{type:'raster-dem',tiles:['lpdem://{z}/{x}/{y}'],tileSize:256,encoding:'terrarium',maxzoom:13,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain</a>'})
   if(!map.getSource('lp-sat')){map.addSource('lp-sat',{type:'raster',tiles:[EOX],tileSize:256,maxzoom:13,attribution:'© <a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> (modified Copernicus Sentinel data 2016) · CC BY 4.0'})
    const before=map.getLayer('b3d')?'b3d':map.getStyle().layers.find(l=>l.type==='symbol')?.id
    map.addLayer({id:'lp-sat',type:'raster',source:'lp-sat',layout:{visibility:'none'},paint:{'raster-opacity':.95,'raster-saturation':-.1,'raster-fade-duration':300}},before)}
  }catch(e){console.warn(e)}
 }
 // Wetter, Himmel, Licht, Satellit und Gelände für einen Ort setzen. key: WxFx-Vorschau oder echte Werte aus Wx.pick (geteilte Links), null = kein Wetter; L: {sun,sat,dem,snow,vis,temp,sky,dark}; pts: Strecke für die Tinte
 function weather(m,key,L={},pts=null,calm=false,color){
  setup(m);const sun=L.sun??30
  try{map.setLayoutProperty('lp-sat','visibility',L.sat?'visible':'none')}catch{}
  // Nur bei Änderung: setTerrain baut sonst mitten in der Fahrt das Gelände neu auf.
  const dem=!!L.dem&&tier()>0&&!!map.getSource('lp-dem'),had=map.getTerrain?.();if(dem?had?.source!=='lp-dem':had)try{map.setTerrain(dem?{source:'lp-dem',exaggeration:1.25}:null)}catch{}
  const w=!key?null:typeof key==='object'?{...key}:WxFx.preset(key);if(w){if(L.temp!=null)w.temp=L.temp;if(L.snow)w.snowDepth=L.snow;if(L.vis){w.vis=L.vis;if(L.vis>1200)w.fog=false}}
  const k=L.sky||(sun<-4?'night':key==='heat'?'hot':key==='clear'||L.sat&&!['storm','blizzard','fog'].includes(key)?'day':key?'grey':'night')
  try{map.setSky(SKY[k])}catch{}
  try{map.setLight({anchor:'map',position:[1.4,210,Math.max(20,90-Math.max(sun,8))],color:sun<-4?'#9fb4ff':sun<15?'#ffd2a0':'#fff',intensity:sun<-4?.25:k==='grey'?.3:.45})}catch{}
  if(tier()>0&&typeof WxFx==='object'){fx||=WxFx.create(map,{tier,still:()=>calm||held,deep:tier()>1});fx.set(w,{amount:'mid',flashes:!calm,dark:L.dark??true,sunAlt:sun})}
  // Wie stark verdeckt das Wetter die Karte? Danach richtet sich die Tinte über dem Wetter.
  const veil=!w||tier()<1?0:w.fog?.95:w.kind==='snow'?.85:w.kind==='storm'||w.precip>5||w.gale?.8:w.kind==='rain'?.65:w.drizzle||w.shower?.45:0
  ShowMap.ink(map,veil,pts,color)
  return w
 }
 // Feines Gelände: eigene Quelle bis Zoom 15, damit die amtlichen Kacheln und das weltweite Modell zusammenpassen.
 function relief(m,on){
  if(!on){if(!m.getLayer?.('lp-hill'))return false;try{m.setTerrain(null);m.removeLayer('lp-hill')}catch{};return false}
  if(tier()<1)return false
  try{setup(m);if(!m.getSource('lp-dgm'))m.addSource('lp-dgm',{type:'raster-dem',tiles:['lpdem://{z}/{x}/{y}'],tileSize:256,encoding:'terrarium',maxzoom:15,attribution:(Region3D.pilot?.attribution||'')+' · Mapzen Terrain'})
   m.setTerrain({source:'lp-dgm',exaggeration:1.6})
   if(!m.getLayer('lp-hill'))m.addLayer({id:'lp-hill',type:'hillshade',source:'lp-dgm',paint:{'hillshade-exaggeration':.5,'hillshade-shadow-color':'#0a1626','hillshade-highlight-color':'#ffe2b0','hillshade-illumination-anchor':'map'}},m.getStyle().layers.find(l=>l.type==='symbol')?.id)
   return true}catch(e){console.warn(e);return false}
 }
 let held=false
 function hold(on){held=on}
 const look=(st,calm)=>weather(map,st.wx,{...LOOK[st.id],temp:st.temp},st.pts,calm)
 function chips(list,i){if(!el)return
  if(!el.childElementCount)el.innerHTML=list.map((s,k)=>'<button type="button" class="lp-wxb" data-st="'+k+'"><span aria-hidden="true">'+ICON[s.wx]+'</span>'+s.name.split(',')[0]+'</button>').join('')
  for(const b of el.children){const on=+b.dataset.st===i;b.setAttribute('aria-pressed',String(on));if(on&&el.scrollWidth>el.clientWidth)el.scrollTo({left:b.offsetLeft-el.clientWidth/2+b.offsetWidth/2,behavior:'smooth'})}}
 const moved=()=>new Promise(r=>map.once('moveend',r))
 // Strecke abfahren: Spur wächst mit Kometenschweif, Kamera schräg dahinter, Blick etwas voraus, Peilung weich.
 function drive(st,ms,zoom,padding,alive){
  const pts=st.pts||st,along=[0];for(let i=1;i<pts.length;i++)along.push(along[i-1]+metres(pts[i-1],pts[i]))
  const total=along.at(-1)||1,runSrc=map.getSource('run'),trail=map.getSource('trail')
  const at=d=>{d=Math.max(0,Math.min(total,d));let k=along.findIndex(a=>a>=d);if(k<1)k=1;const a=pts[k-1],b=pts[k],f=(d-along[k-1])/((along[k]-along[k-1])||1);return {k,p:[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}}
  // Kamera aus demselben Motor wie der Flug in der App (camera.js): geglättet, mit Vorausblick, Abstand nach Tempo.
  const ease=f=>f*.7+(f<.5?2*f*f:1-(-2*f+2)**2/2)*.3,n=Math.max(2,Math.round(ms/1000*30)),pitch=tier()>0?66:0
  const cams=Cine.track(Array.from({length:n+1},(_,i)=>at(ease(i/n)*total).p),{fps:30,zoom,pitch,start:map.getBearing()})
  const c0=map.getCenter(),from={lat:c0.lat,lng:c0.lng,zoom:map.getZoom(),pitch:map.getPitch(),bearing:map.getBearing()}
  return new Promise(done=>{let t=0
   Motion.loop(dt=>{
    if(!alive()){done();return false}
    t+=dt;const f=Math.min(1,t/ms),{k,p}=at(ease(f)*total)
    const line=[...pts.slice(0,k),p].map(x=>[x[1],x[0]]);map.__run=line
    runSrc?.setData({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'LineString',coordinates:line.length>1?line:[line[0],line[0]]}},{type:'Feature',geometry:{type:'Point',coordinates:line.at(-1)}}]})
    const tl=line.slice(-Math.max(6,Math.round(pts.length*.14)));trail?.setData(tl.length>1?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:tl}}:{type:'FeatureCollection',features:[]})
    const v=Cine.at(cams,f),w=t<900&&ms>2000?Cine.blend(from,v,t/900):v,c={center:[w.lng,w.lat],bearing:w.bearing,pitch:w.pitch,zoom:w.zoom,padding};let el=null;try{el=map.getTerrain?.()?map.queryTerrainElevation(c.center):null}catch{}
    map.jumpTo(el!=null?{...c,elevation:el}:c)
    if(f>=1){map.__run=null;done();return false}})})
 }
 // h: {pad, hud, wait, calm} aus landing.js; t: Abbruch-Token des Kapitels
 async function scene(m,t,h){
  setup(m);el=document.querySelector('[data-lp-wx]')
  let list;try{list=(await load()).stations}catch(e){console.warn(e);h.hud('Weltreise','Demo-Strecken nicht geladen');return}
  if(t.off)return
  const id=++run,alive=()=>!t.off&&id===run&&!!map,calm=h.calm()
  let i=pick??0;pick=null
  el?.addEventListener('click',e=>{const b=e.target.closest('[data-st]');if(!b||t.off)return;pick=+b.dataset.st;scene(m,t,h)},{once:true})
  for(let n=0;alive();n++,i=(i+1)%list.length){
   const st=list[i],zoom=st.m>20000?13.4:st.m>6000?14.7:st.m>3000?15.4:16.2,padding=h.pad(false)
   chips(list,i);fx?.set(null);ShowMap.stop(map)
   ShowMap.names(map,true);ShowMap.routes(map,[{segs:[st.pts],color:'#ffc94a',fade:.7,sel:true,name:st.name.split(',')[0]}])
   h.hud(ICON[st.wx]+' '+st.name,(WxFx.PRESETS[st.wx]?.label||'')+' · '+st.temp+' °C · '+ShowMap.km(st.m))
   const p0=st.pts[0],b0=brg(p0,st.pts[Math.min(st.pts.length-1,4)])
   const cam={center:[p0[1],p0[0]],zoom,pitch:tier()>0?66:0,bearing:b0,padding}
   if(calm){try{map.setTerrain(null)}catch{};map.jumpTo(calm?{...cam,pitch:tier()>0?50:0,zoom:zoom-1.2}:cam)}
   else{try{map.setTerrain(null)}catch{};const mv=moved();map.flyTo({...cam,duration:7000,curve:1.9,essential:true});await mv}
   if(!alive())return
   look(st,calm)
   if(calm){ShowMap.routes(map,[{segs:[st.pts],color:'#ffc94a',fade:1,sel:true,name:st.name.split(',')[0]}]);return}
   if(!(await h.wait(900,t))||!alive())return
   await drive(st,Math.max(15000,Math.min(28000,11000+st.m*.9)),zoom,padding,alive)
   if(!alive())return
   if(!(await h.wait(1400,t))||!alive())return
  }
 }
 // Kapitel verlassen: Wetter, Gelände, Satellitenbild und Licht zurücksetzen
 function stop(sky){run++;if(!map)return;fx?.set(null);ShowMap.ink(map,0,null);try{map.setTerrain(null)}catch{};try{map.setLayoutProperty('lp-sat','visibility','none')}catch{}
  try{if(sky)map.setSky(sky)}catch{};try{map.setLight({anchor:'viewport',position:[1.15,210,30],color:'#fff',intensity:.5})}catch{}
  el?.querySelectorAll('[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed','false'))}
 function destroy(){stop();fx?.destroy();fx=null;map=null}
 // Für die anderen Kapitel: Strecke (Punkte [lat,lon,…]) mit Verfolgerkamera abfahren
 function chase(m,pts,{ms,zoom,padding,alive}){setup(m);return drive(pts,ms,zoom,padding,alive)}
 return {relief,hold,scene,stop,destroy,load,weather,chase}
})()
