// Service Worker: zweiter Aufruf aus dem Speicher, neue Version sofort sichtbar, Start ohne Netz.
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff','.webmanifest':'application/manifest+json'}
let hits=[],next='',down=false
const server=createServer(async(req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname
 if(down)return req.socket.destroy()
 hits.push(path)
 if(/^\/geo\//.test(path)){res.setHeader('cache-control','no-store');return res.end('geo'+(next||'0'))}
 if(/^\/(api|auth)\//.test(path)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+path.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  let body=await readFile(p)
  if(next&&path==='/sw.js')body=String(body).replace(/lh2gpx-web-\w+/,'lh2gpx-web-'+next)
  if(next&&path==='/tier.js')body+=`\n;window.release='${next}'`
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.setHeader('cache-control','no-cache');res.end(body)}catch{res.statusCode=404;res.end('')}
})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']})
  const page=await browser.newPage({locale:'de-DE'}),errors=[];page.on('pageerror',e=>errors.push(e.message))
  const own=()=>hits.filter(p=>!/^\/(api|auth)\//.test(p)&&p!=='/sw.js')
  const open=async()=>{await page.goto('about:blank');hits=[];await page.goto('http://127.0.0.1:'+server.address().port+'/#karte');await page.waitForFunction(()=>window.LH2GPXKit&&typeof map==='object'&&document.querySelector('#side'),null,{timeout:15000})}
  const stored=async name=>{for(let i=0;i<150;i++){if(await page.evaluate(async n=>{const k=(await caches.keys()).filter(n=>n.startsWith('lh2gpx-web-')),r=await navigator.serviceWorker.getRegistration();return !!navigator.serviceWorker.controller&&r?.active?.state==='activated'&&!r.installing&&!r.waiting&&k.length===1&&(!n||k[0]==='lh2gpx-web-'+n)},name))return;await page.waitForTimeout(100)}throw Error('service worker not ready')}
  await open();await stored('')
  await open();assert.ok(own().length<=4,'second visit asks for '+own().length+' files: '+own())
  // Neue Version: schon der erste Aufruf danach zeigt sie, der nächste kommt wieder aus dem Speicher.
  next='abc123';await open();assert.equal(await page.evaluate(()=>window.release),next,'new release on first visit');await stored(next)
  await open();assert.equal(await page.evaluate(()=>window.release),next);assert.ok(own().length<=4,'after release: '+own())
  // Zuletzt angesehene Kartenteile: mit Netz immer frisch, ohne Netz aus dem Speicher. Regenradar und Unbekanntes nie.
  const ask=u=>page.evaluate(u=>fetch(u).then(r=>r.text(),()=>'weg'),u),kept=()=>page.evaluate(async()=>(await caches.has('lh2gpx-map-1'))?(await (await caches.open('lh2gpx-map-1')).keys()).filter(q=>/geo\/(t\/12\/1\/|r\/1\/|radar)/.test(q.url)).length:-1)
  const until=async n=>{for(let i=0;i<50&&await kept()!==n;i++)await page.waitForTimeout(100);assert.equal(await kept(),n,'gespeicherte Kartenteile')}
  assert.equal(await ask('geo/t/12/1/1.webp'),'geoabc123');await ask('geo/r/1/1.gz');await ask('geo/radar/index.json');await until(2)
  down=true;assert.equal(await ask('geo/t/12/1/1.webp'),'geoabc123','Kartenteil ohne Netz');assert.equal(await ask('geo/t/12/1/2.webp'),'weg');assert.equal(await ask('geo/radar/index.json'),'weg')
  down=false
  // Ausschalten löscht sie und behält nichts Neues, auch nach einem Neustart des Service Workers.
  const flying=ask('geo/t/12/1/4.webp')
  await page.evaluate(async()=>{await caches.open('lh2gpx-map-off');await caches.delete('lh2gpx-map-1');navigator.serviceWorker.controller.postMessage('map')})
  await page.waitForTimeout(200);await flying;await ask('geo/t/12/1/3.webp');await page.waitForTimeout(400);assert.equal(await kept(),-1,'ausgeschaltet')
  down=true;await open();assert.equal(await page.evaluate(()=>window.release),next,'offline start')
  assert.deepEqual(errors,[])
  console.log('PASS: offline (cached start, new release at once, start without network, map parts seen before)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.closeAllConnections();server.close()}
})()
