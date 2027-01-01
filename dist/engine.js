'use strict'
const Engine=(()=>{
 const c=typeof Core==='undefined'?require('./core.js'):Core
 const gap=(a,b)=>a[2]!=null&&b[2]!=null&&(b[2]-a[2]>300000||b[2]<a[2]||(a[2]===b[2]&&(a[0]!==b[0]||a[1]!==b[1])))
 const wrap=x=>((x+180)%360+360)%360-180
 function spans(pts,origin=pts[0]?.[1]){
  let parts=[],seg=[],lon=origin,prev
  for(const p of pts){
   if(prev&&gap(prev,p)){if(seg.length)parts.push(seg);seg=[];lon=origin}
   lon+=wrap(p[1]-lon);seg.push([p[0],lon]);prev=p
  }
  if(seg.length)parts.push(seg)
  return parts
 }
 /* GPS-Zittern im Stillstand: Bleiben alle Punkte mindestens drei Minuten im Umkreis von 25 m um den ersten, zählen die
    Schritte dazwischen nicht als Strecke. Langsames Gehen bleibt erhalten. Gleiche Regel wie web1.mark_still (Migration 039). */
 function rests(pts){
  const still=new Uint8Array(pts.length),n=pts.length
  for(let a=0;a<n-1;){
   const p=pts[a];if(p[2]==null){a++;continue}
   const kx=111195*Math.cos(p[0]*Math.PI/180);let j=a+1
   while(j<n&&pts[j][2]!=null&&pts[j][2]>=pts[j-1][2]&&(wrap(pts[j][1]-p[1])*kx)**2+((pts[j][0]-p[0])*111195)**2<=625)j++
   if(pts[j-1][2]-p[2]>=180000){still.fill(1,a+1,j);a=j}else a++
  }
  return still
 }
 function timeline(pts){
  let timed=pts.length>1&&pts.every((p,i)=>p[2]!=null&&(!i||pts[i-1][2]<=p[2]))&&pts.at(-1)[2]>pts[0][2]
  let d=[0],gaps=0;const still=rests(pts)
  for(let i=1;i<pts.length;i++){
   let hole=gap(pts[i-1],pts[i]);if(hole)gaps++
   d.push(d[i-1]+(hole||still[i]?0:c.meters(pts[i-1],pts[i])))
  }
  const duration=timed?pts.at(-1)[2]-pts[0][2]:25000
  function at(f){
   let target=timed?pts[0][2]+duration*f:f*(pts.length-1),lo=0,hi=pts.length-1
   while(lo<hi){let mid=Math.ceil((lo+hi)/2);if((timed?pts[mid][2]:mid)<=target)lo=mid;else hi=mid-1}
   const a=pts[lo],b=pts[lo+1]
   if(!b||!timed||target===a[2])return {p:a,m:d[lo],index:lo}
   if(gap(a,b))return {p:null,m:d[lo],hole:true,time:target,index:lo}
   let q=(target-a[2])/(b[2]-a[2])
   return {p:[a[0]+(b[0]-a[0])*q,wrap(a[1]+wrap(b[1]-a[1])*q),target,a[3]!=null&&b[3]!=null?a[3]+(b[3]-a[3])*q:null],m:d[lo]+q*(d[lo+1]-d[lo]),index:lo}
  }
  return {timed,duration,d,gaps,at}
 }
 function quality(a,p,accuracy,now=Date.now()){
  if(!c.valid(p[0],p[1])||!Number.isFinite(accuracy)||accuracy>80||accuracy<0)return 'Genauigkeit'
  if(!Number.isFinite(p[2])||now-p[2]>60000||p[2]>now+10000||a&&p[2]<=a[2])return 'Zeitstempel'
  if(a&&c.meters(a,p)>Math.max(accuracy*3,1200*(p[2]-a[2])/3600))return 'Positionssprung'
  return ''
 }
 function metrics(r){
  const pts=r.pts,still=r.kind==='track'?rests(pts):null
  let gaps=0,m=0,up=0,down=0,moving=0,top=0,lo=null,hi=null,anomalies=0
  for(let i=0;i<pts.length;i++){
   const p=pts[i],a=pts[i-1]
   if(p[3]!=null){lo=Math.min(lo??p[3],p[3]);hi=Math.max(hi??p[3],p[3])}
   if(!a||r.kind!=='track')continue
   if(gap(a,p)){gaps++;continue}
   const meters=c.meters(a,p),secs=a[2]!=null&&p[2]!=null?(p[2]-a[2])/1000:0
   if(secs>0&&meters/secs>1200/3.6){anomalies++;continue}
   if(!still[i])m+=meters
   if(!still[i]&&secs>0&&meters/secs>.4){moving+=secs;top=Math.max(top,meters/secs*3.6)}
   if(p[3]!=null&&a[3]!=null){up+=Math.max(0,p[3]-a[3]);down+=Math.max(0,a[3]-p[3])}
  }
  return {...r,m:r.kind==='track'?m:r.m,up,down,gaps,anomalies,moving,top,lo,hi,count:pts.length}
 }
 // Ratio of a record's time interval not covered by higher-priority
 // sources. Union overlaps first; duration allocation is an approximation.
 function intervalCoverage(rows){
  const spans=rows.filter(o=>o.start!=null&&o.end>o.start).map(o=>[o.start,o.end]).sort((a,b)=>a[0]-b[0]),merged=[]
  for(const [a,b] of spans){const prev=merged.at(-1);if(prev&&a<=prev[1])prev[1]=Math.max(prev[1],b);else merged.push([a,b])}
  let total=0;for(const m of merged){m.push(total);total+=m[1]-m[0]}
  function before(t){
   let lo=0,hi=merged.length
   while(lo<hi){const mid=(lo+hi)>>1;if(merged[mid][0]<t)lo=mid+1;else hi=mid}
   const r=merged[lo-1];return r?r[2]+Math.min(t-r[0],r[1]-r[0]):0
  }
  return r=>r.start!=null&&r.end>r.start?Math.max(0,Math.min(1,1-(before(r.end)-before(r.start))/(r.end-r.start))):1
 }
 function uncovered(r,others){return intervalCoverage(others.filter(o=>o!==r))(r)}
 function summarize(rs){
  let total=0,time=0,up=0,down=0,visits=0,gaps=0,suspects=0,untimed=0,modes={},moving=0,ele=false
  const acceptable=r=>!(r.end!=null&&r.start!=null&&(r.end<r.start||r.end>r.start&&r.m*3600/(r.end-r.start)>1200))
  const detailed=rs.filter(r=>r.kind==='track'&&r.source==='Google'&&r.name!=='Standortverlauf'&&r.m>0&&acceptable(r))
  const activityPath=detailed.filter(r=>r.name==='Aktivitätspfad')
  const activity=rs.filter(r=>r.kind==='activity'&&r.source==='Google'&&r.m>0&&acceptable(r))
  const detailedCoverage=intervalCoverage(detailed),activityPathCoverage=intervalCoverage(activityPath),activityCoverage=intervalCoverage(activity),pathAndActivityCoverage=intervalCoverage([...activityPath,...activity]),allCoverage=intervalCoverage([...detailed,...activity])
  for(let r of rs){
   if(r.kind==='visit'){visits++;continue}
   if(r.lo!=null)ele=true
   gaps+=r.gaps||0;suspects+=r.anomalies||0
   if(!acceptable(r)){suspects++;continue}
   if(r.start==null||r.end==null)untimed++
   const raw=r.kind==='track'&&r.source==='Google'&&r.name==='Standortverlauf'
   const timeline=r.kind==='track'&&r.source==='Google'&&!raw&&r.name!=='Aktivitätspfad'
   const geomRatio=raw?detailedCoverage(r):timeline?activityPathCoverage(r):1
   const ratio=r.kind==='track'&&r.source==='Google'?(raw?allCoverage(r):timeline?pathAndActivityCoverage(r):activityCoverage(r)):1
   up+=r.up*geomRatio;down+=(r.down||0)*geomRatio;moving+=(r.moving||0)*geomRatio
   if(!ratio)continue
   const secs=r.start!=null&&r.end>r.start?(r.end-r.start)/1000*ratio:0
   time+=secs;total+=r.m*ratio
   let key='m:'+(r.mode||r.source),v=modes[key]??={m:0,n:0,seconds:0};v.m+=r.m*ratio;v.n++;v.seconds+=secs
  }
  return {day:rs[0].day,m:total,seconds:time,visits,up,down,moving,gaps,rejected:suspects,untimed,modes,ele}
 }
 const formats=new Map()
 function calendarDay(t,zone='UTC'){
  if(t==null)return 'Undatiert'
  if(zone==='UTC')return c.day(t)
  if(!formats.has(zone))formats.set(zone,new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}))
  const parts=Object.fromEntries(formats.get(zone).formatToParts(new Date(t)).map(p=>[p.type,p.value]))
  return parts.year+'-'+parts.month+'-'+parts.day
 }
 function midnight(a,b,zone){
  const day=calendarDay(a,zone)
  let lo=a,hi=b
  while(hi-lo>1){let m=Math.floor((lo+hi)/2);if(calendarDay(m,zone)===day)lo=m;else hi=m}
  return hi
 }
 function splitTrack(r,zone='UTC'){
  if(r.kind!=='track'||!r.pts.length)return [{...r,day:calendarDay(r.start,zone)}]
  const groups=[];let pts=[r.pts[0]],day=calendarDay(r.pts[0][2],zone)
  function flush(){if(pts.length){const v=metrics(c.record(pts.length===1?'visit':'track',pts,r.name,r.source,null,null,0,r.mode));v.day=day;groups.push(v)}}
  for(let i=1;i<r.pts.length;i++){
   const a=r.pts[i-1],b=r.pts[i],next=calendarDay(b[2],zone)
   if(next!==day){
    if(a[2]!=null&&b[2]>a[2]&&!gap(a,b)){
     const t=midnight(a[2],b[2],zone),f=(t-a[2])/(b[2]-a[2])
     const p=[a[0]+(b[0]-a[0])*f,wrap(a[1]+wrap(b[1]-a[1])*f),t,a[3]!=null&&b[3]!=null?a[3]+(b[3]-a[3])*f:null]
     pts.push(p);flush();pts=[p];if(t!==b[2])pts.push(b)
    }else{flush();pts=[b]}
    day=next
   }else pts.push(b)
  }
  flush()
  // Keep singleton track slices as tracks, not synthetic visits.
  return groups.map((v,i)=>({...v,kind:r.kind,id:r.id+'-day-'+i,originalId:r.id,packed:false}))
 }
 function spatialIndex(rows,point,size=1){
  const cells=new Map()
  for(const row of rows){const p=point(row);if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))continue
   const y=Math.floor(p[0]/size),x=Math.floor(p[1]/size),key=y+'/'+x
   if(!cells.has(key))cells.set(key,{y,x,items:[]})
   cells.get(key).items.push({row,p})
  }
  return {query(s,w,n,e){
   const y0=Math.floor(s/size),y1=Math.floor(n/size),x0=Math.floor(w/size),x1=Math.floor(e/size),out=[]
   const add=c=>{if(c)for(const {row,p} of c.items)if(p[0]>=s&&p[0]<=n&&p[1]>=w&&p[1]<=e)out.push(row)}
   if((y1-y0+1)*(x1-x0+1)<=cells.size*2){for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)add(cells.get(y+'/'+x))}
   else for(const c of cells.values())if(c.y>=y0&&c.y<=y1&&c.x>=x0&&c.x<=x1)add(c)
   return out
  }}
 }
 function adapt(memory,threads,pressure=false){
  if(pressure||memory<=4||threads<=4)return {points:6000,entries:96,delay:35,budget:20000}
  return {points:25000,entries:320,delay:4,budget:75000}
 }
 // MapLibre requires latitudes in [-90,90], including artificial viewport padding.
 function paddedBounds(w,s,e,n,f=.1){
  const clamp=y=>Math.max(-90,Math.min(90,y)),dx=(e-w)*f,dy=(n-s)*f
  return [[w-dx,clamp(s-dy)],[e+dx,clamp(n+dy)]]
 }
 // Smoothed percentage grade per point (clamped to ±30%, respects GPS gaps and missing elevation).
 function grades(pts,opts){
  const n=pts?.length||0
  if(!n)return []
  const minDist=Math.max(8,Number(opts?.minDist)||25),maxGrade=Math.max(5,Number(opts?.maxGrade)||30)
  const d=new Float64Array(n),seg=new Int32Array(n)
  let s=0
  for(let i=1;i<n;i++){
   if(gap(pts[i-1],pts[i])){s++;d[i]=d[i-1]}
   else d[i]=d[i-1]+c.meters(pts[i-1],pts[i])
   seg[i]=s
  }
  const out=new Array(n).fill(null)
  for(let i=0;i<n;i++){
   if(pts[i][3]==null||!Number.isFinite(pts[i][3]))continue
   let lo=i,hi=i
   while(lo>0&&seg[lo-1]===seg[i]&&d[i]-d[lo]<minDist/2)lo--
   while(hi<n-1&&seg[hi+1]===seg[i]&&d[hi]-d[i]<minDist/2)hi++
   while(lo>0&&seg[lo-1]===seg[i]&&d[hi]-d[lo]<minDist)lo--
   while(hi<n-1&&seg[hi+1]===seg[i]&&d[hi]-d[lo]<minDist)hi++
   while(lo<i&&(pts[lo][3]==null||!Number.isFinite(pts[lo][3])))lo++
   while(hi>i&&(pts[hi][3]==null||!Number.isFinite(pts[hi][3])))hi--
   const dd=d[hi]-d[lo]
   if(dd>=8&&pts[lo][3]!=null&&pts[hi][3]!=null){
    const g=((pts[hi][3]-pts[lo][3])/dd)*100
    if(Number.isFinite(g))out[i]=Math.max(-maxGrade,Math.min(maxGrade,g))
   }
  }
  return out
 }
 // Corridor frequency weights per track (1.0 .. 2.6) for emphasizing frequently travelled routes.
 function corridorWeights(tracks,cellDeg=.0012){
  if(!Array.isArray(tracks)||!tracks.length)return []
  const counts=new Map(),perTrack=[]
  for(const t of tracks){
   const pts=t?.pts||[],seen=new Set(),step=Math.max(1,Math.ceil(pts.length/120))
   for(let i=0;i<pts.length;i+=step){
    const p=pts[i];if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))continue
    const key=Math.round(p[0]/cellDeg)+','+Math.round(p[1]/cellDeg)
    if(seen.has(key))continue;seen.add(key)
    counts.set(key,(counts.get(key)||0)+1)
   }
   perTrack.push(seen)
  }
  let maxHit=1;for(const v of counts.values())if(v>maxHit)maxHit=v
  if(maxHit<=1)return tracks.map(()=>1)
  const denom=Math.log(maxHit)
  return perTrack.map(seen=>{
   if(!seen.size)return 1
   let sum=0;for(const key of seen)sum+=counts.get(key)||1
   const avg=sum/seen.size
   return +(1+Math.min(1,Math.log(Math.max(1,avg))/denom)*1.6).toFixed(2)
  })
 }
 return {paddedBounds,wrap,spans,gap,rests,timeline,quality,metrics,summarize,adapt,uncovered,intervalCoverage,calendarDay,splitTrack,spatialIndex,grades,corridorWeights}
})()
if(typeof module!=='undefined')module.exports=Engine
