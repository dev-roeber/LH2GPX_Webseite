'use strict'
// MapLibre supplies the proposed camera metrics before it draws a movement frame.
// Keep the target fixed and raise the eye above terrain (with exaggeration) along the camera ray and above
// the building it would stand in: first with pitch, then by moving back. Changes glide, they never jump.
const CamGuard=(()=>{
 const rad=Math.PI/180
 const RAYS=[.15,.35,.6,.8,1]
 function featureHeight(props){
  if(!props)return 0
  for(const key of ['render_height','height','measuredHeight']){
   const v=Number(props[key])
   if(Number.isFinite(v)&&v>0)return v
  }
  const lv=Number(props['building:levels']??props.levels)
  return Number.isFinite(lv)&&lv>0?lv*3.2:0
 }
 function geometryBox(geom){
  if(!geom||!geom.coordinates)return null
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity
  const walk=c=>{
   if(!Array.isArray(c))return
   if(typeof c[0]==='number'&&typeof c[1]==='number'){
    if(c[0]<minX)minX=c[0];if(c[0]>maxX)maxX=c[0]
    if(c[1]<minY)minY=c[1];if(c[1]>maxY)maxY=c[1]
   }else{for(const item of c)walk(item)}
  }
  walk(geom.coordinates)
  return minX<=maxX?[minX,minY,maxX,maxY]:null
 }
 /* Häuser in Zellen von etwa 200 m, damit je Bild nur die Nachbarschaft geprüft wird. */
 const CELL=.002,PAD=8/111320
 function grid(boxes){
  const cells=new Map()
  for(const b of boxes){
   if(!(b[4]>0))continue
   const x1=Math.floor((b[2]+2*PAD)/CELL),y1=Math.floor((b[3]+PAD)/CELL),x0=Math.floor((b[0]-2*PAD)/CELL),y0=Math.floor((b[1]-PAD)/CELL)
   if(x1-x0>20||y1-y0>20)continue
   for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){const k=x+':'+y,l=cells.get(k);l?l.push(b):cells.set(k,[b])}
  }
  return ([lng,lat])=>{
   let h=0;const padX=PAD/Math.max(.05,Math.cos(lat*rad))
   for(const b of cells.get(Math.floor(lng/CELL)+':'+Math.floor(lat/CELL))||[])if(b[4]>h&&lng>=b[0]-padX&&lng<=b[2]+padX&&lat>=b[1]-PAD&&lat<=b[3]+PAD)h=b[4]
   return h
  }
 }
 /* Wie hoch muss das Auge? Gelände zählt auf der ganzen Sichtlinie, Häuser nur am Auge: Es darf nicht in einem Haus
    stecken, aber ein Turm am Ziel oder dazwischen ist kein Grund, in die Draufsicht zu kippen.
    Erst steiler schauen, aber höchstens bis FLOOR. Reicht das nicht, weicht das Auge nach hinten aus (zoom). */
 const FLOOR=38,BACK=2.5
 function correction(view,ground,roof,opts){
  const {center,pitch,bearing,zoom,cameraToCenterDistance,pixelsPerMeter}=view
  const distance=cameraToCenterDistance/pixelsPerMeter
  if(!center||zoom<11||pitch<1||!(distance>0)||!Number.isFinite(distance))return {}
  const exag=Math.max(1,Number(opts?.exaggeration)||1),rays=opts?.rays||RAYS,gap=opts?.gap??12
  const lat=center.lat,lng=center.lng,scale=Math.max(.02,Math.cos(lat*rad))
  const rawBase=ground([lng,lat])
  const base=(Number.isFinite(rawBase)?rawBase:view.elevation??0)*exag
  const roofAt=typeof roof==='function'?roof:()=>Number(roof)||0
  const need=(d,p)=>{
   const offset=d*Math.sin(p*rad);let required=opts?.rays?0:18
   for(const f of rays){
    const x=((lng-Math.sin(bearing*rad)*offset*f/(111320*scale)+540)%360+360)%360-180
    const y=Math.max(-85,Math.min(85,lat-Math.cos(bearing*rad)*offset*f/111320))
    const rawH=ground([x,y]),h=Number.isFinite(rawH)?rawH*exag:base
    required=Math.max(required,(h-base+(f===1?Math.max(0,Number(roofAt([x,y]))||0):0)+gap)/f)
   }
   return required
  }
  const fits=(d,p)=>d*Math.cos(p*rad)>=need(d,p)-1e-6
  if(fits(distance,pitch))return {}
  // Der flachste sichere Blick: in kleinen Schritten, denn hinter einem Haus kann schon ein flacherer Winkel frei sein.
  const low=Math.min(pitch,FLOOR)
  for(let p=pitch-1;p>low;p-=1)if(fits(distance,p))return {pitch:p}
  if(fits(distance,low))return {pitch:low}
  for(let back=.05;back<=BACK;back+=.05)if(fits(distance*2**back,low))return {pitch:low,zoom:zoom-back}
  return {pitch:0,zoom:Math.min(zoom,zoom-Math.log2(Math.max(1,need(distance,0)/distance)))}
 }
 /* Ausgleich über die Zeit: schnell ausweichen, langsam zurück. So gibt es keinen Sprung, wenn ein Haus beginnt oder endet. */
 const glide=(from,to,dt)=>to+(from-to)*Math.exp(-dt/(Math.abs(to)>Math.abs(from)?.28:1.1))
 function install(map){
  if(!map.setTransformCameraUpdate)return
  let roof=()=>0,wait=0,cost=0,settle=0,last=null,moved=false,at=0,lift={pitch:0,zoom:0}
  const shown=id=>{const l=map.getLayer(id);return l&&map.getLayoutProperty(id,'visibility')!=='none'?l:null}
  /* Häuser nur einlesen, wenn neue Kacheln da sind, nie im Kamerabild selbst: Das kostet bei tausenden Häusern spürbar Zeit. */
  function read(){
   wait=0;if(map.getZoom()<13||map.getPitch()<1){roof=()=>0;return}
   if(map.isMoving()&&at&&performance.now()-at<Math.max(1500,cost*80))return later()
   try{
    at=performance.now();const boxes=[]
    if(typeof Lod2==='object')boxes.push(...Lod2.obstacles(),...OsmHouses.obstacles())
    for(const id of typeof OsmHouses==='object'&&OsmHouses.obstacles().length?['local-roofs']:['b3d','local-roofs']){
     const layer=shown(id);if(!layer)continue
     for(const feature of map.querySourceFeatures(layer.source,{sourceLayer:layer.sourceLayer||layer['source-layer']})){
      const h=featureHeight(feature.properties),box=h>12?geometryBox(feature.geometry):null
      if(box)boxes.push([...box,h])
     }
    }
    roof=grid(boxes);cost=performance.now()-at
   }catch{roof=()=>0}
  }
  const later=()=>{wait||=setTimeout(read,400)}
  map.on('sourcedata',e=>{if(e.tile||e.sourceDataType==='idle')later()});map.on('idle',()=>{if(!at||performance.now()-at>3000)later()});map.on('remove',()=>{clearTimeout(wait);clearTimeout(settle)})
  map.on('moveend',()=>{moved=true;if(!last||map.isMoving())return
   // Stand die Kamera vor dem Ende des Ausweichens still (Sprung ans Ziel), gleitet sie den Rest nach.
   clearTimeout(settle);if(Math.abs(last.left)>.8)settle=setTimeout(()=>{if(!map.isMoving())map.easeTo({pitch:last.pitch,zoom:last.zoom,duration:450},{refit:true})},160)})
  map.setTransformCameraUpdate(view=>{
   clearTimeout(settle)
   if(view.zoom<11||view.pitch<1){last=null;lift={pitch:0,zoom:0};return {}}
   try{
    const terrain=map.getTerrain()
    // Lädt das Gelände noch, steht die Mitte auf genau 0 m, während Nachbarkacheln schon Berge zeigen. Dann nicht kippen.
    const c=view.center,yaw=view.bearing*rad,off=view.cameraToCenterDistance/view.pixelsPerMeter*Math.sin(view.pitch*rad)/111320
    if(terrain&&map.queryTerrainElevation(c)===0&&RAYS.some(f=>map.queryTerrainElevation([c.lng-Math.sin(yaw)*off*f/Math.max(.02,Math.cos(c.lat*rad)),c.lat-Math.cos(yaw)*off*f])>300))return {}
    // MapLibre v6 liefert die Höhe schon mit Überhöhung, daher hier nicht noch einmal verstärken.
    const ground=p=>terrain?map.queryTerrainElevation(p):null,full=correction(view,ground,roof)
    const to={pitch:(full.pitch??view.pitch)-view.pitch,zoom:(full.zoom??view.zoom)-view.zoom}
    const now=performance.now(),dt=last?Math.min(.1,Math.max(0,(now-last.now)/1000)):.016
    // Nach dem Ende einer Bewegung steckt das Ausweichen schon in der Kamera; ab da zählt es nicht doppelt.
    if(moved&&last&&Math.abs(view.pitch-last.out.pitch)<.01&&Math.abs(view.zoom-last.out.zoom)<.001)lift={pitch:0,zoom:0}
    moved=false
    lift={pitch:glide(lift.pitch,to.pitch,dt),zoom:glide(lift.zoom,to.zoom,dt)}
    if(Math.abs(lift.pitch)<.02)lift.pitch=0;if(Math.abs(lift.zoom)<.001)lift.zoom=0
    let pitch=Math.max(0,view.pitch+lift.pitch),zoom=view.zoom+lift.zoom
    // Nur im Berg selbst wird sofort ausgewichen: Von unten durch den Boden zu schauen wäre schlimmer als ein Ruck.
    const grow=2**(view.zoom-zoom),hard=correction({...view,pitch,zoom,cameraToCenterDistance:view.cameraToCenterDistance*grow},ground,0,{rays:[1],gap:4})
    if(hard.pitch!==undefined){pitch=hard.pitch;lift.pitch=pitch-view.pitch}
    if(hard.zoom!==undefined){zoom=hard.zoom;lift.zoom=zoom-view.zoom}
    last={now,out:{pitch,zoom},pitch:view.pitch+to.pitch,zoom:view.zoom+to.zoom,left:Math.max(view.pitch+to.pitch>=pitch?0:pitch-view.pitch-to.pitch,(zoom-view.zoom-to.zoom)*20)}
    return pitch===view.pitch&&zoom===view.zoom?{}:{pitch,zoom}
   }catch{return {}}
  })
 }
 return {correction,install,featureHeight,grid,glide}
})()
if(typeof module!=='undefined')module.exports=CamGuard
