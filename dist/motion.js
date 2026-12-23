'use strict'
/* LH2GPX · Bewegung (Atlas 2.0, A05/A10): eine Stelle für „Bewegung reduzieren“, Bildschleifen und Einblendungen.
   Motion.still()     Systemeinstellung ODER „Kartenanimationen“ aus (gilt auf allen Seiten)
   Motion.loop(fn)    Schleife fn(dt,now); pausiert in Hintergrund-Tabs, dt höchstens 100 ms; fn → false beendet; Rückgabe: stop()
   Motion.count(...)  Zahl von echtem Wert zu echtem Wert; der Endwert steht sofort in aria-label
   Motion.swap(f)     Ansicht f() mit View Transition wechseln; ein übersprungener Übergang ist kein Fehler
   Motion.reveal(b,f) Farbwechsel f() als Kreis vom Knopf b aus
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
 /* Wer schnell weiterklickt, bricht den laufenden Übergang ab. Der Browser lehnt dann ready/finished ab: gewollt, also still.
    Fehler aus dem Wechsel selbst meldet weiterhin updateCallbackDone. */
 const hush=t=>{t.ready.catch(()=>{});t.finished.catch(()=>{});return t}
 const swap=go=>{if(document.startViewTransition&&!still()&&!navigator.webdriver)return hush(document.startViewTransition(go));go()}
 /* Farbwechsel als Kreis vom Knopf aus. Ohne Unterstützung, bei reduzierter Bewegung oder in Tests sofort. */
 function reveal(btn,go){
  if(!document.startViewTransition||still()||navigator.webdriver)return go()
  const b=btn.getBoundingClientRect();root.style.setProperty('--vt-x',b.left+b.width/2+'px');root.style.setProperty('--vt-y',b.top+b.height/2+'px');root.classList.add('vt-theme')
  hush(document.startViewTransition(go)).finished.catch(()=>{}).finally(()=>root.classList.remove('vt-theme'))
 }
 /* Auswahlfeld gleitet zur neuen Auswahl. Der Zustand (ARIA, Fokus) ist sofort richtig, nur die Fläche bewegt sich.
    Viele Leisten werden beim Klick neu gebaut, deshalb zählt die Lage in der Gruppe und nicht das Element. */
 const GROUP='.period,.seg-group,.mt-tabs,.acc-nav,.acc-mobile-tabs,.adm-nav,.adm-mobile-tabs',ON='[aria-pressed=true],[aria-checked=true],[aria-selected=true]'
 const twin=(g,label,cls)=>g.isConnected?g:[...document.querySelectorAll(GROUP)].find(x=>x.className===cls&&x.getAttribute('aria-label')===label)
 const box=(g,el)=>{const a=g.getBoundingClientRect(),b=el.getBoundingClientRect();return {x:b.left-a.left+g.scrollLeft,y:b.top-a.top+g.scrollTop,w:b.width,h:b.height}}
 function glide(g){
  const old=g.querySelector(ON);if(!old||still()||!root.animate)return
  const from=box(g,old),label=g.getAttribute('aria-label'),cls=g.className,text=old.textContent,n=performance.now()
  const look=()=>{const now=twin(g,label,cls),el=now?.querySelector(ON)
   if(!el||el.textContent===text){if(performance.now()-n<600)requestAnimationFrame(look);return}
   const to=box(now,el);if(!to.w||!to.h||!from.w)return
   el.style.setProperty('--glide-bg',getComputedStyle(el).backgroundColor);el.classList.add('gliding')
   const a=el.animate([{transform:'translate('+(from.x-to.x)+'px,'+(from.y-to.y)+'px) scale('+from.w/to.w+','+from.h/to.h+')'},{transform:'none'}],{duration:320,easing:'cubic-bezier(.4,0,.2,1)',pseudoElement:'::before'})
   a.finished.catch(()=>{}).finally(()=>{el.classList.remove('gliding');el.style.removeProperty('--glide-bg')})}
  requestAnimationFrame(look)
 }
 addEventListener('click',e=>{const g=e.target.closest?.(GROUP);if(g&&e.target.closest('button,a')&&!e.target.closest(ON))glide(g)},true)
 // Seitenwechsel zwischen Textseiten blendet weich über. Seiten mit laufender 3D-Fläche werden nicht abfotografiert.
 // Nur Seiten mit showcase.css erlauben den Übergang. Bei anderen Zielen meldet der Browser sonst einen Fehler auf der Zielseite.
 const HARD=/\/(index\.html|entdecken\.html|login\.html|tour\.html|pair)?$/
 addEventListener('pageswap',e=>{const t=e.viewTransition;if(!t)return;hush(t);if(still()||document.querySelector('canvas')||HARD.test(new URL(e.activation?.entry?.url||location.href).pathname))t.skipTransition()})
 addEventListener('pagereveal',e=>{if(e.viewTransition)hush(e.viewTransition)})
 // Lichtkegel auf Karten, folgt dem Mauszeiger (nur Maus; Darstellung in components.css).
 const SPOT='.ui-card,.card,.numbers>div,.item,.show-list li,.lp-card'
 if(matchMedia('(hover:hover) and (pointer:fine)').matches){let ev=null
  addEventListener('pointermove',e=>{if(still())return;if(!ev)requestAnimationFrame(()=>{const c=ev.target.closest?.(SPOT);if(c){const b=c.getBoundingClientRect();c.style.setProperty('--mx',ev.clientX-b.left+'px');c.style.setProperty('--my',ev.clientY-b.top+'px')}ev=null});ev=e},{passive:true})}
 if(/[?&]perf=1(&|$)/.test(location.search)){const s=document.createElement('script');s.src='perf.js';s.async=false;document.head.append(s)}
 return {still,setApp,loop,count,swap,reveal,active:()=>loops.size}
})()
