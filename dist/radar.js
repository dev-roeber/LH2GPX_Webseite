'use strict'
/* LH2GPX · Regenradar (DWD Open Data, WMS „Niederschlagsradar“ = RV-Produkt: 1 km, alle 5 min, Messung der letzten
   3 Tage und Vorhersage für 2 Stunden; dazu die Blitzdichte aus NowCastMIX).
   Statt vieler Kacheln je Zeitschritt lädt das Radar ein einziges Bild je Zeitpunkt in Messauflösung (1 Pixel = 1 km, etwa
   2 kB für die Umgebung), liest die Regenstufen zurück und zeichnet sie selbst: weich, zwischen zwei Messungen in
   Zugrichtung verschoben. Aus denselben Bildern entstehen der Verlauf am Ort und die Zugrichtung.
   Außerhalb Deutschlands kommt das europäische Radarbild von OPERA (EUMETNET): Der eigene Server holt es alle fünf Minuten
   und legt es unter /geo/radar/ als Kacheln ab (backend/ops/radar.py).
   Im Rest der Welt gilt unter /geo/world/ (backend/ops/worldradar.py) das Radar der USA, sonst der vom Satelliten geschätzte
   Regen der NOAA. Von dort kommen auch Niederschlagsart und Vorhersage. Ältere Zeiten zeigt das Regenarchiv der NASA (IMERG).
   Ein Bild besteht aus Stufen v (Stufe × 16, NONE = keine Messung) und Arten k (unterste drei Bit, SAT = Satellit statt Radar). */
const Radar=(()=>{
 const WMS='https://maps.dwd.de/geoserver/dwd/wms?service=WMS&version=1.3.0&request=GetMap&styles=&format=image/png8&transparent=true&crs=EPSG:3857&layers=dwd:'
 const MIN=6e4,HOUR=60*MIN,HALF=30*MIN,FIRST=Date.UTC(2000,5,1),STEP=5*MIN,GRID=2*STEP,SPAN=120,PAST=3.4*864e5,NONE=255,R=6378137,rad=Math.PI/180,ID='radar'
 // Farbskala des Deutschen Wetterdienstes, Untergrenzen in mm/h.
 const MM=[[.1,'#33FFFF'],[.2,'#1ACC9A'],[.4,'#019934'],[1,'#4DB31B'],[2,'#99CC01'],[3,'#CCE601'],[5,'#FFFF01'],[7.5,'#FFC401'],[10,'#FF8901'],[15,'#FF4501'],[30,'#FE0000'],[45,'#E5004C'],[75,'#CC0098'],[100,'#6600CB']]
 const RGB=MM.map(([,c])=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))
 // Zweite Reihe für Farbsehschwäche: Blau wird mit dem Regen dunkler, ab 7,5 mm/h springt die Farbe auf Orange und wird heller.
 const SAFE=['#bfe3ff','#98cffa','#6fb6f2','#4a9ae4','#2c7ccf','#1b60b3','#11468f','#a85a00','#c97400','#e59000','#f7ab1c','#ffc53d','#ffdd55','#fff176'],MAIN=MM.map(m=>m[1]);let COLS=MAIN
 const mx=lon=>lon*rad*R,my=lat=>R*Math.log(Math.tan(Math.PI/4+lat*rad/2)),W=2*Math.PI*R,lngLat=(x,y)=>[x/R/rad,(2*Math.atan(Math.exp(y/R))-Math.PI/2)/rad]
 const snap=t=>Math.floor(t/STEP)*STEP,iso=t=>new Date(t).toISOString()
 /* Niederschlagsarten: Reihenfolge wie in backend/ops/worldradar.py. Jede hat eine eigene Farbreihe über 14 Stufen,
    die zweite gilt mit den Farben für Farbsehschwäche. */
 const SAT=8,KIND=[
  {name:'Regen'},
  {name:'Gefrierender Regen',word:'gefrierender Regen',from:'#ff8fb0',to:'#8f0030'},
  {name:'Schneeregen',word:'Schneeregen',from:'#c79bf0',to:'#54108f'},
  {name:'Schnee',word:'Schneefall',from:'#a9bcff',to:'#1f1f8f',safe:['#a8d5b5','#0c4a2c']},
  {name:'Graupel, Hagel',word:'Graupel',from:'#ff7be0',to:'#c4009a'},
  {name:'Graupel, Hagel',word:'Hagel',from:'#ff7be0',to:'#c4009a'}]
 const hex=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)),ramp=(a,b)=>{a=hex(a);b=hex(b);return MM.map((_,i)=>'#'+a.map((x,q)=>Math.round(x+(b[q]-x)*Math.min(1,i/9)).toString(16).padStart(2,'0')).join(''))}
 /* ---------- Rechnen (ohne Karte, geprüft in check.cjs) ---------- */
 // Ausschnitt: Umgebung (512 km Kartenmaß, in groben Schritten verschoben, damit Schwenken nichts neu lädt) oder ganz Deutschland.
 // Mit eu: außerhalb Deutschlands 3 × 3 Kacheln des Europabildes, weit herausgezoomt ganz Europa.
 const EU={x:-4096e3,y:11264e3,px:1600,size:160,cols:38,rows:30},near=(lon,lat)=>lon>5.3&&lon<15.2&&lat>46.9&&lat<55.4
 // Mit world: Kacheln der Zoomstufe 7 (313 km), weiter herausgezoomt Stufe 4, zuletzt die ganze Erde. Mit past: das Regenarchiv, Stufe 5 oder 3.
 const WORLD={tile:W/128,cols:128,row0:24,rows:72,top:W/2-24*W/128},US=[[-130,20,-60,55],[-176,50,-126,72],[-164,15,-151,26],[-90,10,-60,25],[140,9,150,18]]
 const inEu=(lon,lat)=>lon>-26&&lon<41&&lat>33&&lat<71.5
 function frame(lon,lat,zoom,px,eu,world,past){
  const span=px*W/(512*2**zoom),home=near(lon,lat)
  if(past){const z=span>12e5?3:5,g=W/2**z,c=Math.round((mx(lon)+W/2)/g)-1,r=Math.max(0,Math.min(2**z-2,Math.round((W/2-my(lat))/g)-1));return {key:'p'+z+','+c+','+r,src:'past',far:z<5,z,c,r,x:c*g-W/2,y:W/2-r*g,w:512,h:512,px:g/256}}
  if(world&&span>(home?14e5:45e4)){
   if(span>5e6)return {key:'ww',src:'world',far:true,x:-W/2,y:WORLD.top,w:1024,h:576,px:WORLD.tile/8}
   const g=WORLD.tile*8,c=Math.floor((mx(lon)+W/2)/g)-1,r=Math.max(0,Math.min(6,Math.floor((WORLD.top-my(lat))/g)-1));return {key:'wm'+c+','+r,src:'world',far:true,mid:true,x:c*g-W/2,y:WORLD.top-r*g,w:768,h:768,px:g/256}
  }
  if(world&&!home&&!(eu&&inEu(lon,lat))){
   const g=WORLD.tile,c=Math.floor((mx(lon)+W/2)/g)-1,r=Math.max(0,Math.min(WORLD.rows-3,Math.floor((WORLD.top-my(lat))/g)-1)),s=US.some(b=>lon>b[0]&&lat>b[1]&&lon<b[2]&&lat<b[3])?192:128
   return {key:'w'+c+','+r,src:'world',x:c*g-W/2,y:WORLD.top-r*g,w:3*s,h:3*s,px:g/s}
  }
  if(eu&&(home?span>32e5:span>45e4))return {key:'eu',src:'eu',eu:true,far:true,x:EU.x,y:EU.y,w:1216,h:960,px:8000}
  if(eu&&!home){const g=EU.px*EU.size,c=Math.floor((mx(lon)-EU.x)/g)-1,r=Math.floor((EU.y-my(lat))/g)-1;return {key:'eu'+c+','+r,src:'eu',eu:true,c,r,x:EU.x+c*g,y:EU.y-r*g,w:480,h:480,px:1600}}
  if(span>187500)return {key:'de',src:'de',far:true,x:45e4,y:75e5,w:700,h:825,px:2000}
  const g=102400,x=Math.round((mx(lon)-256e3)/g)*g,y=Math.round((my(lat)+256e3)/g)*g
  return {key:x+','+y,src:'de',x,y,w:320,h:320,px:1600}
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
 /* Eigene Bilder (8 Bit): Stufe in den unteren vier Bit, darüber die Art, oberstes Bit Satellit. Schreibt das Bild d (sw × sh Punkte,
    linke obere Ecke x0/y0, spx Meter je Punkt) in den Ausschnitt b. only: nur wo noch keine Messung steht. */
 function stamp(b,v,k,d,sw,sh,x0,y0,spx,only){
  const i0=Math.max(0,Math.ceil((x0-b.x)/b.px-.5)),i1=Math.min(b.w,Math.ceil((x0+sw*spx-b.x)/b.px-.5)),j0=Math.max(0,Math.ceil((b.y-y0)/b.px-.5)),j1=Math.min(b.h,Math.ceil((b.y-y0+sh*spx)/b.px-.5));let wet=0
  for(let j=j0;j<j1;j++){const sy=Math.min(sh-1,((y0-b.y+(j+.5)*b.px)/spx)|0)*sw
   for(let i=i0,q=j*b.w+i0;i<i1;i++,q++){if(only&&v[q]!==NONE)continue
    const c=d[(sy+Math.min(sw-1,((b.x+(i+.5)*b.px-x0)/spx)|0))*4],l=c&15
    v[q]=l===15?NONE:l*16;k[q]=l&&l<15?c>>4&7|(c&128?SAT:0):0;if(l&&l<15)wet++}}
  return wet
 }
 /* Vorhersage: Gitter mit 0,25° in Kacheln von 45° (181 × 181 Punkte, oben Stufe × 16, darunter Art). Stufen linear, Art nach Gewicht. */
 const cells=b=>{const x=new Float64Array(b.w),y=new Float64Array(b.h);for(let i=0;i<b.w;i++)x[i]=((lngLat(b.x+(i+.5)*b.px,0)[0]+540)%360)*4;for(let j=0;j<b.h;j++)y[j]=Math.min(719.999,Math.max(0,(90-lngLat(0,b.y-(j+.5)*b.px)[1])*4));return {x,y}}
 const needs=g=>{const c=new Set([...g.x].map(x=>x/180|0)),r=new Set([...g.y].map(y=>Math.min(3,y/180|0)));return [...r].flatMap(r=>[...c].map(c=>r*8+c))}
 function model(b,g,tiles){
  const v=new Uint8Array(b.w*b.h),k=new Uint8Array(b.w*b.h);let wet=0
  for(let j=0,q=0;j<b.h;j++){const r=Math.min(3,g.y[j]/180|0),y=g.y[j]-r*180,Y=Math.min(179,y|0),t=y-Y
   for(let i=0;i<b.w;i++,q++){const c=g.x[i]/180|0,d=tiles.get(r*8+c);if(!d)continue
    const x=g.x[i]-c*180,X=x|0,u=x-X,p=(Y*181+X)*4,n=724,o=181*n
    const z=(d[p]*(1-u)+d[p+4]*u)*(1-t)+(d[p+n]*(1-u)+d[p+n+4]*u)*t;v[q]=z<6?0:z;if(z>=16)wet++
    // Die häufigste Art der vier Nachbarn, gewichtet nach Nähe.
    const a=d[p+o],e=d[p+o+4],f=d[p+o+n],h=d[p+o+n+4];if(a===e&&a===f&&a===h)k[q]=a;else{const A=(1-u)*(1-t),E=u*(1-t),F=(1-u)*t,H=u*t,s=z=>(a===z?A:0)+(e===z?E:0)+(f===z?F:0)+(h===z?H:0);let m=a,n=s(a);for(const z of [e,f,h]){const w=s(z);if(w>n){n=w;m=z}}k[q]=m}}}
  return {v,k,wet}
 }
 // Mischt zwei Bilder: Anteil f vom zweiten. Die Art kommt vom Bild mit mehr Niederschlag an der Stelle.
 function mix(A,B,f){
  const n=A.v.length,v=new Uint8Array(n),k=new Uint8Array(n);let wet=0
  for(let i=0;i<n;i++){const a=A.v[i]===NONE?0:A.v[i]*(1-f),b=B.v[i]===NONE?0:B.v[i]*f,s=a+b;if(s<1)continue;v[i]=s;k[i]=(a>=b?A.k?.[i]:B.k?.[i])??0;if(s>=16)wet++}
  return {v,k,wet}
 }
 // Verschiebt ein Bild um dx/dy Punkte. Von außen kommt nichts herein.
 function shift(A,w,h,dx,dy){
  const v=new Uint8Array(w*h),k=new Uint8Array(w*h)
  for(let y=Math.max(0,dy);y<Math.min(h,h+dy);y++)for(let x=Math.max(0,dx);x<Math.min(w,w+dx);x++){const i=y*w+x,j=(y-dy)*w+x-dx;if(A.v[j]&&A.v[j]!==NONE){v[i]=A.v[j];if(A.k)k[i]=A.k[j]}}
  return {v,k}
 }
 // Blitzbild: alles Farbige zählt, Grau und Schwarz sind Hintergrund.
 function strikes(d,w){
  const out=[];for(let i=0,o=0;o<d.length;i++,o+=4)if(d[o+3]>120&&Math.max(d[o],d[o+1],d[o+2])-Math.min(d[o],d[o+1],d[o+2])>20)out.push([i%w,i/w|0]);return out
 }
 /* Eigene Bilder (8 Bit Grau, ohne Filter) direkt aus der Datei lesen. Der Umweg über eine Zeichenfläche ist nicht verlässlich:
    Safari verändert ausgelesene Punkte zum Schutz vor Wiedererkennung um eine Stufe, aus „Regen“ (1) wird so „gefrierender Regen“ (2).
    null: anderes Bildformat oder Browser ohne DecompressionStream. */
 async function gray(buffer){
  const b=new Uint8Array(buffer),z=new DataView(buffer),parts=[];if(typeof DecompressionStream==='undefined'||b.length<45||z.getUint32(0)!==0x89504e47||b[24]!==8||b[25]!==0||b[28]!==0)return null
  const w=z.getUint32(16),h=z.getUint32(20);if(w*h>4e6)return null
  for(let i=8;i+12<=b.length;){const n=z.getUint32(i);if(z.getUint32(i+4)===0x49444154)parts.push(b.subarray(i+8,i+8+n));i+=12+n}
  const raw=new Uint8Array(await new Response(new Blob(parts).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());if(raw.length!==(w+1)*h)return null
  const d=new Uint8ClampedArray(w*h*4);for(let y=0,i=0,o=0;y<h;y++){if(raw[i++])return null;for(let x=0;x<w;x++,o+=4){d[o]=d[o+1]=d[o+2]=raw[i++];d[o+3]=255}}
  return {d,w,h}
 }
 // Leichtes Glätten nimmt die Kästchen der 1-km-Messung heraus.
 function soften(v,w,h){
  const o=new Uint8Array(v.length),c=i=>v[i]===NONE?0:v[i]
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
   if(!(v[i]|v[i-1]|v[i+1]|v[i-w]|v[i+w]|v[i-w-1]|v[i-w+1]|v[i+w-1]|v[i+w+1]))continue
   o[i]=(c(i)*4+(c(i-1)+c(i+1)+c(i-w)+c(i+w))*2+c(i-w-1)+c(i-w+1)+c(i+w-1)+c(i+w+1)+8)>>4}
  return o
 }
 /* Einzelne Punkte zwischen Regen und Schnee sind Messrauschen: Haben höchstens zwei der acht Nachbarn dieselbe Art, gilt die
    häufigste Art der nassen Nachbarn. Graupel und Hagel treten wirklich so kleinräumig auf und bleiben. */
 function calm(v,k,w,h){
  const o=k.slice(),n=new Uint8Array(8)
  for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++){
   const a=k[i]&7;if(!v[i]||v[i]===NONE||a>3)continue
   if((k[i-1]&7)===a&&(k[i+1]&7)===a&&(k[i-w]&7)===a)continue
   n.fill(0);let wet=0;for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){const j=i+b*w+c;if(j!==i&&v[j]&&v[j]!==NONE){n[k[j]&7]++;wet++}}
   if(wet<4||n[a]>2)continue
   let m=a;for(let q=0;q<4;q++)if(n[q]>n[m])m=q;o[i]=k[i]&SAT|m}
  return o
 }
 // Die Art steht nur an nassen Punkten. Für den weichen Rand übernehmen trockene Punkte die Art eines nassen Nachbarn.
 function spread(v,k,w,h){
  const o=calm(v,k,w,h);for(let y=1;y<h-1;y++)for(let x=1,i=y*w+1;x<w-1;x++,i++)if(!v[i]||v[i]===NONE)o[i]=k[i-1]||k[i+1]||k[i-w]||k[i+w]||k[i-w-1]||k[i-w+1]||k[i+w-1]||k[i+w+1]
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
 const amount=(l,k=0)=>{const mm=MM[l-1]?.[0]??0;k&=7
  if(k===1)return mm<2?'leichter gefrierender Regen':'gefrierender Regen'
  if(k===2)return mm<2?'leichter Schneeregen':mm<10?'mäßiger Schneeregen':'starker Schneeregen'
  if(k===3)return mm<1?'leichter Schneefall':mm<4?'mäßiger Schneefall':'starker Schneefall'
  if(k===4)return 'Graupel';if(k===5)return 'Hagel'
  return mm<2?'leichter Regen':mm<10?'mäßiger Regen':mm<45?'starker Regen':'sehr starker Regen'}
 const about=ms=>{const m=Math.max(5,Math.round(ms/STEP)*5);return m<60?m+' Min':m%60?'1 Std '+(m%60)+' Min':m/60+' Std'}
 // Art am Ort: die des stärksten Punkts im Umkreis von 1 km.
 function kindAt(f,w,h,x,y){
  x=Math.floor(x);y=Math.floor(y);if(!f.k||x<1||y<1||x>w-2||y>h-2)return 0
  let m=0,k=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const q=(y+j)*w+x+i,l=f.v[q];if(l!==NONE&&l>m){m=l;k=f.k[q]}}
  return k
 }
 // Klartext aus dem Verlauf [{t,l}] ab jetzt.
 function outlook(list,now){
  const f=list.filter(q=>q.t>=snap(now)&&q.l>=0);if(!f.length)return list.some(q=>q.l<0)?'Hier misst das Radar nicht':''
  const last=f.at(-1).t-now
  if(f[0].l){const e=f.findIndex((q,i)=>!q.l&&!f[i+1]?.l),a=amount(f[0].l,f[0].k),A=a[0].toUpperCase()+a.slice(1);return e<0?A+(last>15*MIN?', noch über '+about(last):''):A+', endet in etwa '+about(f[e].t-now)}
  const s=f.findIndex(q=>q.l);if(s<0)return last>15*MIN?'Trocken für die nächsten '+(last>105*MIN?'2 Std':about(last)):'Gerade trocken'
  const top=f.slice(s,s+4).reduce((a,b)=>b.l>a.l?b:a),a=amount(top.l,top.k);return a[0].toUpperCase()+a.slice(1)+' in etwa '+about(f[s].t-now)
 }
 // Farbtabelle: 16 Zwischenstufen je Farbe, Rand der Zellen läuft weich aus. ABGR für Uint32Array.
 const table=cols=>{const RGB=cols.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16))),o=new Uint32Array(256)
  for(let i=5;i<256;i++){const l=i/16,a=l<1?(l-.3)/.7*.62:Math.min(.95,.62+(l-1)*.045),k=Math.max(0,Math.min(13,l-1)),j=Math.min(12,k|0),f=k-j,c=RGB[j].map((x,q)=>Math.round(x+(RGB[j+1][q]-x)*f));o[i]=(Math.round(a*255)<<24|c[2]<<16|c[1]<<8|c[0])>>>0}
  return o}
 const rows=safe=>KIND.map((q,i)=>i?ramp(...(safe&&q.safe||[q.from,q.to])):safe?SAFE:MAIN)
 let KCOLS=rows(false),LUTS=KCOLS.map(table);const palette=safe=>{const next=safe?SAFE:MAIN;if(next===COLS)return false;COLS=next;KCOLS=rows(safe);LUTS=KCOLS.map(table);return true}
 /* Zeichnet das Feld zwischen A und B (Anteil f). d ist die Verschiebung A → B: Der Regen zieht weiter, statt nur überzublenden. */
 function paint(out,W,A,B,f,d,w,h,s,KA,KB){
  out.fill(0)
  const ax=-f*d[0],ay=-f*d[1],bx=(1-f)*d[0],by=(1-f)*d[1],rim=14
  const at=(v,x,y)=>{if(x<0||y<0||x>=w-1||y>=h-1)return 0
   const X=x|0,Y=y|0,i=Y*w+X,a=v[i],b=v[i+1],c=v[i+w],e=v[i+w+1];if(!(a|b|c|e))return 0
   const u=x-X,t=y-Y;return (a+(b-a)*u)*(1-t)+(c+(e-c)*u)*t}
  // Farbe je Art. Zwischen zwei Arten laufen die Farben ineinander, statt an der Kante eines Messfelds zu springen.
  const tint=(K,x,y,v)=>{const X=Math.max(0,Math.min(w-2,x|0)),Y=Math.max(0,Math.min(h-2,y|0)),i=Y*w+X,a=K[i]&7,b=K[i+1]&7,c=K[i+w]&7,e=K[i+w+1]&7
   if(a===b&&a===c&&a===e)return (LUTS[a]||L0)[v]
   const u=Math.max(0,Math.min(1,x-X)),t=Math.max(0,Math.min(1,y-Y)),A=(LUTS[a]||L0)[v],B=(LUTS[b]||L0)[v],C=(LUTS[c]||L0)[v],E=(LUTS[e]||L0)[v];let o=A&0xff000000
   for(let s=0;s<24;s+=8)o|=((A>>>s&255)*(1-u)*(1-t)+(B>>>s&255)*u*(1-t)+(C>>>s&255)*(1-u)*t+(E>>>s&255)*u*t+.5|0)<<s
   return o>>>0}
  const L0=LUTS[0]
  for(let j=0,q=0;j<h*s;j++){const y=(j+.5)/s-.5
   for(let i=0;i<W;i++,q++){const x=(i+.5)/s-.5
    const a=f<1?at(A,x+ax,y+ay)*(1-f):0,b=f>0?at(B,x+bx,y+by)*f:0,v=a+b
    if(v<5)continue
    const V=v+.5|0;let c=a>=b?KA?tint(KA,x+ax,y+ay,V):L0[V]:KB?tint(KB,x+bx,y+by,V):L0[V];const m=Math.min(x,y,w-1-x,h-1-y);if(m<rim)c=((c>>>24)*Math.max(0,m/rim)<<24|c&0xffffff)>>>0
    out[q]=c}}
 }
 /* ---------- Karte und Anzeige ---------- */
 const link=(u,t)=>'<a href="'+u+'" target="_blank" rel="noopener">'+t+'</a>',NOAA=link('https://www.noaa.gov/','NOAA'),OPERA=link('https://www.eumetnet.eu/observations/weather-radar-network/','EUMETNET OPERA')+' ('+link('https://creativecommons.org/licenses/by/4.0/deed.de','CC BY 4.0')+')'
 const CREDIT={de:'Regenradar © '+link('https://www.dwd.de','Deutscher Wetterdienst'),eu:'Regenradar © '+OPERA+', Farben nach DWD',world:'Regen '+NOAA+' und © '+OPERA+', Farben nach DWD',past:'Regen NASA '+link('https://gpm.nasa.gov/data/imerg','GPM IMERG')+', Farben nach DWD'}
 function create(o){
  const {map,host,icon}=o,store=new Map(),pend=new Map(),flows=new Map()
  let bytes=0,bad=0,fails=0,seq=0,at=null,force=false,halt=null,busy=0,box=null,cv=null,ctx=null,img=null,out=null,shown=null,pos=null,timer=0,last=0,drawn='',lost=false,credit='',again=0,jump=0
  const queue=[]
  /* Laden: höchstens sechs Bilder zugleich. Vorhersagen gelten nur für ihren Messlauf und werden danach neu geholt. */
  const lauf=()=>snap(Date.now()-3*MIN)
  const id=(layer,b,t)=>layer+b.key+'|'+t+(b.src==='de'?(t>=lauf()-STEP?'|'+lauf():'')+(w.de.has(t)?'k':''):t>newest(b)?'|'+newest(b):'')+(t>Date.now()&&w.model?'|'+w.model.run:'')
  /* Welche Zeiten auf dem eigenen Server liegen: Europa und Welt. Zu alt oder nicht erreichbar heißt: ohne sie, im Zweifel wie früher nur Deutschland. */
  const index=url=>({url,times:[],set:new Set(),maps:new Map(),asked:0,de:new Set(),model:null})
  const eu=index('geo/radar/'),w=index('geo/world/')
  const euOn=()=>eu.times.length>0&&eu.times.at(-1)>Date.now()-40*MIN,wOn=()=>w.times.length>0&&w.times.at(-1)>Date.now()-75*MIN
  const modelOn=()=>!!w.model&&w.model.hours.at(-1)>Date.now()+2*HOUR&&w.model.hours[0]<Date.now()
  async function times(){await Promise.all([ask(eu,euOn,7,!box?.eu),ask(w,wOn,25,false)])}
  async function ask(E,on,late,idle){
   if(on()&&idle)return
   const wait=on()?MIN:5*MIN;if(Date.now()-E.asked<wait||on()&&E.times.at(-1)>Date.now()-late*MIN&&Date.now()-E.asked<10*MIN)return
   E.asked=Date.now()
   const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),8000);open.add(stop)
   try{const r=await fetch(E.url+'index.json',{cache:'no-store',signal:stop.signal});if(!r.ok)return
    const q=await r.json(),ms=l=>(l||[]).map(m=>m*MIN).sort((a,b)=>a-b),l=ms(q.times),was=on(),had=modelOn(),old=E.times.at(-1)
    E.times=l;E.set=new Set(l);E.de=new Set(ms(q.de));E.model=q.model?.hours?.length?{run:q.model.run,hours:ms(q.model.hours)}:null;for(const k of E.maps.keys())if(!E.set.has(k))E.maps.delete(k)
    if(was!==on()||had!==modelOn()||box&&old!==l.at(-1)&&(E===eu?box.eu:box.src!=='de'&&box.src!=='past'))follow()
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
   try{return await fetchOne(layer,b,t,stop)}finally{clearTimeout(clock);open.delete(stop)}
  }
  async function pixels(address,stop,w,h,opts){
   const r=await fetch(address,{credentials:'omit',signal:stop.signal,...opts});if(r.status===204)return null;if(!r.ok||!/^image\//.test(r.headers.get('content-type')||''))throw Error('Radar '+r.status)
   const blob=await r.blob(),own=address.startsWith('http')?null:await gray(await blob.arrayBuffer()).catch(()=>null);if(own)return own
   const bm=await createImageBitmap(blob);w??=bm.width;h??=bm.height;tool.canvas.width=w;tool.canvas.height=h;tool.drawImage(bm,0,0);bm.close?.()
   return {d:tool.getImageData(0,0,w,h).data,w,h}
  }
  // Welche Kacheln einer Zeit trocken, nass oder ohne Radar sind.
  function marks(t,E=eu){
   let p=E.maps.get(t);if(p)return p
   const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),20000);open.add(stop)
   p=fetch(E.url+t/MIN+'/map',{credentials:'omit',signal:stop.signal}).then(r=>r.ok?r.text():Promise.reject(Error('Radar '+r.status)))
   E.maps.set(t,p);p.catch(()=>E.maps.delete(t)).finally(()=>{clearTimeout(clock);open.delete(stop)});return p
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
  /* Weltbild in den Ausschnitt b zeichnen. only: nur die Lücken eines anderen Radars füllen. */
  async function world(b,t,stop,v=new Uint8Array(b.w*b.h).fill(NONE),k=new Uint8Array(b.w*b.h),only=false){
   const dir=w.url+t/MIN+'/';let wet=0
   if(b.key==='ww'){const q=await pixels(dir+'w.png',stop);return {v,k,wet:stamp(b,v,k,q.d,q.w,q.h,b.x,b.y,b.px)}}
   const m=(await marks(t,w)).split('\n')[b.mid?1:0],g=WORLD.tile*(b.mid?8:1),cols=b.mid?16:128,jobs=[]
   for(let r=Math.floor((WORLD.top-b.y)/g);r*g<WORLD.top-b.y+b.h*b.px-1;r++)for(let c=Math.floor((b.x+W/2)/g);c*g<b.x+W/2+b.w*b.px-1;c++){
    const n=r*cols+(c%cols+cols)%cols,M=r<0?'-':m[n]||'-',x=c*g-W/2,y=WORLD.top-r*g
    if(M==='d'||M==='D')stamp(b,v,k,[0,0,0,0],1,1,x,y,g,only)
    else if(M!=='-')jobs.push(pixels(dir+(b.mid?'m':'f')+n+'.png',stop).then(q=>{wet+=stamp(b,v,k,q.d,q.w,q.h,x,y,g/q.w,only)}))
   }
   await Promise.all(jobs);return {v,k,wet}
  }
  /* Archiv der NASA über unseren Server: halbstündlich, weltweit, seit Juni 2000. */
  async function archive(b,t,stop){
   const v=new Uint8Array(b.w*b.h).fill(NONE),k=new Uint8Array(b.w*b.h),n=2**b.z,g=W/n;let wet=0
   await Promise.all([0,1,2,3].map(async i=>{const c=b.c+i%2,r=b.r+(i>>1)
    const q=await pixels('/api/v1/weather/day?lat=0&lon=0&day=2000-06-01&rain='+t/MIN+'&z='+b.z+'&x='+(c+n)%n+'&y='+r,stop,256,256,{headers:{'X-Web1':'1'}})
    if(q)wet+=stamp(b,v,k,q.d,256,256,c*g-W/2,W/2-r*g,g/256)}))
   return {v,k,wet}
  }
  /* Vorhersage des Wettermodells je volle Stunde, dazwischen gemischt. Kacheln und Stunden bleiben eine Weile liegen, weil viele Zeiten sie teilen. */
  const shelf=new Map(),keepOnce=(k,most,make)=>{let p=shelf.get(k);if(p){shelf.delete(k);shelf.set(k,p);return p}p=make();shelf.set(k,p);p.catch(()=>shelf.delete(k));const kind=k[0];let n=0;for(const q of [...shelf.keys()].reverse())if(q[0]===kind&&++n>most)shelf.delete(q);return p}
  const alone=async make=>{const stop=new AbortController(),clock=setTimeout(()=>stop.abort(),20000);open.add(stop);try{return await make(stop)}finally{clearTimeout(clock);open.delete(stop)}}
  function hour(b,h){
   const run=w.model.run,dir=w.url+'m/'+run+'/'+h/MIN+'-'
   return keepOnce('h'+b.key+h+'|'+run,10,async()=>{
    if(b.key==='ww'){const v=new Uint8Array(b.w*b.h),k=new Uint8Array(b.w*b.h),q=await alone(stop=>pixels(dir+'w.png',stop));return {v,k,wet:stamp(b,v,k,q.d,q.w,q.h,b.x,b.y,b.px)}}
    const g=b.cells||=cells(b),tiles=new Map();await Promise.all(needs(g).map(async n=>tiles.set(n,(await keepOnce('t'+n+'|'+h+'|'+run,40,()=>alone(stop=>pixels(dir+n+'.png',stop)))).d)))
    return model(b,g,tiles)})
  }
  const hours=()=>w.model?.hours||[],closest=t=>{const h=hours().reduce((a,q)=>Math.abs(q-t)<Math.abs(a-t)?q:a,Infinity);return Math.abs(h-t)<=90*MIN?h:null}
  async function forecast(b,t){
   const h=Math.floor(t/HOUR)*HOUR,l=hours();if(!l.includes(h))return null
   const A=await hour(b,h);if(t===h||!l.includes(h+HOUR))return A;return mix(A,await hour(b,h+HOUR),(t-h)/HOUR)
  }
  // Art aus dem Modell, wo das Radar keine kennt (missing nennt solche Punkte).
  async function guess(b,t,f,missing){
   const h=f.wet?closest(t):null;if(h==null)return f
   try{const M=await hour(b,h);f.k||=new Uint8Array(f.v.length);for(let i=0;i<f.v.length;i++)if(f.v[i]>=16&&f.v[i]!==NONE&&(!missing||missing[i]))f.k[i]=f.k[i]&SAT|M.k[i]}catch{}
   return f
  }
  async function germany(b,t,stop){
   const {d}=await pixels(url('Niederschlagsradar',b,t),stop,b.w,b.h),f=decode(d);if(!f.wet)return f
   // Bei gemessenen Zeiten bestimmt der DWD die Art aus dem Radar selbst.
   if(w.de.has(t))try{
    const q=await pixels(w.url+'de/'+t/MIN+'.png',stop),miss=new Uint8Array(f.v.length);f.k=new Uint8Array(f.v.length);let open=0
    for(let j=0,i=0;j<b.h;j++){const y=(75e5-b.y+(j+.5)*b.px)/2000|0;for(let c=0;c<b.w;c++,i++){if(f.v[i]<16||f.v[i]===NONE)continue
     const x=Math.floor((b.x+(c+.5)*b.px-45e4)/2000),a=x<0||x>=q.w||y<0||y>=q.h?0:q.d[(y*q.w+x)*4];if(a)f.k[i]=a-1;else{miss[i]=1;open=1}}}
    return open?guess(b,t,f,miss):f}catch(e){if(stop.signal.aborted)throw e}
   return guess(b,t,f)
  }
  function measured(b,t,stop){
   if(b.src==='world')return world(b,t,stop)
   return europe(b,t,stop).then(async f=>{
    await guess(b,t,f)
    // Lücken im europäischen Radar füllt der Satellit, höchstens 40 Minuten älter.
    const s=wOn()&&f.v.includes(NONE)?w.times.findLast(q=>q<=t&&q>t-40*MIN):null
    if(s)try{f.k||=new Uint8Array(f.v.length);f.wet+=(await world(b,s,stop,f.v,f.k,true)).wet}catch(e){if(stop.signal.aborted)throw e}
    return f})
  }
  /* Nach der letzten Messung: eine Stunde zieht der Regen in seiner Richtung weiter und geht dabei in das Wettermodell über. */
  async function ahead(b,t){
   const last=newest(b),dt=t-last,M=modelOn()?await forecast(b,t).catch(()=>null):null
   if(b.far||dt>HOUR)return M
   const near=await keepOnce('n'+b.key+last,2,async()=>{
    const E=b.src==='eu'?eu:w,old=E.times.findLast(q=>q<=last-20*MIN&&q>=last-40*MIN),get=q=>{const f=q&&have(b,q);return f||q&&alone(stop=>measured(b,q,stop))}
    const [A,B]=await Promise.all([get(old),get(last)]);return {B,d:A&&B?flow(A.v,B.v,b.w,b.h,40)||[0,0]:[0,0],per:last-(old??last-HOUR)}})
   const N=shift(near.B,b.w,b.h,Math.round(near.d[0]*dt/near.per),Math.round(near.d[1]*dt/near.per))
   return mix(N,M||{v:new Uint8Array(N.v.length)},M?Math.max(0,Math.min(1,(dt-20*MIN)/(40*MIN))):0)
  }
  async function fetchOne(layer,b,t,stop){
   if(layer==='B'){const {d}=await pixels(url('Blitzdichte',b,t),stop,b.w,b.h);return {at:strikes(d,b.w)}}
   if(b.src==='past')return archive(b,t,stop)
   if(b.src==='de')return t<=lauf()+SPAN*MIN?germany(b,t,stop):forecast(b,t)
   return t<=newest(b)?measured(b,t,stop):ahead(b,t)
  }
  function load(b,t,layer='N',first){
   const k=id(layer,b,t),f=have(b,t,layer);if(f)return Promise.resolve(f)
   if(pend.has(k))return pend.get(k)
   if(bad>Date.now()||leaving>Date.now()||!avail(b,t))return Promise.resolve(null)
   const p=new Promise(done=>queue[first?'unshift':'push']({k,done,run:async()=>{
    if(box!==b||bad>Date.now()){pend.delete(k);done(null);return}
    let f=null;try{f=await grab(layer,b,t);fails=0;lost=false}catch{if(leaving>Date.now());else if(layer==='B')f={at:[]};else if(box===b&&++fails>3){bad=Date.now()+MIN;fails=0;lost=true}}
    if(f){f.size=(f.v?.length||400)*4;store.set(k,f);bytes+=f.size;for(const [q,g] of store){if(bytes<5e7||g===f)break;store.delete(q);bytes-=g.size}}
    pend.delete(k);done(f)}}))
   pend.set(k,p);pump();return p
  }
  /* Zeit: normal jetzt. Beim Abspielen oder Verschieben der Zeitachse die Zeit des Wegs. Am Regler die gewählte Zeit. */
  const track=()=>force?null:o.track(),anchor=()=>{const t=track();return t==null?Date.now():t<=Date.now()?t:null}
  const newest=(b=box)=>b?.src==='eu'?eu.times.at(-1):b?.src==='world'?w.times.at(-1):b?.src==='past'?Math.floor((Date.now()-6*HOUR)/HALF)*HALF:snap(Date.now())
  const reach=()=>modelOn()?Math.min(Math.floor(Date.now()/HOUR)*HOUR+6*HOUR,w.model.hours.at(-1)):0
  const end=(b=box)=>b?.src==='past'?newest(b):b?.src==='eu'||b?.src==='world'?reach()||(b.far?newest(b):newest(b)+HOUR):Math.max(lauf()+SPAN*MIN,reach())
  const when=()=>at??anchor(),recent=()=>track()==null
  const avail=(b,t)=>!b||(b.src==='past'?t%HALF===0:b.src==='de'||t>newest(b)||(b.src==='eu'?eu:w).set.has(t))&&t<=end(b)
  // Abstand der Bilder: zehn Minuten, weit herausgezoomt, im Archiv und bei älteren Weltbildern eine halbe Stunde, ab zwei Stunden Vorhersage eine Stunde.
  const later=()=>Math.ceil((Date.now()+2*HOUR)/HOUR)*HOUR
  const pace=t=>t>=later()?HOUR:box?.src==='past'||box?.far||box?.src==='world'&&t<Math.floor((Date.now()-175*MIN)/HALF)*HALF?HALF:GRID
  const low=t=>Math.floor(t/pace(t))*pace(t),next=a=>a+pace(a)
  // Welches Bild für Ort und Zeit: Deutschland 3 Tage zurück, Europa und Welt einige Stunden, davor das Archiv.
  function view(t=when()??Date.now()){
   const c=map.getCenter().wrap(),e=map.getContainer(),home=near(c.lng,c.lat),W=wOn()&&t>=w.times[0]&&c.lat>-62&&c.lat<74,E=euOn()&&t>=eu.times[0]
   const past=t<Date.now()-6*HOUR&&t>=FIRST&&(home?t<Date.now()-PAST:!W)
   return frame(c.lng,c.lat,map.getZoom(),Math.max(e.clientWidth,e.clientHeight),E,W,past)
  }
  function wanted(b=view()){
   if(!o.on()||when()==null)return false
   if(b.src==='world'||b.src==='past')return true
   try{const c=map.getCenter().wrap();if(b.src==='eu'&&c.lng>-36&&c.lng<50&&c.lat>31&&c.lat<71)return true;const q=map.getBounds(),t=when();return t>Date.now()-PAST&&q.getEast()>4&&q.getWest()<16.8&&q.getNorth()>46.4&&q.getSouth()<55.9}catch{return false}
  }
  function off(){pause();drop();if(map.getLayer(ID))map.removeLayer(ID);if(map.getSource(ID))map.removeSource(ID);shown=null;drawn='';box=null;hud()}
  const ground=()=>['interpolate',['linear'],['zoom'],8,o.opacity(),14,o.opacity()*.6]
  function layer(){
   const from=box.src+(modelOn()?'+':'');if(from!==credit){credit=from;if(map.getLayer(ID))map.removeLayer(ID);if(map.getSource(ID))map.removeSource(ID)}
   const c=[[box.x,box.y],[box.x+box.w*box.px,box.y],[box.x+box.w*box.px,box.y-box.h*box.px],[box.x,box.y-box.h*box.px]].map(p=>lngLat(...p)),s=map.getSource(ID)
   if(s){s.setCoordinates(c);s.play();s.pause()}else map.addSource(ID,{type:'canvas',canvas:cv,animate:false,coordinates:c});
   // MapLibre übernimmt die Quellenangabe bei gezeichneten Quellen nicht von selbst.
   const src=map.getSource(ID);src.attribution||=CREDIT[box.src]+(modelOn()&&(box.src==='de'||box.src==='eu')?', Vorhersage '+NOAA:'')
   if(!map.getLayer(ID))map.addLayer({id:ID,type:'raster',source:ID,paint:{'raster-opacity':ground(),'raster-fade-duration':0,'raster-resampling':'linear'}},o.before())
   map.triggerRepaint()
  }
  const soft=f=>{if(!f.s){f.s=soften(f.v,box.w,box.h);if(f.k)f.ks=spread(f.v,f.k,box.w,box.h)}return f.s}
  function between(b,t0,t1,A,B){
   const k=b.key+t0+'|'+t1;let d=flows.get(k);if(d===undefined){d=b.far||t1-t0>GRID||t1>newest(b)&&b.src!=='de'?[0,0]:flow(A.v,B.v,b.w,b.h,16)||[0,0];if(flows.size>200)flows.clear();flows.set(k,d)}return d
  }
  /* Zeichnet die Zeit t, wenn ihre Bilder da sind. Geladen wird alle zehn Minuten ein Bild; dazwischen rückt der Regen in Zugrichtung
     weiter. Nur „jetzt“ zeigt genau die neueste Messung. */
  const live=()=>at==null&&recent()
  function draw(t){
   const now=live(),a=now?newest():low(t),z=next(a),A=have(box,a);if(!A)return false
   const B=!now&&t>a?have(box,z):null,f=B?(t-a)/(z-a):0,s=box.far||box.w>480?1:o.fine()?2:1,key=id('N',box,a)+f.toFixed(3)+s
   shown=t>a&&!B?a:t
   if(key===drawn&&map.getSource(ID)){hud();return true}
   const W=box.w*s,H=box.h*s
   if(!cv){cv=document.createElement('canvas');ctx=cv.getContext('2d')}
   if(cv.width!==W||cv.height!==H||!img){cv.width=W;cv.height=H;img=ctx.createImageData(W,H);out=new Uint32Array(img.data.buffer)}
   paint(out,W,soft(A),B?soft(B):A.s,f,B?between(box,a,z,A,B):[0,0],box.w,box.h,s,A.ks,B?.ks)
   ctx.putImageData(img,0,0);bolts(t,s);drawn=key;layer();hud();return true
  }
  const boltAt=t=>{const q=Math.floor(Math.min(t,lauf()-STEP)/(3*STEP))*3*STEP;return t<=Date.now()+STEP&&o.bolts()&&box?.src==='de'?q:null}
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
   const c=map.getCenter().wrap(),at=(p,word)=>({word,lat:p[0],x:(mx(p[1])-box.x)/box.px,y:(box.y-my(p[0]))/box.px}),way=!recent()&&o.point()
   if(way){const q=at(way,'am Weg');if(q.x>1&&q.y>1&&q.x<box.w-2&&q.y<box.h-2)return q}
   if(pos)try{if(map.getBounds().contains([pos[1],pos[0]]))return at(pos,'bei dir')}catch{}
   return at([c.lat,c.lng],'in der Kartenmitte')
  }
  // Fenster des Reglers: zwei Stunden zurück und bis zwei Stunden vor, höchstens bis zum Ende der Vorhersage.
  function span(){const m=Math.min(end(),Math.floor((anchor()??Date.now())/STEP)*STEP);return {mid:m,from:m-SPAN*MIN,to:Math.min(m+(recent()&&modelOn()?6*HOUR:SPAN*MIN),end())}}
  function steps(){const {from,to}=span(),l=[];let t=low(from);if(t<from)t=next(t);for(;t<=to;t=next(t))if(avail(box,t))l.push(t);return l}
  const series=()=>{const p=spot(),l=steps(),n=newest();if(live()&&!l.includes(n)&&have(box,n))l.push(n);return l.sort((a,b)=>a-b).map(t=>{const f=have(box,t);const l=f?probe(f.v,box.w,box.h,p.x,p.y):null;return {t,l:l>0&&l<1?0:l,k:f?kindAt(f,box.w,box.h,p.x,p.y):0}})}
  function drift(){
   const m=Math.floor(Math.min(span().mid,newest())/GRID)*GRID-(box.src==='de'?0:HALF),A=have(box,m),B=have(box,m+HALF);if(!A||!B||box.far)return null
   const k='z'+id('N',box,m)+box.key;let d=flows.get(k);if(d===undefined){d=flow(A.v,B.v,box.w,box.h,40);// Bester Treffer am Rand des Suchfensters heißt: kein Zug gefunden.
    if(d&&Math.max(Math.abs(d[0]),Math.abs(d[1]))>=40)d=null;flows.set(k,d)}return motion(d,HALF,map.getCenter().lat,box.px)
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
   '<div class="rd-kinds" role="group" aria-label="Niederschlagsarten">'+[0,2,3,1,5].map(i=>'<span><i data-kind="'+i+'"></i>'+KIND[i].name+'</span>').join('')+'</div>'+
   '<div class="rd-foot"><small></small><button type="button" class="rd-reset">Jetzt</button></div></div>'
  host.append(el)
  const $=s=>el.querySelector(s),play=$('.rd-play'),head=$('.rd-head'),body=$('.rd-body'),title=head.querySelector('b'),sub=head.querySelector('small'),range=$('input'),svg=$('.rd-chart svg'),reset=$('.rd-reset'),ticks=el.querySelectorAll('.rd-ticks span'),put=(e,t)=>{if(e.textContent!==t)e.textContent=t}
  const hh=t=>new Date(t).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})
  let chart=''
  const scale=()=>{$('.mx-radar-bar').style.background='linear-gradient(90deg,'+COLS.map((c,i)=>c+' '+(i/14*100).toFixed(1)+'% '+((i+1)/14*100).toFixed(1)+'%').join(',')+')';for(const e of el.querySelectorAll('[data-kind]')){const c=KCOLS[e.dataset.kind];e.style.background='linear-gradient(90deg,'+[c[1],c[4],c[8]].join(',')+')'}}
  const recolor=()=>{palette(!!o.safe?.());scale();chart='';drawn='';if(box)update()}
  palette(!!o.safe?.());scale()
  function hud(){
   el.hidden=!shown&&!(lost&&box);if(el.hidden)return
   if(shown==null){put(title,'Regenradar');put(sub,'Gerade nicht erreichbar');return}
   const now=Date.now(),t=snap(shown),d=new Date(t),today=d.toDateString()===new Date(now).toDateString(),isNow=box.src!=='past'&&Math.abs(t-newest())<STEP,s=series(),{from,to,mid}=span(),onTrack=!recent(),p=spot(),near2=s.filter(q=>q.l!=null&&q.t<=now+125*MIN)
   const at1=s.findLast?.(q=>q.t<=t),cur=at1?.l??null
   // Außerhalb der Radargebiete ist der Regen aus Satellitenbildern geschätzt.
   const lon=lngLat(box.x+p.x*box.px,0)[0],est=t<=newest()&&cur>=0&&(box.src==='past'||cur>0&&!!(at1.k&SAT)||box.src==='world'&&!box.far&&!US.some(b=>lon>b[0]&&p.lat>b[1]&&lon<b[2]&&p.lat<b[3]))
   const snow=cur>0&&(at1.k&7)===3;put(title,(isNow?snow?'Schnee jetzt ':'Regen jetzt ':t>now?'Vorhersage ':onTrack?snow?'Schnee am Weg ':'Regen am Weg ':snow?'Schnee ':'Regen ')+(today?'':d.toLocaleDateString('de-DE',{day:'numeric',month:'numeric',...(d.getFullYear()===new Date(now).getFullYear()?{}:{year:'2-digit'})})+' ')+hh(t)+' Uhr')
   put(sub,(isNow&&!halt?outlook(near2,box.src!=='de'&&!near2.some(q=>q.t>=snap(now))?newest():now)||'Zeigt den Regen der Umgebung':cur==null?(t>now?'Berechnet aus den letzten Messungen':'Gemessen'):cur<0?'Hier misst das Radar nicht':cur?amount(Math.floor(cur),at1.k).replace(/^./,c=>c.toUpperCase())+' '+p.word:'Trocken '+p.word)+(est?' · geschätzt':''))
   o.place?.(el)
   if(body.hidden)return
   range.min=0;range.max=Math.round((to-from)/MIN);if(document.activeElement!==range||halt)range.value=Math.round((t-from)/MIN);range.setAttribute('aria-valuetext',title.textContent+', '+sub.textContent)
   el.style.setProperty('--rd',((t-from)/(to-from)*100).toFixed(2)+'%');el.style.setProperty('--rn',(Math.min(1,(now-from)/(to-from))*100).toFixed(2)+'%')
   put(ticks[0],hh(from));put(ticks[1],onTrack&&(box.src==='past'||mid<newest())?hh(mid):'Jetzt');put(ticks[2],hh(to));ticks[1].style.left=Math.min(94,(mid-from)/(to-from)*100).toFixed(1)+'%';ticks[2].hidden=(to-mid)<40*MIN
   const m=drift(),z=thunder();put($('.rd-info'),[m&&m.kmh>=5?'Der Regen zieht nach '+m.to+', etwa '+m.kmh+' km/h.':m?'Der Regen steht fast.':'',z&&z+'.',est&&(box.src==='past'?'Aus Satellitenbildern geschätzt, auf etwa 10 km genau.':'Hier gibt es kein Radar. Der Regen ist aus Satellitenbildern geschätzt.'),t>now&&(box.src!=='de'||t>lauf()+SPAN*MIN)&&modelOn()&&t>newest()+HOUR&&'Vorhersage aus dem Wettermodell, nur grob.'].filter(Boolean).join(' '))
   put($('.rd-foot small'),'Verlauf '+p.word+(to>now?', rechts die Vorhersage':'')+(box.src==='eu'&&!modelOn()?' · Vorhersage nur kurz':'')+' · Quelle: '+{de:'DWD',eu:'EUMETNET OPERA',world:box.far?'NOAA, EUMETNET OPERA':'NOAA',past:'NASA GPM IMERG'}[box.src])
   reset.hidden=isNow&&!halt&&at==null
   const X=(q,k,w=100*Math.min(HALF,pace(q.t))/(to-from))=>'x="'+((q.t-from)/(to-from)*100-w*k/2).toFixed(2)+'" width="'+(w*k).toFixed(2)+'"'
   const c=s.filter(q=>q.t%pace(q.t)===0).map(q=>q.l==null?'<rect class="rd-wait" '+X(q,.7)+' y="37" height="3"/>':q.l<=0?'<rect class="rd-dry" '+X(q,.7)+' y="38.5" height="1.5"/>':'<rect '+X(q,.84)+' y="'+(34-q.l*2.4).toFixed(1)+'" height="'+(6+q.l*2.4).toFixed(1)+'" fill="'+KCOLS[q.k&7][Math.min(13,Math.floor(q.l)-1)]+'"'+(q.t>now?' opacity=".6"':'')+'/>').join('')
   if(c!==chart){chart=c;svg.setAttribute('viewBox','0 0 100 40');svg.innerHTML=c}
  }
  /* ---------- Ablauf ---------- */
  async function update(){
   const my1=++seq
   times()
   const b=view();if(!wanted(b)){if(box||shown)off();return}
   if(box?.key!==b.key){if(box?.src!==b.src)fails=bad=0;again=0;box=b;drop();drawn='';if(at!=null&&(at>end()||at<span().from))at=null}
   const t=when(),now=live(),a=now?newest():low(t),B=box,fast=b.src==='past'&&Math.abs(t-jump)>HALF;jump=t// schnell abgespielt: nur ein Bild je Prüfung holen
   const [f]=await Promise.all([load(B,a,'N',true),!now&&t>a&&!fast?load(B,next(a),'N',true):0]);if(my1!==seq||box!==B)return
   if(!f){hud();if(lost)setTimeout(follow,MIN+500);return}
   if(o.ready)await o.ready;if(my1!==seq||box!==B)return
   if(!halt)draw(t)
   fill(B)
  }
  // Der Rest kommt im Hintergrund: die Vorhersage für den Klartext, bei offener Leiste oder beim Abspielen das ganze Fenster.
  function fill(b){
   const mid=span().mid,all=!body.hidden||!!halt
   if(!all&&(b.far||b.src==='past'||at!=null||!recent()))return
   const l=steps().filter(t=>(all||t>mid&&t<=mid+SPAN*MIN)&&!have(b,t)).sort((p,q)=>Math.abs(p-mid)-Math.abs(q-mid))
   // Fehlt danach noch ein Bild, wird es gleich noch einmal geholt, höchstens dreimal hintereinander. Sonst bliebe die Lücke bis zur nächsten Minute.
   let n=0;const tell=()=>{if(box!==b)return;++n;if(n%6===0||n>=l.length)hud()
    if(n>=l.length){if(l.every(t=>have(b,t)||!avail(b,t)))again=0;else if(bad<Date.now()&&++again<4)follow()}}
   if(b.key!=='ww'&&b.key!=='eu'&&(b.src==='eu'||b.src==='world'))for(const t of l)if(t<=newest())marks(t,b.src==='eu'?eu:w)
   for(const t of l)load(b,t).then(tell)
   const q=boltAt(when()??0);if(q!=null&&!have(b,q,'B'))load(b,q,'B').then(()=>{if(box===b&&!halt){drawn='';draw(when())}})
   if(all&&o.bolts())for(const t of new Set(steps().map(boltAt)))if(t!=null)load(b,t,'B')
  }
  function pause(){halt?.();halt=null;play.setAttribute('aria-pressed','false');play.setAttribute('aria-label','Regenradar abspielen');play.innerHTML=icon('play')}
  function start(){
   const {from,to}=span();let t=at!=null&&at<to-STEP?at:from,hold=0,acc=0
   play.setAttribute('aria-pressed','true');play.setAttribute('aria-label','Regenradar anhalten');play.innerHTML=icon('pause')
   const still=o.calm()
   // Das ganze Fenster in etwa 14 Sekunden, 12 Bilder je Sekunde. Bei „Bewegung reduzieren“ ruhige Einzelbilder. Fehlt ein Bild, wartet der Film.
   halt=Motion.loop((dt,clock)=>{acc||=clock;const ms=Math.min(600,clock-acc);if(ms<(still?600:80))return;acc=clock
    if(!box||!wanted()){pause();return false}
    if(hold>0){hold-=ms;if(hold<=0)t=span().from;return}
    const miss=t=>avail(box,t)&&!have(box,t),then=still?next(low(t)):t+ms*Math.max(1000,(to-from)/14e3),q=low(then)
    if(then>=span().to){hold=1400;return}
    if(miss(q)||!still&&miss(Math.min(next(q),low(span().to)))){load(box,q,'N',true);load(box,next(q),'N',true);if(bad>Date.now()){pause();return false}return}
    t=at=then;draw(t)
   })
   at=t;fill(box)
  }
  play.onclick=()=>{if(halt){pause();at=shown==null?null:snap(shown);update()}else if(box)start()}
  head.onclick=()=>{const on=body.hidden;body.hidden=!on;el.classList.toggle('is-open',on);head.setAttribute('aria-expanded',on);if(shown!=null){hud();if(box&&on)fill(box)}}
  range.oninput=()=>{pause();at=span().from+range.value*MIN;const t=at;if(!draw(t)){hud();update()}}
  reset.onclick=()=>{now()}
  function now(p){if(p)pos=p;pause();at=null;force=true;drawn='';update()}
  // Bewegt die Karte oder die Zeitachse sich oft, reicht eine Prüfung alle 0,7 s.
  function follow(){if(timer)return;timer=setTimeout(()=>{timer=0;last=performance.now();if(!halt)update();else if(view().key!==box?.key){box=view();drop();drawn='';load(box,low(at),'N',true);fill(box)}},Math.max(120,700-(performance.now()-last)))}
  // Verschiebt oder spielt jemand die Zeitachse, gilt wieder die Zeit des Wegs.
  addEventListener('lh2gpx-seek',e=>{if(!(e.detail.f>0))return;force=false;if(halt)pause();at=null;follow()})
  map.on('moveend',follow)
  setInterval(()=>{if(!document.hidden&&box&&!halt)update()},MIN)
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&box&&!halt)update()})
  return {el,follow,now,update,again(){eu.asked=w.asked=0;update()},rebuild(){drawn='';follow()},recolor,refresh(){drawn='';if(map.getLayer(ID))map.setPaintProperty(ID,'raster-opacity',ground());update()},moved(){if(map.getLayer(ID))try{map.moveLayer(ID,o.before())}catch{}},kinds(){const f=box&&have(box,newest()),s=new Set();if(f?.k)for(let i=0;i<f.v.length;i++)if(f.v[i]>=16&&f.v[i]!==NONE)s.add(f.k[i]&7);return [...s]},get state(){return {shown,at,box,eu:eu.times.length,world:w.times.length,model:modelOn(),playing:!!halt,frames:store.size,bytes,busy,open:pend.size}}}
 }
 return {create,frame,tile,EU,WORLD,KIND,SAT,stamp,cells,needs,model,mix,shift,spread,calm,gray,kindAt,amount,url,level,decode,strikes,soften,flow,motion,probe,outlook,paint,palette,SAFE,MM,NONE}
})()
if(typeof module!=='undefined')module.exports=Radar
