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
 function timeline(pts){
  let timed=pts.length>1&&pts.every((p,i)=>p[2]!=null&&(!i||pts[i-1][2]<=p[2]))&&pts.at(-1)[2]>pts[0][2]
  let d=[0],gaps=0
  for(let i=1;i<pts.length;i++){
   let hole=gap(pts[i-1],pts[i]);if(hole)gaps++
   d.push(d[i-1]+(hole?0:c.meters(pts[i-1],pts[i])))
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
  const pts=r.pts
  let gaps=0,m=0,up=0,down=0,moving=0,top=0,lo=null,hi=null,anomalies=0
  for(let i=0;i<pts.length;i++){
   const p=pts[i],a=pts[i-1]
   if(p[3]!=null){lo=Math.min(lo??p[3],p[3]);hi=Math.max(hi??p[3],p[3])}
   if(!a||r.kind!=='track')continue
   if(gap(a,p)){gaps++;continue}
   const meters=c.meters(a,p),secs=a[2]!=null&&p[2]!=null?(p[2]-a[2])/1000:0
   if(secs>0&&meters/secs>1200/3.6){anomalies++;continue}
   m+=meters
   if(secs>0&&meters/secs>.4){moving+=secs;top=Math.max(top,meters/secs*3.6)}
   if(p[3]!=null&&a[3]!=null){up+=Math.max(0,p[3]-a[3]);down+=Math.max(0,a[3]-p[3])}
  }
  return {...r,m:r.kind==='track'?m:r.m,up,down,gaps,anomalies,moving,top,lo,hi,count:pts.length}
 }
 function summarize(rs){
  let total=0,time=0,up=0,down=0,visits=0,gaps=0,suspects=0,untimed=0,modes={},moving=0
  const acceptable=r=>!(r.end!=null&&r.start!=null&&(r.end<r.start||r.end>r.start&&r.m*3600/(r.end-r.start)>1200))
  const detailed=rs.some(r=>r.kind==='track'&&r.source==='Google'&&r.name!=='Standortverlauf'&&r.m>0&&acceptable(r))
  const activity=rs.some(r=>r.kind==='activity'&&r.m>0&&acceptable(r))
  for(let r of rs){
   if(r.kind==='visit'){visits++;continue}
   gaps+=r.gaps||0;suspects+=r.anomalies||0
   if(!acceptable(r)){suspects++;continue}
   if(r.start==null||r.end==null)untimed++
   if(detailed&&r.source==='Google'&&r.name==='Standortverlauf')continue
   up+=r.up;down+=r.down||0;moving+=r.moving||0
   if(activity&&r.kind==='track'&&r.source==='Google')continue
   const secs=r.start!=null&&r.end>r.start?(r.end-r.start)/1000:0
   time+=secs;total+=r.m
   let key='m:'+(r.mode||r.source),v=modes[key]??={m:0,n:0,seconds:0};v.m+=r.m;v.n++;v.seconds+=secs
  }
  return {day:rs[0].day,m:total,seconds:time,visits,up,down,moving,gaps,rejected:suspects,untimed,modes}
 }
 function adapt(memory,threads,pressure=false){
  if(pressure||memory<=4||threads<=4)return {points:6000,entries:96,delay:35,budget:20000}
  return {points:25000,entries:320,delay:4,budget:75000}
 }
 return {wrap,spans,gap,timeline,quality,metrics,summarize,adapt}
})()
if(typeof module!=='undefined')module.exports=Engine
