const name='lh2gpx-web-6555f6809c396925584ff43d'
const app=['./','datenschutz.html','impressum.html','index.html','demo.html','demo.js','freigaben.html','freigaben.js','showcase.css','theme-sync.js','region.js','camguard.js','web.js','motion.js','relief.js','lod2.js','shade.js','camera.js','playback.js','geo.js','storage.js','statlab.js','tripcmp.js','insights.js','rhythm.js','statpage.js','dayspage.js','reliefview.js','insights.css','engine.js','terrain.js','my-data.js','stage3d.js','stage3d.css','settings.js','my-data.css','gps.js','extras.js','atlas.js','tokens.css','components.css','web.css','kit.js','core.js','cloud.js','import-worker.js','web.webmanifest','icon.png','icon-192.png','icon-512.png','maplibre.js','maplibre-gl.js','maplibre-gl-worker.js','maplibre-gl.css','MAPLIBRE-LICENSE.txt','OFL.txt','sample.webp','DMSans_400Regular.woff','DMSans_700Bold.woff','alpen.webp','entdecken.html','redirect.js','tour.html','style.css','tour.js','scene3d.js','ui.js','live.js','weather3d.js','wxsky.js','wxfx.js','login.html','login.css','login.js','mapx.js','mapx.css','daybar.css','daybar.js','gate.js','boot.js','landing.js','landing.css','demo-week-routes.js','demo-week.js','demo-world.js','demo-world.json','showmap.js','tier.js','flight.js','year3d.js','report.js','analytics.js']
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(app.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lh2gpx-web-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
const allowed=new Set(app.map(p=>new URL(p,self.registration.scope).href))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url);url.search=''
 if(e.request.method!=='GET'||!allowed.has(url.href))return
 e.respondWith(fetch(e.request).catch(()=>caches.open(name).then(c=>c.match(url.href))))
})
