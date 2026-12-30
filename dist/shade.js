'use strict'
/* LH2GPX · Schlagschatten (Atlas 2.0, A03): Berge und Gebäude werfen Schatten auf Gelände und amtliche Häuser.
   Gerechnet wird mit echten Höhen aus Geländemodell, OSM und LoD2, ohne die Überhöhung der Karte.
   Verfahren: Schattendecke je Rasterzelle. Wer darunter liegt, sieht die Sonne nicht. */
const Shade=(()=>{
 const rad=Math.PI/180,HALF=20037508.342789244,NONE=-1e4,GRID=257,ID='shade3d'
 const mx=lng=>lng/180*HALF,my=lat=>Math.asinh(Math.tan(lat*rad))/Math.PI*HALF
 const lngLat=(x,y)=>[x/HALF*180,Math.atan(Math.sinh(y/HALF*Math.PI))/rad]
 /* Läuft von der Sonne weg über das Raster (Zeile 0 = Norden). cell = Kantenlänge in echten Metern.
    edge(i,j) liefert die Schattendecke außerhalb des Rasters. */
 function ceiling(H,n,cell,az,alt,edge){
  const S=new Float32Array(n*n),dx=Math.sin(az*rad),dy=-Math.cos(az*rad),wide=Math.abs(dx)>=Math.abs(dy),main=wide?dx:dy,step=main>0?1:-1,slip=(wide?dy:dx)/Math.abs(main),drop=cell/Math.abs(main)*Math.tan(alt*rad)
  const p=wide?1:n,q=wide?n:1,low=Math.floor(slip),t=slip-low
  for(let c=0,a=step>0?n-1:0;c<n;c++,a-=step){const from=a+step,out=from<0||from>=n
   for(let b=0;b<n;b++){const u=b+low,k=a*p+b*q;let s
    if(out||u<0||u+1>=n)s=edge?wide?edge(from,b+slip):edge(b+slip,from):NONE
    else{const i=from*p+u*q,j=i+q,A=H[i]>S[i]?H[i]:S[i],B=H[j]>S[j]?H[j]:S[j];s=A+(B-A)*t}
    S[k]=s>NONE?s-drop:NONE}}
  return S
 }
 // Vieleck (Ringe in Rasterkoordinaten) als Höhe eintragen, höchster Wert gewinnt.
 function polygon(H,n,rings,height){
  let a=Infinity,b=-Infinity;for(const r of rings)for(const p of r){if(p[1]<a)a=p[1];if(p[1]>b)b=p[1]}
  for(let y=Math.max(0,Math.ceil(a));y<=Math.min(n-1,Math.floor(b));y++){const xs=[]
   for(const r of rings)for(let i=0,j=r.length-1;i<r.length;j=i++){const p=r[i],q=r[j];if((p[1]>y)!==(q[1]>y))xs.push(p[0]+(y-p[1])/(q[1]-p[1])*(q[0]-p[0]))}
   xs.sort((u,v)=>u-v)
   for(let i=0;i+1<xs.length;i+=2)for(let x=Math.max(0,Math.ceil(xs[i])),e=Math.min(n-1,Math.floor(xs[i+1]));x<=e;x++)if(H[y*n+x]<height)H[y*n+x]=height}
 }
 // Dachdreieck mit eigener Höhe je Ecke.
 function triangle(H,n,[A,B,C]){
  const D=(B[1]-C[1])*(A[0]-C[0])+(C[0]-B[0])*(A[1]-C[1]);if(!D)return
  for(let y=Math.max(0,Math.ceil(Math.min(A[1],B[1],C[1])));y<=Math.min(n-1,Math.floor(Math.max(A[1],B[1],C[1])));y++)for(let x=Math.max(0,Math.ceil(Math.min(A[0],B[0],C[0])));x<=Math.min(n-1,Math.floor(Math.max(A[0],B[0],C[0])));x++){
   const u=((B[1]-C[1])*(x-C[0])+(C[0]-B[0])*(y-C[1]))/D,v=((C[1]-A[1])*(x-C[0])+(A[0]-C[0])*(y-C[1]))/D
   if(u<0||v<0||u+v>1)continue;const h=u*A[2]+v*B[2]+(1-u-v)*C[2];if(H[y*n+x]<h)H[y*n+x]=h}
 }
 const bilinear=(F,n,x,y)=>{const i=Math.max(0,Math.min(n-2,x|0)),j=Math.max(0,Math.min(n-2,y|0)),u=Math.max(0,Math.min(1,x-i)),v=Math.max(0,Math.min(1,y-j)),k=j*n+i;return (F[k]*(1-u)+F[k+1]*u)*(1-v)+(F[k+n]*(1-u)+F[k+n+1]*u)*v}
 function resample(F,m,n){const o=new Float32Array(n*n),r=(m-1)/(n-1);for(let j=0;j<n;j++)for(let i=0;i<n;i++)o[j*n+i]=bilinear(F,m,i*r,j*r);return o}
 // Ausschnitt um die Kartenmitte: Mitte und halbe Kantenlänge in Mercator-Metern, scale = Mercator je echtem Meter.
 function frame(lng,lat,zoom,px){const scale=1/Math.cos(lat*rad),half=Math.max(400,Math.min(25000,78271.5/scale/2**zoom*px*(zoom>=14.5?.7:1.3)))*scale;return {x:mx(lng),y:my(lat),half,scale}}
 async function heights(f,half,signal){
  const pts=[];for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){const [lng,lat]=lngLat(f.x-half+2*half*i/(GRID-1),f.y+half-2*half*j/(GRID-1));pts.push([lat,lng])}
  const r=await DEM.sample(pts,{maxTiles:16,signal,regional:f.fine});for(let k=0;k<r.heights.length;k++)if(!Number.isFinite(r.heights[k]))r.heights[k]=NONE
  return r.heights
 }
 /* ---------- Karte ---------- */
 let map=null,on=false,look={},ground=null,wait=0,ac=null,drawn='',cv=null,job=0,last=null,running=null
 const strength=()=>look.night||look.dull<.7||!(look.alt>1)?0:({off:0,low:.16,mid:.3,high:.45}[look.shadow??'mid']??.3)*Math.min(1,(look.alt-1)/8)
 const reach=alt=>alt>=20?2500:alt>=8?7000:15000
 function drop(){ac?.abort();ac=null;job++;clearTimeout(wait);wait=0;running=null;drawn='';last=null;if(map?.getLayer(ID))map.removeLayer(ID);if(map?.getSource(ID))map.removeSource(ID);if(typeof Lod2==='object'){Lod2.shade(null);OsmHouses.shade(null)}}
 const stale=f=>!ground||ground.f.fine!==f.fine||ground.reach<reach(look.alt)||f.half/ground.f.half>1.3||ground.f.half/f.half>1.5||Math.hypot(f.x-ground.f.x,f.y-ground.f.y)>ground.f.half*.3
 function houses(f,n,cell){
  if(cell>4||!look.houses||!map.getSource('ofm'))return []
  const own=look.official,out=[],px=x=>(x-f.x+f.half)/(2*f.half)*(n-1),py=y=>(f.y+f.half-y)/(2*f.half)*(n-1)
  for(const b of map.querySourceFeatures('ofm',{sourceLayer:'building'})){if(b.properties.hide_3d||out.length>15000)continue
   const g=b.geometry,polys=g.type==='Polygon'?[g.coordinates]:g.type==='MultiPolygon'?g.coordinates:[]
   for(const poly of polys){const p=poly[0][0];if(own&&(Lod2.covers(p[0],p[1])||OsmHouses.covers(p[0],p[1])))continue
    const x=px(mx(p[0])),y=py(my(p[1]));if(x<-60||y<-60||x>n+60||y>n+60)continue
    out.push({x,y,h:+b.properties.render_height||8,rings:poly.map(r=>r.map(q=>[px(mx(q[0])),py(my(q[1]))]))})}}
  return out
 }
 function paint(f,n,H0,S,k){
  if(!cv){cv=document.createElement('canvas')}if(cv.width!==n)cv.width=cv.height=n
  const g=cv.getContext('2d'),im=g.createImageData(n,n),d=im.data,rim=n*.08
  for(let j=0,q=0;j<n;j++)for(let i=0;i<n;i++,q++){const over=S[q]-H0[q];if(over<=.4)continue
   const e=Math.min(1,(over-.4)/1.6),r=Math.min(1,Math.min(i,j,n-1-i,n-1-j)/rim),o=q*4;d[o]=10;d[o+1]=18;d[o+2]=38;d[o+3]=255*k*e*e*(3-2*e)*r}
  g.putImageData(im,0,0)
  const c=[[f.x-f.half,f.y+f.half],[f.x+f.half,f.y+f.half],[f.x+f.half,f.y-f.half],[f.x-f.half,f.y-f.half]].map(p=>lngLat(...p)),s=map.getSource(ID)
  if(s){s.setCoordinates(c);s.play();s.pause()}else map.addSource(ID,{type:'canvas',canvas:cv,animate:false,coordinates:c})
  if(!map.getLayer(ID))map.addLayer({id:ID,type:'raster',source:ID,minzoom:9.5,paint:{'raster-opacity':['interpolate',['linear'],['zoom'],9.5,0,10.5,1],'raster-fade-duration':0,'raster-resampling':'linear'}},look.before)
  map.triggerRepaint()
 }
 async function run(){
  const k=strength();if(!on||!k||map.getZoom()<9.5){if(last||map.getLayer(ID))drop();return}
  const my1=++job,c=map.getCenter().wrap(),box=map.getContainer(),px=Math.max(box.clientWidth,box.clientHeight),want={...frame(c.lng,c.lat,map.getZoom(),px),fine:!!look.fine}
  if(stale(want)){
   ac?.abort();const me=ac=new AbortController(),far=reach(look.alt)
   try{const [near,wide]=await Promise.all([heights(want,want.half,me.signal),heights({...want,fine:false},want.half+far*want.scale,me.signal)]);if(me!==ac||my1!==job)return;ground={f:want,near,wide,reach:far};drawn=''}
   catch(e){if(e.name!=='AbortError')console.warn('Schatten nicht möglich',e);return}
  }
  const f=ground.f,n=px>900?1024:768,cell=2*f.half/f.scale/(n-1),list=houses(f,n,cell),key=[look.az.toFixed(1),look.alt.toFixed(1),k.toFixed(3),list.length,look.official,n,cell<=4&&typeof Nature3D==='object'?Nature3D.rev:0].join()
  if(key===drawn)return;drawn=key
  const t=performance.now(),{az,alt}=look
  const H0=ground.up?.n===n?ground.up.H:(ground.up={n,H:resample(ground.near,GRID,n)}).H
  // Ferne Berge: grobes Raster rundherum liefert die Schattendecke am Rand des feinen Rasters.
  const wide=f.half+ground.reach*f.scale,Sw=ceiling(ground.wide,GRID,2*wide/f.scale/(GRID-1),az,alt),q=2*f.half/(n-1),r=(GRID-1)/(2*wide),edge=(i,j)=>bilinear(Sw,GRID,(wide-f.half+i*q)*r,(wide-f.half+j*q)*r)
  let H=H0;if(list.length){H=H0.slice();for(const b of list)polygon(H,n,b.rings,bilinear(H0,n,b.x,b.y)+b.h)}
  // Bäume werfen Schatten wie Häuser, mit gewölbter Krone.
  if(cell<=4&&typeof Nature3D==='object'&&Nature3D.trees.length){if(H===H0)H=H0.slice();const s=(n-1)/(2*f.half)
   for(const q of Nature3D.trees){const x=(q.x-f.x+f.half)*s,y=(f.y+f.half-q.y)*s,r=Math.max(.7,q.r/cell);if(x<2||y<2||x>n-3||y>n-3)continue;const g=H0[Math.round(y)*n+Math.round(x)]
    for(let j=Math.max(0,Math.ceil(y-r));j<=Math.min(n-1,y+r);j++)for(let i=Math.max(0,Math.ceil(x-r));i<=Math.min(n-1,x+r);i++){const d=((i-x)**2+(j-y)**2)/(r*r);if(d>1)continue;const h=g+q.h*(q.type===1?1-.75*Math.sqrt(d):.6+.35*Math.sqrt(1-d)),k=j*n+i;if(H[k]<h)H[k]=h}}}
  const S=ceiling(H,n,cell,az,alt,edge);let T=null
  if(look.official&&cell<=4){const G=H===H0?H0.slice():H;for(const L of [Lod2,OsmHouses])for(const t of L.roofs((x,y)=>[(x-f.x+f.half)/(2*f.half)*(n-1),(f.y+f.half-y)/(2*f.half)*(n-1)]))triangle(G,n,t);T=ceiling(G,n,cell,az,alt,edge)}
  if(look.official)for(const L of [Lod2,OsmHouses])L.shade({n,x:f.x-f.half,y:f.y+f.half,size:2*f.half,ground:S,all:T||S})
  paint(f,n,H0,S,k);last={ms:Math.round(performance.now()-t),n,cell,houses:list.length}
 }
 // Höchstens eine Rechnung gleichzeitig; Rückgabe endet, wenn der Schatten zur Ansicht passt.
 function update(){clearTimeout(wait);wait=0;return running||=run().catch(e=>console.warn(e)).finally(()=>{running=null})}
 const soon=ms=>{if(on&&!wait)wait=setTimeout(()=>{wait=0;if(running)soon(200);else update()},ms)}
 function sync(m,want,opts){
  if(!map){map=m;map.on('moveend',()=>soon(300));map.on('sourcedata',e=>{if(e.sourceId==='ofm'&&e.isSourceLoaded)soon(700)})}
  look=opts||look;if(!want){if(on)drop();on=false;ground=null;return}
  on=true;if(map.getLayer(ID))map.moveLayer(ID,look.before);if(!strength())drop();else soon(look.fast?60:120)
 }
 return {sync,update,touch:()=>soon(120),bilinear,ceiling,polygon,triangle,resample,frame,get info(){return last}}
})()
if(typeof module!=='undefined')module.exports=Shade
