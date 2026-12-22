'use strict'
/* LH2GPX · Bewegung (Atlas 2.0, A05/A10): eine Stelle für „Bewegung reduzieren“, Bildschleifen und Einblendungen.
   Motion.still()     Systemeinstellung ODER „Kartenanimationen“ aus (gilt auf allen Seiten)
   Motion.loop(fn)    Schleife fn(dt,now); pausiert in Hintergrund-Tabs, dt höchstens 100 ms; fn → false beendet; Rückgabe: stop()
   Motion.count(...)  Zahl von echtem Wert zu echtem Wert; der Endwert steht sofort in aria-label
   Messmodus: ?perf=1 lädt perf.js (nur lokal, sendet nichts). */
const Motion=(()=>{
 const KEY='lh2gpx-motion',root=document.documentElement,mq=matchMedia('(prefers-reduced-motion: reduce)'),loops=new Set()
 const off=()=>{try{return localStorage.getItem(KEY)==='off'}catch{return false}}
 if(off())root.classList.add('still')
 const still=()=>mq.matches||root.classList.contains('still')
 function setApp(on){try{on?localStorage.removeItem(KEY):localStorage.setItem(KEY,'off')}catch{};root.classList.toggle('still',!on)}
 function loop(fn){
  let raf=0,last=0,dead=false
  const c={stop(){if(dead)return;dead=true;cancelAnimationFrame(raf);raf=0;loops.delete(c)},pause(){cancelAnimationFrame(raf);raf=0},wake(){if(!dead&&!raf&&!document.hidden){last=0;raf=requestAnimationFrame(tick)}}}
  function tick(now){raf=0;const dt=last?Math.min(100,now-last):0;last=now;let go;try{go=fn(dt,now)}catch(e){c.stop();throw e}
   if(dead)return;if(go===false)c.stop();else if(!document.hidden)raf=requestAnimationFrame(tick)}
  loops.add(c);c.wake();return c.stop
 }
 document.addEventListener('visibilitychange',()=>{for(const c of loops)document.hidden?c.pause():c.wake()})
 const counts=new WeakMap()
 function count(el,from,to,fmt=String,ms=700){
  counts.get(el)?.();counts.delete(el);const end=fmt(to)
  if(still()||!isFinite(from)||!isFinite(to)||from===to){el.textContent=end;el.removeAttribute('aria-label');return}
  el.setAttribute('aria-label',end);let t=0
  counts.set(el,loop(dt=>{t+=dt;const p=Math.min(1,t/ms),e=1-Math.pow(1-p,3);el.textContent=p<1?fmt(from+(to-from)*e):end;if(p>=1){el.removeAttribute('aria-label');return false}}))
 }
 // Lichtkegel auf Karten, folgt dem Mauszeiger (nur Maus; Darstellung in components.css).
 const SPOT='.ui-card,.card,.numbers>div,.item,.show-list li,.lp-card'
 if(matchMedia('(hover:hover) and (pointer:fine)').matches){let ev=null
  addEventListener('pointermove',e=>{if(still())return;if(!ev)requestAnimationFrame(()=>{const c=ev.target.closest?.(SPOT);if(c){const b=c.getBoundingClientRect();c.style.setProperty('--mx',ev.clientX-b.left+'px');c.style.setProperty('--my',ev.clientY-b.top+'px')}ev=null});ev=e},{passive:true})}
 if(/[?&]perf=1(&|$)/.test(location.search)){const s=document.createElement('script');s.src='perf.js';s.async=false;document.head.append(s)}
 return {still,setApp,loop,count,active:()=>loops.size}
})()
