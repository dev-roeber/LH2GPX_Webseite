'use strict'
const DEM=(()=>{
 const pool=new Map()
 function tile(z,x,y){
  let n=2**z;x=(x%n+n)%n
  const key=[z,x,y].join('/')
  if(!pool.has(key)){
   if(pool.size>=28)pool.delete(pool.keys().next().value)
   pool.set(key,new Promise((resolve,reject)=>{
    const im=new Image();im.crossOrigin='anonymous'
    im.onerror=()=>reject(Error('Höhendaten nicht verfügbar.'))
    im.onload=()=>{
     try{
      const c=document.createElement('canvas');c.width=c.height=256
      const g=c.getContext('2d');g.drawImage(im,0,0)
      let rgb=g.getImageData(0,0,256,256).data
      resolve(Float32Array.from({length:65536},(_,k)=>rgb[4*k]*256+rgb[4*k+1]+rgb[4*k+2]/256-32768))
     }catch(e){reject(e)}
    }
    im.src='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'+key+'.png'
   }).catch(e=>{pool.delete(key);throw e}))
  }
  return pool.get(key)
 }
 function project([lat,lon],z){
  if(Math.abs(lat)>85.05)throw Error('Außerhalb der Geländeabdeckung.')
  return [(lon+180)/360*2**z,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*2**z]
 }
 async function surface(geo,N){
  let z=14,a,b
  for(;;z--){
   const p=project(geo(-1,-1),z),q=project(geo(1,1),z);a=[Math.min(p[0],q[0]),Math.min(p[1],q[1])];b=[Math.max(p[0],q[0]),Math.max(p[1],q[1])]
   if(z<=0||Math.max(b[0]-a[0],b[1]-a[1])<=2.4)break
  }
  const bank=new Map(),jobs=[]
  for(let i=Math.floor(a[0]);i<=Math.floor(b[0]);i++)for(let j=Math.floor(a[1]);j<=Math.floor(b[1]);j++)jobs.push(tile(z,i,j).then(data=>bank.set(i+','+j,data)))
  await Promise.all(jobs)
  return Float32Array.from({length:N*N},(_,k)=>{
   const [x,y]=project(geo(k%N*2/(N-1)-1,Math.floor(k/N)*2/(N-1)-1),z)
   return bank.get(Math.floor(x)+','+Math.floor(y))?.[(Math.floor(y*256)&255)*256+(Math.floor(x*256)&255)]??0
  })
 }
 let protocolDone=false
 function contours(){
  if(!protocolDone){protocolDone=true
   maplibregl.addProtocol('demcontour',async params=>{
    const [z,x,y]=params.url.slice(13).split('/').map(Number)
    const data=await tile(z,x,y),c=document.createElement('canvas');c.width=c.height=256
    const gap=z>=14?10:z>=12?25:z>=10?100:250,g=c.getContext('2d');g.strokeStyle='#522708ae';g.lineWidth=.85;g.beginPath()
    for(let i=0;i<255;i+=3)for(let j=0;j<255;j+=3){
     const k=i+j*256,v=[data[k],data[k+3],data[k+771],data[k+768]],xs=[i,i+3,i+3,i],ys=[j,j,j+3,j+3]
     for(let h=Math.ceil(Math.min(...v)/gap)*gap;h<Math.max(...v);h+=gap){
      let move=true
      for(let l=0;l<4;l++){
       const m=(l+1)%4
       if((v[l]>h)===(v[m]>h))continue
       const t=(h-v[l])/(v[m]-v[l])
       g[move?'moveTo':'lineTo'](xs[l]+t*(xs[m]-xs[l]),ys[l]+t*(ys[m]-ys[l]));move=!move
      }
     }
    }
    g.stroke()
    const blob=await new Promise(ok=>c.toBlob(ok,'image/png'))
    return {data:await blob.arrayBuffer()}
   })
  }
  return {type:'raster',tiles:['demcontour://{z}/{x}/{y}'],tileSize:256,minzoom:7,maxzoom:14,attribution:'<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noopener">Mapzen Terrain • Quellen</a>'}
 }
 
return {surface,contours}
})()
