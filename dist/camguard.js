'use strict'
// MapLibre supplies the proposed camera metrics before it draws a movement frame.
// Keep the target fixed and raise the eye above terrain (with exaggeration) and
// local buildings along the camera ray — first with pitch, then with zoom.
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
 function localRoof(boxes,lng,lat,padDeg){
  let h=0
  for(let i=0;i<boxes.length;i++){
   const b=boxes[i]
   if(lng>=b[0]-padDeg&&lng<=b[2]+padDeg&&lat>=b[1]-padDeg&&lat<=b[3]+padDeg){
    if(b[4]>h)h=b[4]
   }
  }
  return h
 }
 function correction(view,ground,roof,opts){
  const {center,pitch,bearing,zoom,cameraToCenterDistance,pixelsPerMeter}=view
  const distance=cameraToCenterDistance/pixelsPerMeter
  if(!center||zoom<11||pitch<1||!(distance>0)||!Number.isFinite(distance))return {}
  const exag=Math.max(1,Number(opts?.exaggeration)||1)
  const lat=center.lat,lng=center.lng,scale=Math.max(.02,Math.cos(lat*rad))
  const rawBase=ground([lng,lat])
  const base=(Number.isFinite(rawBase)?rawBase:view.elevation??0)*exag
  const roofAt=typeof roof==='function'?roof:()=>Number(roof)||0
  const baseRoof=Math.max(0,Number(roofAt([lng,lat]))||0)
  let safePitch=pitch,required=0
  // Re-evaluate terrain and local building footprints when lifting the camera.
  for(let pass=0;pass<4;pass++){
   const offset=distance*Math.sin(safePitch*rad)
   required=baseRoof+18
   for(const f of RAYS){
    const x=((lng-Math.sin(bearing*rad)*offset*f/(111320*scale)+540)%360+360)%360-180
    const y=Math.max(-85,Math.min(85,lat-Math.cos(bearing*rad)*offset*f/111320))
    const rawH=ground([x,y])
    const localB=Math.max(0,Number(roofAt([x,y]))||0)
    const h=Number.isFinite(rawH)?rawH*exag:base
    required=Math.max(required,(h-base+localB+12)/f)
   }
   if(distance*Math.cos(safePitch*rad)>=required)return safePitch===pitch?{}:{pitch:safePitch}
   safePitch=Math.min(safePitch,Math.acos(Math.min(1,required/distance))/rad)
  }
  return {pitch:0,zoom:Math.min(zoom,zoom-Math.log2(Math.max(1,required/distance)))}
 }
 function install(map){
  if(!map.setTransformCameraUpdate)return
  let next=0,boxes=[],fallbackRoof=0
  map.setTransformCameraUpdate(view=>{
   if(view.zoom<11||view.pitch<1)return {}
   try{
    const now=performance.now()
    if(now>=next){
     next=now+200
     boxes=[];fallbackRoof=0
     for(const id of ['b3d','local-roofs']){
      const layer=map.getLayer(id)
      if(!layer||map.getLayoutProperty(id,'visibility')==='none')continue
      const opts=layer['source-layer']?{sourceLayer:layer['source-layer']}:{}
      for(const feature of map.querySourceFeatures(layer.source,opts)){
       const h=featureHeight(feature.properties)
       if(!(h>0))continue
       const box=geometryBox(feature.geometry)
       if(box)boxes.push([box[0],box[1],box[2],box[3],h])
       else if(h>fallbackRoof)fallbackRoof=h
      }
     }
     if(typeof Lod2==='object')boxes.push(...Lod2.obstacles(),...OsmHouses.obstacles())
    }
    const terrain=map.getTerrain()
        const padDeg=35/111320
    // Lädt das Gelände noch, steht die Mitte auf genau 0 m, während Nachbarkacheln schon Berge zeigen. Dann nicht kippen.
    const c=view.center,yaw=view.bearing*rad,off=view.cameraToCenterDistance/view.pixelsPerMeter*Math.sin(view.pitch*rad)/111320
    if(terrain&&map.queryTerrainElevation(c)===0&&RAYS.some(f=>map.queryTerrainElevation([c.lng-Math.sin(yaw)*off*f/Math.max(.02,Math.cos(c.lat*rad)),c.lat-Math.cos(yaw)*off*f])>300))return {}
    const roofFn=boxes.length
     ?([x,y])=>Math.max(fallbackRoof,localRoof(boxes,x,y,padDeg))
     :fallbackRoof
    // MapLibre v6 liefert die Höhe schon mit Überhöhung, daher hier nicht noch einmal verstärken.
    return correction(view,p=>terrain?map.queryTerrainElevation(p):null,roofFn,{exaggeration:1})
   }catch{return {pitch:Math.min(view.pitch,45),zoom:Math.min(view.zoom,16)}}
  })
 }
 return {correction,install,featureHeight}
})()
if(typeof module!=='undefined')module.exports=CamGuard
