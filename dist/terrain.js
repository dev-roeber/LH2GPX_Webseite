'use strict'
const DEM=(()=>{
 /* Höhen in Metern aus Terrarium-Kacheln. Amtliches DGM (Region3D) vor globalem Modell; fehlende Werte sind
    NaN, nie 0 m. Rückgabe-Kacheln tragen .src ('regional'|'global') und .z (Zoom der echten Daten). */
 const pool=new Map(),MAX=48
 const R=()=>typeof Region3D==='object'?Region3D:null
 // Geländekacheln vom fremden Dienst kommen als Bild, daran kommt der Service Worker nicht vorbei: Sie werden hier für unterwegs gespeichert.
 const KEEP='lh2gpx-map-1',far=src=>/^https:/.test(src)&&typeof caches==='object',kept=new Set()
 const keep=async(src,c)=>{if(!far(src)||kept.has(src)||await caches.has('lh2gpx-map-off'))return;kept.add(src);const k=await caches.open(KEEP);if(await k.match(src))return
  const b=await new Promise(ok=>c.toBlob(ok));if(b)await k.put(src,new Response(b,{headers:{'content-type':'image/png'}}))
  if(await caches.has('lh2gpx-map-off'))await caches.delete(KEEP)}
 const image=(src,signal)=>shot(src,signal,src).catch(async e=>{
  if(e.name==='AbortError'||!far(src))throw e
  const r=await caches.match(src,{cacheName:KEEP}).catch(()=>{});if(!r)throw e
  const u=URL.createObjectURL(await r.blob());try{return await shot(u,signal)}finally{URL.revokeObjectURL(u)}})
 const shot=(src,signal,save)=>new Promise((ok,no)=>{
  const im=new Image(),stop=()=>{im.onload=im.onerror=null;im.src='';no(Object.assign(Error('Aborted'),{name:'AbortError'}))}
  if(signal?.aborted)return stop()
  signal?.addEventListener('abort',stop,{once:true});im.crossOrigin='anonymous'
  im.onerror=()=>{signal?.removeEventListener('abort',stop);no(Error('Höhendaten nicht verfügbar.'))}
  im.onload=()=>{signal?.removeEventListener('abort',stop);try{
   const c=document.createElement('canvas');c.width=c.height=256
   const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(im,0,0)
   const rgb=g.getImageData(0,0,256,256).data,h=new Float32Array(65536)
   for(let k=0;k<65536;k++)h[k]=rgb[4*k]*256+rgb[4*k+1]+rgb[4*k+2]/256-32768
   ok(h);if(save)keep(save,c).catch(()=>{})}catch(e){no(e)}}
  im.src=src})
 // Bilineare Werte einer Teilfläche der Elternkachel: keine Treppen beim Hineinzoomen, aber auch keine neue Auflösung.
 function crop(h,f,ox,oy){const o=new Float32Array(65536)
  for(let j=0;j<256;j++){const y=Math.max(0,Math.min(255,(oy*256+j+.5)/f-.5)),b=Math.min(254,y|0),v=y-b
   for(let i=0;i<256;i++){const x=Math.max(0,Math.min(255,(ox*256+i+.5)/f-.5)),a=Math.min(254,x|0),u=x-a,k=b*256+a
    o[j*256+i]=(h[k]*(1-u)+h[k+1]*u)*(1-v)+(h[k+256]*(1-u)+h[k+257]*u)*v}}
  return o}
 function tile(z,x,y,regional=true,signal){
  const n=2**z;x=(x%n+n)%n
  const local=regional&&!!R()?.has?.(z,x,y),key=(local?'r':'g')+[z,x,y].join('/')
  const hit=pool.get(key);if(hit){pool.delete(key);pool.set(key,hit)
   // Bricht ein anderer Abnehmer die gemeinsame Kachel ab, wird sie für diesen neu geholt.
   return hit.catch(e=>{if(e.name==='AbortError'&&!signal?.aborted)return tile(z,x,y,regional,signal);throw e})}
  const load=async()=>{
   if(local)try{return Object.assign(await image(R().url(z,x,y),signal),{src:'regional',z})}catch(e){if(e.name==='AbortError')throw e}
   if(z>14){const f=2**(z-14),p=await tile(14,Math.floor(x/f),Math.floor(y/f),false);return Object.assign(crop(p,f,x%f,y%f),{src:'global',z:14})}
   return Object.assign(await image('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+z+'/'+x+'/'+y+'.png',signal),{src:'global',z})
  }
  const job=load().catch(e=>{pool.delete(key);throw e})
  while(pool.size>=MAX)pool.delete(pool.keys().next().value)
  pool.set(key,job);return job
 }
 function project([lat,lon],z){
  if(Math.abs(lat)>85.05)throw Error('Außerhalb der Geländeabdeckung.')
  return [(lon+180)/360*2**z,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z]
 }
 const metresPerPixel=(lat,z)=>156543.034*Math.cos(lat*Math.PI/180)/2**z
 // Höhen an beliebigen Punkten [lat,lon]; höchstens maxTiles Kacheln, sonst gröberer Zoom.
 async function sample(points,{maxTiles=20,signal,regional:local=true}={}){
  if(local&&points.length)await R()?.load?.(points[0][1],points[0][0])
  const fine=local&&points.length&&points.every(p=>R()?.covers?.(p[1],p[0]))
  let z=fine?R().maxzoom:14,px,need
  for(;;z--){px=points.map(p=>project(p,z));need=new Set()
   for(const [x,y] of px)for(const dx of [-.5,.5])for(const dy of [-.5,.5])need.add(Math.floor(x+dx/256)+','+Math.max(0,Math.min(2**z-1,Math.floor(y+dy/256))))
   if(z<=0||need.size<=maxTiles)break}
  const bank=new Map();await Promise.all([...need].map(k=>{const [x,y]=k.split(',').map(Number);return tile(z,x,y,local,signal).then(t=>bank.set(k,t))}))
  if(signal?.aborted)throw Object.assign(Error('Aborted'),{name:'AbortError'})
  const at=(i,j)=>{const t=bank.get(Math.floor(i/256)+','+Math.floor(j/256));return t?t[((j%256+256)%256)*256+(i%256+256)%256]:NaN}
  const heights=Float32Array.from(px,([x,y])=>{const X=x*256-.5,Y=Math.max(0,Math.min(2**z*256-1,y*256-.5)),i=Math.floor(X),j=Math.floor(Y),u=X-i,v=Y-j
   const top=at(i,j)*(1-u)+(u?at(i+1,j)*u:0),bot=v?at(i,j+1)*(1-u)+(u?at(i+1,j+1)*u:0):0
   return top*(1-v)+bot*v})
  const regional=[...bank.values()].every(t=>t.src==='regional'),lat=points[0]?.[0]||0
  return {heights,z,regional,res:Math.max(regional?R().sourceRes:30,metresPerPixel(lat,z))}
 }
 async function surface(geo,N){
  const pts=[];for(let k=0;k<N*N;k++)pts.push(geo(k%N*2/(N-1)-1,Math.floor(k/N)*2/(N-1)-1))
  const r=await sample(pts,{maxTiles:16})
  if(r.heights.some(h=>!Number.isFinite(h)))throw Error('Höhendaten unvollständig.')
  return Object.assign(r.heights,{res:r.res,regional:r.regional})
 }
 // Netzdichte: nur so fein, wie Quelle und Gerät hergeben.
 const STEPS=[97,129,193,257]
 function meshSize(geo,{interactive=false,tier=2}={}){
  const a=geo(-1,0),b=geo(1,0),span=Math.abs(b[1]-a[1])*111320*Math.cos(a[0]*Math.PI/180)
  const corners=[geo(-1,-1),geo(1,-1),geo(-1,1),geo(1,1)],fine=corners.every(p=>R()?.covers?.(p[1],p[0]))
  const want=span/(fine?R().sourceRes:30)+1,cap=tier<1?65:tier<2?97:interactive?257:129
  return Math.min(cap,STEPS.find(n=>n>=want)||257)
 }
 let protocolDone=false
 function contours(opts){
  const dark=!!opts?.dark
  if(!protocolDone){protocolDone=true
   maplibregl.addProtocol('demcontour',async params=>{
    const parts=params.url.slice(13).split('/')
    const isDark=parts[0]==='dark'
    const [z,x,y]=(isDark||parts[0]==='light'?parts.slice(1):parts).map(Number)
    const data=await tile(z,x,y),c=document.createElement('canvas');c.width=c.height=256
    const gap=z>=14?10:z>=12?25:z>=10?100:250,majorGap=gap*5
    const g=c.getContext('2d')
    const minorCol=isDark?'rgba(232,208,168,0.46)':'rgba(82,39,8,0.46)'
    const majorCol=isDark?'rgba(246,220,174,0.82)':'rgba(82,39,8,0.82)'
    const haloCol=isDark?'rgba(14,20,18,0.82)':'rgba(248,244,235,0.85)'
    const labels=[]
    const drawPass=major=>{
     g.strokeStyle=major?majorCol:minorCol
     g.lineWidth=major?1.45:0.75
     g.beginPath()
     for(let i=0;i<255;i+=3)for(let j=0;j<255;j+=3){
      const k=i+j*256,v=[data[k],data[k+3],data[k+771],data[k+768]],xs=[i,i+3,i+3,i],ys=[j,j,j+3,j+3]
      const minV=Math.min(...v),maxV=Math.max(...v)
      for(let h=Math.ceil(minV/gap)*gap;h<maxV;h+=gap){
       const isMajor=Math.abs(h%majorGap)<1e-6
       if(isMajor!==major)continue
       let move=true,lx=0,ly=0
       for(let l=0;l<4;l++){
        const m=(l+1)%4
        if((v[l]>h)===(v[m]>h))continue
        const t=(h-v[l])/(v[m]-v[l])
        const px=xs[l]+t*(xs[m]-xs[l]),py=ys[l]+t*(ys[m]-ys[l])
        g[move?'moveTo':'lineTo'](px,py);lx=px;ly=py;move=!move
       }
       if(major&&z>=11&&h>0&&lx>28&&lx<228&&ly>18&&ly<238&&!labels.some(b=>b.h===h||(Math.hypot(b.x-lx,b.y-ly)<72))){
        labels.push({h,x:lx,y:ly})
       }
      }
     }
     g.stroke()
    }
    drawPass(false)
    drawPass(true)
    if(labels.length){
     g.font='600 9.5px "DM Sans",system-ui,sans-serif'
     g.textAlign='center';g.textBaseline='middle'
     g.lineWidth=2.6;g.lineJoin='round'
     for(const lb of labels.slice(0,3)){
      const txt=Math.round(lb.h)+' m'
      g.strokeStyle=haloCol;g.strokeText(txt,lb.x,lb.y)
      g.fillStyle=majorCol;g.fillText(txt,lb.x,lb.y)
     }
    }
    const blob=await new Promise(ok=>c.toBlob(ok,'image/png'))
    return {data:await blob.arrayBuffer()}
   })
  }
  return {type:'raster',tiles:['demcontour://'+(dark?'dark':'light')+'/{z}/{x}/{y}'],tileSize:256,minzoom:7,maxzoom:14,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain • Quellen</a>'}
 }
 
 /* ---------- Steilheit ----------
    Neigung in Grad, Untergrenze und Farbe je Stufe. Die Helligkeit fällt gleichmäßig: auch bei Farbsehschwäche lesbar. */
 const STEEP=[[15,'#ffe45c'],[25,'#f79a2b'],[35,'#d1381f'],[45,'#5a1a78']]
 // Neigung je Bildpunkt aus den Nachbarhöhen im Abstand s. Am Rand der Kachel einseitig, ohne Höhe NaN.
 function slopes(h,cell,s=1,n=256){
  const o=new Float32Array(n*n)
  for(let j=0;j<n;j++){const a=Math.max(0,j-s),b=Math.min(n-1,j+s)
   for(let i=0;i<n;i++){const l=Math.max(0,i-s),r=Math.min(n-1,i+s)
    o[j*n+i]=Math.atan(Math.hypot((h[j*n+r]-h[j*n+l])/(r-l),(h[b*n+i]-h[a*n+i])/(b-a))/cell)*180/Math.PI}}
  return o
 }
 let steepDone=false
 function steep(){
  if(!steepDone){steepDone=true
   const RGB=STEEP.map(([d,c])=>[d,...[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))])
   maplibregl.addProtocol('demsteep',async(params,ac)=>{
    const [z,x,y]=params.url.slice(11).split('/').map(Number),h=await tile(z,x,y,true,ac?.signal)
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/2**z)))*180/Math.PI,cell=metresPerPixel(lat,z),deg=slopes(h,cell,Math.max(1,Math.round(25/cell)))
    const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d'),img=g.createImageData(256,256),d=img.data
    for(let k=0;k<65536;k++)for(let q=RGB.length-1;q>=0;q--)if(deg[k]>=RGB[q][0]){d[4*k]=RGB[q][1];d[4*k+1]=RGB[q][2];d[4*k+2]=RGB[q][3];d[4*k+3]=255;break}
    g.putImageData(img,0,0);const b=await new Promise(ok=>c.toBlob(ok,'image/png'));if(!b)throw Error('Kachel leer.')
    return {data:await b.arrayBuffer()}})}
  return {type:'raster',tiles:['demsteep://{z}/{x}/{y}'],tileSize:256,minzoom:10,maxzoom:14,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain • Quellen</a>'}
 }

 /* ---------- Gewässer ----------
    Ob eine Fläche unter 0 m Meer oder Marsch ist, verraten Höhen nicht. Das sagt OpenStreetMap: Flächen der Ebene
    „water“ aus denselben OpenFreeMap-Kacheln wie die Karte (© OpenStreetMap-Mitwirkende, OpenMapTiles). */
 // Kleiner Leser für Vektorkacheln: nur Flächen einer Ebene. Rückgabe {extent,shapes:[[Ring aus x,y,x,y …]]}.
 function shapes(buffer,wanted='water'){
  const u=new Uint8Array(buffer),text=new TextDecoder()
  const reader=(i,end)=>({i,end,int(){let v=0,m=1,b;do{b=u[this.i++];v+=(b&127)*m;m*=128}while(b>127);return v},
   each(f){while(this.i<this.end){const t=this.int(),n=t>>>3,w=t&7;if(w===2){const l=this.int(),a=this.i;this.i+=l;f(n,a,a+l)}else if(w===0)f(n,this.int());else if(w===5)this.i+=4;else if(w===1)this.i+=8;else throw Error('Kachel nicht lesbar.')}}})
  let out={extent:4096,shapes:[]}
  reader(0,u.length).each((n,a,z)=>{if(n!==3)return
   let name='',extent=4096;const features=[],keys=[],values=[]
   reader(a,z).each((k,b,c)=>{if(k===1)name=text.decode(u.subarray(b,c));else if(k===2)features.push([b,c]);else if(k===3)keys.push(text.decode(u.subarray(b,c)));else if(k===4){let v=null;reader(b,c).each((q,d,e)=>{if(q===1)v=text.decode(u.subarray(d,e))});values.push(v)}else if(k===5)extent=b})
   if(name!==wanted)return
   out={extent,shapes:features.map(([b,c])=>{
    let type=0,geo=null,tags=null;reader(b,c).each((k,d,e)=>{if(k===3)type=d;else if(k===4)geo=[d,e];else if(k===2)tags=[d,e]});if(type!==3||!geo)return null
    if(tags){const r=reader(...tags);while(r.i<r.end){const k=keys[r.int()],v=values[r.int()];if(k==='brunnel'&&v==='tunnel'||k==='class'&&v==='swimming_pool')return null}}
    const r=reader(...geo),rings=[];let x=0,y=0;const zig=()=>{const v=r.int();return v%2?-(v+1)/2:v/2}
    while(r.i<r.end){const c=r.int(),id=c&7;if(id===7)continue;for(let k=c>>>3;k--;){x+=zig();y+=zig();if(id===1)rings.push([]);rings.at(-1).push(x,y)}}
    return rings}).filter(Boolean)}})
  return out
 }
 let planet=null
 const template=()=>planet||=fetch('https://tiles.openfreemap.org/planet',{referrerPolicy:'no-referrer'}).then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(j=>j.tiles[0]).catch(e=>{planet=null;throw e})
 // Wassermaske über dem Geländeblock (Deckkraft = Wasser): {canvas,any}. Fehlt eine Kachel, schlägt alles fehl statt Land vorzutäuschen.
 async function water(geo,size=1024){
  const [n,w]=geo(-1,-1),[s,e]=geo(1,1);let z=14,a,b
  for(;;z--){a=project([n,w],z);b=project([s,e],z);if(z<=0||(Math.floor(b[0])-Math.floor(a[0])+1)*(Math.floor(b[1])-Math.floor(a[1])+1)<=9)break}
  const url=await template(),c=document.createElement('canvas'),g=c.getContext('2d'),all=2**z,jobs=[],stop=new AbortController(),timer=setTimeout(()=>stop.abort(),8000);c.width=c.height=size;let any=false
  // Der Block ist in Breite und Länge gleichmäßig geteilt, die Kacheln in Mercator: Hochwerte einzeln umrechnen.
  const X=x=>(x/all*360-180-w)/(e-w)*size,Y=y=>(n-Math.atan(Math.sinh(Math.PI*(1-2*y/all)))*180/Math.PI)/(n-s)*size
  for(let ty=Math.max(0,Math.floor(a[1]));ty<=Math.min(all-1,Math.floor(b[1]));ty++)for(let tx=Math.floor(a[0]);tx<=Math.floor(b[0]);tx++)jobs.push((async()=>{
   const r=await fetch(url.replace('{z}',z).replace('{x}',(tx%all+all)%all).replace('{y}',ty),{signal:stop.signal,referrerPolicy:'no-referrer'});if(r.status===204||r.status===404)return;if(!r.ok)throw Error(r.status)
   const t=shapes(await r.arrayBuffer());if(!t.shapes.length)return
   const x0=Math.round(X(tx)),y0=Math.round(Y(ty));g.save();g.beginPath();g.rect(x0,y0,Math.round(X(tx+1))-x0,Math.round(Y(ty+1))-y0);g.clip()
   for(const rings of t.shapes){g.beginPath();for(const q of rings){for(let i=0;i<q.length;i+=2)g[i?'lineTo':'moveTo'](X(tx+q[i]/t.extent),Y(ty+q[i+1]/t.extent));g.closePath()}g.fill('evenodd')}
   g.restore()})())
  try{await Promise.all(jobs)}finally{clearTimeout(timer);stop.abort()}
  const d=g.getImageData(0,0,size,size).data;for(let i=3;i<d.length;i+=16)if(d[i]>127){any=true;break}
  return {canvas:c,any}
 }
return {surface,water,shapes,contours,steep,slopes,STEEP,tile,sample,meshSize,metresPerPixel}
})()
