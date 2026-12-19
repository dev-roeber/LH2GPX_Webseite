'use strict'
/* LH2GPX · gemeinsame Karte für Demo-Tour und geteilte Links.
   OpenFreeMap-Vektorstil, 3D-Gebäude, Strecken, animierte Wiedergabe und Heatmap. */
const ShowMap=(()=>{
 const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||navigator.webdriver
 const dark=()=>{const t=document.documentElement.dataset.theme;return t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)}
 const COLORS=['#2f7d50','#d2491a','#1d5fa8','#8a4fd1','#c2367d','#0f6e7a','#b8860b']
 const metres=(a,b)=>{const r=Math.PI/180,p1=a[0]*r,p2=b[0]*r,h=Math.sin((p2-p1)/2)**2+Math.cos(p1)*Math.cos(p2)*Math.sin((b[1]-a[1])*r/2)**2;return 12742000*Math.asin(Math.sqrt(Math.min(1,h)))}
 const tier=()=>typeof Tier==='object'?Tier.level():2
 const sky=(dk=dark())=>dk?{'sky-color':'#0b1622','horizon-color':'#23384a','fog-color':'#0e1a24','sky-horizon-blend':.6,'horizon-fog-blend':.7,'fog-ground-blend':.35,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,6,1,9,0]}:{'sky-color':'#7fb5e6','horizon-color':'#eaf1ee','fog-color':'#eef2ec','sky-horizon-blend':.55,'horizon-fog-blend':.65,'fog-ground-blend':.4,'atmosphere-blend':['interpolate',['linear'],['zoom'],0,1,6,1,9,0]}
 function create(el,center,o={}){
  const dk=o.dark??dark()
    const map=new maplibregl.Map({container:el,locale:{'Map.Title':'Karte. Pfeiltasten verschieben, Plus und Minus zoomen'},style:'https://tiles.openfreemap.org/styles/'+(dk?'dark':'liberty'),center:[center[1],center[0]],zoom:12.5,pitch:0,attributionControl:false,maxPitch:75,pixelRatio:tier()<2?Math.min(devicePixelRatio||1,1.5):undefined})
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
   map.addLayer({id:'routes-halo',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#fff','line-width':7,'line-opacity':['coalesce',['get','fade'],.9]}})
   map.addLayer({id:'routes',type:'line',source:'routes',layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['get','color'],'line-width':4,'line-opacity':['coalesce',['get','fade'],1]}})
   map.addLayer({id:'run',type:'line',source:'run',filter:['==','$type','LineString'],layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#ff7a3d','line-width':4,'line-opacity':.55}})
   // Kometenschweif: leuchtende Spitze, die nach hinten ausblendet
   if(tier()>1)map.addLayer({id:'trail-glow',type:'line',source:'trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':20,'line-blur':10,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(240,96,32,0)',1,'rgba(255,122,61,.6)']}})
   map.addLayer({id:'trail',type:'line',source:'trail',layout:{'line-cap':'round','line-join':'round'},paint:{'line-width':8,'line-gradient':['interpolate',['linear'],['line-progress'],0,'rgba(232,80,20,0)',.45,'rgba(240,96,32,.85)',.9,'#ff8a3d',1,'#ffd27a']}})
   map.addLayer({id:'run-dot',type:'circle',source:'run',filter:['==','$type','Point'],paint:{'circle-radius':7,'circle-color':'#ff7a3d','circle-stroke-color':'#fff','circle-stroke-width':3}})
   ok(map)
  }))
  return {map,ready}
 }
 const empty=()=>({type:'FeatureCollection',features:[]})
 const line=(segs,props)=>({type:'Feature',properties:props,geometry:{type:'MultiLineString',coordinates:segs.map(s=>s.map(p=>[p[1],p[0]]))}})
 function bounds(segs){const b=new maplibregl.LngLatBounds();for(const s of segs)for(const p of s)b.extend([p[1],p[0]]);return b}
 function routes(map,list){map.getSource('routes').setData({type:'FeatureCollection',features:list.map((r,i)=>line(r.segs,{color:r.color||COLORS[i%COLORS.length],fade:r.fade??1}))})}
 function heat(map,segs,on){map.getSource('heat').setData({type:'FeatureCollection',features:on?segs.flat().map(p=>({type:'Feature',geometry:{type:'Point',coordinates:[p[1],p[0]]}})):[]});map.setLayoutProperty('heat','visibility',on?'visible':'none')}
 let job=0
 // Spielt die Strecke ab: Linie wächst, optional folgt die Kamera.
 function play(map,segs,{ms=6000,follow=false,onTick}={}){
  const id=++job,pts=segs.flat(),along=[0]
  for(let i=1;i<pts.length;i++)along.push(along[i-1]+metres(pts[i-1],pts[i]))
  const total=along.at(-1)||1,src=map.getSource('run')
  return new Promise(done=>{
   if(calm()){src.setData(empty());onTick?.(1);return done()}
   const t0=performance.now()
   const step=now=>{
    if(id!==job)return done()
    const f=Math.min(1,(now-t0)/ms),d=f*total
    let k=along.findIndex(a=>a>=d);if(k<1)k=1
    const shown=pts.slice(0,k).map(p=>[p[1],p[0]]),head=shown.at(-1)
    src.setData({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'LineString',coordinates:shown.length>1?shown:[head,head]}},{type:'Feature',geometry:{type:'Point',coordinates:head}}]})
    const tl=shown.slice(-Math.max(6,Math.round(pts.length*.12)));map.getSource('trail')?.setData(tl.length>1?{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:tl}}:empty())
    if(follow&&head)map.easeTo({center:head,duration:0})
    onTick?.(f)
    if(f<1)requestAnimationFrame(step);else{src.setData(empty());map.getSource('trail')?.setData(empty());done()}
   }
   requestAnimationFrame(step)
  })
 }
 function stop(map){job++;map.getSource('run')?.setData(empty());map.getSource('trail')?.setData(empty())}
 const fly=(map,o)=>calm()?map.jumpTo(o):map.flyTo({...o,duration:2200,essential:true})
 const fit=(map,segs,o={})=>map.fitBounds(bounds(segs),{padding:50,duration:calm()?0:1800,pitch:0,bearing:0,...o})
 const km=m=>(m/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km'
 const dur=s=>{const h=Math.floor(s/3600),m=Math.round(s%3600/60);return h?h+' h '+m+' min':m+' min'}
 return {create,routes,heat,play,stop,fly,fit,metres,km,dur,COLORS,calm,sky,tier}
})()
