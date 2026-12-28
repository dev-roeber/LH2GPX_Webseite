const name='lh2gpx-web-d6860ada49a147da30e69d4e'
const app=['./','datenschutz.html','impressum.html','index.html','demo.html','demo.js','freigaben.html','freigaben.js','showcase.css','theme-sync.js','region.js','camguard.js','web.js','motion.js','relief.js','visits.js','places.js','lod2.js','shade.js','camera.js','playback.js','geo.js','storage.js','statlab.js','tripcmp.js','journey.js','trips.js','book.js','pdf.js','compare.js','insights.js','rhythm.js','statpage.js','dayspage.js','reliefview.js','insights.css','engine.js','terrain.js','my-data.js','stage3d.js','stage3d.css','settings.js','my-data.css','gps.js','extras.js','atlas.js','tokens.css','components.css','web.css','kit.js','core.js','cloud.js','import-worker.js','web.webmanifest','icon.png','icon-192.png','icon-512.png','maplibre.js','maplibre-gl.js','maplibre-gl-worker.js','maplibre-gl.css','MAPLIBRE-LICENSE.txt','OFL.txt','sample.webp','DMSans_400Regular.woff','DMSans_700Bold.woff','alpen.webp','entdecken.html','redirect.js','tour.html','style.css','tour.js','scene3d.js','ui.js','live.js','weather3d.js','wxsky.js','wxfx.js','login.html','login.css','login.js','login3d.js','radar.js','warn.js','radar.css','mapx.js','mapx.css','daybar.css','daybar.js','memory.js','gate.js','boot.js','landing.js','landing.css','demo-week-routes.js','demo-week.js','demo-world.js','demo-world.json','showmap.js','tier.js','flight.js','year3d.js','lifefilm.js','report.js','analytics.js','landing-app.js','demo-year.js','demo-year.json','share.html','share.js','sharefly.js']
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(app.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lh2gpx-web-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('message',e=>{if(e.data==='skip')e.waitUntil(self.skipWaiting())})
const allowed=new Set(app.map(p=>new URL(p,self.registration.scope).href))
/* Gespeicherte Dateien kommen sofort aus dem Speicher, solange die Seite live noch dieselbe Version hat.
   Dafür wird bei jedem Seitenaufruf nur sw.js gefragt (der Name oben ist der Hash über dist/).
   'same': Dateien aus dem Speicher · 'new': neue Version, alles aus dem Netz, bis der neue Service Worker übernimmt
   · 'off': keine oder zu langsame Antwort, auch die Seite selbst kommt aus dem Speicher. */
let state
const check=()=>state=Promise.race([
 fetch('sw.js',{cache:'no-store'}).then(r=>r.ok?r.text():Promise.reject()).then(t=>t.includes("'"+name+"'")?'same':'new'),
 new Promise((ok,no)=>setTimeout(no,4000))
]).catch(()=>'off')
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),page=e.request.mode==='navigate';url.search=url.hash=''
 if(e.request.method!=='GET'||url.origin!==location.origin)return
 if(page)check()
 if(!allowed.has(url.href))return
 const stored=()=>caches.open(name).then(c=>c.match(url.href)),net=()=>fetch(e.request)
 const online=()=>net().catch(async err=>await stored()||Promise.reject(err))
 // Seiten und Worker tragen die Content-Security-Policy im Kopf: immer frisch, sonst gälte nach einer Änderung in Caddy die alte.
 if(page||/worker\.js$/.test(url.pathname)){const live=page&&net();live&&live.catch(()=>{})
  e.respondWith((state||check()).then(async s=>s==='off'&&await stored()||(live||net()).catch(async err=>await stored()||Promise.reject(err))));return}
 e.respondWith((state||check()).then(async s=>s!=='new'&&await stored()||online()))
})
