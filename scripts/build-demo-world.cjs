// Baut dist/demo-world.json: Demo-Strecken der Landingpage-Weltreise, auf echte Straßen gelegt.
// Quelle: OSRM-Demoserver (router.project-osrm.org, Auto) und FOSSGIS (routing.openstreetmap.de, Rad/Fuß),
// Daten © OpenStreetMap-Mitwirkende, ODbL. Einmalig vorberechnet, die Seite fragt keinen Router ab.
// Aufruf: node scripts/build-demo-world.cjs
const {execFileSync}=require('child_process'),fs=require('fs'),path=require('path')
const S=[
 // id, Ort, Wetter-Vorschau, Temperatur, Profil, Wegpunkte [lat,lon]
 ['sylt','Sylt, Nordsee','storm',7,'car',[[54.9077,8.3036],[54.9310,8.3170],[54.9560,8.3410]]],
 ['amalfi','Amalfiküste, Italien','clear',27,'car',[[40.6285,14.4850],[40.6120,14.5270]]],
 ['stelvio','Stilfser Joch, Alpen','blizzard',-12,'car',[[46.5513,10.5097],[46.5286,10.4532]]],
 ['dubai','Dubai, Wüste','heat',41,'car',[[25.2048,55.2708],[25.1972,55.2744],[25.1860,55.2620]]],
 ['tokio','Tokio bei Nacht','rain',16,'foot',[[35.6595,139.7005],[35.6655,139.7120]]],
 ['sf','Golden Gate, San Francisco','fog',13,'bike',[[37.8040,-122.4660],[37.8326,-122.4795]]],
 ['miami','Miami Beach','thunder',29,'car',[[25.7740,-80.1880],[25.7810,-80.1300]]],
 ['island','Südküste, Island','showers',9,'car',[[63.6156,-19.9886],[63.5321,-19.5114]]],
 ['tromso','Tromsø, Polarnacht','night',-9,'car',[[69.6496,18.9560],[69.6481,18.9873]]]]
const URL={car:'https://router.project-osrm.org/route/v1/driving/',bike:'https://routing.openstreetmap.de/routed-bike/route/v1/driving/',foot:'https://routing.openstreetmap.de/routed-foot/route/v1/driving/'}
// Douglas-Peucker in Metern (lokal eben), damit die Datei klein bleibt
function simplify(pts,eps){const r=Math.PI/180,k=Math.cos(pts[0][0]*r)*111320,xy=pts.map(p=>[p[1]*k,p[0]*110540]),keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1
 const st=[[0,pts.length-1]];while(st.length){const [a,b]=st.pop();let m=0,mi=-1;const [x1,y1]=xy[a],[x2,y2]=xy[b],L=Math.hypot(x2-x1,y2-y1)||1
  for(let i=a+1;i<b;i++){const d=Math.abs((y2-y1)*xy[i][0]-(x2-x1)*xy[i][1]+x2*y1-y2*x1)/L;if(d>m){m=d;mi=i}}
  if(m>eps){keep[mi]=1;st.push([a,mi],[mi,b])}}
 return pts.filter((_,i)=>keep[i])}
const out={source:'© OpenStreetMap-Mitwirkende (ODbL), Routen OSRM/FOSSGIS',stations:[]}
for(const [id,name,wx,temp,prof,wp] of S){
 const u=URL[prof]+wp.map(p=>p[1]+','+p[0]).join(';')+'?overview=full&geometries=geojson'
 const j=JSON.parse(execFileSync('curl',['-s','-m','30',u],{encoding:'utf8'}))
 if(j.code!=='Ok')throw Error(id+': '+j.code)
 const pts=simplify(j.routes[0].geometry.coordinates.map(c=>[c[1],c[0]]),2.5).map(p=>[+p[0].toFixed(5),+p[1].toFixed(5)])
 out.stations.push({id,name,wx,temp,mode:prof,m:Math.round(j.routes[0].distance),pts})
 console.log(id,prof,Math.round(j.routes[0].distance)+' m',pts.length+' Punkte')
}
fs.writeFileSync(path.join(__dirname,'..','dist','demo-world.json'),JSON.stringify(out))
