'use strict'
/* LH2GPX · Rechenteil des Live-Modus, ohne Oberfläche (live.js zeichnet). Punkte sind [Breite, Länge, Zeit in ms, Höhe oder null],
   ein Weg besteht aus Abschnitten. Zittern im Stillstand zählt nicht als Strecke (Engine.rests, gleiche Regel wie auf dem Server). */
const LiveTrack=(()=>{
 const E=typeof Engine==='undefined'?require('./engine.js'):Engine,c=typeof Core==='undefined'?require('./core.js'):Core
 const rad=Math.PI/180
 const bearing=(a,b)=>{const y=Math.sin((b[1]-a[1])*rad)*Math.cos(b[0]*rad),x=Math.cos(a[0]*rad)*Math.sin(b[0]*rad)-Math.sin(a[0]*rad)*Math.cos(b[0]*rad)*Math.cos((b[1]-a[1])*rad);return (Math.atan2(y,x)/rad+360)%360}
 /* Hängt neue Punkte an. Nach mehr als fünf Minuten ohne Punkt beginnt ein neuer Abschnitt. Alte und doppelte Punkte fallen weg. */
 function add(legs,pts){
  let n=0
  for(const p of pts){
   const leg=legs.at(-1),last=leg?.at(-1)
   if(last&&p[2]<=last[2])continue
   if(!last||E.gap(last,p))legs.push([p]);else leg.push(p);n++
  }
  return n
 }
 /* Werte je Punkt: Strecke bis hier, Tempo in m/s (Mittel der letzten 20 bis 90 s), Stillstand. */
 function series(legs){
  const t=[],m=[],v=[],ele=[],still=[],at=[],cut=new Set();let sum=0,secs=0,up=0
  for(const leg of legs){
   const rest=E.rests(leg),base=t.length;cut.add(base)
   for(let i=0;i<leg.length;i++){
    const p=leg[i],q=leg[i-1]
    if(q){if(!rest[i])sum+=c.meters(q,p);secs+=(p[2]-q[2])/1000;if(p[3]!=null&&q[3]!=null&&p[3]>q[3])up+=p[3]-q[3]}
    t.push(p[2]);m.push(sum);ele.push(p[3]??null);still.push(!!rest[i]);at.push(p)
    let k=base+i;while(k>base&&p[2]-t[k]<20000&&p[2]-t[k-1]<=90000)k--
    const dt=(p[2]-t[k])/1000;v.push(rest[i]?0:dt>0?(sum-m[k])/dt:null)
   }
  }
  return {t,m,v,ele,still,at,cut,metres:sum,secs,up}
 }
 /* Richtung der letzten 30 m: Kürzere Stücke zeigen beim Stehen in irgendeine Richtung. */
 function heading(s,i=s.t.length-1,least=30){
  const p=s.at[i];if(!p)return null
  for(let k=i;k>0&&!s.cut.has(k)&&p[2]-s.t[k-1]<600000;k--)if(c.meters(s.at[k-1],p)>=least)return bearing(s.at[k-1],p)
  return null
 }
 /* Seit wann das Gerät steht (ms) oder null. */
 function standing(s){let i=s.t.length-1;if(i<1||!s.still[i])return null;while(i>0&&s.still[i])i--;return s.t[i]}
 const index=(s,t)=>{let a=0,b=s.t.length-1;while(a<b){const k=Math.ceil((a+b)/2);if(s.t[k]<=t)a=k;else b=k-1}return a}
 /* Stelle zu einer Zeit, zwischen zwei Punkten gerade verbunden, über Lücken hinweg nicht. */
 function place(s,t){
  const i=index(s,t),a=s.at[i],b=s.at[i+1];if(!a)return null
  if(!b||s.cut.has(i+1)||t<=a[2])return {p:a,i}
  const q=(t-a[2])/(b[2]-a[2]);return {p:[a[0]+(b[0]-a[0])*q,a[1]+E.wrap(b[1]-a[1])*q,t,a[3]],i}
 }
 /* Kreis mit r Metern als geschlossener Linienzug [Länge, Breite]. */
 function circle(lat,lon,r,n=48){const k=Math.max(.01,Math.cos(lat*rad));return Array.from({length:n+1},(_,i)=>{const a=i/n*2*Math.PI;return [lon+r*Math.sin(a)/111195/k,lat+r*Math.cos(a)/111195]})}
 return {add,series,heading,standing,index,place,circle,bearing}
})()
if(typeof module!=='undefined')module.exports=LiveTrack
