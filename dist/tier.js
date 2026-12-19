'use strict'
/* LH2GPX · Geräte-Stufen für 3D und Effekte (Phase 3).
   Stufe 0: 2D/flach, keine Gebäude und kein Gelände · 1: 3D ohne teure Effekte · 2: alles.
   Automatisch aus WebGL2, Renderer, Speicher, Kernen, Spar-Modus und einer kurzen FPS-Messung;
   manuell über localStorage 'lh2gpx-fx' ('auto'|'0'|'1'|'2'), einstellbar unter Kartenstil → 3D. */
const Tier=(()=>{
 const KEY='lh2gpx-fx',CACHE='lh2gpx-fx-auto',nav=navigator
 const pref=()=>{try{return localStorage.getItem(KEY)||'auto'}catch{return 'auto'}}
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
 const level=()=>{const p=pref();return p==='auto'?auto:Math.max(0,Math.min(2,+p||0))}
 function set(v){try{localStorage.setItem(KEY,String(v))}catch{};dispatchEvent(new CustomEvent('lh2gpx-tier',{detail:level()}))}
 // Pixeldichte deckeln: spart auf Stufe 0/1 viel GPU, sieht auf Handys kaum anders aus.
 const pixelRatio=()=>Math.min(devicePixelRatio||1,[1,1.5,2][level()])
 return {level,ready,set,pref,auto:()=>auto,pixelRatio,LABELS:{auto:'Automatisch',2:'Alle Effekte',1:'Reduziert',0:'Flach (2D)'}}
})()
