'use strict'
/* LH2GPX · erfundene Demo-Woche in Oldenburg (Demo-Seite und Landingpage). Braucht ShowMap.metres. */
const DemoWeek=(()=>{
const P={home:[53.1468,8.2262],bhf:[53.1437,8.2226],schloss:[53.1382,8.2148],lappan:[53.1413,8.2131],markt:[53.1402,8.2141],uni:[53.1472,8.1806],dobben:[53.1376,8.2072],evh:[53.1352,8.1915],evh2:[53.1318,8.1850],evh3:[53.1300,8.1950],hafen:[53.1420,8.2290],stau:[53.1440,8.2350],garten:[53.1338,8.2152],garten2:[53.1318,8.2120],wechloy:[53.1560,8.1600],ofen:[53.1660,8.1300],zw1:[53.1790,8.0600],zw:[53.1836,8.0050],meer:[53.1985,8.0150],kayhauserfeld:[53.1700,8.0900]}
// Seedbarer Zufall, damit die Demo bei jedem Besuch gleich aussieht.
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
// Vorberechnete Linie auf echten Wegen (demo-week-routes.js), dekodiert aus Google-Polyline
function dec(s){const o=[];let i=0,la=0,lo=0;const n=()=>{let r=0,sh=0,b;do{b=s.charCodeAt(i++)-63;r|=(b&31)<<sh;sh+=5}while(b>=32);return r&1?~(r>>1):r>>1};while(i<s.length){la+=n();lo+=n();o.push([la/1e5,lo/1e5])}return o}
function path(names,{speed,start,step=40}){
 const road=typeof DemoRoutes==='object'&&DemoRoutes[names.join(',')]
 if(road){const L=dec(road),pts=[];let t=start
  // gleichmäßig alle step/2 Meter ein Punkt mit leichtem GPS-Rauschen, Zeit aus dem Tempo
  for(let i=0;i<L.length-1;i++){const a=L[i],b=L[i+1],d=ShowMap.metres(a,b),n=Math.max(1,Math.round(d/(step/2)))
   for(let k=0;k<n;k++){const f=k/n;pts.push([a[0]+(b[0]-a[0])*f+(rnd()-.5)*.00003,a[1]+(b[1]-a[1])*f+(rnd()-.5)*.00005,t]);t+=d/n/speed*1000}}
  pts.push([...L.at(-1),t]);return pts}
 const wp=names.map(n=>P[n]),pts=[];let t=start
 for(let i=0;i<wp.length-1;i++){
  const a=wp[i],b=wp[i+1],d=ShowMap.metres(a,b),n=Math.max(4,Math.round(d/step)),bend=(rnd()-.5)*.0025
  for(let k=0;k<n;k++){
   const f=k/n,s=Math.sin(f*Math.PI)
   const lat=a[0]+(b[0]-a[0])*f+bend*s+(rnd()-.5)*.00012,lon=a[1]+(b[1]-a[1])*f-bend*s*1.6+(rnd()-.5)*.0002
   pts.push([lat,lon,t]);t+=d/n/speed*1000
  }
 }
 pts.push([...wp.at(-1),t]);return pts
}
const day=(d,h,m=0)=>Date.UTC(2026,4,d,h-2,m)
const WEEK=[
 {name:'Montag',title:'Mit dem Rad zur Uni',mode:'Rad',segs:[path(['home','bhf','schloss','dobben','uni'],{speed:5,start:day(4,8,5)}),path(['uni','dobben','schloss','home'],{speed:4.6,start:day(4,17,20)})],wx:['☀️',17,'leicht windig']},
 {name:'Dienstag',title:'Altstadtrunde zu Fuß',mode:'Zu Fuß',segs:[path(['home','bhf','lappan','markt','schloss','hafen','home'],{speed:1.3,start:day(5,18,0),step:25})],wx:['⛅',15,'trocken']},
 {name:'Mittwoch',title:'Laufen im Eversten Holz',mode:'Laufen',segs:[path(['dobben','evh','evh2','evh3','evh','dobben'],{speed:3,start:day(6,7,0),step:25})],wx:['🌦️',12,'Schauer am Morgen']},
 {name:'Donnerstag',title:'Pendeln mit Umweg',mode:'Rad',segs:[path(['home','hafen','schloss','uni'],{speed:5,start:day(7,8,15)}),path(['uni','wechloy','uni','dobben','home'],{speed:4.8,start:day(7,16,40)})],wx:['☁️',13,'bedeckt']},
 {name:'Freitag',title:'Abends am Hafen',mode:'Zu Fuß',segs:[path(['home','stau','hafen','markt','home'],{speed:1.2,start:day(8,19,30),step:25})],wx:['🌤️',18,'milder Abend']},
 {name:'Samstag',title:'Radtour nach Bad Zwischenahn',mode:'Rad',segs:[path(['home','schloss','uni','wechloy','ofen','kayhauserfeld','zw1','zw','meer'],{speed:5.4,start:day(9,10,0),step:60}),path(['meer','zw','zw1','ofen','wechloy','uni','dobben','home'],{speed:5.2,start:day(9,15,30),step:60})],wx:['☀️',21,'sonnig, Rückenwind auf dem Heimweg']},
 {name:'Sonntag',title:'Spaziergang im Schlossgarten',mode:'Zu Fuß',segs:[path(['home','schloss','garten','garten2','garten','schloss','home'],{speed:1.1,start:day(10,14,0),step:20})],wx:['⛅',16,'windstill']}
]
for(const d of WEEK){d.metres=0;d.seconds=0;for(const s of d.segs){for(let i=1;i<s.length;i++)d.metres+=ShowMap.metres(s[i-1],s[i]);d.seconds+=(s.at(-1)[2]-s[0][2])/1000}}
const allSegs=WEEK.flatMap(d=>d.segs),total=WEEK.reduce((a,d)=>a+d.metres,0)
return {P,WEEK,allSegs,total}
})()
