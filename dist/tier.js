'use strict'
/* LH2GPX · Geräte-Stufen für 3D und Effekte (Phase 3).
   Stufe 0: 2D/flach, keine Gebäude und kein Gelände · 1: 3D ohne teure Effekte · 2: alles.
   Automatisch aus WebGL2, Renderer, Speicher, Kernen, Spar-Modus und einer kurzen FPS-Messung;
   manuell über localStorage 'lh2gpx-fx' ('auto'|'0'|'1'|'2'), einstellbar unter Kartenstil → 3D. */
const Tier=(()=>{
 const KEY='lh2gpx-fx',CACHE='lh2gpx-fx-auto',nav=navigator
 const pref=()=>{try{return localStorage.getItem(KEY)||'2'}catch{return '2'}}
 function guess(){
  if(nav.webdriver)return 2
  if(nav.connection?.saveData)return 1
  let gl=null
  try{gl=document.createElement('canvas').getContext('webgl2')}catch{}
  if(!gl)return 0
  try{const ext=gl.getExtension('WEBGL_debug_renderer_info'),r=ext?String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)):'';if(/swiftshader|llvmpipe|software|basic render/i.test(r))return 0}catch{}
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  const mem=nav.deviceMemory,cores=nav.hardwareConcurrency||4
  if((mem&&mem<=2)||cores<=2)return 0
  if((mem&&mem<=4)||cores<=4)return 1
  return 2
 }
 let auto
 try{const c=sessionStorage.getItem(CACHE);if(c!=null)auto=+c}catch{}
 if(auto==null)auto=guess()
 // Kurze FPS-Messung (ca. 0,5 s): Safari/iOS melden kaum Gerätedaten, die Bildrate entscheidet dann.
 const ready=new Promise(ok=>{
  try{if(sessionStorage.getItem(CACHE)!=null||nav.webdriver||auto===0)return ok(auto)}catch{}
  let n=0,t0=0,last=0,worst=0
  const step=t=>{if(!t0)t0=last=t;else{worst=Math.max(worst,t-last);last=t}
   if(++n<32&&t-t0<1500)return requestAnimationFrame(step)
   const avg=(t-t0)/Math.max(1,n-1)
   if(document.visibilityState==='visible'){if(avg>34)auto=Math.min(auto,0);else if(avg>22||worst>120)auto=Math.min(auto,1)}
   try{sessionStorage.setItem(CACHE,String(auto))}catch{}
   ok(auto)}
  requestAnimationFrame(step)
 })
 /* Laufende Anpassung (nur „Automatisch“): Bildzeiten während die Karte wirklich zeichnet.
    Runter nach ~3 s zäher Bilder, rauf erst nach 30 s flüssiger Bilder und nie über die erkannte Gerätestufe.
    Jeder Rückfall verdoppelt die Wartezeit, damit nichts pendelt. Nie automatisch auf „Flach“: das würde Gelände und Kamera umwerfen. */
 function governor(max,start=max){
  let lv=start,n=0,slow=0,sum=0,good=0,need=30000
  return {level:()=>lv,feed(dt){
   if(!(dt>0)||dt>250)return null
   n++;sum+=dt;if(dt>33.4)slow++
   if(sum<3000)return null
   const bad=slow/n>.4,fine=slow/n<.05&&sum/n<20,span=sum;n=slow=sum=0
   if(bad){good=0;if(lv>1){lv--;need=Math.min(need*2,480000);return lv}}
   else if(fine){good+=span;if(good>=need&&lv<max){lv++;good=0;return lv}}
   else good=0
   return null}}
 }
 let gov=null,why=''
 const reason=()=>pref()==='auto'?why||'Gerät erkannt':'fest gewählt'
 function watch(map){
  if(nav.webdriver)return
  let last=0
  map.on('render',()=>{const now=performance.now(),dt=now-last;last=now
   if(pref()!=='auto'||document.hidden||auto<2)return
   gov||=governor(auto)
   const v=gov.feed(dt);if(v==null)return
   why=v<auto?'Bildrate zu niedrig':'Bildrate stabil'
   dispatchEvent(new CustomEvent('lh2gpx-tier',{detail:v}))})
 }
 const level=()=>{const p=pref();if(p==='auto'&&gov)return Math.min(auto,gov.level());return p==='auto'?auto:Math.max(0,Math.min(2,+p||0))}
 function set(v){gov=null;why='';try{localStorage.setItem(KEY,String(v))}catch{};dispatchEvent(new CustomEvent('lh2gpx-tier',{detail:level()}))}
 // Pixeldichte deckeln: spart auf Stufe 0/1 viel GPU, sieht auf Handys kaum anders aus.
 const pixelRatio=()=>Math.min(devicePixelRatio||1,[1,1.5,2][level()])
 // Ohne echte Grafikkarte rechnet der Prozessor jedes Bild: dort bleiben Bäume, Fassaden und Körnung weg. Tests erzwingen sie mit 'lh2gpx-rich'='force'.
 let soft=null
 function rich(gl){if(soft===null){try{if(localStorage.getItem('lh2gpx-rich')==='force')soft=false;else{const e=gl.getExtension('WEBGL_debug_renderer_info');soft=/swiftshader|llvmpipe|software|basic render/i.test(String(gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER)))}}catch{return true}}return !soft&&level()>1}
 return {rich,level,ready,watch,governor,reason,set,pref,auto:()=>auto,pixelRatio,LABELS:{auto:'Automatisch',2:'Alle Effekte',1:'Reduziert',0:'Flach (2D)'}}
})()
