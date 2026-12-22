'use strict'
/* LH2GPX · Messmodus (Atlas 2.0, A10). Nur mit ?perf=1. Zeigt Bildzeiten, Ruckler, laufende Bildschleifen,
   WebGL-Kontexte und Ladevolumen. Alles bleibt im Browser; window.LH2GPXPerf.report() liefert die Werte. */
;(()=>{
 const N=600,frames=[],ctx=new Set(),raf=window.requestAnimationFrame.bind(window),get=HTMLCanvasElement.prototype.getContext
 let calls=0,rate=0,last=0,mark=0,long=0
 window.requestAnimationFrame=f=>{calls++;return raf(f)}
 HTMLCanvasElement.prototype.getContext=function(type,...a){const c=get.call(this,type,...a);if(c&&/webgl/.test(type))ctx.add(new WeakRef(c));return c}
 const contexts=()=>{let n=0;for(const r of ctx){const c=r.deref();if(!c)ctx.delete(r);else if(!c.isContextLost())n++}return n}
 try{new PerformanceObserver(l=>{long+=l.getEntries().length}).observe({entryTypes:['longtask']})}catch{}
 const pct=(a,p)=>a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:0
 function report(){const s=[...frames].sort((a,b)=>a-b)
  let kb=0,n=0;for(const e of performance.getEntriesByType('resource')){kb+=e.transferSize||0;n++}
  return {frames:s.length,p50:+pct(s,.5).toFixed(1),p95:+pct(s,.95).toFixed(1),dropped:s.filter(v=>v>25).length,over33:s.filter(v=>v>33.4).length,rafPerFrame:+rate.toFixed(1),contexts:contexts(),longTasks:long,kB:Math.round(kb/1024),requests:n,heapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,tier:typeof Tier==='object'?Tier.level():null,reason:typeof Tier==='object'?Tier.reason?.():null}}
 const box=document.createElement('pre');box.setAttribute('aria-hidden','true')
 box.style.cssText='position:fixed;left:8px;bottom:calc(8px + env(safe-area-inset-bottom));z-index:9999;margin:0;padding:8px 10px;border-radius:10px;background:#081019d9;color:#9af2e2;font:11px/1.45 ui-monospace,monospace;pointer-events:none;white-space:pre'
 const tick=now=>{if(last&&!document.hidden&&now-last<1000){frames.push(now-last);if(frames.length>N)frames.shift()}last=now;rate=rate*.9+calls*.1;calls=0
  if(now-mark>500){mark=now;if(!box.isConnected&&document.body)document.body.append(box);const r=report();box.textContent=`Bildzeit p50 ${r.p50} · p95 ${r.p95} ms\nRuckler >25 ms ${r.dropped}/${r.frames}\nSchleifen ${r.rafPerFrame} · WebGL ${r.contexts}\nLong Tasks ${r.longTasks} · ${r.kB} kB · ${r.requests} Dateien\nStufe ${r.tier??'–'}${r.reason?' ('+r.reason+')':''}`}
  raf(tick)}
 raf(tick);window.LH2GPXPerf={report,reset(){frames.length=0;long=0}}
})()
