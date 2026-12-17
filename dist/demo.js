'use strict'
/* LH2GPX · Demo-Tour für Besucher ohne Konto.
   Eine frei erfundene Woche in Oldenburg, komplett im Browser erzeugt. Es werden keine Daten gesendet,
   außer den Kartenkacheln von OpenFreeMap. */
;(()=>{
const $=s=>document.querySelector(s)
const P={home:[53.1468,8.2262],bhf:[53.1437,8.2226],schloss:[53.1382,8.2148],lappan:[53.1413,8.2131],markt:[53.1402,8.2141],uni:[53.1472,8.1806],dobben:[53.1376,8.2072],evh:[53.1352,8.1915],evh2:[53.1318,8.1850],evh3:[53.1300,8.1950],hafen:[53.1420,8.2290],stau:[53.1440,8.2350],garten:[53.1338,8.2152],garten2:[53.1318,8.2120],wechloy:[53.1560,8.1600],ofen:[53.1660,8.1300],zw1:[53.1790,8.0600],zw:[53.1836,8.0050],meer:[53.1985,8.0150],kayhauserfeld:[53.1700,8.0900]}
// Seedbarer Zufall, damit die Demo bei jedem Besuch gleich aussieht.
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647
function path(names,{speed,start,step=40}){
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

const STEPS=[
 {label:'Woche',run:m=>{ShowMap.routes(m,WEEK.map(d=>({segs:d.segs})));ShowMap.heat(m,[],false);ShowMap.fit(m,allSegs)},
  html:()=>'<span class="tag">Deine Woche</span><h1>Sieben Tage, '+ShowMap.km(total)+'.</h1><p>So sieht eine Woche in LH2GPX aus: jeder Tag eine Farbe, alle Wege auf einer Karte. Die Daten hier sind erfunden.</p>'+legend()},
 {label:'Wiedergabe',run:async(m,t)=>{const d=WEEK[0];ShowMap.routes(m,WEEK.map((x,i)=>({segs:x.segs,fade:i?0.15:1})));ShowMap.fly(m,{center:[d.segs[0][0][1],d.segs[0][0][0]],zoom:14.5,pitch:45});await wait(2300,t);for(const s of d.segs){if(t.off)return;await ShowMap.play(m,[s],{ms:7000,follow:true,onTick:f=>bar(f)})}},
  html:()=>'<span class="tag">Montag · Rad</span><h1>Jeder Weg zum Nachfahren.</h1><p>Die Wiedergabe zeigt Tempo und Reihenfolge, die Kamera fährt mit.</p><div class="show-bar"><i id="prog"></i></div>'+nums(WEEK[0])},
 {label:'3D',run:m=>{ShowMap.routes(m,WEEK.map(d=>({segs:d.segs})));ShowMap.fly(m,{center:[8.2148,53.1395],zoom:16.4,pitch:66,bearing:-30});spin(m)},
  html:()=>'<span class="tag">3D-Karte</span><h1>Die Altstadt in 3D.</h1><p>Gebäude, Neigung und Licht: deine Wege liegen mitten in der Stadt. In den Bergen kommt echtes Gelände dazu.</p>'},
 {label:'Heatmap',run:m=>{ShowMap.routes(m,WEEK.map(d=>({segs:d.segs,fade:.12})));ShowMap.heat(m,allSegs,true);ShowMap.fit(m,allSegs.slice(0,8),{pitch:30})},
  html:()=>'<span class="tag">Heatmap</span><h1>Wo du am meisten unterwegs bist.</h1><p>Je heller, desto öfter warst du dort. Privatzonen wie dein Zuhause blendest du aus.</p>'},
 {label:'Wetter',run:async(m,t)=>{const d=WEEK[5];ShowMap.heat(m,[],false);ShowMap.routes(m,WEEK.map((x,i)=>({segs:x.segs,fade:i===5?1:.1})));ShowMap.fit(m,d.segs,{pitch:40});await wait(2000,t);if(!t.off)await ShowMap.play(m,[d.segs[0]],{ms:9000,onTick:f=>bar(f)})},
  html:()=>{const d=WEEK[5];return '<span class="tag">Samstag · Wetter</span><h1>'+d.title+'.</h1><div class="show-wx"><b>'+d.wx[0]+' '+d.wx[1]+' °C</b><span>'+d.wx[2]+'</span></div><p class="show-note">Beispielwetter. Mit Konto kommt das echte Wetter des Tages von Open-Meteo, nur wenn du zustimmst.</p><div class="show-bar"><i id="prog"></i></div>'+nums(d)}},
 {label:'Statistik',run:m=>{ShowMap.heat(m,[],false);ShowMap.routes(m,WEEK.map(d=>({segs:d.segs})));ShowMap.fit(m,allSegs)},
  html:()=>{const max=Math.max(...WEEK.map(d=>d.metres));return '<span class="tag">Statistik</span><h1>Deine Woche in Zahlen.</h1><div class="show-nums"><div><b>'+ShowMap.km(total)+'</b><small>Strecke</small></div><div><b>7</b><small>aktive Tage</small></div><div><b>'+ShowMap.dur(WEEK.reduce((a,d)=>a+d.seconds,0))+'</b><small>unterwegs</small></div></div><div class="show-bars" style="--n:7">'+WEEK.map((d,i)=>'<span><i style="height:'+Math.max(4,d.metres/max*100)+'%;animation-delay:'+i*70+'ms;background:'+ShowMap.COLORS[i]+'"></i>'+d.name.slice(0,2)+'</span>').join('')+'</div><p>Dazu Monats- und Jahresrückblick, Rekorde und Serien.</p>'}}
]
const legend=()=>'<div class="show-dots" aria-label="Tage">'+WEEK.map((d,i)=>'<span style="display:inline-flex;gap:6px;align-items:center;font-size:13px"><i style="width:10px;height:10px;border-radius:50%;background:'+ShowMap.COLORS[i]+'"></i>'+d.name.slice(0,2)+' · '+ShowMap.km(d.metres)+'</span>').join('')+'</div>'
const nums=d=>'<div class="show-nums"><div><b>'+ShowMap.km(d.metres)+'</b><small>'+d.mode+'</small></div><div><b>'+ShowMap.dur(d.seconds)+'</b><small>Dauer</small></div><div><b>'+(d.metres/1000/(d.seconds/3600)).toFixed(1)+'</b><small>km/h</small></div></div>'
const bar=f=>{const e=$('#prog');if(e)e.style.width=f*100+'%'}
const wait=(ms,t)=>new Promise(ok=>{t.timer=setTimeout(ok,ShowMap.calm()?0:ms)})
let spinning=0
function spin(m){const id=++spinning;if(ShowMap.calm())return;m.once('moveend',()=>{const go=()=>{if(id!==spinning)return;m.easeTo({bearing:m.getBearing()+40,duration:6000,easing:x=>x});setTimeout(go,6000)};go()})}

const {map,ready}=ShowMap.create($('#map'),P.schloss)
let index=0,token={},auto=!ShowMap.calm(),timer
async function show(i){
 index=(i+STEPS.length)%STEPS.length
 token.off=true;clearTimeout(token.timer);clearTimeout(timer);spinning++;ShowMap.stop(map)
 const t=token={}
 $('#step').innerHTML='<div class="show-step">'+STEPS[index].html()+'</div>'
 for(const [k,b] of [...document.querySelectorAll('#dots button')].entries())b.setAttribute('aria-current',k===index)
 $('#badge').textContent='Demo · '+STEPS[index].label
 await ready;if(t.off)return
 await STEPS[index].run(map,t)
 if(auto&&!t.off)timer=setTimeout(()=>{if(!t.off)show(index+1)},index===1||index===4?2500:7000)
}
$('#dots').innerHTML=STEPS.map((s,i)=>'<button type="button" data-i="'+i+'">'+s.label+'</button>').join('')
$('#dots').onclick=e=>{const b=e.target.closest('button');if(b){auto=false;sync();show(+b.dataset.i)}}
$('#prev').onclick=()=>{auto=false;sync();show(index-1)}
$('#next').onclick=()=>{auto=false;sync();show(index+1)}
$('#auto').onclick=()=>{auto=!auto;sync();if(auto)show(index+1)}
const sync=()=>{$('#auto').textContent=auto?'Pause':'Abspielen';$('#auto').setAttribute('aria-pressed',auto)}
sync()
show(0)
})()
