'use strict'
/* LH2GPX · gemeinsame Karte für Demo-Tour und geteilte Links.
   OpenFreeMap-Vektorstil, 3D-Gebäude, Strecken, animierte Wiedergabe und Heatmap. */
const ShowMap=(()=>{
 const calm=()=>Motion.still()||navigator.webdriver
 const dark=()=>{const t=document.documentElement.dataset.theme;return t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)}
 const COLORS=['#2f7d50','#d2491a','#1d5fa8','#8a4fd1','#c2367d','#0f6e7a','#b8860b']
 const metres=(a,b)=>{const r=Math.PI/180,p1=a[0]*r,p2=b[0]*r,h=Math.sin((p2-p1)/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin((b[1]-a[1])*r/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))}
 const tier=()=>typeof Tier==='object'?Tier.level():2
 const sky=(dk=dark())=>dk?{'sky-color':'#0b1622','horizon-color':'#23384a','fog-color':'#0e1a24','sky-horizon-blend':.6,'horizon-fog-blend':.7,'fog-ground-blend':.35,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,6,1,9,0]}:{'sky-color':'#7fb5e6','horizon-color':'#eaf1ee','fog-color':'#eef2ec','sky-horizon-blend':.55,'horizon-fog-blend':.65,'fog-ground-blend':.4,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,6,1,9,0]}
 function create(el,center,o={}){
  const dk=o.dark??dark()
  let map
  try{map=new maplibregl.Map({container:el,locale:{'Map.Title':'Karte. Pfeiltasten verschieben, Plus und Minus zoomen'},style:'https://tiles.openfreemap.org/styles/'+(dk?'dark':'liberty'),center:[center[1],center[0]],zoom:12.5,pitch:0,attributionControl:false,maxPitch:75,pixelRatio:tier()<2?Math.min(devicePixelRatio||1,1.5):undefined})}
  catch(e){
   // Ohne WebGL 2 bleibt der Text der Seite nutzbar: kein Bild, „ready“ bleibt offen, die Helfer unten tun nichts.
   console.warn(e);dispatchEvent(new CustomEvent('lh2gpx-error',{detail:e}));el.innerHTML='<p class="show-nomap">Dieser Browser kann die Karte nicht zeichnen, dafür braucht er WebGL 2.</p>'
   return {map:null,ready:new Promise(()=>{})}
  }
  map.__dark=dk;if(typeof CamGuard!=='undefined')CamGuard.install(map)
  map.on('style.load',()=>{if(map.getLayer('landcover_wood')&&map.getPaintProperty('landcover_wood','fill-pattern')==='wood-pattern')try{map.setPaintProperty('landcover_wood','fill-pattern',undefined)}catch{};if(!map.hasImage('wood-pattern'))try{map.addImage('wood-pattern',{width:1,height:1,data:new Uint8Array(4)})}catch{}})
  map.addControl(new maplibregl.AttributionControl({compact:true}),'bottom-right')
  map.addControl(new maplibregl.NavigationControl({visualizePitch:true}),'top-right')
  const ready=new Promise(ok=>map.on('load',()=>{
   const src=Object.keys(map.getStyle().sources).find(k=>map.getStyle().sources[k].type==='vector')
   for(const l of map.getStyle().layers)if(l.type==='fill-extrusion')map.removeLayer(l.id)
   // Himmel mit Horizont-Nebel: wirkt bei geneigter Karte wie echte Ferne (Phase 3, Stufe ≥ 1).
   if(tier()>0)try{map.setSky(sky(dk))}catch{}
   if(src&&tier()>0)map.addLayer({id:'b3d',type:'fill-extrusion',source:src,'source-layer':'building',minzoom:14,paint:{'fill-extrusion-color':dk?'#394856':'#ddd4c5','fill-extrusion-height':['coalesce',['get','render_height'],8],'fill-extrusion-base':['coalesce',['get','render_min_height'],0],'fill-extrusion-opacity':['interpolate',['linear'],['zoom'],14,0,15,.9]}})
   map.addSource('routes',{type:'geojson',data:empty()})
   map.addSource('run',{type:'geojson',data:empty()})
   map.addSource('trail',{type:'geojson',lineMetrics:true,data:empty()})
   map.addSource('heat',{type:'geojson',data:empty()})
   map.addLayer({id:'heat',type:'heatmap',source:'heat',layout:{visibility:'none'},paint:{'heatmap-radius':['interpolate',['linear'],['zoom'],10,6,15,22],'heatmap-intensity':['interpolate',['linear'],['zoom'],10,.6,15,1.6],'heatmap-color':['interpolate',['linear'],['heatmap-density'],0,'rgba(0,0,0,0)',.2,'#3b2a7a',.45,'#c2367d',.7,'#f26b2a',1,'#ffe08a'],'heatmap-opacity':.85}})
   // Strecken: weicher Leuchtsaum (nur Auswahl), dunkle Kontur für Kontrast auf jedem Grund, Farbe, heller Glanzstreif,
   // Richtungspfeile, Start/Ziel und optional der Name entlang der Linie. Breiten wachsen mit dem Zoom.
   map.addSource('ends',{type:'geojson',data:empty()})
   const F=['coalesce',['get','fade'],1],Z=(a,b,c)=>['interpolate',['exponential',1.4],['zoom'],10,a,14,b,18,c],font=['Noto Sans Regular'],ZS=(a,b,c,k)=>{const K=['case',['==',['get','sel'],true],k,1];return ['interpolate',['exponential',1.4],['zoom'],10,['*',a,K],14,['*',b,K],18,['*',c,K]]}
   map.addLayer({id:'routes-glow',type:'line',source:'routes',filter:['==',['get','sel'],true],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':Z(8,20,34),'line-blur':Z(6,14,22),'line-opacity':['*',.55,F]}})
   map.addLayer({id:'routes-case',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#07100b','line-width':ZS(4,7.5,13,1.35),'line-opacity':['*',.82,F],'line-blur':.6}})
   map.addLayer({id:'routes',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':ZS(2.2,4.4,8,1.4),'line-opacity':F}})
   map.addLayer({id:'routes-core',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':Z(.5,1.1,2.2),'line-opacity':['*',.38,F]}})
   map.addLayer({id:'routes-arrow',type:'symbol',source:'routes',minzoom:13.5,filter:['>=',['coalesce',['get','fade'],1],.5],layout:{'symbol-placement':'line','symbol-spacing':['interpolate',['linear'],['zoom'],14,70,18,110],'text-field':'›','text-font':font,'text-size':Z(12,15,24),'text-keep-upright':false,'text-allow-overlap':true,'text-ignore-placement':true,'text-rotation-alignment':'map','text-pitch-alignment':'map','text-offset':[0,-.08]},paint:{'text-color':'#fff','text-opacity':.85}})
   map.addLayer({id:'ends',type:'circle',source:'ends',minzoom:11,paint:{'circle-radius':Z(3,5.5,8),'circle-color':['case',['==',['get','end'],true],'#07100b','#fff'],'circle-stroke-color':['case',['==',['get','end'],true],'#fff',['get','color']],'circle-stroke-width':Z(1.5,2.5,3.5),'circle-pitch-alignment':'map'}})
   map.addLayer({id:'routes-name',type:'symbol',source:'routes',minzoom:11.5,layout:{visibility:'none','symbol-placement':'line','symbol-spacing':260,'text-field':['coalesce',['get','name'],''],'text-font':font,'text-size':Z(11,13,16),'text-letter-spacing':.03,'text-max-angle':70,'text-offset':[0,-1.15]},paint:{'text-color':'#fff','text-halo-color':['get','color'],'text-halo-width':2.2,'text-halo-blur':.3,'text-opacity':['case',['>=',F,.5],1,0]}})
   map.addLayer({id:'run-case',type:'line',source:'run',filter:['==','$type','LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#07100b','line-width':Z(5,9,15),'line-opacity':.8}})
   map.addLayer({id:'run',type:'line',source:'run',filter:['==','$type','LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ff7a3d','line-width':Z(3,5.5,10),'line-opacity':.95}})
   // Kometenschweif: leuchtende Spitze, die nach hinten ausblendet
   if(tier()>1)map.addLayer({id:'trail-glow',type:'line',source:'trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':20,'line-blur':10,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(240,96,32,0)',1,'rgba(255,122,61,.6)']}})
   map.addLayer({id:'trail',type:'line',source:'trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':8,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(232,80,20,0)',.45,'rgba(240,96,32,.85)',.9,'#ff8a3d',1,'#ffd27a']}})
   map.addLayer({id:'run-dot-glow',type:'circle',source:'run',filter:['==','$type','Point'],paint:{'circle-radius':Z(12,18,28),'circle-color':'#ff8a3d','circle-blur':1,'circle-opacity':.6}})
   map.addLayer({id:'run-dot',type:'circle',source:'run',filter:['==','$type','Point'],paint:{'circle-radius':Z(5,7,10),'circle-color':'#ff7a3d','circle-stroke-color':'#fff','circle-stroke-width':3}})
   ok(map)
  }))
  return {map,ready}
 }
 const empty=()=>({type:'FeatureCollection',features:[]})
 const line=(segs,props)=>({type:'Feature',properties:props,geometry:{type:'MultiLineString',coordinates:segs.map(s=>s.map(p=>[p[1],p[0]]))}})
 function bounds(segs){const b=new maplibregl.LngLatBounds();for(const s of segs)for(const p of s)b.extend([p[1],p[0]]);return b}
 // list: [{segs,color?,fade?,name?,sel?}] · sel hebt eine Strecke hervor (Leuchtsaum, breiter), Start/Ziel nur für deutlich sichtbare
function routes(map,list){
  const props=(r,i)=>({color:r.color||COLORS[i%COLORS.length],fade:r.fade??1,name:r.name||null,sel:!!r.sel})
  map.getSource('routes')?.setData({type:'FeatureCollection',features:list.map((r,i)=>line(r.segs,props(r,i)))})
  const pt=(p,o)=>({type:'Feature',properties:o,geometry:{type:'Point',coordinates:[p[1],p[0]]}})
  map.getSource('ends')?.setData({type:'FeatureCollection',features:list.flatMap((r,i)=>(r.fade??1)>=.5?r.segs.filter(s=>s.length>1).flatMap(s=>[pt(s[0],{color:props(r,i).color}),pt(s.at(-1),{end:true})]):[])})
 }
 // Namen der Strecken entlang der Linie ein- oder ausblenden
 function names(map,on){try{map.setLayoutProperty('routes-name','visibility',on?'visible':'none')}catch{}}
 function heat(map,segs,on){map.getSource('heat').setData({type:'FeatureCollection',features:on?segs.flat().map(p=>({type:'Feature',geometry:{type:'Point',coordinates:[p[1],p[0]]}})):[]});map.setLayoutProperty('heat','visibility',on?'visible':'none')}
 let job=0
 // Spielt die Strecke ab: Linie wächst, optional folgt die Kamera.
 function play(map,segs,{ms=6000,follow=false,onTick}={}){
  if(!map)return Promise.resolve()
  const id=++job,pts=segs.flat(),along=[0]
  for(let i=1;i<pts.length;i++)along.push(along[i-1]+metres(pts[i-1],pts[i]))
  const total=along.at(-1)||1,src=map.getSource('run')
  return new Promise(done=>{
   if(calm()){src.setData(empty());onTick?.(1);return done()}
   let t=0
   Motion.loop(dt=>{
    if(id!==job){done();return false}
    t+=dt;const f=Math.min(1,t/ms),d=f*total
    let k=along.findIndex(a=>a>=d);if(k<1)k=1
    const shown=pts.slice(0,k).map(p=>[p[1],p[0]]),head=shown.at(-1);map.__run=shown
    src.setData({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'LineString',coordinates:shown.length>1?shown:[head,head]}},{type:'Feature',geometry:{type:'Point',coordinates:head}}]})
    const tl=shown.slice(-Math.max(6,Math.round(pts.length*.12)));map.getSource('trail')?.setData(tl.length>1?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:tl}}:empty())
    if(follow&&head)map.easeTo({center:head,duration:0})
    onTick?.(f)
    if(f>=1){src.setData(empty());map.getSource('trail')?.setData(empty());done();return false}
   })
  })
 }
 // „Tinte“ über dem Wetter: Bei Regen, Schnee oder Nebel liegt der Wetter-Canvas über der Karte und verschluckt die Strecke.
 // Ein zweiter, durchsichtiger Canvas darüber zeichnet die gewählte Strecke und den gefahrenen Teil nach (Stärke 0…1 je nach Wetter)
 // und setzt --hx/--hy, damit der Wetter-Canvas um die Spitze herum ausgespart wird (CSS-Maske).
 function ink(map,level=0,pts,color){
  const host=map.getContainer();let st=map.__ink
  if(!st){if(!level)return;const cv=document.createElement('canvas');cv.className='sm-ink';cv.setAttribute('aria-hidden','true');host.append(cv)
   st=map.__ink={cv,g:cv.getContext('2d'),level:0,pts:null,draw:null}
   st.draw=()=>{const {cv,g}=st,w=host.clientWidth,h=host.clientHeight,d=Math.min(2,devicePixelRatio||1);if(cv.width!==Math.round(w*d)){cv.width=Math.round(w*d);cv.height=Math.round(h*d)}
    g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,w,h);if(!st.level)return
    const P=a=>{try{return map.project(a)}catch{return null}},path=(list,width,color,alpha)=>{g.beginPath();let on=false;for(const c of list){const q=P(c);if(!q||q.x<-200||q.y<-200||q.x>w+200||q.y>h+200){on=false;continue}on?g.lineTo(q.x,q.y):g.moveTo(q.x,q.y);on=true}g.globalAlpha=alpha*st.level;g.lineWidth=width;g.strokeStyle=color;g.stroke()}
    g.lineCap=g.lineJoin='round'
    if(st.pts){path(st.pts,7,'#07100b',.45);path(st.pts,3,st.color||'#ffd27a',.7)}
    const run=map.__run;if(run?.length>1){path(run,8,'#07100b',.5);path(run,4.5,'#ff8a3d',.95)
     const q=P(run.at(-1));if(q){host.style.setProperty('--hx',q.x+'px');host.style.setProperty('--hy',q.y+'px');g.globalAlpha=st.level;g.fillStyle='#fff';g.beginPath();g.arc(q.x,q.y,6.5,0,7);g.fill();g.fillStyle='#ff7a3d';g.beginPath();g.arc(q.x,q.y,4,0,7);g.fill()}}}
   map.on('render',st.draw)}
  st.level=Math.max(0,Math.min(1,level));if(pts!==undefined){st.pts=pts?pts.map(p=>[p[1],p[0]]):null;st.color=color}
  host.classList.toggle('sm-inked',st.level>0);st.draw()
 }
 function stop(map){job++;if(!map)return;map.__run=null;map.getSource('run')?.setData(empty());map.getSource('trail')?.setData(empty())}
 const fly=(map,o)=>!map?null:calm()?map.jumpTo(o):map.flyTo({...o,duration:2200,essential:true})
 const fit=(map,segs,o={})=>map?.fitBounds(bounds(segs),{padding:50,duration:calm()?0:1800,pitch:0,bearing:0,...o})
 const km=m=>(m/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
 const dur=s=>{const h=Math.floor(s/3600),m=Math.round(s%3600/60);return h?h+' h '+m+' min':m+' min'}
 const isDark=map=>!!map.__dark
 return {create,isDark,routes,names,ink,heat,play,stop,fly,fit,metres,km,dur,COLORS,calm,sky,tier}
})()
