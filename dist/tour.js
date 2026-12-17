;(()=>{
const canvas=$('#relief'),ctx=canvas.getContext('2d'),view=$('.viewport'),cache=document.createElement('canvas'),base=cache.getContext('2d'),graph=$('#profile'),gc=graph.getContext('2d')
const {sin,cos,hypot,floor,max,min,exp,abs,round,PI}=Math, clamp=(n,a,b)=>max(a,min(n,b)),fmt=n=>n.toFixed(1).replace('.',',')
let seed=9753,meshRevision=0,gpu=null
try{gpu=createTerrainGPU()}catch{}
const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
const N=384,H=new Float32Array(N*N),noise=Float32Array.from({length:65536},rand),colors=[0,1,2].map(()=>new Uint32Array(N*N))
function sample(x,z){
 let i=floor(x),j=floor(z),a=x-i,b=z-j;a*=a*(3-2*a);b*=b*(3-2*b)
 const n=(p,q)=>noise[(p&255)+(q&255)*256]
 return (1-b)*((1-a)*n(i,j)+a*n(i+1,j))+b*((1-a)*n(i,j+1)+a*n(i+1,j+1))
}
const index=(x,z)=>clamp(round((x+1)*(N-1)/2),0,N-1)+N*clamp(round((z+1)*(N-1)/2),0,N-1)
const pack=(r,g,b)=>0xff000000|clamp(r,0,255)|clamp(g,0,255)<<8|clamp(b,0,255)<<16
function build(){
 for(let k=0;k<H.length;k++){
  const x=k%N*2/(N-1)-1,z=floor(k/N)*2/(N-1)-1
  const peak=(px,pz,size)=>max(0,1-hypot(x-px,z-pz)/size)
  let ridge=max(.92*peak(.23,-.68,.78),.7*peak(-.52,-.72,.69),.65*peak(.8,-.35,.67),.45*peak(-.85,.04,.48),.32*peak(.82,.5,.5),.23*peak(-.64,.8,.44))
  let m=0
  for(let f=3;f<250;f*=2)m+=(.6-abs(sample(x*f+43,z*f+15)-.5)*2)*(.29/(f**.8))
  let lake=hypot((x+.22+.05*sin(10*z))/.33,(z-.14)/.42)
  H[k]=max(0,.082+ridge*(.8+1.3*m)+m*(.51+ridge)-.24*max(0,1-lake*.72))
 }
 shade()
}
function shade(){
 meshRevision++
 for(let k=0;k<H.length;k++){
  let h=H[k],dx=(H[k+1]||0)-(H[k-1]||0),dz=(H[k+N]||0)-(H[k-N]||0),g=hypot(dx,dz)*N/4,shine=(1-dx*133+dz*96)/hypot(1,g*1.6)
  let v=clamp(.77+shine*.31+rand()*.12,.39,1.35),snow=h+rand()*.09-g*.04
  let [r,b,c]=snow>.53?[232,241,233]:snow>.395||g>1.8?[158,154,136]:h>.24?[153,173,100]:h>.115?[60,121,82]:[99,155,94]
  if(!h){v=.93+rand()*.09;r=31;b=165;c=171}
  else if(h<.013){r=192;b=197;c=149}
  r*=v;b*=v;c*=v
  colors[0][k]=pack(r,b,c)
  colors[1][k]=pack(r*1.16+24,b*.69+7,c*.49+28)
  colors[2][k]=pack(r*.32+3,b*.47+6,c*.63+26)
 }
}
const tours=[
 ['Grünsee-Runde',12.4,642,[[-.24,.64],[-.48,.57],[-.63,.19],[-.57,-.19],[-.38,-.34],[-.05,-.27],[.22,-.12],[.37,.13],[.28,.39],[.03,.59],[-.24,.64]],['Start','Seeufer','Passhöhe','Ziel']],
 ['Am Gipfelgrat',8.6,935,[[-.68,.61],[-.61,.39],[-.72,.12],[-.57,-.21],[-.38,-.44],[-.22,-.48],[-.06,-.62],[.03,-.53],[.22,-.68]],['Hütte','Wald','Grat','Gipfel']],
 ['Durch das Tal',6.2,218,[[-.76,.7],[-.35,.73],[.05,.64],[.36,.41],[.58,.2],[.4,.03],[.56,-.1],[.71,-.25]],['Brücke','Wiese','Bach','Alm']]
]
let points=[],distance=0,stops=[],pct=0,selected=0,sky=0,contours=false,angle=-.36,tilt=.56,zoom=1,spin=false,playing=false,rate=1,visible=false,raf=0,then=0,lastPaint=0,dirty=true,ready=false,w,h,scale,cx,cy
const height=(x,z)=>H[index(x,z)]
let local=null, follow=false,introStart=0
const legend=$('#legend').textContent
function parseGPX(xml){
 if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Diese Datei enthält nicht unterstützte XML-Deklarationen.')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(doc.documentElement.localName!=='gpx'||doc.getElementsByTagName('parsererror').length)throw Error('Die Datei ist kein lesbares GPX-Dokument.')
 const segments=[...doc.getElementsByTagNameNS('*','trkseg')]
 if(!segments.length)segments.push(...doc.getElementsByTagNameNS('*','rte'))
 const raw=[];let total=0,ascent=0,lat0,lon0,x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity,lo=Infinity,hi=-Infinity
 const rad=PI/180,delta=a=>(a+540)%360-180
 for(const segment of segments){
  let last=null
  for(const p of segment.children){
   if(!['rtept','trkpt'].includes(p.localName))continue
   const lat=Number(p.getAttribute('lat')?.trim()||NaN),lon=Number(p.getAttribute('lon')?.trim()||NaN)
   if(!(abs(lat)<=90&&abs(lon)<=180))throw Error('Mindestens ein Wegpunkt hat ungültige Koordinaten.')
   let ele=Number([...p.children].find(c=>c.localName==='ele')?.textContent.trim()||NaN)
   if(!Number.isFinite(ele)||abs(ele)>20000)ele=null
   if(!raw.length){lat0=lat;lon0=lon}
   let x=delta(lon-lon0)*cos(lat0*rad)*111195,z=(lat0-lat)*111195
   if(last){
    let a=sin((lat-last.lat)*rad/2)**2+cos(lat*rad)*cos(last.lat*rad)*sin(delta(lon-last.lon)*rad/2)**2
    total+=12742000*Math.asin(min(1,Math.sqrt(a)))
    if(ele!==null&&last.ele!==null)ascent+=max(0,ele-last.ele)
   }
   if(ele!==null){lo=min(lo,ele);hi=max(hi,ele)}
   x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)
   last={lat,lon,x,z,ele,d:total,start:!last};raw.push(last)
  }
 }
 if(!total||raw.length<2)throw Error('Keine Strecke gefunden. Wähle eine GPX-Datei mit Track oder Route.')
 if(max(x1-x0,z1-z0)>800000)throw Error('Für diese lokale Ansicht bitte einen kürzeren Abschnitt bis 800 km Ausdehnung wählen.')
 const span=max(x1-x0,z1-z0,1)/1.7,vertical=.55/max(hi-lo,1),p=[],heights=[],breaks=new Set()
 let k=0
 for(let j=0;j<=500;j++){
  const d=total*j/500
  while(k<raw.length-2&&raw[k+1].d<d){k++;if(raw[k].start)breaks.add(j)}
  const a=raw[k],b=raw[k+1],f=b.start?0:clamp((d-a.d)/(b.d-a.d||1),0,1),lerp=(x,y)=>x+(y-x)*f
  const ele=a.ele===null||b.ele===null?null:lerp(a.ele,b.ele)
  p.push([(lerp(a.x,b.x)-(x0+x1)/2)/span,(lerp(a.z,b.z)-(z0+z1)/2)/span,ele===null?.06:.06+(ele-lo)*vertical])
  heights.push(ele)
 }
 return {geo:(x,z)=>[lat0-(z*span+(z0+z1)/2)/111195,lon0+(x*span+(x0+x1)/2)/(cos(lat0*rad)*111195)],p,heights,breaks,km:total/1000,up:lo===Infinity?null:round(ascent),count:raw.length,missing:raw.some(q=>q.ele===null)}
}
let revision=0
async function openFile(file){
 if(!file)return
 const id=++revision
 try{
  if(file.size>8*1024*1024)throw Error('Die Datei ist größer als 8 MB. Bitte wähle einen kürzeren Track.')
  if(!/\.gpx$/i.test(file.name))throw Error('Bitte wähle eine Datei mit der Endung .gpx.')
  const xml=await file.text()
  if(id!==revision)return
  const data=parseGPX(xml)
  local=data
  $('#mine').hidden=$('#forget').hidden=false
  $('#result').textContent=data.count.toLocaleString('de-DE')+' Punkte eingelesen. Die Datei bleibt auf deinem Gerät.'
  select(3);view.scrollIntoView({block:'center'})
 }catch(e){$('#result').textContent=e.message}
}
$('#pick').onclick=()=>$('#gpx').click()
$('#gpx').onchange=e=>{openFile(e.target.files[0]);e.target.value=''}
$('#forget').onclick=()=>{try{const r=indexedDB.open('lh2gpx-web-v1');r.onupgradeneeded=()=>r.transaction.abort();r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('bridge'))return db.close();const t=db.transaction('bridge','readwrite');t.objectStore('bridge').delete('track');t.oncomplete=t.onabort=()=>db.close()}}catch{}revision++;if(selected===3)select(0);local=null;$('#mine').hidden=$('#forget').hidden=true;$('#result').textContent='Die eigene Tour wurde aus der Vorschau entfernt.'}
const upload=$('#upload')
upload.ondragover=e=>{e.preventDefault();upload.classList.add('drag')}
upload.ondragleave=()=>upload.classList.remove('drag')
upload.ondrop=e=>{e.preventDefault();upload.classList.remove('drag');openFile(e.dataTransfer.files[0])}
function trackCamera(on){follow=on;$('#follow').setAttribute('aria-pressed',on);refresh()}
$('#follow').onclick=()=>trackCamera(!follow)
function large(on){
 document.body.classList.toggle('big',on);$('#wide').setAttribute('aria-pressed',on)
 $('#wide').setAttribute('aria-label',on?'Großansicht schließen':'Großansicht')
 for(const el of document.body.children)if(el!==$('#tour')&&!['SCRIPT','DIALOG'].includes(el.tagName))el.inert=on
 if(!on)view.scrollIntoView({block:'center'})
 refresh()
}
$('#wide').onclick=()=>large(!document.body.classList.contains('big'))
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('big'))large(false)})
function wireframe(){
 base.strokeStyle='#c2f6d541';base.lineWidth=1
 for(let a=-10;a<=10;a++){
  base.beginPath();base.moveTo(...place(a/10,-1,0));base.lineTo(...place(a/10,1,0));base.moveTo(...place(-1,a/10,0));base.lineTo(...place(1,a/10,0));base.stroke()
 }
 base.strokeStyle='#071d1980';base.lineWidth=3;base.beginPath()
 points.forEach(([x,z],i)=>{if(!i||local.breaks.has(i))base.moveTo(...place(x,z,0));else base.lineTo(...place(x,z,0))});base.stroke()
 base.strokeStyle='#b9ffcf66';base.lineWidth=1;base.beginPath()
 points.forEach(([x,z,y],i)=>{if(i%4===0){base.moveTo(...place(x,z,0));base.lineTo(...place(x,z,y))}});base.stroke()
}

const reliefButton=document.createElement('button')
reliefButton.hidden=true;reliefButton.textContent='Gelände laden · Mapzen / AWS'
$('#legend').after(reliefButton)
reliefButton.onclick=async()=>{
 if(!confirm('Für das Gelände werden Kartenausschnitt und IP an Amazon S3 übermittelt. Laden?'))return
 let current=local;reliefButton.disabled=true
 try{
  const grid=await DEM.surface(current.geo,N)
  if(current!==local)return
  let low=Infinity,high=-Infinity
  for(let h of grid){low=min(low,h);high=max(high,h)}
  current.dem=grid.map(h=>.03+.55*(h-low)/max(10,high-low))
  current.heights=current.p.map(([x,z])=>grid[index(x,z)])
  current.up=round(current.heights.reduce((s,h,i,a)=>s+(i&&!current.breaks.has(i)?max(0,h-a[i-1]):0),0))
  current.p.forEach(q=>q[2]=current.dem[index(...q)]+.009)
  if(selected===3)select(3)
 }catch(e){$('#legend').textContent='Gelände konnte nicht geladen werden: '+e.message}
 finally{reliefButton.disabled=false}
}
let usingDEM=false
function select(n){
 introStart=0;if(!ready){build();ready=true}
 if(n===3&&!local)return
 reliefButton.hidden=n!==3||!!local?.dem
 if(n===3&&local.dem){H.set(local.dem);shade();usingDEM=true}
 else if(usingDEM){build();usingDEM=false}
 $('#iso').hidden=n===3&&!local.dem
 $('#kind').textContent=n===3?'LOKALE GPX-DATEI':'BEISPIELTOUR'
 $('#legend').textContent=n===3?'Höhen zur besseren Sichtbarkeit überhöht. Aufstieg aus ungeglätteten Höhenwerten. '+(local.missing?'Fehlende Höhen werden flach dargestellt.':''):legend

 if(n===3&&local.dem)$('#legend').innerHTML='Geländehöhen und Aufstieg aus <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen Terrain</a> · vertikal überhöht · Farben stilisiert'
 selected=n;mark('.trackList button',n);let [name,km,up,knots,names]=n===3?["Meine Tour",local.km,local.up,[],["Start","25 %","75 %","Ziel"]]:tours[n];distance=km
 $('#trailname').textContent=name
 $('#numbers').innerHTML='<span>Strecke<strong>'+fmt(km)+' km</strong></span><span>Aufstieg<strong>'+(up===null?'–':up+' m')+'</strong></span>'
 points=n===3?local.p:[]
 if(n!==3)for(let i=0;i<=500;i++){
  const q=i/500*(knots.length-1),k=min(knots.length-2,floor(q)),f=q-k
  const [x,z]=[0,1].map(j=>knots[k][j]*(1-f)+knots[k+1][j]*f+.019*sin(i*.27+j*7)*sin(PI*f))
  points.push([x,z,height(x,z)])
 }
 stops=n===3?[0,.25,.75,1]:[0,.28,.61,1]
 if(!n){let hi=points.reduce((a,p,i)=>p[2]>points[a][2]?i:a,0);stops[2]=clamp(hi/500,.36,.88)}
 $('.stops').replaceChildren()
 stops.forEach((v,j)=>{let b=document.createElement('button');b.innerHTML=names[j]+'<span>'+fmt(v*km)+' km</span>';b.onclick=()=>seek(v);$('.stops').append(b)})
 seek(0);dirty=true;requestDraw()
}
function place(x,z,y){
 let a=x*cos(angle)-z*sin(angle),b=x*sin(angle)+z*cos(angle)
 return [cx+a*scale,cy+scale*(b*sin(tilt)-y*cos(tilt))]
}
// Orthographic height field. Traverse each screen column from front to back.
function terrain(){
 const quality=spin||follow||introStart||pointers.size?1:Math.min(1.75,devicePixelRatio)
 w=round(view.clientWidth*quality);h=round(view.clientHeight*quality)
 if(canvas.width!==w||canvas.height!==h){canvas.width=cache.width=w;canvas.height=cache.height=h}else if(selected===3)base.clearRect(0,0,w,h)
 if(!w||!h)return
 cx=w/2;cy=h*.582;scale=min(w*.35,h*.418)*zoom*(follow?1.55:1)
 if(follow){
  const [x,z,y]=points[round(pct*500)], [a,b]=place(x,z,y)
  cx+=w*.5-a;cy+=h*.54-b
 }
 if(selected===3&&!local.dem){wireframe();dirty=false;view.dataset.renderer='wireframe';return}
 if(gpu){
  try{const mesh=gpu.draw({w,h,cx,cy,scale,angle,tilt,contours,heights:H,palette:colors[sky],n:N,revision:meshRevision*3+sky})
   if(mesh){base.clearRect(0,0,w,h);base.drawImage(mesh,0,0);dirty=false;view.dataset.renderer='webgl';return}
  }catch{gpu=null}
 }
 view.dataset.renderer='canvas'
 const pixels=base.createImageData(w,h),data=new Uint32Array(pixels.data.buffer)
 const c=cos(angle),s=sin(angle),st=sin(tilt),ct=cos(tilt),palette=colors[sky],step=1/scale
 const edge1=pack(72,91,76),edge2=pack(40,65,56),edge3=pack(26,47,45),isoColor=pack(201,215,168)
 for(let u=max(0,floor(cx-scale*1.42));u<min(w,cx+scale*1.42);u++){
  const a=(u-cx)/scale
  let bottom=h,prev=-1,lastBand=-1
  for(let b=1.42;b>=-1.42;b-=step){
   let x=a*c+b*s,z=b*c-a*s
   if(abs(x)>1||abs(z)>1){if(prev>=0)break;continue}
   let k=index(x,z),y=H[k],row=max(0,round(cy+scale*(b*st-y*ct)))
   if(prev<0){
    bottom=min(h,round(cy+scale*(b*st+.145*ct)))
    let ground=round(cy+scale*b*st)
    for(let v=max(0,row);v<bottom;v++){let d=(v-ground)/scale;data[u+v*w]=d<.018?edge1:d<.075?edge2:edge3}
    bottom=row
   }
   if(row<bottom){
    let band=floor(y*22),color=contours&&band!==lastBand&&y>0?isoColor:palette[k]
    for(let v=min(h,bottom)-1;v>=row;v--)data[u+v*w]=color
    bottom=row;lastBand=band
   }
   prev=k
  }
 }
 base.putImageData(pixels,0,0)
 dirty=false
}
function draw(){
 if(dirty||follow)terrain()
 if(!w)return
 const d=w/view.clientWidth
 ctx.clearRect(0,0,w,h);ctx.drawImage(cache,0,0)
 const i=round(pct*500),path=points.map(([x,z,y])=>place(x,z,y+.013))
 ctx.lineJoin=ctx.lineCap='round'
 function route(last,color,size){
  ctx.beginPath();for(let j=0;j<=last;j++){if(selected===3&&local.breaks.has(j))ctx.moveTo(...path[j]);else ctx.lineTo(...path[j])}
  ctx.lineWidth=size*d;ctx.strokeStyle=color;ctx.stroke()
 }
 route(500,'#13372dd0',6);route(500,'#fff9da',3.3);route(i,'#ffb040',4)
 function dot(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r*d,0,PI*2);ctx.fill()}
 stops.forEach(p=>{let [x,y]=path[round(p*500)];dot(x,y,5,'#fff');dot(x,y,3,'#16382d')})
 const [x,y]=path[i]
 dot(x,y,12,'#fff7');dot(x,y,6,'#153e34');dot(x,y,4,'#ffba47')
 ctx.strokeStyle='#fff';ctx.lineWidth=1.5*d;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y-26*d);ctx.stroke();dot(x,y-30*d,8,'white');dot(x,y-30*d,5,'#e98729')
 $('.compass').style.transform='rotate('+Math.atan2(sin(angle),cos(angle)*sin(tilt))+'rad)'
}
function profile(){
 const r=graph.getBoundingClientRect(),width=graph.width=round(r.width*2),hh=graph.height=round(r.height*2)
 let arr=points.map(p=>p[2]),low=min(...arr),high=max(...arr),pos=round(pct*500)
 const y=i=>hh-18-(arr[i]-low)/(high-low||1)*(hh-36)
 const fill=gc.createLinearGradient(0,0,0,hh);fill.addColorStop(0,'#c9f49c99');fill.addColorStop(1,'#c9f49c09')
 gc.beginPath();for(let i=0;i<=500;i++)gc.lineTo(width*i/500,y(i))
 gc.lineWidth=3;gc.strokeStyle='#b9daaa';gc.stroke();gc.lineTo(width,hh);gc.lineTo(0,hh);gc.fillStyle=fill;gc.fill()
 gc.fillStyle='#cdf49027';gc.fillRect(0,0,width*pct,hh)
 gc.fillStyle='#ffc164';gc.fillRect(width*pct-1,0,3,hh);gc.beginPath();gc.arc(width*pct,y(pos),8,0,PI*2);gc.fill()
 let km=fmt(distance*pct)+' km',alt=selected===3?(local.heights[pos]===null?'–':round(local.heights[pos])+' m'):round(1040+arr[pos]*1150)+' m'
 $('#kilometers').textContent=km;$('#altitude').textContent=alt+' Höhe'
 $('#position').value=round(pct*1000);$('#position').setAttribute('aria-valuetext',km+', '+alt)
 mark('.stops button',stops.reduce((a,p,j)=>p<=pct+.0001?j:a,0))
}
function run(on){playing=on;if(!on&&points.length)profile();$('#go').innerHTML='<i>'+icon(on?'pause':'play')+'</i>';$('#go').setAttribute('aria-label',on?'3D-Tour pausieren':'3D-Tour abspielen');requestDraw()}
function seek(v){run(false);pct=v;profile();requestDraw()}
function requestDraw(){if(visible&&!raf)raf=requestAnimationFrame(loop)}
function loop(now){
 raf=0;if(!visible)return
 let dt=then?min(.06,(now-then)/1000):0;then=now
 if(introStart){const f=clamp((now-introStart)/1400,0,1);angle=-.36-.46*(1-f)**3;tilt=.56+.57*(1-f)**3;dirty=true;if(f===1)introStart=0}
 if(spin){angle+=dt*.32;dirty=true}
 if(playing){pct=min(1,pct+dt*rate/30);if(pct===1)run(false)}
 if(now-lastPaint>=30||!(spin||playing)){lastPaint=now;draw();if(playing||pct===1)profile()}
 if(playing||spin||introStart)requestDraw();else then=0
}
function refresh(){dirty=true;requestDraw()}
function orbit(on){introStart=0;spin=on;$('#orbit').setAttribute('aria-pressed',on);refresh()}
function camera(dx=0,dy=0,factor=1){orbit(false);angle+=dx;tilt=clamp(tilt+dy,.25,1.46);zoom=clamp(zoom*factor,.65,2.4);refresh()}
const pointers=new Map()
function gap(){let [a,b]=pointers.values();return hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,e);orbit(false)}
canvas.onpointermove=e=>{let a=pointers.get(e.pointerId);if(!a)return;let old=pointers.size===2?gap():0;pointers.set(e.pointerId,e);if(old)camera(0,0,gap()/old);else camera((e.x-a.x)*.009,(a.y-e.y)*.006)}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{pointers.delete(e.pointerId);refresh()}
canvas.onkeydown=e=>{let m={ArrowRight:[.15],ArrowLeft:[-.15],ArrowUp:[0,.1],ArrowDown:[0,-.1],'+':[0,0,1.12],'-':[0,0,.89]}[e.key];if(m){e.preventDefault();camera(...m)}}
all('.zoom button:not(#wide)').forEach((b,j)=>b.onclick=()=>{if(j===2){trackCamera(false);angle=-.36;tilt=.56;zoom=1}camera(0,0,[1.15,1/1.15,1][j])})
$('#go').onclick=()=>{if(pct===1)pct=0;run(!playing)}
$('#rate').onclick=e=>{rate=rate===4?.5:rate*2;e.currentTarget.textContent=String(rate).replace('.',',')+'×'}
$('#orbit').onclick=()=>orbit(!spin)
$('#iso').onclick=e=>{contours=!contours;e.currentTarget.setAttribute('aria-pressed',contours);refresh()}
$('#light').onclick=e=>{sky=(sky+1)%3;view.dataset.sky=sky;e.currentTarget.innerHTML='<i>'+icon('sun')+'</i>'+['Tag','Abend','Nacht'][sky];refresh()}
$('#position').oninput=e=>seek(e.target.value/1000)
all('.trackList button').forEach((b,i)=>b.onclick=()=>select(i))
new ResizeObserver(()=>{refresh();if(points.length)profile()}).observe(view)
new IntersectionObserver(es=>{visible=es[0].isIntersecting;if(visible){if(!ready){select(0);if(!reduce.matches){introStart=performance.now()}}requestDraw()}else then=0},{rootMargin:'180px'}).observe($('#tour'))
if(new URLSearchParams(location.search).get('track')==='local'){
 const req=indexedDB.open('lh2gpx-web-v1')
 req.onupgradeneeded=()=>req.transaction.abort()
 req.onsuccess=()=>{
  const db=req.result
  db.onversionchange=()=>db.close()
  if(!db.objectStoreNames.contains('bridge')){db.close();return}
  // Letzte übergebene Strecke bleibt erhalten: Neuladen oder späteres Öffnen des Links zeigt weiter die eigene Tour.
  const t=db.transaction('bridge','readonly'),q=t.objectStore('bridge').get('track')
  t.oncomplete=t.onabort=()=>db.close()
  q.onsuccess=()=>{if(q.result?.xml)openFile(new File([q.result.xml],'Tour.gpx'))}
 }
}

})()
