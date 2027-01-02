'use strict'
/* Einfache Karte ohne WebGL: OpenStreetMap-Kacheln und die eigenen Wege auf einer 2D-Fläche. Lädt nur, wenn MapLibre nicht startet (geo.js). */
const FlatMap=(()=>{
 const S=256,MINZ=2,MAXZ=18
 const x=lon=>(lon+180)/360,y=lat=>{const s=Math.sin(Math.max(-85.05,Math.min(85.05,lat))*Math.PI/180);return .5-Math.log((1+s)/(1-s))/(4*Math.PI)}
 /** Weltkoordinaten 0..1, Ausschnitt so groß, dass alle Punkte mit Rand hineinpassen. */
 function fit(pts,w,h,pad=40){
  if(!pts.length)return{x:x(10),y:y(51),z:5}
  let a=1/0,b=1/0,c=-1/0,d=-1/0;for(const p of pts){a=Math.min(a,p[0]);c=Math.max(c,p[0]);b=Math.min(b,p[1]);d=Math.max(d,p[1])}
  const z=Math.min(Math.log2(Math.max(1,w-2*pad)/S/Math.max(c-a,1e-9)),Math.log2(Math.max(1,h-2*pad)/S/Math.max(d-b,1e-9)))
  return{x:(a+c)/2,y:(b+d)/2,z:Math.max(MINZ,Math.min(16,z))}
 }
 /** Kacheln, die den Ausschnitt decken: [z, x, y, links, oben, Größe]. Über die Datumsgrenze geht es weiter. */
 function tiles(v,w,h){
  const z=Math.max(0,Math.min(MAXZ,Math.round(v.z))),n=2**z,size=S*2**(v.z-z),left=v.x*n-w/2/size,top=v.y*n-h/2/size,out=[]
  for(let ty=Math.max(0,Math.floor(top));ty<Math.min(n,top+h/size);ty++)for(let tx=Math.floor(left);tx<left+w/size;tx++)out.push([z,(tx%n+n)%n,ty,(tx-left)*size,(ty-top)*size,size])
  return out
 }
 /** Nächster Weg an einer Stelle, höchstens `reach` Pixel entfernt. */
 function hit(ways,px,py,at,reach=18){
  let best=null,d=reach
  for(const w of ways)for(let i=0;i<w.pts.length;i++){const a=at(w.pts[i]),b=i?at(w.pts[i-1]):a,dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy,t=l?Math.max(0,Math.min(1,((px-a[0])*dx+(py-a[1])*dy)/l)):0,e=Math.hypot(px-a[0]-t*dx,py-a[1]-t*dy);if(e<d){d=e;best=w}}
  return best
 }
 const pure={x,y,fit,tiles,hit}
 if(typeof document==='undefined')return pure

 const cache=new Map(),pointers=new Map()
 let box,cv,v=null,ways=[],online=true,pick=()=>{},frame=0,moved=0,picked=null
 const draw=()=>{frame||=requestAnimationFrame(paint)}
 function tile(z,tx,ty){
  const k=z+'/'+tx+'/'+ty;let i=cache.get(k)
  if(!i){i=new Image();i.decoding='async';i.referrerPolicy='strict-origin-when-cross-origin';i.onload=draw;i.src='https://tile.openstreetmap.org/'+k+'.png'}
  cache.delete(k);cache.set(k,i);if(cache.size>220)cache.delete(cache.keys().next().value)
  return i
 }
 const at=p=>{const k=S*2**v.z;return[(p[0]-v.x)*k+cv.clientWidth/2,(p[1]-v.y)*k+cv.clientHeight/2]}
 function paint(){
  frame=0;const w=cv.clientWidth,h=cv.clientHeight,r=Math.min(2,devicePixelRatio||1);if(!w||!h||!v)return
  if(cv.width!==Math.round(w*r)||cv.height!==Math.round(h*r)){cv.width=Math.round(w*r);cv.height=Math.round(h*r)}
  const c=cv.getContext('2d'),css=getComputedStyle(document.documentElement),dark=matchMedia('(prefers-color-scheme:dark)').matches&&document.documentElement.dataset.theme!=='light'||document.documentElement.dataset.theme==='dark'
  c.setTransform(r,0,0,r,0,0);c.fillStyle=css.getPropertyValue('--surface-2')||'#dfe7dc';c.fillRect(0,0,w,h)
  if(online){if(dark)c.globalAlpha=.55;for(const [z,tx,ty,l,t,s] of tiles(v,w,h)){const i=tile(z,tx,ty);if(i.complete&&i.naturalWidth)c.drawImage(i,l,t,s+.6,s+.6)}c.globalAlpha=1}
  c.lineJoin=c.lineCap='round'
  const line=(way,color,width)=>{c.beginPath();let on=false,ox=0,oy=0;for(const p of way.pts){const[a,b]=at(p);if(p[2])on=false;if(on&&Math.abs(a-ox)+Math.abs(b-oy)<1.2)continue;on?c.lineTo(a,b):c.moveTo(a,b);on=true;ox=a;oy=b}c.strokeStyle=color;c.lineWidth=width;c.stroke()}
  for(const o of ways)if(!o.sel){line(o,'#ffffffb0',5);line(o,'#d2491a',2.6)}
  for(const o of ways)if(o.sel){line(o,'#fff',9);line(o,'#007a72',5);for(const[p,f]of[[o.pts[0],'#12a150'],[o.pts.at(-1),'#c2410c']]){const[a,b]=at(p);c.beginPath();c.arc(a,b,6.5,0,7);c.fillStyle=f;c.fill();c.strokeStyle='#fff';c.lineWidth=2.5;c.stroke()}}
 }
 function zoom(by,px=cv.clientWidth/2,py=cv.clientHeight/2){
  const z=Math.max(MINZ,Math.min(MAXZ,v.z+by)),dx=px-cv.clientWidth/2,dy=py-cv.clientHeight/2,a=S*2**v.z,b=S*2**z
  v.x+=dx/a-dx/b;v.y+=dy/a-dy/b;v.z=z;clamp();draw()
 }
 const clamp=()=>{v.x=(v.x%1+1)%1;v.y=Math.max(0,Math.min(1,v.y))}
 const all=()=>{const s=ways.filter(o=>o.sel);v=fit((s.length?s:ways).flatMap(o=>o.pts),cv.clientWidth,cv.clientHeight);clamp();draw()}
 function build(el){
  box=document.createElement('div');box.className='flat'
  box.innerHTML='<canvas tabindex="0" role="application" aria-label="Einfache Karte. Pfeiltasten verschieben, Plus und Minus zoomen"></canvas><div class="flat-do"><button type="button" data-z="1" aria-label="Vergrößern">+</button><button type="button" data-z="-1" aria-label="Verkleinern">−</button><button type="button" data-z="0" aria-label="Alles zeigen">⤢</button></div><a class="flat-src" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>'
  el.replaceChildren(box);cv=box.querySelector('canvas')
  box.onclick=e=>{const b=e.target.closest('[data-z]');if(b)+b.dataset.z?zoom(+b.dataset.z):all()}
  cv.onwheel=e=>{e.preventDefault();const r=cv.getBoundingClientRect();zoom(-Math.sign(e.deltaY)*Math.min(1,Math.abs(e.deltaY)/240),e.clientX-r.left,e.clientY-r.top)}
  cv.ondblclick=e=>{const r=cv.getBoundingClientRect();zoom(1,e.clientX-r.left,e.clientY-r.top)}
  cv.onkeydown=e=>{const k={ArrowLeft:[-80,0],ArrowRight:[80,0],ArrowUp:[0,-80],ArrowDown:[0,80]}[e.key];if(k){v.x+=k[0]/(S*2**v.z);v.y+=k[1]/(S*2**v.z);clamp();draw()}else if(e.key==='+'||e.key==='=')zoom(1);else if(e.key==='-')zoom(-1);else return;e.preventDefault()}
  cv.onpointerdown=e=>{if(!pointers.size)moved=0;pointers.set(e.pointerId,[e.clientX,e.clientY]);cv.setPointerCapture(e.pointerId)}
  cv.onpointermove=e=>{
   const p=pointers.get(e.pointerId);if(!p)return
   const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1],k=S*2**v.z,r=cv.getBoundingClientRect(),n=pointers.size
   if(other){const a=Math.hypot(p[0]-other[0],p[1]-other[1]),b=Math.hypot(e.clientX-other[0],e.clientY-other[1]);if(a>8&&b>8)zoom(Math.log2(b/a),(e.clientX+other[0])/2-r.left,(e.clientY+other[1])/2-r.top)}
   v.x-=(e.clientX-p[0])/k/n;v.y-=(e.clientY-p[1])/k/n;moved+=Math.abs(e.clientX-p[0])+Math.abs(e.clientY-p[1]);pointers.set(e.pointerId,[e.clientX,e.clientY]);clamp();draw()
  }
  cv.onpointerup=e=>{const one=pointers.size===1;pointers.delete(e.pointerId);if(!one||moved>6)return;const r=cv.getBoundingClientRect(),w=hit(ways,e.clientX-r.left,e.clientY-r.top,at);if(w&&!w.sel)pick(w.row)}
  cv.onpointercancel=e=>pointers.delete(e.pointerId)
  let was=0;new ResizeObserver(()=>{const w=cv.clientWidth;if(w&&!was)all();else draw();was=w}).observe(cv)
  new MutationObserver(draw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
 }
 /** rows: gezeigte Einträge, sel: gewählter Weg. Pausen über 10 Minuten trennen die Linie. */
 function show(el,{rows,sel,net,onpick,gapMs=1/0}){
  if(!box)build(el);online=net;pick=onpick
  const per=Math.max(40,Math.floor(60000/Math.max(1,rows.length)))
  ways=rows.filter(r=>r.kind!=='visit'&&r.pts.length>1).map(row=>{const step=Math.max(1,Math.ceil(row.pts.length/(row===sel?8000:per))),pts=[];let gap=false;row.pts.forEach((p,i)=>{const q=row.pts[i-1];gap||=!!q&&p[2]-q[2]>6e5;if(!(i%step)||i===row.pts.length-1){pts.push([x(p[1]),y(p[0]),gap]);gap=false}});return{row,pts,sel:row===sel}})
  box.querySelector('.flat-src').hidden=!net
  const k=rows.length+'|'+(sel?.id||'');if(!v||k!==picked){picked=k;if(cv.clientWidth)all()}else draw()
 }
 return {...pure,show,state:()=>({view:{...v},ways:ways.length,sel:ways.find(o=>o.sel)?.row.id})}
})()
if(typeof module!=='undefined')module.exports=FlatMap
