'use strict'
/* LH2GPX · Häuser aus OpenStreetMap als echte Baukörper: Umriss und Höhe stammen aus OSM, Dachform, Farbe und Fenster
   sind frei gewählt. Ergebnis im Format von lod2.js (Punkte in Mercator-cm, Höhe in echten cm), damit beide
   Gebäudearten gleich gezeichnet, beschattet und angetippt werden. Reine Rechnung ohne Karte. */
const Town=(()=>{
 const HALF=20037508.342789244,rad=Math.PI/180
 const mx=lng=>lng/180*HALF,my=lat=>Math.asinh(Math.tan(lat*rad))/Math.PI*HALF
 const hash=n=>{n=Math.imul(n^n>>>15,2246822519);n=Math.imul(n^n>>>13,3266489917);return ((n^n>>>16)>>>0)/4294967296}
 const area2=r=>{let a=0;for(let i=0,j=r.length-1;i<r.length;j=i++)a+=r[j][0]*r[i][1]-r[i][0]*r[j][1];return a}
 // Doppelte und auf einer Linie liegende Punkte weglassen (Toleranz 12 cm), Drehsinn vereinheitlichen.
 function clean(ring,ccw){
  let r=ring.filter((p,i)=>{const q=ring[(i+1)%ring.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>12})
  for(let i=0;i<r.length&&r.length>3;){const a=r[(i+r.length-1)%r.length],b=r[i],c=r[(i+1)%r.length],l=Math.hypot(c[0]-a[0],c[1]-a[1])||1
   if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/l<12)r.splice(i,1);else i++}
  if(r.length<3)return null
  return area2(r)>0===ccw?r:r.reverse()
 }
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 const meet=(a,b,c,d)=>cross(a,b,c)>0!==cross(a,b,d)>0&&cross(c,d,a)>0!==cross(c,d,b)>0
 /* Ohren abschneiden. rings: Listen von Punktnummern, außen gegen, innen mit dem Uhrzeigersinn. */
 function triangulate(P,rings){
  let loop=rings[0].slice()
  for(const h of rings.slice(1).sort((a,b)=>Math.max(...b.map(i=>P[i][0]))-Math.max(...a.map(i=>P[i][0])))){
   let s=0;for(let i=1;i<h.length;i++)if(P[h[i]][0]>P[h[s]][0])s=i
   const p=P[h[s]],order=loop.map((v,i)=>[i,(P[v][0]-p[0])**2+(P[v][1]-p[1])**2]).sort((a,b)=>a[1]-b[1])
   const at=order.find(([i])=>{for(let k=0;k<loop.length;k++){const a=loop[k],b=loop[(k+1)%loop.length];if(a!==loop[i]&&b!==loop[i]&&meet(p,P[loop[i]],P[a],P[b]))return false}return true})
   if(!at)continue
   loop.splice(at[0]+1,0,...h.slice(s),...h.slice(0,s+1),loop[at[0]])
  }
  const out=[];let i=0,miss=0
  while(loop.length>3&&miss<=loop.length){const n=loop.length;i%=n;const ia=loop[(i+n-1)%n],ib=loop[i],ic=loop[(i+1)%n],a=P[ia],b=P[ib],c=P[ic]
   let ear=cross(a,b,c)>0
   if(ear)for(const k of loop){if(k===ia||k===ib||k===ic)continue;const p=P[k];if(p[0]===a[0]&&p[1]===a[1]||p[0]===b[0]&&p[1]===b[1]||p[0]===c[0]&&p[1]===c[1])continue
    if(cross(a,b,p)>=0&&cross(b,c,p)>=0&&cross(c,a,p)>=0){ear=false;break}}
   if(ear||miss===n){if(ear||cross(a,b,c)!==0)out.push(ia,ib,ic);loop.splice(i,1);miss=0}else{i++;miss++}}
  if(loop.length===3)out.push(...loop)
  return out
 }
 // Vieleck um d nach innen schieben. null, wenn dabei eine Kante umklappt.
 function inset(r,d){
  const n=r.length,o=[]
  for(let i=0;i<n;i++){const a=r[(i+n-1)%n],b=r[i],c=r[(i+1)%n],l1=Math.hypot(b[0]-a[0],b[1]-a[1]),l2=Math.hypot(c[0]-b[0],c[1]-b[1])
   const n1=[-(b[1]-a[1])/l1,(b[0]-a[0])/l1],n2=[-(c[1]-b[1])/l2,(c[0]-b[0])/l2],k=1+n1[0]*n2[0]+n1[1]*n2[1];if(k<.25)return null
   o.push([b[0]+(n1[0]+n2[0])/k*d,b[1]+(n1[1]+n2[1])/k*d])}
  for(let i=0;i<n;i++){const j=(i+1)%n;if((o[j][0]-o[i][0])*(r[j][0]-r[i][0])+(o[j][1]-o[i][1])*(r[j][1]-r[i][1])<=0)return null}
  return area2(o)>area2(r)*.08?o:null
 }
 /* Ein Haus. rings in Mercator-cm relativ zum Ursprung, height/min in m, cos = echter Meter je Mercator-Meter. */
 function house(id,rings,{height,min=0,cos=1,lat=50,cut=false,colour=null}){
  const outer=clean(rings[0],true);if(!outer)return null
  const holes=rings.slice(1,9).map(r=>clean(r,false)).filter(r=>r&&-area2(r)*cos*cos>8e4),m2=area2(outer)/2*cos*cos/1e4;if(m2<4)return null
  const guess=!(height>0);if(guess)height=m2<45?2.8:m2<350?6.5:8
  const seed=hash(id|0),H=Math.round(height*100),lo=Math.round(min*100);if(H-lo<50)return null
  const v=[],roofs=[],walls=[],put=(p,z)=>v.push(Math.round(p[0]),Math.round(p[1]),Math.round(z))/3-1
  const len=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1])*cos,wall=(a,b,z)=>{const i=put(a,lo),j=put(b,lo),k=put(b,z),l=put(a,z);walls.push(i,j,k,i,k,l)}
  // Schräge Dächer nur, wo sie üblich sind, und nie auf Hallen, Türmen oder an Kachelgrenzen zerschnittenen Umrissen.
  const pitched=!cut&&!lo&&Math.abs(lat)>36&&!holes.length&&m2>24&&m2<900&&height<23&&!colour?.flat
  let kind='Flachdach',done=false
  if(pitched&&outer.length===4&&height<14){
   const s=[0,1,2,3].map(i=>len(outer[i],outer[(i+1)%4])),square=[0,1,2,3].every(i=>{const a=outer[(i+3)%4],b=outer[i],c=outer[(i+1)%4];return Math.abs((a[0]-b[0])*(c[0]-b[0])+(a[1]-b[1])*(c[1]-b[1]))*cos*cos<.3*s[(i+3)%4]*s[i]})
   const o=s[0]+s[2]>=s[1]+s[3]?0:1,[a,b,c,d]=[0,1,2,3].map(i=>outer[(i+o)%4]),wide=(len(b,c)+len(d,a))/2
   if(square&&wide<1500){// Traufe a-b und c-d, First dazwischen
    const top=Math.min(wide/2*(.62+.3*seed),H*.52),eave=guess?H-top*.4:H-top,ridge=eave+top,hip=hash(id^77)<.34&&m2>60,mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],r1=mid(d,a),r2=mid(b,c),L=Math.hypot(r2[0]-r1[0],r2[1]-r1[1]),off=hip?Math.min(L*.36,wide/2/cos*.85):0,go=(p,q)=>[p[0]+(q[0]-p[0])/L*off,p[1]+(q[1]-p[1])/L*off],e=go(r1,r2),f=go(r2,r1)
    for(const [p,q] of [[a,b],[b,c],[c,d],[d,a]])wall(p,q,eave)
    const A=put(a,eave),B=put(b,eave),C=put(c,eave),D=put(d,eave),E=put(e,ridge),F=put(f,ridge)
    roofs.push(A,B,F,A,F,E,C,D,E,C,E,F);(hip?roofs:walls).push(B,C,F,D,A,E);kind=hip?'Walmdach':'Satteldach';done=true}
  }
  if(!done&&pitched&&outer.length<=20){
   const d=Math.min(260,Math.sqrt(m2)*22,H*.3),i=inset(outer,d/cos)
   if(i){const eave=H-d*.95;for(let k=0;k<outer.length;k++){const n=(k+1)%outer.length;wall(outer[k],outer[n],eave);const a=put(outer[k],eave),b=put(outer[n],eave),c=put(i[n],H),e=put(i[k],H);roofs.push(a,b,c,a,c,e)}
    const at=i.map(p=>put(p,H)),P=[];at.forEach((n,k)=>P[n]=i[k]);roofs.push(...triangulate(P,[at]));kind='Mansarddach';done=true}
  }
  if(!done){
   for(const r of [outer,...holes])for(let k=0;k<r.length;k++)wall(r[k],r[(k+1)%r.length],H)
   const P=[],at=[outer,...holes].map(r=>r.map(p=>{const n=put(p,H);P[n]=p;return n}));roofs.push(...triangulate(P,at))
  }
  let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const p of outer){a=Math.min(a,p[0]);b=Math.min(b,p[1]);c=Math.max(c,p[0]);d=Math.max(d,p[1])}
  return {id:'o'+id,base:0,height,roof:kind,v:Float32Array.from(v),roofs,walls,ground:[0,0,0],box:[a,b,c,d],osm:true,guess,tint:colour?.rgb||null}
 }
 const box=(x,y,z=14)=>{const s=2*HALF/2**z;return [x*s-HALF,HALF-(y+1)*s,(x+1)*s-HALF,HALF-y*s]}
 const degrees=b=>{const f=y=>Math.atan(Math.sinh(y/HALF*Math.PI))/rad;return [b[0]/HALF*180,f(b[1]),b[2]/HALF*180,f(b[3])]}
 /* Alle Häuser einer Kartenkachel. skip(lng,lat): dort stehen schon amtliche Gebäude. pause(): gibt den Bildlauf frei.
    ground(punkte): Geländehöhen in m für [lat,lng]. */
 async function tile(x,y,features,{skip=()=>false,ground=null,rgb=()=>null,pause=null}={}){
  const [w,s,e,n]=box(x,y),cos=1/Math.cosh((s+n)/2/HALF*Math.PI),lat=Math.atan(Math.sinh((s+n)/2/HALF*Math.PI))/rad,origin=[w,s],list=[],S=(e-w)*100,seen=new Set();let t=performance.now()
  for(const f of features){const q=f.properties;if(q.hide_3d)continue
   const g=f.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
   for(let k=0;k<polys.length;k++){
    const rings=polys[k].map(r=>r.slice(0,-1).map(p=>[(mx(p[0])-w)*100,(my(p[1])-s)*100])),o=rings[0];if(o.length<3||o.length>600)continue
    let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;for(const p of o){if(p[0]<a)a=p[0];if(p[0]>c)c=p[0];if(p[1]<b)b=p[1];if(p[1]>d)d=p[1]}
    // Jede Kachel übernimmt nur Häuser, deren Mitte in ihr liegt. Der Rand der Nachbarkachel enthält dieselben noch einmal.
    const cx=(a+c)/2,cy=(b+d)/2;if(cx<0||cy<0||cx>=S||cy>=S||skip(polys[k][0][0][0],polys[k][0][0][1]))continue
    const id=(Number(f.id)||0)*8+k|0||(cx*31+cy|0),key=[a|0,b|0,c|0,d|0,q.render_min_height||0,q.render_height||0].join();if(seen.has(key))continue;seen.add(key)
    const col=q.colour?rgb(q.colour):null,h=house(id,rings,{height:+q.render_height||0,min:+q.render_min_height||0,cos,lat,cut:a<0||b<0||c>S||d>S,colour:col&&{rgb:col}})
    if(h){h.id+='-'+x+'.'+y+'.'+list.length;list.push(h)}
   }
   if(pause&&performance.now()-t>8){await pause();t=performance.now()}
  }
  if(ground&&list.length){// Boden als Ebene: Mitte, Ost und Nord. Wände reichen am Hang entsprechend tiefer.
   const deg=(X,Y)=>{const [lng,la]=degrees([w+X/100,s+Y/100,0,0]);return [la,lng]},pts=[],D=[]
   for(const b of list){const X=(b.box[0]+b.box[2])/2,Y=(b.box[1]+b.box[3])/2,r=Math.max(800,(b.box[2]-b.box[0])/2,(b.box[3]-b.box[1])/2);D.push(r);pts.push(deg(X,Y),deg(X+r,Y),deg(X,Y+r))}
   const h=await ground(pts);let k=0
   for(let i=list.length-1;i>=0;i--){const b=list[i],m=h[i*3],r=D[i];if(!Number.isFinite(m)){list.splice(i,1);continue}
    const c=v=>Math.max(-600,Math.min(600,v)),gx=c(((h[i*3+1]-m)*1e5/r)||0),gy=c(((h[i*3+2]-m)*1e5/r)||0);b.base=m;b.ground=[0,gx,gy];b.deep=Math.min(3500,300+Math.hypot(gx,gy)/1000*r*1.5);k++}
  }
  let first=0;for(const b of list){b.first=first;b.n=b.roofs.length+b.walls.length;first+=b.n}
  return {origin,list,vertices:first}
 }
 return {house,tile,triangulate,inset,clean,box,degrees,area2}
})()
if(typeof module!=='undefined')module.exports=Town
