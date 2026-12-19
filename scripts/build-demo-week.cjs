// Baut dist/demo-week-routes.js: die Wege der Demo-Woche (Oldenburg) auf echten Rad- und Fußwegen.
// Quelle: FOSSGIS-Router (routing.openstreetmap.de), Daten © OpenStreetMap-Mitwirkende, ODbL.
// Einmalig vorberechnet; demo-week.js liest die Linien, Zeiten entstehen dort aus dem Tempo.
// Aufruf: node scripts/build-demo-week.cjs
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path'),vm=require('vm')
const src=fs.readFileSync(path.join(__dirname,'..','dist','demo-week.js'),'utf8')
const P=vm.runInNewContext('('+src.match(/const P=(\{[^\n]*\})\n/)[1]+')')
const segs=[...src.matchAll(/path\(\[([^\]]+)\],\{speed:[\d.]+,start:day\([^)]*\)(?:,step:\d+)?\}\)/g)].map(m=>m[1].replace(/'/g,''))
const mode=k=>{const line=src.split('\n').find(l=>l.includes("path(['"+k.split(',').join("','")+"']"));return /mode:'Rad'/.test(line)?'bike':'foot'}
function simplify(pts,eps){const r=Math.PI/180,k=Math.cos(pts[0][0]*r)*111320,xy=pts.map(p=>[p[1]*k,p[0]*110540]),keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1
 const st=[[0,pts.length-1]];while(st.length){const [a,b]=st.pop();let m=0,mi=-1;const [x1,y1]=xy[a],[x2,y2]=xy[b],L=Math.hypot(x2-x1,y2-y1)
  for(let i=a+1;i<b;i++){const d=L<.5?Math.hypot(xy[i][0]-x1,xy[i][1]-y1):Math.abs((y2-y1)*xy[i][0]-(x2-x1)*xy[i][1]+x2*y1-y2*x1)/L;if(d>m){m=d;mi=i}}
  if(m>eps){keep[mi]=1;st.push([a,mi],[mi,b])}}
 return pts.filter((_,i)=>keep[i])}
// Google-Polyline-Kodierung (Genauigkeit 1e-5)
function enc(pts){let o='',la=0,lo=0;const e=v=>{v=v<0?~(v<<1):v<<1;let s='';while(v>=0x20){s+=String.fromCharCode((0x20|(v&0x1f))+63);v>>=5}return s+String.fromCharCode(v+63)}
 for(const [a,b] of pts){const A=Math.round(a*1e5),B=Math.round(b*1e5);o+=e(A-la)+e(B-lo);la=A;lo=B}return o}
const out={}
for(const k of [...new Set(segs)]){const m=mode(k),wp=k.split(',').map(n=>P[n])
 const u='https://routing.openstreetmap.de/routed-'+m+'/route/v1/driving/'+wp.map(p=>p[1]+','+p[0]).join(';')+'?overview=full&geometries=geojson'
 const j=JSON.parse(execFileSync('curl',['-s','-m','30',u],{encoding:'utf8'}));if(j.code!=='Ok')throw Error(k+': '+j.code)
 const pts=simplify(j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]),2)
 out[k]=enc(pts);console.log(m,k,Math.round(j.routes[0].distance)+' m',pts.length)}
fs.writeFileSync(path.join(__dirname,'..','dist','demo-week-routes.js'),"'use strict'\n/* LH2GPX · Demo-Woche auf echten Wegen. Erzeugt von scripts/build-demo-week.cjs, nicht von Hand ändern.\n   Daten © OpenStreetMap-Mitwirkende (ODbL), geroutet mit FOSSGIS/OSRM. */\nconst DemoRoutes="+JSON.stringify(out)+"\n")
