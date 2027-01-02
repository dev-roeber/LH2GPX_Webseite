'use strict'
/* Kopplung mit nachgestelltem Server samt langer Abfrage: Die Seite geht von selbst weiter, sobald die App die Anfrage sendet.
   Dazu Prüfzahl, Schalter, Ablehnen, Trennen, alte Apps, Hintergrund, Ausfall, die Seite für die Kamera-App, axe und Englisch. */
const {server,chromium}=require('./insights.cjs'),assert=require('node:assert/strict'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8')
const old=server.listeners('request')[0],QR='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',CODE='ABCDEFGHIJKLMNOPQRST'
let db,waiting=new Set(),polls=0,down=false,sent=[]
const fresh=()=>{db={devices:[],pending:[],rev:1};sent=[]},change=()=>{db.rev++;for(const f of waiting)f()}
server.removeAllListeners('request');server.on('request',(q,r)=>{
 const u=new URL(q.url,'http://x'),json=(v,c=200)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(v))}
 if(u.pathname==='/pair'){r.writeHead(404,{'content-type':'text/html'});return r.end(require('node:fs').readFileSync('dist/404.html'))}
 if(!u.pathname.startsWith('/api/v1/devices'))return old(q,r)
 if(down)return json({error:'x'},503)
 const path=u.pathname.slice(15);let text='';q.on('data',d=>text+=d).on('end',()=>{
  if(q.method==='GET'){
   polls++;const answer=()=>json({devices:db.devices,pending:db.pending,rev:'r'+db.rev})
   if(!+u.searchParams.get('wait')||u.searchParams.get('have')!=='r'+db.rev)return answer()
   const go=()=>{waiting.delete(go);clearTimeout(t);answer()},t=setTimeout(go,20000);waiting.add(go);return r.on('close',()=>{waiting.delete(go);clearTimeout(t)})
  }
  sent.push([q.method,path+u.search,text&&JSON.parse(text)])
  if(path==='/pairings')return json({id:'abc',code:CODE,ttl:300,qr:QR})
  if(path==='/pairings/abc/confirm'){const a=JSON.parse(text),p=db.pending.shift();if(a.accept)db.devices.push([db.devices.length+1,p[1],a.tracking,0,a.sync,p[2],p[3],new Date().toISOString(),null,null]);change();return json({})}
  const d=db.devices.find(x=>'/'+x[0]===path.slice(0,2));if(q.method==='DELETE')db.devices=db.devices.filter(x=>x!==d);else d[path.endsWith('sync')?4:2]=u.searchParams.get('enabled')==='true'
  change();json({})})})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,width,height,scheme] of [['Handy',375,667,'light'],['Rechner',1280,800,'dark']]){
   fresh();const phone=name==='Handy',c=await browser.newContext({locale:'de-DE',viewport:{width,height},colorScheme:scheme,hasTouch:phone,isMobile:phone,serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(name+': '+e.message))
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await p.addInitScript(()=>localStorage.setItem('lh2gpx-acct','1'))
   const say=t=>p.waitForFunction(t=>document.querySelector('#dvSay')?.textContent.includes(t),t),shot=n=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/pair-'+width+'-'+n+'.png'})
   const clean=async n=>{await p.waitForTimeout(100);await p.waitForFunction(()=>!document.querySelector('#modal').getAnimations({subtree:true}).some(a=>a.animationName==='sheetIn'&&a.playState!=='finished'));const r=await p.evaluate(()=>axe.run(document.querySelector('#modal'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes.map(x=>x.target+' '+(x.any[0]?.message||''))),[],name+': '+n);assert.ok(await p.evaluate(()=>{const b=document.querySelector('#dvBox');return b.scrollWidth<=b.clientWidth+1}),name+': '+n+' passt in die Breite')}
   await p.goto(url+'/#mehr');await p.locator('#mdTracker').click();await p.addScriptTag({content:axe});await say('Verbinde dein Handy')
   // Code erstellen, dann nichts mehr anfassen: Die App sendet die Anfrage, die Seite zeigt sie sofort
   await p.getByText('QR-Code erstellen').click();await say('Warte auf dein Gerät');assert.equal(await p.locator('#mdPair code').textContent(),CODE);assert.match(await p.locator('.dv-left').innerText(),/^Noch [45]:\d\d Minuten gültig$/)
   assert.equal(await p.locator('#dvHere').count(),phone?1:0);if(phone)assert.equal(await p.locator('#dvHere').getAttribute('href'),'lh2gpx://pair#'+CODE)
   await clean('Code');await shot('code')
   await p.waitForTimeout(1800);const begin=Date.now();db.pending=[['abc','Testgerät','ios','iPhone 17','07',300]];change();await say('„Testgerät“ möchte sich verbinden');assert.ok(Date.now()-begin<1500,name+': sofort, nicht erst nach '+(Date.now()-begin)+' ms')
   assert.equal(await p.locator('.dv-check strong').innerText(),'07');assert.match(await p.locator('.dv-ask').innerText(),/iPhone 17 · iOS/);assert.deepEqual([await p.locator('#dvSync').isChecked(),await p.locator('#dvLive').isChecked()],[true,false]);await clean('Anfrage');await shot('anfrage')
   // Schalter bleiben stehen, wenn zwischendurch eine Antwort kommt
   await p.locator('#dvLive').check();change();await p.waitForTimeout(1800);assert.equal(await p.locator('#dvLive').isChecked(),true);await p.locator('#dvLive').uncheck()
   await p.getByText('Gerät bestätigen').click();await say('ist verbunden und gleicht jetzt ab');assert.deepEqual(sent.at(-1),['POST','/pairings/abc/confirm',{accept:true,sync:true,tracking:false}]);await p.getByText('Warte auf den ersten Abgleich').waitFor()
   // Der erste Abgleich erscheint von selbst
   await p.waitForTimeout(1800);db.devices[0][8]=new Date().toISOString();change();await p.getByText('Abgeglichen gerade eben').waitFor();await clean('Geräte');await shot('geraete')
   await p.locator('[data-k=l1]').check();await p.getByText('Live-Karte öffnen').waitFor();assert.equal(db.devices[0][2],true)
   // Alte App ohne Prüfzahl, abgelehnt
   await p.getByText('Weiteres Gerät verbinden').click();await say('Warte auf dein Gerät');db.pending=[['abc','Mein iPhone',null,null,'11',300]];change();await p.getByText('Bestätige nur dein eigenes Gerät.').waitFor();assert.equal(await p.locator('.dv-check').count(),0)
   await p.getByText('Ablehnen').click();await p.getByText('Weiteres Gerät verbinden').waitFor();assert.deepEqual(sent.at(-1)[2],{accept:false});assert.equal(db.devices.length,1)
   // Im Hintergrund ruht die Abfrage, danach ist die Seite sofort aktuell
   const hide=v=>p.evaluate(v=>{Object.defineProperty(document,'hidden',{configurable:true,value:v});document.dispatchEvent(new Event('visibilitychange'))},v)
   await hide(true);await p.waitForTimeout(500);const before=polls;db.pending=[['abc','Aus der App','android','Pixel 8','42',200]];change();await p.waitForTimeout(2000);assert.equal(polls,before);await hide(false);await say('„Aus der App“ möchte sich verbinden')
   // Zurückgezogen in der App, Server kurz weg
   db.pending=[];change();await p.getByText('Weiteres Gerät verbinden').waitFor();down=true;change();await p.waitForTimeout(1500);down=false;db.devices[0][1]='Umbenannt';change();await p.locator('#dvList').getByText('Umbenannt',{exact:true}).waitFor()
   // Trennen mit Rückfrage
   await p.getByText('Gerät trennen').click();await p.getByText('Ja, trennen').click();await p.getByText('QR-Code erstellen').waitFor()
   // Fenster zu: keine Abfrage mehr
   await p.locator('#close').click();await p.waitForTimeout(1200);assert.equal(waiting.size,0);const quiet=polls;await p.waitForTimeout(2200);assert.ok(polls-quiet<=1,name+': '+(polls-quiet)+' Abfragen nach dem Schließen')
   await c.close()
  }
  // Kamera-App: /pair#CODE führt auf die Seite mit dem Knopf; ohne Code steht dort, was zu tun ist
  const c=await browser.newContext({locale:'de-DE',viewport:{width:375,height:667},serviceWorkers:'block'}),p=await c.newPage();p.on('pageerror',e=>errors.push('pair: '+e.message))
  await p.goto(url+'/pair#'+CODE);await p.locator('#pairOpen').waitFor();assert.equal(new URL(p.url()).pathname,'/pair.html');assert.equal(await p.locator('#pairOpen').getAttribute('href'),'lh2gpx://pair#'+CODE);assert.equal(await p.locator('#pairValue').innerText(),CODE)
  await p.addScriptTag({content:axe});const r=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes.map(x=>x.target)),[]);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/pair-375-kamera.png'})
  await p.goto(url+'/pair.html');await p.getByText('Hier fehlt der Code.').waitFor();assert.equal(await p.locator('#pairCode').isVisible(),false)
  // Englisch
  fresh();db.devices=[[1,'Phone',true,1234,true,'ios','iPhone 17',new Date().toISOString(),new Date(Date.now()-3e5).toISOString(),null]];db.pending=[['abc','Pixel','android','Pixel 8','42',200]]
  await p.addInitScript(()=>localStorage.setItem('lh2gpx-acct','1'));await p.goto(url+'/?lang=en#mehr');await p.locator('#mdTracker').click();await p.getByText('Confirm device',{exact:true}).waitFor();await p.waitForTimeout(400)
  const text=await p.locator('#dvBox').innerText();assert.match(text,/“Pixel” wants to connect[\s\S]*Check number[\s\S]*42[\s\S]*App sync[\s\S]*Synced 5 min ago/);assert.doesNotMatch(text,/[äöüß„]|Gerät/);if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/pair-375-en.png'})
  assert.deepEqual(errors,[]);console.log('Kopplung geprüft')
 }finally{await browser?.close();server.closeAllConnections?.();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
