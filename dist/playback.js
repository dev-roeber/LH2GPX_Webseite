'use strict'
/* LH2GPX · Wiedergabe-Rechnung (Atlas 2.0, A09). Reine Funktionen, ändern nie GPS-Punkte und erfinden keine Werte.
   Playback.pace(series,pts,raff)   Filmzeit u (0…1) ↔ Streckenzeit f (0…1). raff: lange Aufenthalte und Lücken laufen schneller
   Playback.speeds(series,pts)      Tempo je Punkt in km/h aus echten Zeiten und Strecken, sonst null
   Playback.lines(...)              gespielter Abschnitt, an GPS-Lücken getrennt
   Playback.plan(opts)              fester Bildplan für den Film: Anflug, Fahrt, Rückblick */
const Playback=(()=>{
 const E=typeof Engine==='object'?Engine:typeof require==='function'?require('./engine.js'):null
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
 const STOP_MS=180000,STOP_M=40 // ab 3 Minuten im Umkreis von 40 m zählt es als Aufenthalt
 const far=(a,b)=>{const r=Math.PI/180,x=E.wrap(b[1]-a[1])*r*Math.cos((a[0]+b[0])*r/2),y=(b[0]-a[0])*r;return Math.hypot(x,y)*6371008}
 function stops(series,pts){
  const out=[];if(!series.timed)return out
  for(let i=0;i<pts.length-1;){
   let j=i;while(j+1<pts.length&&!E.gap(pts[j],pts[j+1])&&far(pts[i],pts[j+1])<=STOP_M)j++
   if(pts[j][2]-pts[i][2]>=STOP_MS){out.push({from:pts[i][2],to:pts[j][2],gap:false});i=j;continue}
   if(E.gap(pts[i],pts[i+1])&&pts[i+1][2]-pts[i][2]>=STOP_MS)out.push({from:pts[i][2],to:pts[i+1][2],gap:true})
   i++
  }
  return out
 }
 // Pausen zum Anzeigen: Aufenthalte ab min, ohne GPS-Lücken, die längsten zuerst. p ist ein echter Punkt nahe der Mitte.
 function pauses(series,pts,min=300000,limit=40){
  const mid=(a,b,i)=>{let lo=a,hi=b;while(lo<hi){const m=(lo+hi)>>1;if(pts[m][i]<(pts[a][i]+pts[b][i])/2)lo=m+1;else hi=m}return lo}
  return stops(series,pts).filter(s=>!s.gap&&s.to-s.from>=min).sort((a,b)=>b.to-b.from-a.to+a.from).slice(0,limit).map(s=>{
   let a=0,b=pts.length-1;while(a<b){const m=(a+b)>>1;if(pts[m][2]<s.from)a=m+1;else b=m}
   let e=a;while(e+1<pts.length&&pts[e+1][2]<=s.to)e++
   return {...s,ms:s.to-s.from,p:pts[mid(a,e,2)]}})
 }
 const same={f:u=>clamp(u,0,1),u:f=>clamp(f,0,1),stops:[],at:()=>null}
 function pace(series,pts,raff=true){
  const list=raff?stops(series,pts):[];if(!list.length)return same
  const t0=pts[0][2],total=series.duration,rest=list.reduce((a,s)=>a+s.to-s.from,0),moving=total-rest
  if(moving<=0)return same
  const cap=Math.min(moving*.012,moving*.2/list.length),knots=[[0,0]];let t=0,w=0
  for(const s of list){const a=s.from-t0,b=s.to-t0;w+=a-t;knots.push([a,w]);w+=Math.min(b-a,cap);knots.push([b,w]);t=b}
  w+=total-t;knots.push([total,w])
  const k=knots.map(([a,b])=>[a/total,b/w])
  const map=(v,x,y)=>{v=clamp(v,0,1);let lo=0,hi=k.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(k[m][x]<=v)lo=m;else hi=m}
   const d=k[hi][x]-k[lo][x];return d>0?k[lo][y]+(k[hi][y]-k[lo][y])*(v-k[lo][x])/d:k[hi][y]}
  return {f:u=>map(u,1,0),u:f=>map(f,0,1),stops:list,at(f){const t=t0+clamp(f,0,1)*total;return list.find(s=>t>s.from&&t<s.to&&s.to-s.from>cap)||null}}
 }
 function speeds(series,pts,half=15000){
  if(!series.timed)return pts.map(()=>null)
  const part=[0];for(let i=1;i<pts.length;i++)part[i]=part[i-1]+(E.gap(pts[i-1],pts[i])?1:0)
  let a=0,b=0
  return pts.map((p,i)=>{
   while(a<i&&(part[a]!==part[i]||p[2]-pts[a][2]>half))a++
   if(b<i)b=i;while(b+1<pts.length&&part[b+1]===part[i]&&pts[b+1][2]-p[2]<=half)b++
   let x=a,y=b;if(x===y){if(x>0&&part[x-1]===part[i])x--;if(y+1<pts.length&&part[y+1]===part[i])y++} // seltene Messung: Nachbarpunkte
   const dt=pts[y][2]-pts[x][2],v=dt>0?(series.d[y]-series.d[x])/dt*3600:null
   return v!=null&&v<=1200?v:null})
 }
 // coords/idx: ausgedünnte Punkte und ihre Nummer im Weg. Zwischen zwei Teilstücken wird keine Linie gezogen.
 function cuts(pts){const out=[];for(let i=1;i<pts.length;i++)if(E.gap(pts[i-1],pts[i]))out.push(i);return out}
 function lines(coords,idx,holes,from,to,here,at=idx[to]){
  const out=[];let part=[],h=0;while(h<holes.length&&holes[h]<=idx[from])h++
  for(let i=from;i<=to;i++){if(h<holes.length&&holes[h]<=idx[i]){if(part.length)out.push(part);part=[];while(h<holes.length&&holes[h]<=idx[i])h++}part.push(coords[i])}
  if(here){if(h<holes.length&&holes[h]<=at){out.push(part);part=[]}part.push(here)}out.push(part)
  return out.filter(p=>p.length>1)
 }
 const SHAPES={wide:[16,9],tall:[9,16],square:[1,1]}
 const size=(shape,res)=>{const [a,b]=SHAPES[shape]||SHAPES.wide,k=res/Math.min(a,b),even=v=>Math.round(v/2)*2;return {w:even(a*k),h:even(b*k)}}
 const crop=(w,h,shape)=>{const [a,b]=SHAPES[shape]||SHAPES.wide,k=Math.min(w/a,h/b);return {w:a*k,h:b*k,x:(w-a*k)/2,y:(h-b*k)/2}}
 function plan({fps=30,secs=20,intro=2.5,outro=3}={}){
  const a=Math.round(intro*fps),m=Math.max(2,Math.round(secs*fps)),z=Math.round(outro*fps),n=a+m+z
  return {n,fps,secs:n/fps,ride:a/fps,frame(i){return i<a?{part:'intro',u:0,k:(i+1)/a}:i<a+m?{part:'ride',u:(i-a)/(m-1),k:1}:{part:'outro',u:1,k:1-(i-a-m+1)/z}},time:i=>i/fps}
 }
 // Fotos einem Weg zuordnen: nach Aufnahmezeit, ohne brauchbare Zeit nach dem nächsten Punkt. Weiter als 300 m weg zählt nicht dazu.
 function match(photos,pts,series){
  const out=[],n=pts.length;if(n<2)return out;const t0=pts[0][2],t1=pts[n-1][2]
  for(const p of photos){
   const here=Number.isFinite(p.lat)&&Number.isFinite(p.lon),t=p.taken?Date.parse(p.taken):NaN;let f=null
   if(series.timed&&Number.isFinite(t)){if(t<t0-3e5||t>t1+3e5)continue;f=clamp((t-t0)/series.duration,0,1);const a=series.at(f).p;if(here&&a&&far(a,[p.lat,p.lon])>300)f=null;else if(here&&!a)f=null}
   else if(series.timed&&p.taken)continue
   if(f==null){if(!here)continue;let best=300,at=-1;for(let i=0;i<n;i++){const d=far(pts[i],[p.lat,p.lon]);if(d<best){best=d;at=i}}if(at<0)continue;f=series.timed?(pts[at][2]-t0)/series.duration:at/(n-1)}
   out.push({id:p.id,f})}
  return out.sort((a,b)=>a.f-b.f)
 }
 // Einblendungen im Film: nacheinander, nie überlappend, höchstens ein Drittel der Filmzeit.
 function shots(us,secs,hold=2.6){
  const max=Math.max(0,Math.floor(secs/3/hold)),pick=us.length>max?Array.from({length:max},(_,i)=>Math.round(i*(us.length-1)/Math.max(1,max-1))):us.map((_,i)=>i),out=pick.map(i=>({i,at:us[i]*secs}))
  for(let k=1;k<out.length;k++)out[k].at=Math.max(out[k].at,out[k-1].at+hold)
  for(let k=out.length-1,end=secs;k>=0;k--){out[k].at=Math.min(out[k].at,end-hold);end=out[k].at}
  return out.map(x=>({...x,to:x.at+hold}))
 }
 return {match,shots,pace,speeds,stops,pauses,cuts,lines,size,crop,plan,SHAPES}
})()
if(typeof module!=='undefined')module.exports=Playback
