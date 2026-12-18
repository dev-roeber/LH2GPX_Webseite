'use strict'
/* LH2GPX · Demo-Tour für Besucher ohne Konto.
   Eine frei erfundene Woche in Oldenburg, komplett im Browser erzeugt. Es werden keine Daten gesendet,
   außer den Kartenkacheln von OpenFreeMap. */
;(()=>{
const $=s=>document.querySelector(s)
const {P,WEEK,allSegs,total}=DemoWeek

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
