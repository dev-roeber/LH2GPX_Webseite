'use strict'
const Core=(()=>{
const day=t=>t!=null?new Date(t).toISOString().slice(0,10):'Undatiert'
function time(v){
 if(v==null||v==='')return null
 const t=typeof v==='number'||/^\d+$/.test(v)?+v:Date.parse(v)
 return Number.isFinite(t)&&Math.abs(t)<8640000000000000?t:null
}
// GPX times are UTC, also when a program leaves out the zone.
const utc=v=>/T[\d:.]+$/.test(v||'')?v+'Z':v
const valid=(lat,lon)=>Number.isFinite(lat)&&Number.isFinite(lon)&&Math.abs(lat)<=90&&Math.abs(lon)<=180
function meters(a,b){
 const r=Math.PI/180
 return 12742000*Math.asin(Math.min(1,Math.sqrt(Math.sin((a[0]-b[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin((a[1]-b[1])*r/2)**2)))
}
function point(obj,t){
 let v=obj?.latLng??obj?.location??obj?.point??obj
 if(v?.latLng)v=v.latLng
 if(!v)return null
 let lat,lon
 if(typeof v==='string'){
  let m=v.replace(/^geo:/i,'').replaceAll('°','').match(/^\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)\s*,\s*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/i)
  if(!m)return null
  lat=+m[1];lon=+m[2]
 }else{
  lat=v.latitudeE7!=null?v.latitudeE7/1e7:v.latE7!=null?v.latE7/1e7:v.latitude??v.lat
  lon=v.longitudeE7!=null?v.longitudeE7/1e7:v.lngE7!=null?v.lngE7/1e7:v.longitude??v.lng??v.lon
 }
 if(!valid(lat,lon))return null
 return [lat,lon,time(t),Number.isFinite(v.altitude)?v.altitude:null]
}
function record(kind,pts,name,source,start,end,reported=0,mode=''){
 if(!pts.length)return
 const from=time(start)??pts[0][2],to=time(end)??pts.at(-1)[2]
 let m=0,up=0
 if(kind==='track')for(let i=1;i<pts.length;i++){
  const a=pts[i-1],b=pts[i];m+=meters(a,b)
  if(a[3]!=null&&b[3]!=null)up+=Math.max(0,b[3]-a[3])
 }
 if(kind==='activity'&&Number.isFinite(+reported))m=Math.max(0,+reported)
 return {kind,pts,name:String(name||'').slice(0,240),source,start:from,end:to,day:day(from),m,up,mode:String(mode||'').slice(0,80)}
}
function google(o){
 if(o.position?.LatLng||o.position?.latLng)return point(o.position.LatLng||o.position.latLng,o.position.timestamp??o.timestamp)
 if(o.latitudeE7!=null||o.latE7!=null||o.latitude!=null)return point(o,o.timestamp??o.timestampMs??o.time)
 const a=o.activity||o.activitySegment,v=o.visit||o.placeVisit
 const d=(a||v||o).duration||o,from=time(o.startTime??o.startTimeMs??d.startTime??d.startTimestamp??d.startTimestampMs),to=time(o.endTime??o.endTimeMs??d.endTime??d.endTimestamp??d.endTimestampMs)
 if(Array.isArray(o.timelinePath)){
  let pts=o.timelinePath.map(p=>point(p,p.time??p.timestamp??p.timestampMs??(from!=null&&p.durationMinutesOffsetFromStartTime!=null&&p.durationMinutesOffsetFromStartTime!==''&&Number.isFinite(+p.durationMinutesOffsetFromStartTime)?from+60000*Number(p.durationMinutesOffsetFromStartTime):null))).filter(Boolean)
  return record('track',pts,'Zeitachsenpfad','Google',from,to)
 }
 if(v){
  let loc=v.topCandidate?.placeLocation||v.location||v.placeLocation||v.topCandidate?.location,p=point(loc,from)
  if(p)return record('visit',[p],loc?.name||v.topCandidate?.semanticType||loc?.address||'Aufenthalt','Google',from,to)
 }
 if(a){
  let mode=a.topCandidate?.type||a.activityType||a.activities?.[0]?.activityType||''
  const detailed=a.simplifiedRawPath?.points||a.waypointPath?.waypoints
  if(Array.isArray(detailed)){
   const pts=detailed.map(p=>point(p,p.timestamp??p.timestampMs??p.time)).filter(Boolean)
   if(pts.length>1)return record('track',pts,'Aktivitätspfad','Google',from,to,0,mode)
  }
  const pts=[point(a.start||a.startLocation,from),point(a.end||a.endLocation,to)].filter(Boolean)
  return record('activity',pts,mode||'Aktivität','Google',from,to,a.distanceMeters??a.distance??a.distanceInMeters,mode||'Aktivität')
 }

}
function gpx(text){
 if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML-Deklaration nicht unterstützt.')
 const doc=new DOMParser().parseFromString(text,'application/xml')
 if(doc.documentElement.localName!=='gpx'||doc.getElementsByTagName('parsererror').length)throw Error('GPX ist ungültig.')
 const out=[],children=(p,n)=>[...p.children].filter(e=>e.localName===n),value=(p,n)=>children(p,n)[0]?.textContent?.trim()
 function parse(p){
  const lat=+(p.getAttribute('lat')?.trim()||NaN),lon=+(p.getAttribute('lon')?.trim()||NaN),e=value(p,'ele')
  if(!valid(lat,lon))throw Error('Ungültige GPS-Koordinaten.')
  return [lat,lon,time(utc(value(p,'time'))),e&&Number.isFinite(+e)?+e:null]
 }
 for(let el of doc.documentElement.children){
  const name=value(el,'name')
  if(el.localName==='wpt')out.push(record('visit',[parse(el)],name||'Wegpunkt','GPX'))
  if(el.localName==='rte')out.push(record('track',children(el,'rtept').map(parse),name||'Route','GPX'))
  if(el.localName==='trk')for(let seg of children(el,'trkseg'))out.push(record('track',children(seg,'trkpt').map(parse),name||'Track','GPX'))
 }
 return out.filter(Boolean)
}
async function hash(r){
 let bytes=new TextEncoder().encode(JSON.stringify([r.kind,r.start,r.end,r.pts,r.kind==='activity'?r.m:0,r.kind==='visit'?r.name:'']))
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')
}
function summary(list){
 const days=new Map()
 for(const r of list){
  if(!days.has(r.day))days.set(r.day,{day:r.day,items:[],m:0,up:0,visits:0,rejected:0,seconds:0})
  days.get(r.day).items.push(r)
 }
 for(let d of days.values()){
  const ok=r=>!(r.end>r.start&&r.start!=null&&r.m*3600/(r.end-r.start)>1200)
  const activities=d.items.some(r=>r.kind==='activity'&&r.m>0&&ok(r))
  for(let r of d.items){
   if(r.kind==='visit'){d.visits++;continue}
   if(!ok(r)){d.rejected++;continue}
   if(activities&&r.source==='Google'&&r.kind==='track')continue
   d.m+=r.m;d.up+=r.up
   if(r.start!=null&&r.end>r.start)d.seconds+=(r.end-r.start)/1000
  }
 }
 return [...days.values()].sort((a,b)=>b.day.localeCompare(a.day))
}
// Conservative great-circle segment/circle intersection. A near-antipodal
// segment has no unique stable shortest arc: suppress it for protected exports.
function crossesZone(a,b,z){
 const center=[z.lat,z.lon],da=meters(a,center),db=meters(b,center),length=meters(a,b)
 if(da<=z.radius||db<=z.radius)return true
 if(!length||Math.min(da,db)>z.radius+length/2)return false
 if(length>Math.PI*6371000-1)return true
 const rad=Math.PI/180,R=6371000
 const bearing=(p,q)=>Math.atan2(Math.sin((q[1]-p[1])*rad)*Math.cos(q[0]*rad),Math.cos(p[0]*rad)*Math.sin(q[0]*rad)-Math.sin(p[0]*rad)*Math.cos(q[0]*rad)*Math.cos((q[1]-p[1])*rad))
 const angle=bearing(a,center)-bearing(a,b),d=da/R
 const cross=Math.asin(Math.max(-1,Math.min(1,Math.sin(d)*Math.sin(angle))))
 const along=Math.atan2(Math.sin(d)*Math.cos(angle),Math.cos(d))
 return along>=0&&along<=length/R&&Math.abs(cross)*R<=z.radius+0.01
}
function exportXML(list,zones=[],radius=0){
 const protect=!!(zones.length||radius),esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/[\x00-\x08\x0b-\x1f]/g,'')
 let visits=[],tracks=[],count=0,dropped=0
 for(const r of list){
  if(r.kind==='activity'){dropped+=r.pts.length;continue}
  const name=protect?'':'<name>'+esc(r.title||r.name)+'</name>'
  let seg=[],parts=[]
  function flush(){if(seg.length>1){parts.push('<trkseg>'+seg.join('')+'</trkseg>');count+=seg.length}else dropped+=seg.length;seg=[]}
  let prev
  for(const p of r.pts){
   if(prev&&prev[2]!=null&&p[2]!=null&&(p[2]-prev[2]>300000||p[2]<prev[2]||p[2]===prev[2]&&(p[0]!==prev[0]||p[1]!==prev[1])))flush()
   if(prev&&(zones.some(z=>crossesZone(prev,p,z))||radius&&[r.pts[0],r.pts.at(-1)].some(v=>crossesZone(prev,p,{lat:v[0],lon:v[1],radius}))))flush()
   prev=p
   if((protect&&r.kind==='visit')||zones.some(z=>meters(p,[z.lat,z.lon])<=z.radius)||(radius&&Math.min(meters(p,r.pts[0]),meters(p,r.pts.at(-1)))<=radius)){dropped++;flush();continue}
   let tag=r.kind==='visit'?'wpt':'trkpt'
   let q='<'+tag+' lat="'+p[0]+'" lon="'+p[1]+'">'+(protect?'':(p[3]!=null?'<ele>'+p[3]+'</ele>':'')+(p[2]!=null?'<time>'+new Date(p[2]).toISOString()+'</time>':''))+(tag==='wpt'?name:'')+'</'+tag+'>'
   if(tag==='wpt'){visits.push(q);count++}else seg.push(q)
  }
  flush();if(parts.length)tracks.push('<trk>'+name+parts.join('')+'</trk>')
 }
 return {count,dropped,protect,xml:'<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="LH2GPX Web" xmlns="http://www.topografix.com/GPX/1/1">'+visits.join('')+tracks.join('')+'</gpx>'}
}
function stitch(rows){
 const out=[],same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1]&&a[2]===b[2]&&a[3]===b[3]
 for(const r of rows){
  const prev=out.at(-1)
  const cont=prev&&r.kind==='track'&&prev.kind==='track'&&same(prev.pts.at(-1),r.pts[0])&&((r.originalId&&r.originalId===prev.originalId)||(r.source==='Google'&&r.name==='Standortverlauf'&&prev.source==='Google'&&prev.name==='Standortverlauf'))
  if(cont){prev.pts.push(...r.pts.slice(1));prev.end=r.end}
  else out.push(r.kind==='track'?{...r,pts:r.pts.slice()}:r)
 }
 return out
}
// Converts the GPX written by exportXML into KML (gx:Track with times) or GeoJSON.
// Works on that known structure only, so it runs in the browser and in node tests.
function convertGPX(xml,format){
 const attr=(t,k)=>(t.match(new RegExp(' '+k+'="([^"]*)"'))||[])[1],tag=(t,k)=>(t.match(new RegExp('<'+k+'>([^<]*)</'+k+'>'))||[])[1]
 const un=s=>s==null?s:s.replaceAll('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&'),xe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const wpts=[...xml.matchAll(/<wpt [^>]*>[\s\S]*?<\/wpt>|<wpt [^>]*\/>/g)].map(m=>m[0]).map(t=>({lat:+attr(t,'lat'),lon:+attr(t,'lon'),name:un(tag(t,'name')),time:tag(t,'time'),ele:tag(t,'ele')}))
 const trks=[...xml.matchAll(/<trk>([\s\S]*?)<\/trk>/g)].map(m=>({name:un(tag(m[1].split('<trkseg>')[0],'name')),segs:[...m[1].matchAll(/<trkseg>([\s\S]*?)<\/trkseg>/g)].map(s=>[...s[1].matchAll(/<trkpt [^>]*>[\s\S]*?<\/trkpt>|<trkpt [^>]*\/>/g)].map(q=>q[0]).map(t=>({lat:+attr(t,'lat'),lon:+attr(t,'lon'),ele:tag(t,'ele'),time:tag(t,'time')})))}))
 const c=p=>[p.lon,p.lat,...(p.ele!=null?[+p.ele]:[])]
 if(format==='geojson'){
  const features=[...wpts.map(p=>({type:'Feature',properties:{...(p.name?{name:p.name}:{}),...(p.time?{time:p.time}:{})},geometry:{type:'Point',coordinates:c(p)}})),
   ...trks.map(t=>({type:'Feature',properties:{...(t.name?{name:t.name}:{}),coordTimes:t.segs.map(s=>s.map(p=>p.time??null))},geometry:{type:'MultiLineString',coordinates:t.segs.map(s=>s.map(c))}}))]
  return JSON.stringify({type:'FeatureCollection',features})
 }
 const pm=p=>'<Placemark>'+(p.name?'<name>'+xe(p.name)+'</name>':'')+(p.time?'<TimeStamp><when>'+p.time+'</when></TimeStamp>':'')+'<Point><coordinates>'+c(p).join(',')+'</coordinates></Point></Placemark>'
 const seg=s=>s.every(p=>p.time)?'<gx:Track>'+s.map(p=>'<when>'+p.time+'</when>').join('')+s.map(p=>'<gx:coord>'+c(p).join(' ')+'</gx:coord>').join('')+'</gx:Track>':'<LineString><coordinates>'+s.map(p=>c(p).join(',')).join(' ')+'</coordinates></LineString>'
 return '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2" xmlns:gx="http://www.google.com/kml/ext/2.2"><Document><name>LH2GPX</name>'+wpts.map(pm).join('')+trks.map(t=>'<Placemark>'+(t.name?'<name>'+xe(t.name)+'</name>':'')+'<MultiGeometry>'+t.segs.map(seg).join('')+'</MultiGeometry></Placemark>').join('')+'</Document></kml>'
}
/* Sonnenstand: Höhe über dem Horizont und Himmelsrichtung in Grad (Norden 0, Osten 90). Auf etwa ein halbes Grad genau. */
function solar(t){
 const rad=Math.PI/180,n=t/864e5+2440587.5-2451545,L=(280.46+.9856474*n)%360,g=((357.528+.9856003*n)%360)*rad
 const lam=(L+1.915*Math.sin(g)+.02*Math.sin(2*g))*rad,eps=23.439*rad
 const dec=Math.asin(Math.sin(eps)*Math.sin(lam)),ra=Math.atan2(Math.cos(eps)*Math.sin(lam),Math.cos(lam))
 return {rad,dec,ra,gmst:(18.697374558+24.06570982441908*n)%24}
}
// Ort, über dem die Sonne gerade senkrecht steht: [Breite, Länge]
function overhead(t){const {rad,dec,ra,gmst}=solar(t);return [dec/rad,((ra/rad-gmst*15)%360+540)%360-180]}
function sun(t,lat,lon){
 const {rad,dec,ra,gmst}=solar(t),H=(gmst*15+lon)*rad-ra,f=lat*rad
 const alt=Math.asin(Math.sin(f)*Math.sin(dec)+Math.cos(f)*Math.cos(dec)*Math.cos(H))
 const az=Math.atan2(Math.sin(H),Math.cos(H)*Math.sin(f)-Math.tan(dec)*Math.cos(f))
 return {alt:alt/rad,az:(az/rad+180)%360}
}
return {record,point,google,gpx,hash,meters,summary,exportXML,convertGPX,stitch,valid,day,time,crossesZone,sun,overhead}
})()
if(typeof module!=='undefined')module.exports=Core
