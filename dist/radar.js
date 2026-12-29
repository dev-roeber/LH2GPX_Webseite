'use strict'
/* LH2GPX · Regenradar (DWD Open Data, WMS „Niederschlagsradar“ = RV-Produkt: 1 km, alle 5 min, Messung der letzten
   3 Tage und Vorhersage für 2 Stunden; dazu die Blitzdichte aus NowCastMIX).
   Statt vieler Kacheln je Zeitschritt lädt das Radar ein einziges Bild je Zeitpunkt in Messauflösung (1 Pixel = 1 km, etwa
   2 kB für die Umgebung), liest die Regenstufen zurück und zeichnet sie selbst: weich, zwischen zwei Messungen in
   Zugrichtung verschoben. Aus denselben Bildern entstehen der Verlauf am Ort und die Zugrichtung.
   Außerhalb Deutschlands kommt das europäische Radarbild von OPERA (EUMETNET): Der eigene Server holt es alle fünf Minuten
   und legt es unter /geo/radar/ als Kacheln ab (backend/ops/radar.py). Es zeigt die letzten drei Stunden, ohne Vorhersage. */
const Radar=(()=>{
 const WMS='https://maps.dwd.de/geoserver/dwd/wms?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/png8&transparent=true&crs=EPSG:3857&layers=dwd:'
 const MIN=6e4,STEP=5*MIN,GRID=2*STEP,SPAN=120,PAST=3.4*864e5,NONE=255,R=6378137,rad=Math.PI/180,ID='radar'
 // Farbskala des Deutschen Wetterdienstes, Untergrenzen in mm/h.
 const MM=[[.1,'#33FFFF'],[.2,'#1ACC9A'],[.4,'#019934'],[1,'#4DB31B'],[2,'#99CC01'],[3,'#CCE601'],[5,'#FFFF01'],[7.5,'#FFC401'],[10,'#FF8901'],[15,'#FF4501'],[30,'#FE0000'],[45,'#E5004C'],[75,'#CC0098'],[100,'#6600CB']]
 const RGB=MM.map(([,c])=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))
 // Zweite Reihe für Farbsehschwäche: Blau wird mit dem Regen dunkler, ab 7,5 mm/h springt die Farbe auf Orange und wird heller.
 const SAFE=['#bfe3ff','#98cffa','#6fb6f2','#4a9ae4','#2c7ccf','#1b60b3','#11468f','#a85a00','#c97400','#e59000','#f7ab1c','#ffc53d','#ffdd55','#fff176'],MAIN=MM.map(m=>m[1]);let COLS=MAIN
 const mx=lon=>lon*rad*R,my=lat=>R*Math.log(Math.tan(Math.PI/4+lat*rad/2)),lngLat=(x,y)=>[x/R/rad,(2*Math.atan(Math.exp(y/R))-Math.PI/2)/rad]
 const snap=t=>Math.floor(t/STEP)*STEP,iso=t=>new Date(t).toISOString()
 /* ---------- Rechnen (ohne Karte, geprüft in check.cjs) ---------- */
 // Ausschnitt: Umgebung (512 km Kartenmaß, in groben Schritten verschoben, damit Schwenken nichts neu lädt) oder ganz Deutschland.
 // Mit eu: außerhalb Deutschlands 3 × 3 Kacheln des Europabildes, weit herausgezoomt ganz Europa.
 const EU={x:-4096e3,y:11264e3,px:1600,size:160,cols:38,rows:30},near=(lon,lat)=>lon>5.3&&lon<15.2&&lat>46.9&&lat<55.4
 function frame(lon,lat,zoom,px,eu){
  const span=px*2*Math.PI*R/(512*2**zoom),home=near(lon,lat)
  if(eu&&(home?span>32e5:span>45e4))return {key:'eu',eu:true,far:true,x:EU.x,y:EU.y,w:1216,h:960,px:8000}
  if(eu&&!home){const g=EU.px*EU.size,c=Math.floor((mx(lon)-EU.x)/g)-1,r=Math.floor((EU.y-my(lat))/g)-1;return {key:'eu'+c+','+r,eu:true,c,r,x:EU.x+c*g,y:EU.y-r*g,w:480,h:480,px:1600}}
  if(span>187500)return {key:'de',far:true,x:45e4,y:75e5,w:700,h:825,px:2000}
  const g=102400,x=Math.round((mx(lon)-256e3)/g)*g,y=Math.round((my(lat)+256e3)/g)*g
  return {key:x+','+y,x,y,w:320,h:320,px:1600}
 }
 const url=(layer,b,t)=>WMS+layer+'&width='+b.w+'&height='+b.h+'&bbox='+[b.x,b.y-b.h*b.px,b.x+b.w*b.px,b.y].join(',')+'&time='+iso(t)
 // Farbe → Stufe 1 bis 14, 0 trocken, NONE außerhalb der Reichweite (grau, Rand magenta).
 function level(r,g,b,a){
  if(a<20)return 0
  let best=0,d=1800
  if(a>200)for(let i=0;i<14;i++){const c=RGB[i],e=(c[0]-r)**2+(c[1]-g)**2+(c[2]-b)**2;if(e<d){d=e;best=i+1}}
  return best||NONE
 }
 // Stufe × 16, damit sich Zwischenwerte weich mischen lassen.
 function decode(d){
  const n=d.length/4,v=new Uint8Array(n),memo=new Map();let wet=0
  for(let i=0,o=0;i<n;i++,o+=4){if(!d[o+3])continue
   const k=(d[o]<<24|d[o+1]<<16|d[o+2]<<8|d[o+3])>>>0;let l=memo.get(k);if(l===undefined)memo.set(k,l=level(d[o],d[o+1],d[o+2],d[o+3]))
   if(l===NONE)v[i]=NONE;else if(l){v[i]=l*16;wet++}}
  return {v,wet}
 }
 // Europabild: 4 Bit Grau, 0 trocken, 1 bis 14 Stufe, 15 kein Radar. Kopiert eine Kachel an ihre Stelle.
 function tile(v,W,d,w,h,x0,y0){let wet=0;for(let y=0,o=0;y<h;y++)for(let x=0,i=(y0+y)*W+x0;x<w;x++,i++,o+=4){const l=Math.round(d[o]/17);v[i]=l>14?NONE:l*16;if(l&&l<15)wet++}return wet}
 // Blitzbild: alles Farbige zählt, Grau und Schwarz sind Hintergrund.
 function strikes(d,w){
  const out=[];for(let i=0,o=0;o<d.length;i++,o+=4)if(d[o+3]>120&&Math.max(d[o],d[o+1],d[o+2])-Math.min(d[o],d[o+1],d[o+2])>20)out.push([i%w,i/w|0]);return out
 }
 // Leichtes Glätten nimmt die Kästchen der 1-km-Messung heraus.
 function soften(v,w,h){
  const o=new Uint8Array(v.length),c=i=>v[i]===NONE?0:v[i]
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
   if(!(v[i]|v[i-1]|v[i+1]|v[i-w]|v[i+w]|v[i-w-1]|v[i-w+1]|v[i+w-1]|v[i+w+1]))continue
   o[i]=(c(i)*4+(c(i-1)+c(i+1)+c(i-w)+c(i+w))*2+c(i-w-1)+c(i-w+1)+c(i+w-1)+c(i+w+1)+8)>>4}
  return o
 }
 // Verschiebung des Regens von A nach B in Pixeln (kleinste Abweichung, erst grob, dann fein). null: zu wenig Regen oder kein klarer Zug.
 function flow(A,B,w,h,max){
  const cost=(dx,dy,s)=>{let e=0,n=0
   for(let y=max;y<h-max;y+=s)for(let x=max,i=y*w+max;x<w-max;x+=s,i+=s){const a=A[i],b=B[i+dy*w+dx];if(a===NONE||b===NONE)continue;n++;e+=a>b?a-b:b-a}
   return n?e/n:Infinity}
  let wet=0;for(let i=0;i<A.length;i+=4)if(A[i]&&A[i]!==NONE)wet++
  if(wet<30)return null
  const c=max>12?3:1,still=cost(0,0,2);let best=still,bx=0,by=0
  const look=(x0,y0,r,st,s)=>{let b=Infinity,X=x0,Y=y0;for(let y=Math.max(-max,y0-r);y<=Math.min(max,y0+r);y+=st)for(let x=Math.max(-max,x0-r);x<=Math.min(max,x0+r);x+=st){const e=cost(x,y,s);if(e<b){b=e;X=x;Y=y}}return [b,X,Y]}
  let [,X,Y]=look(0,0,max-max%c,c,c>1?4:3);[best,bx,by]=look(X,Y,c,1,2)
  return best<still*.9?[bx,by]:still===0||bx||by?null:[0,0]
 }
 const WIND=['Norden','Nordosten','Osten','Südosten','Süden','Südwesten','Westen','Nordwesten']
 function motion(d,ms,lat,px){
  if(!d)return null
  const km=Math.hypot(d[0],d[1])*px*Math.cos(lat*rad)/1000,v=km/(ms/36e5)
  return {kmh:Math.round(v/5)*5,to:WIND[Math.round(Math.atan2(d[0],-d[1])/rad/45+8)%8]}
 }
 // Stufe am Ort: Umkreis von 1 km, einzelne Störpixel zählen nicht.
 function probe(v,w,h,x,y){
  x=Math.floor(x);y=Math.floor(y);if(x<1||y<1||x>w-2||y>h-2)return -1
  if(v[y*w+x]===NONE)return -1
  let n=0,m=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const q=v[(y+j)*w+x+i];if(q&&q!==NONE){n++;m=Math.max(m,q)}}
  return n>2?m/16:v[y*w+x]/16
 }
 const amount=l=>{const mm=MM[l-1]?.[0]??0;return mm<2?'leichter Regen':mm<10?'mäßiger Regen':mm<45?'starker Regen':'sehr starker Regen'}
 const about=ms=>{const m=Math.max(5,Math.round(ms/STEP)*5);return m<60?m+' Min':m%60?'1 Std '+(m%60)+' Min':m/60+' Std'}
 // Klartext aus dem Verlauf [{t,l}] ab jetzt.
 function outlook(list,now){
  const f=list.filter(q=>q.t>=snap(now)&&q.l>=0);if(!f.length)return list.some(q=>q.l<0)?'Hier misst das Radar nicht':''
  const last=f.at(-1).t-now
  if(f[0].l){const e=f.findIndex((q,i)=>!q.l&&!f[i+1]?.l),a=amount(f[0].l),A=a[0].toUpperCase()+a.slice(1);return e<0?A+(last>15*MIN?', noch über '+about(last):''):A+', endet in etwa '+about(f[e].t-now)}
  const s=f.findIndex(q=>q.l);if(s<0)return last>15*MIN?'Trocken für die nächsten '+(last>105*MIN?'2 Std':about(last)):'Gerade trocken'
  const top=Math.max(...f.slice(s,s+4).map(q=>q.l)),a=amount(top);return a[0].toUpperCase()+a.slice(1)+' in etwa '+about(f[s].t-now)
 }
 // Farbtabelle: 16 Zwischenstufen je Farbe, Rand der Zellen läuft weich aus. ABGR für Uint32Array.
 const table=cols=>{const RGB=cols.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))),o=new Uint32Array(256)
  for(let i=5;i<256;i++){const l=i/16,a=l<1?(l-.3)/.7*.62:Math.min(.95,.62+(l-1)*.045),k=Math.max(0,Math.min(13,l-1)),j=Math.min(12,k|0),f=k-j,c=RGB[j].map((x,q)=>Math.round(x+(RGB[j+1][q]-x)*f));o[i]=(Math.round(a*255)<<24|c[2]<<16|c[1]<<8|c[0])>>>0}
  return o}
 let LUT=table(MAIN);const palette=safe=>{const next=safe?SAFE:MAIN;if(next===COLS)return false;COLS=next;LUT=table(next);return true}
 /* Zeichnet das Feld zwischen A und B (Anteil f). d ist die Verschiebung A → B: Der Regen zieht weiter, statt nur überzublenden. */
 function paint(out,W,A,B,f,d,w,h,s){
  out.fill(0)
  const ax=-f*d[0],ay=-f*d[1],bx=(1-f)*d[0],by=(1-f)*d[1],rim=14
  const at=(v,x,y)=>{if(x<0||y<0||x>=w-1||y>=h-1)return 0
   const X=x|0,Y=y|0,i=Y*w+X,a=v[i],b=v[i+1],c=v[i+w],e=v[i+w+1];if(!(a|b|c|e))return 0
   const u=x-X,t=y-Y;return (a+(b-a)*u)*(1-t)+(c+(e-c)*u)*t}
  for(let j=0,q=0;j<h*s;j++){const y=(j+.5)/s-.5
   for(let i=0;i<W;i++,q++){const x=(i+.5)/s-.5
    let v=f<1?at(A,x+ax,y+ay)*(1-f):0;if(f>0)v+=at(B,x+bx,y+by)*f
    if(v<5)continue
    let c=LUT[v+.5|0];const m=Math.min(x,y,w-1-x,h-1-y);if(m<rim)c=((c>>>24)*Math.max(0,m/rim)<<24|c&0xffffff)>>>0
    out[q]=c}}
 }
 /* ---------- Karte und Anzeige ---------- */
 function create(o){
  const {map,host,icon}=o,store=new Map(),pend=new Map(),flows=new Map()
  let bytes=0,bad=0,fails=0,seq=0,at=null,force=false,halt=null,busy=0,box=null,cv=null,ctx=null,img=null,out=null,shown=null,pos=null,timer=0,last=0,drawn='',lost=false,credit=false,again=0
  const queue=[]
  /* Laden: höchstens sechs Bilder zugleich. Vorhersagen gelten nur für ihren Messlauf und werden danach neu geholt. */
  const lauf=()=>snap(Date.now()-3*MIN)
  const id=(layer,b,t)=>layer+b.key+'|'+t+(!b.eu&&t>=lauf()-STEP?'|'+lauf():'')
  /* Europa: welche Zeiten auf dem Server liegen. Älter als 40 Minuten oder nicht erreichbar heißt: wie bisher nur Deutschland. */
  const eu={times:[],set:new Set(),maps:new Map(),asked:0},euOn=()=>eu.times.length>0&&eu.times.at(-1)>Date.now()-40*MIN
  const avail=(b,t)=>!b?.eu||eu.set.has(t)
  async function times(){
   if(euOn()&&!box?.eu)return
   const wait=euOn()?MIN:5*MIN;if(Date.now()-eu.asked<wait||euOn()&&eu.times.at(-1)>Date.now()-7*MIN)return
   eu.asked=Date.now()
   const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),8000);open.add(stop)
   try{const r=await fetch('geo/radar/index.json',{cache:'no-store',signal:stop.signal});if(!r.ok)return
    const l=(await r.json()).times.map(m=>m*MIN).sort((a,b)=>a-b),was=euOn(),old=eu.times.at(-1);eu.times=l;eu.set=new Set(l);for(const k of eu.maps.keys())if(!eu.set.has(k))eu.maps.delete(k)
    if(was!==euOn()||box?.eu&&old!==l.at(-1))follow()
   }catch{}finally{clearTimeout(clock);open.delete(stop)}
  }
  const have=(b,t,layer='N')=>{const k=id(layer,b,t),f=store.get(k);if(f){store.delete(k);store.set(k,f)}return f}
  // Wartendes verwerfen, ohne dass jemand ewig darauf wartet.
  const drop=()=>{for(const q of queue.splice(0)){pend.delete(q.k);q.done(null)}}
  function pump(){while(busy<6&&queue.length){busy++;queue.shift().run().finally(()=>{busy--;pump()})}}
  const tool=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  /* Beim Verlassen der Seite offene Abrufe selbst beenden, sonst meldet Safari jeden als Fehler. Bleibt die Seite doch offen, geht es nach zwei Sekunden weiter. */
  const open=new Set();let leaving=0
  const leave=()=>{leaving=Date.now()+2000;drop();for(const c of open)c.abort()}
  addEventListener('beforeunload',leave);addEventListener('pagehide',leave);addEventListener('pageshow',()=>{leaving=0})
  async function grab(layer,b,t){
   const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),20000);open.add(stop)
   // Das Zeitlimit gilt auch für das Entpacken des Bildes: Sonst hielte ein hängendes Bild seinen Platz in der Warteschlange für immer.
   try{return await Promise.race([fetchOne(layer,b,t,stop),new Promise((_,no)=>stop.signal.addEventListener('abort',()=>no(Error('Radar abgebrochen')),{once:true}))])}finally{clearTimeout(clock);open.delete(stop)}
  }
  async function pixels(address,stop,w,h){
   const r=await fetch(address,{credentials:'omit',signal:stop.signal});if(!r.ok||!/^image\//.test(r.headers.get('content-type')||''))throw Error('Radar '+r.status)
   const bm=await createImageBitmap(await r.blob());w??=bm.width;h??=bm.height;tool.canvas.width=w;tool.canvas.height=h;tool.drawImage(bm,0,0);bm.close?.()
   return {d:tool.getImageData(0,0,w,h).data,w,h}
  }
  // Welche Kacheln einer Zeit trocken, nass oder ohne Radar sind.
  function marks(t){
   let p=eu.maps.get(t);if(p)return p
   const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),20000);open.add(stop)
   p=fetch('geo/radar/'+t/MIN+'/map',{credentials:'omit',signal:stop.signal}).then(r=>r.ok?r.text():Promise.reject(Error('Radar '+r.status)))
   eu.maps.set(t,p);p.catch(()=>eu.maps.delete(t)).finally(()=>{clearTimeout(clock);open.delete(stop)});return p
  }
  async function europe(b,t,stop){
   const dir='geo/radar/'+t/MIN+'/',v=new Uint8Array(b.w*b.h).fill(NONE);let wet=0
   if(b.far){const q=await pixels(dir+'eu.png',stop,b.w,b.h);return {v,wet:tile(v,b.w,q.d,q.w,q.h,0,0)}}
   const m=await marks(t),s=EU.size
   await Promise.all([...Array(9).keys()].map(async i=>{
    const x=i%3,y=i/3|0,c=b.c+x,r=b.r+y,n=r*EU.cols+c,k=c<0||r<0||c>=EU.cols||r>=EU.rows?'-':m[n]
    if(k==='0')for(let j=0;j<s;j++)v.fill(0,(y*s+j)*b.w+x*s,(y*s+j)*b.w+x*s+s)
    else if(k==='1'){const q=await pixels(dir+n+'.png',stop,s,s);wet+=tile(v,b.w,q.d,q.w,q.h,x*s,y*s)}
   }))
   return {v,wet}
  }
  async function fetchOne(layer,b,t,stop){
   if(b.eu)return europe(b,t,stop)
   const {d}=await pixels(url(layer==='B'?'Blitzdichte':'Niederschlagsradar',b,t),stop,b.w,b.h);return layer==='B'?{at:strikes(d,b.w)}:decode(d)
  }
  function load(b,t,layer='N',first){
   const k=id(layer,b,t),f=have(b,t,layer);if(f)return Promise.resolve(f)
   if(pend.has(k))return pend.get(k)
   if(bad>Date.now()||leaving>Date.now()||!avail(b,t))return Promise.resolve(null)
   const p=new Promise(done=>queue[first?'unshift':'push']({k,done,run:async()=>{
    if(box!==b||bad>Date.now()){pend.delete(k);done(null);return}
    let f=null;try{f=await grab(layer,b,t);fails=0;lost=false}catch{if(leaving>Date.now());else if(layer==='B')f={at:[]};else if(box===b&&++fails>3){bad=Date.now()+MIN;fails=0;lost=true}}
    if(f){f.size=(f.v?.length||400)*2;store.set(k,f);bytes+=f.size;for(const [q,g] of store){if(bytes<4e7||g===f)break;store.delete(q);bytes-=g.size}}
    pend.delete(k);done(f)}}))
   pend.set(k,p);pump();return p
  }
  /* Zeit: normal jetzt. Beim Abspielen oder Verschieben der Zeitachse die Zeit des Wegs. Am Regler die gewählte Zeit. */
  const anchor=()=>{const t=force?null:o.track();if(t==null)return Date.now();return t>(box?.eu?eu.times[0]:Date.now()-PAST)&&t<=Date.now()?t:null}
  const end=()=>box?.eu?eu.times.at(-1):lauf()+SPAN*MIN,newest=()=>box?.eu?eu.times.at(-1):snap(Date.now())
  const when=()=>at??anchor()
  const wanted=()=>{if(!o.on())return false;try{const c=map.getCenter().wrap();if(euOn()&&c.lng>-36&&c.lng<50&&c.lat>31&&c.lat<71)return true;const b=map.getBounds();return b.getEast()>4&&b.getWest()<16.8&&b.getNorth()>46.4&&b.getSouth()<55.9}catch{return false}}
  const view=()=>{const c=map.getCenter().wrap(),e=map.getContainer();return frame(c.lng,c.lat,map.getZoom(),Math.max(e.clientWidth,e.clientHeight),euOn())}
  function off(){pause();drop();if(map.getLayer(ID))map.removeLayer(ID);if(map.getSource(ID))map.removeSource(ID);shown=null;drawn='';box=null;hud()}
  const ground=()=>['interpolate',['linear'],['zoom'],8,o.opacity(),14,o.opacity()*.6]
  function layer(){
   if(!!box.eu!==credit){credit=!!box.eu;if(map.getLayer(ID))map.removeLayer(ID);if(map.getSource(ID))map.removeSource(ID)}
   const c=[[box.x,box.y],[box.x+box.w*box.px,box.y],[box.x+box.w*box.px,box.y-box.h*box.px],[box.x,box.y-box.h*box.px]].map(p=>lngLat(...p)),s=map.getSource(ID)
   if(s){s.setCoordinates(c);s.play();s.pause()}else map.addSource(ID,{type:'canvas',canvas:cv,animate:false,coordinates:c});
   // MapLibre übernimmt die Quellenangabe bei gezeichneten Quellen nicht von selbst.
   const src=map.getSource(ID);src.attribution||=credit?'Regenradar © <a href="https://www.eumetnet.eu/observations/weather-radar-network/" target="_blank" rel="noopener">EUMETNET OPERA</a> (<a href="https://creativecommons.org/licenses/by/4.0/deed.de" target="_blank" rel="noopener">CC BY 4.0</a>), Farben nach DWD':'Regenradar © <a href="https://www.dwd.de" target="_blank" rel="noopener">Deutscher Wetterdienst</a>'
   if(!map.getLayer(ID))map.addLayer({id:ID,type:'raster',source:ID,paint:{'raster-opacity':ground(),'raster-fade-duration':0,'raster-resampling':'linear'}},o.before())
   map.triggerRepaint()
  }
  const soft=f=>f.s||=soften(f.v,box.w,box.h)
  function between(b,t0,t1,A,B){
   const k=b.key+t0+'|'+t1;let d=flows.get(k);if(d===undefined){d=b.far?[0,0]:flow(A.v,B.v,b.w,b.h,16)||[0,0];if(flows.size>200)flows.clear();flows.set(k,d)}return d
  }
  /* Zeichnet die Zeit t, wenn ihre Bilder da sind. Geladen wird alle zehn Minuten ein Bild; dazwischen rückt der Regen in Zugrichtung
     weiter. Nur „jetzt“ zeigt genau die neueste Messung. */
  const live=()=>at==null&&(force||o.track()==null)
  function draw(t){
   const now=live(),a=now?newest():Math.floor(t/GRID)*GRID,A=have(box,a);if(!A)return false
   const B=!now&&t>a?have(box,a+GRID):null,f=B?(t-a)/GRID:0,s=box.far?1:o.fine()?2:1,key=id('N',box,a)+f.toFixed(3)+s
   shown=t>a&&!B?a:t
   if(key===drawn&&map.getSource(ID)){hud();return true}
   const W=box.w*s,H=box.h*s
   if(!cv){cv=document.createElement('canvas');ctx=cv.getContext('2d')}
   if(cv.width!==W||cv.height!==H||!img){cv.width=W;cv.height=H;img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer)}
   paint(out,W,soft(A),B?soft(B):A.s,f,B?between(box,a,a+GRID,A,B):[0,0],box.w,box.h,s)
   ctx.putImageData(img,0,0);bolts(t,s);drawn=key;layer();hud();return true
  }
  const boltAt=t=>{const q=Math.floor(Math.min(t,lauf()-STEP)/(3*STEP))*3*STEP;return t<=Date.now()+STEP&&o.bolts()&&!box?.eu?q:null}
  function bolts(t,s){
   const q=boltAt(t),f=q!=null&&have(box,q,'B');if(!f?.at?.length)return
   ctx.save();ctx.lineJoin='round';const u=box.far?3:4*s
   let n=0;for(const [x,y] of f.at){if(n++%Math.ceil(f.at.length/400))continue
    const X=(x+.5)*s,Y=(y+.5)*s;ctx.beginPath();for(const [i,p] of [[.15,-1],[-.55,.15],[-.05,.15],[-.2,1],[.55,-.2],[.05,-.2]].entries())ctx[i?'lineTo':'moveTo'](X+p[0]*u,Y+p[1]*u);ctx.closePath()
    ctx.strokeStyle='rgba(20,16,0,.75)';ctx.lineWidth=u*.35;ctx.stroke();ctx.fillStyle='#fff27a';ctx.fill()}
   ctx.restore()
  }
  /* ---------- Ort und Verlauf ---------- */
  function spot(){
   const c=map.getCenter().wrap(),at=(p,word)=>({word,lat:p[0],x:(mx(p[1])-box.x)/box.px,y:(box.y-my(p[0]))/box.px}),way=!force&&o.track()!=null&&o.point()
   if(way){const q=at(way,'am Weg');if(q.x>1&&q.y>1&&q.x<box.w-2&&q.y<box.h-2)return q}
   if(pos)try{if(map.getBounds().contains([pos[1],pos[0]]))return at(pos,'bei dir')}catch{}
   return at([c.lat,c.lng],'in der Kartenmitte')
  }
  // Fenster des Reglers: zwei Stunden zurück und bis zwei Stunden vor, höchstens bis zum Ende der Vorhersage.
  function span(){const m=Math.min(end(),Math.floor((anchor()??Date.now())/STEP)*STEP);return {mid:m,from:m-SPAN*MIN,to:Math.min(m+SPAN*MIN,end())}}
  function steps(){const {from,to}=span(),l=[];for(let t=Math.ceil(from/GRID)*GRID;t<=to;t+=GRID)if(avail(box,t))l.push(t);return l}
  const series=()=>{const p=spot(),l=steps(),n=newest();if(live()&&!l.includes(n)&&have(box,n))l.push(n);return l.sort((a,b)=>a-b).map(t=>{const f=have(box,t);return {t,l:f?probe(f.v,box.w,box.h,p.x,p.y):null}})}
  function drift(){
   const m=Math.floor(span().mid/GRID)*GRID-(box.eu?30*MIN:0),A=have(box,m),B=have(box,m+30*MIN);if(!A||!B||box.far)return null
   const k='z'+id('N',box,m)+box.key;let d=flows.get(k);if(d===undefined){d=flow(A.v,B.v,box.w,box.h,40);// Bester Treffer am Rand des Suchfensters heißt: kein Zug gefunden.
    if(d&&Math.max(Math.abs(d[0]),Math.abs(d[1]))>=40)d=null;flows.set(k,d)}return motion(d,30*MIN,map.getCenter().lat,box.px)
  }
  function thunder(){
   const q=boltAt(when()??0),f=q!=null&&have(box,q,'B');if(!f?.at?.length)return ''
   const p=spot(),km=Math.min(...f.at.map(a=>Math.hypot(a[0]+.5-p.x,a[1]+.5-p.y)))*box.px*Math.cos(p.lat*rad)/1000
   return km<3?'Blitze ganz in der Nähe':km<100?'Blitze '+Math.round(km)+' km entfernt':''
  }
  /* ---------- Anzeige ---------- */
  const el=document.createElement('div');el.className='mx-radar';el.hidden=true;el.setAttribute('role','group');el.setAttribute('aria-label','Regenradar')
  el.innerHTML='<button type="button" class="rd-play" aria-pressed="false" aria-label="Regenradar abspielen">'+icon('play')+'</button>'+
   '<button type="button" class="rd-head" aria-expanded="false" aria-controls="rdBody"><span><b></b><small></small></span>'+icon('chev')+'</button>'+
   '<div class="rd-body" id="rdBody" hidden><div class="rd-chart"><svg preserveAspectRatio="none" aria-hidden="true"></svg><i class="rd-now" aria-hidden="true"></i><input type="range" step="5" aria-label="Zeit des Regenradars"></div>'+
   '<div class="rd-ticks" aria-hidden="true"><span></span><span></span><span></span></div><p class="rd-info"></p>'+
   '<i class="mx-radar-bar" role="img" aria-label="Farbskala von 0,1 bis über 100 Millimeter pro Stunde"></i><small class="rd-scale"><span>0,1</span><span>2</span><span>10</span><span>100 mm/h</span></small>'+
   '<div class="rd-foot"><small></small><button type="button" class="rd-reset">Jetzt</button></div></div>'
  host.append(el)
  const $=s=>el.querySelector(s),play=$('.rd-play'),head=$('.rd-head'),body=$('.rd-body'),title=head.querySelector('b'),sub=head.querySelector('small'),range=$('input'),svg=$('.rd-chart svg'),reset=$('.rd-reset'),ticks=el.querySelectorAll('.rd-ticks span'),put=(e,t)=>{if(e.textContent!==t)e.textContent=t}
  const hh=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
  let chart=''
  const scale=()=>{$('.mx-radar-bar').style.background='linear-gradient(90deg,'+COLS.map((c,i)=>c+' '+(i/14*100).toFixed(1)+'% '+((i+1)/14*100).toFixed(1)+'%').join(',')+')'}
  const recolor=()=>{palette(!!o.safe?.());scale();chart='';drawn='';if(box)update()}
  palette(!!o.safe?.());scale()
  function hud(){
   el.hidden=!shown&&!(lost&&box);if(el.hidden)return
   if(shown==null){put(title,'Regenradar');put(sub,'Gerade nicht erreichbar');return}
   const now=Date.now(),t=snap(shown),d=new Date(t),today=d.toDateString()===new Date(now).toDateString(),isNow=Math.abs(t-newest())<STEP,s=series(),{from,to,mid}=span(),onTrack=!force&&o.track()!=null,p=spot()
   put(title,(isNow?'Regen jetzt ':t>now?'Vorhersage ':onTrack?'Regen am Weg ':'Regen ')+(today?'':d.toLocaleDateString('de-DE',{day:'numeric',month:'numeric'})+' ')+hh(t)+' Uhr')
   const cur=s.findLast?.(q=>q.t<=t)?.l??null
   put(sub,isNow&&!halt?outlook(s.filter(q=>q.l!=null),box.eu?newest():now)||'Zeigt den Regen der Umgebung':cur==null?(t>now?'Berechnet aus den letzten Messungen':'Gemessen'):cur<0?'Hier misst das Radar nicht':cur?amount(Math.floor(cur)).replace(/^./,c=>c.toUpperCase())+' '+p.word:'Trocken '+p.word)
   o.place?.(el)
   if(body.hidden)return
   range.min=0;range.max=Math.round((to-from)/MIN);if(document.activeElement!==range||halt)range.value=Math.round((t-from)/MIN);range.setAttribute('aria-valuetext',title.textContent+', '+sub.textContent)
   el.style.setProperty('--rd',((t-from)/(to-from)*100).toFixed(2)+'%');el.style.setProperty('--rn',(Math.min(1,(now-from)/(to-from))*100).toFixed(2)+'%')
   put(ticks[0],hh(from));put(ticks[1],onTrack&&mid<newest()?hh(mid):'Jetzt');put(ticks[2],hh(to));ticks[1].style.left=Math.min(94,(mid-from)/(to-from)*100).toFixed(1)+'%';ticks[2].hidden=(to-mid)<40*MIN
   const m=drift(),z=thunder();put($('.rd-info'),[m&&m.kmh>=5?'Der Regen zieht nach '+m.to+', etwa '+m.kmh+' km/h.':m?'Der Regen steht fast.':'',z&&z+'.'].filter(Boolean).join(' '))
   put($('.rd-foot small'),'Verlauf '+p.word+(to>now?', rechts die Vorhersage':'')+(box.eu?' · Vorhersage nur in Deutschland · Quelle: EUMETNET OPERA':' · Quelle: DWD'))
   reset.hidden=isNow&&!halt&&at==null
   const w=100*GRID/(to-from),X=(q,k)=>'x="'+((q.t-from)/(to-from)*100-w*k/2).toFixed(2)+'" width="'+(w*k).toFixed(2)+'"'
   const c=s.filter(q=>q.t%GRID===0).map(q=>q.l==null?'<rect class="rd-wait" '+X(q,.7)+' y="37" height="3"/>':q.l<=0?'<rect class="rd-dry" '+X(q,.7)+' y="38.5" height="1.5"/>':'<rect '+X(q,.84)+' y="'+(34-q.l*2.4).toFixed(1)+'" height="'+(6+q.l*2.4).toFixed(1)+'" fill="'+COLS[Math.min(13,Math.floor(q.l)-1)]+'"'+(q.t>now?' opacity=".6"':'')+'/>').join('')
   if(c!==chart){chart=c;svg.setAttribute('viewBox','0 0 100 40');svg.innerHTML=c}
  }
  /* ---------- Ablauf ---------- */
  async function update(){
   const my1=++seq
   times()
   if(!wanted()){if(box||shown)off();return}
   const b=view();if(box?.key!==b.key){if(!!box?.eu!==!!b.eu)fails=bad=0;again=0;box=b;drop();drawn='';if(b.eu&&at!=null&&(at>end()||at<eu.times[0]))at=null}
   times();if(when()==null){off();return}
   const t=when(),now=live(),a=now?newest():Math.floor(t/GRID)*GRID,B=box
   const [f]=await Promise.all([load(B,a,'N',true),!now&&t>a?load(B,a+GRID,'N',true):0]);if(my1!==seq||box!==B)return
   if(!f){hud();if(lost)setTimeout(follow,MIN+500);return}
   if(o.ready)await o.ready;if(my1!==seq||box!==B)return
   if(!halt)draw(t)
   fill(B)
  }
  // Der Rest kommt im Hintergrund: die Vorhersage für den Klartext, bei offener Leiste oder beim Abspielen das ganze Fenster.
  function fill(b){
   const mid=span().mid,all=!body.hidden||!!halt
   if(!all&&(b.far||b.eu||at!=null||o.track()!=null&&!force))return
   const l=steps().filter(t=>(all||t>mid)&&!have(b,t)).sort((p,q)=>Math.abs(p-mid)-Math.abs(q-mid))
   // Fehlt danach noch ein Bild, wird es gleich noch einmal geholt, höchstens dreimal hintereinander. Sonst bliebe die Lücke bis zur nächsten Minute.
   let n=0;const tell=()=>{if(box!==b)return;++n;if(n%6===0||n>=l.length)hud()
    if(n>=l.length){if(l.every(t=>have(b,t)||!avail(b,t)))again=0;else if(bad<Date.now()&&++again<4)follow()}}
   if(b.eu&&!b.far)for(const t of l)marks(t)
   for(const t of l)load(b,t).then(tell)
   const q=boltAt(when()??0);if(q!=null&&!have(b,q,'B'))load(b,q,'B').then(()=>{if(box===b&&!halt){drawn='';draw(when())}})
   if(all&&o.bolts())for(const t of new Set(steps().map(boltAt)))if(t!=null)load(b,t,'B')
  }
  function pause(){halt?.();halt=null;play.setAttribute('aria-pressed','false');play.setAttribute('aria-label','Regenradar abspielen');play.innerHTML=icon('play')}
  function start(){
   const {from,to}=span();let t=at!=null&&at<to-STEP?at:from,hold=0,acc=0
   play.setAttribute('aria-pressed','true');play.setAttribute('aria-label','Regenradar anhalten');play.innerHTML=icon('pause')
   const still=o.calm()
   // 4 Stunden in etwa 14 Sekunden, 12 Bilder je Sekunde. Bei „Bewegung reduzieren“ ruhige Einzelbilder. Fehlt ein Bild, wartet der Film.
   halt=Motion.loop((dt,clock)=>{acc||=clock;const ms=Math.min(600,clock-acc);if(ms<(still?600:80))return;acc=clock
    if(!box||!wanted()){pause();return false}
    if(hold>0){hold-=ms;if(hold<=0)t=span().from;return}
    const miss=t=>avail(box,t)&&!have(box,t),next=still?Math.floor(t/GRID)*GRID+GRID:t+ms*1000,q=Math.floor(next/GRID)*GRID
    if(next>=span().to){hold=1400;return}
    if(miss(q)||!still&&miss(Math.min(q+GRID,Math.floor(span().to/GRID)*GRID))){load(box,q,'N',true);load(box,q+GRID,'N',true);if(bad>Date.now()){pause();return false}return}
    t=at=next;draw(t)
   })
   at=t;fill(box)
  }
  play.onclick=()=>{if(halt){pause();at=shown==null?null:snap(shown);update()}else if(box)start()}
  head.onclick=()=>{const on=body.hidden;body.hidden=!on;el.classList.toggle('is-open',on);head.setAttribute('aria-expanded',on);if(shown!=null){hud();if(box&&on)fill(box)}}
  range.oninput=()=>{pause();at=span().from+range.value*MIN;const t=at;if(!draw(t)){hud();update()}}
  reset.onclick=()=>{now()}
  function now(p){if(p)pos=p;pause();at=null;force=true;drawn='';update()}
  // Bewegt die Karte oder die Zeitachse sich oft, reicht eine Prüfung alle 0,7 s.
  function follow(){if(timer)return;timer=setTimeout(()=>{timer=0;last=performance.now();if(!halt)update();else if(view().key!==box?.key){box=view();drop();drawn='';load(box,Math.floor(at/GRID)*GRID,'N',true);fill(box)}},Math.max(120,700-(performance.now()-last)))}
  // Verschiebt oder spielt jemand die Zeitachse, gilt wieder die Zeit des Wegs.
  addEventListener('lh2gpx-seek',e=>{if(!(e.detail.f>0))return;force=false;if(halt)pause();at=null;follow()})
  map.on('moveend',follow)
  setInterval(()=>{if(!document.hidden&&box&&!halt)update()},MIN)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&box&&!halt)update()})
  return {el,follow,now,update,again(){eu.asked=0;update()},rebuild(){drawn='';follow()},recolor,refresh(){drawn='';if(map.getLayer(ID))map.setPaintProperty(ID,'raster-opacity',ground());update()},moved(){if(map.getLayer(ID))try{map.moveLayer(ID,o.before())}catch{}},get state(){return {shown,at,box,eu:eu.times.length,playing:!!halt,frames:store.size,bytes,busy,open:pend.size}}}
 }
 return {create,frame,tile,EU,url,level,decode,strikes,soften,flow,motion,probe,outlook,paint,palette,SAFE,MM,NONE}
})()
if(typeof module!=='undefined')module.exports=Radar
