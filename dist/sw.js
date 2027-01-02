const name='lh2gpx-web-aa687f9c88d9c7b10a0a01e5'
const app=['./','datenschutz.html','impressum.html','index.html','demo.html','demo.js','freigaben.html','freigaben.js','showcase.css','theme-sync.js','region.js','camguard.js','web.js','motion.js','relief.js','visits.js','places.js','lod2.js','town.js','nature3d.js','shade.js','camera.js','playback.js','geo.js','storage.js','statlab.js','tripcmp.js','journey.js','trips.js','monthly.js','yearly.js','book.js','pdf.js','compare.js','flatmap.js','maptools.js','maptools.css','insights.js','home.js','rhythm.js','quick.js','quick.css','aura.js','statpage.js','dayspage.js','reliefview.js','insights.css','home.css','engine.js','terrain.js','devices.js','my-data.js','stage3d.js','globe.json','stage3d.css','settings.js','my-data.css','gps.js','extras.js','atlas.js','tokens.css','components.css','web.css','kit.js','core.js','cloud.js','import-worker.js','web.webmanifest','mark.svg','app-180.png','app-192.png','app-512.png','app-maskable-512.png','maplibre.js','maplibre-gl.js','maplibre-gl-worker.js','maplibre-gl.css','MAPLIBRE-LICENSE.txt','OFL.txt','sample.webp','DMSans_400Regular.woff','DMSans_700Bold.woff','alpen.webp','entdecken.html','redirect.js','tour.html','style.css','tour.js','scene3d.js','ui.js','live.js','livetrack.js','weather3d.js','wxsky.js','wxvol.js','wxcast.js','fireworks.js','wxfx.js','login.html','login.css','login.js','login3d.js','radar.js','warn.js','radar.css','mapx.js','mapx.css','daybar.css','daybar.js','memory.js','notices.js','gate.js','lang.js','lang-en.js','boot.js','landing.js','landing.css','tiles.css','demo-week-routes.js','demo-week.js','demo-world.js','demo-world.json','showmap.js','tier.js','flight.js','year3d.js','lifefilm.js','report.js','analytics.js','landing-app.js','demo-year.js','demo-year.json','share.html','share.js','sharefly.js']
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(app.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lh2gpx-web-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('message',e=>{if(e.data==='skip')e.waitUntil(self.skipWaiting());if(e.data==='map'){keep=undefined;fresh.clear()}})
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
/* Zuletzt angesehene Kartenteile bleiben für unterwegs ohne Internet gespeichert: nur was die Karte ohnehin geladen hat, nie auf Vorrat.
   Mit Internet kommt immer die Antwort des Kartendienstes; der Speicher springt ein, wenn sie ausbleibt oder über sechs Sekunden braucht.
   Eigene Orte, Regenradar und Warnungen gehören nicht hinein. Gelände legt terrain.js selbst dazu (als Bild geladen). */
const maps='lh2gpx-map-1',off='lh2gpx-map-off',most=2000
const isMap=u=>/^(tiles\.openfreemap\.org|tile\.openstreetmap\.org|tile\.opentopomap\.org|tiles\.maps\.eox\.at)$/.test(u.hostname)||u.origin===location.origin&&/\/geo\/(index\.json|t\/|r\/)/.test(u.pathname)
let keep,puts=0;const fresh=new Set()
async function store(url,r){
 if(keep===undefined)keep=!await caches.has(off)
 if(!keep||fresh.has(url))return
 fresh.add(url);if(fresh.size>5000)fresh.clear()
 const c=await caches.open(maps)
 // Neu eintragen heißt hinten anstellen: Vorn steht, was am längsten nicht mehr angesehen wurde.
 const trim=async n=>{const k=await c.keys();if(k.length>n)await Promise.all(k.slice(0,k.length-n+100).map(q=>(fresh.delete(q.url),c.delete(q))))}
 try{await c.delete(url);await c.put(url,r)
  // Währenddessen ausgeschaltet: nichts zurücklassen.
  if(await caches.has(off)){keep=false;await caches.delete(maps);return}
  if(++puts%100===1)await trim(most)}catch{fresh.delete(url);await trim(most/2).catch(()=>{})}
}
async function mapFile(e){
 const url=e.request.url,saved=()=>caches.match(url,{cacheName:maps}).catch(()=>{})
 const net=fetch(e.request).then(r=>{if(r.status===200)e.waitUntil(store(url,r.clone()));return r})
 let clock;const late=new Promise(ok=>clock=setTimeout(async()=>{const r=await saved();if(r)ok(r)},6000))
 try{const r=await Promise.race([net,late]);return r.ok?r:await saved()||r}catch(err){return await saved()||Promise.reject(err)}finally{clearTimeout(clock);net.catch(()=>{})}
}
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url),page=e.request.mode==='navigate'
 if(e.request.method==='GET'&&!page&&isMap(url)){e.respondWith(mapFile(e));return}
 url.search=url.hash=''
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
