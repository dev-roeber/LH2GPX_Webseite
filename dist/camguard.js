'use strict'
// MapLibre supplies the proposed camera metrics before it draws a movement frame.
// Keep the target fixed and raise the eye, first with pitch, then with zoom.
const CamGuard=(()=>{
 const rad=Math.PI/180
 function correction(view,ground,roof){
  const {center,pitch,bearing,zoom,cameraToCenterDistance,pixelsPerMeter}=view
  const distance=cameraToCenterDistance/pixelsPerMeter
  if(!center||zoom<11||pitch<1||!(distance>0)||!Number.isFinite(distance))return {}
  const lat=center.lat,lng=center.lng,scale=Math.max(.02,Math.cos(lat*rad))
  const base=ground([lng,lat])??view.elevation??0
  let safePitch=pitch,required=0
  // Re-evaluate the ground when lifting the camera changes its footprint.
  for(let pass=0;pass<4;pass++){
   const offset=distance*Math.sin(safePitch*rad)
   required=roof+18
   for(const f of [.35,.6,.8,1]){
    const x=lng-Math.sin(bearing*rad)*offset*f/(111320*scale)
    const y=lat-Math.cos(bearing*rad)*offset*f/111320
    const h=ground([((x+540)%360+360)%360-180,Math.max(-85,Math.min(85,y))])
    if(Number.isFinite(h))required=Math.max(required,(h-base+roof+12)/f)
   }
   if(distance*Math.cos(safePitch*rad)>=required)return safePitch===pitch?{}:{pitch:safePitch}
   safePitch=Math.min(safePitch,Math.acos(Math.min(1,required/distance))/rad)
  }
  return {pitch:0,zoom:Math.min(zoom,zoom-Math.log2(Math.max(1,required/distance)))}
 }
 function install(map){
  if(!map.setTransformCameraUpdate)return
  let next=0,roof=0
  map.setTransformCameraUpdate(view=>{
   if(view.zoom<11||view.pitch<1)return {}
   try{
    const now=performance.now()
    if(now>=next){
     next=now+200
     roof=0
     for(const id of ['b3d','local-roofs']){
      const layer=map.getLayer(id)
      if(!layer||map.getLayoutProperty(id,'visibility')==='none')continue
      // Source tiles also contain buildings just behind the visible viewport.
      roof=Math.max(roof,32)
      const opts=layer['source-layer']?{sourceLayer:layer['source-layer']}:{}
      for(const feature of map.querySourceFeatures(layer.source,opts)){
       const h=Number(feature.properties?.render_height)
       if(Number.isFinite(h))roof=Math.max(roof,h)
      }
     }
    }
    const terrain=map.getTerrain()
    return correction(view,p=>terrain?map.queryTerrainElevation(p):null,roof)
   }catch{return {pitch:Math.min(view.pitch,45),zoom:Math.min(view.zoom,16)}}
  })
 }
 return {correction,install}
})()
if(typeof module!=='undefined')module.exports=CamGuard
