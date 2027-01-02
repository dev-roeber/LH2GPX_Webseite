'use strict'
/* Live-Modus mit nachgestelltem Strom (Server aus insights.cjs): Karte bleibt frei, drei Größen, „Nur Karte“, Folgen und Mitdrehen,
   Verbindungsabriss ohne leere Karte, Verlauf, Privatzone, Gerätewahl, axe. */
const {server,chromium}=require('./insights.cjs'),assert=require('node:assert/strict'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8')
const old=server.listeners('request')[0],streams=new Set(),TRACK='11111111-1111-4111-8111-111111111111'
let n=460,begin=0,opened=0,slot=null
const pt=i=>[53.14+i*6e-5,8.21+i*9e-5,new Date(begin+i*5e3).toISOString(),10+i/50]
const event=()=>{const p=pt(n),trail=[];for(let i=n-255;i<=n;i++)trail.push(pt(i).slice(0,3))
 return [p[2],p[0],p[1],p[3],null,{slot:1,label:'iPhone',points:n+1,accuracy:7,battery:76,received:new Date(Date.parse(p[2])+3e3).toISOString(),trail,track:TRACK,others:[{slot:2,label:'Pixel',lat:p[0]+.001,lon:p[1]-.001,time:new Date(Date.now()-24e4).toISOString()}]}]}
const all=text=>{for(const r of streams)r.write(text)},send=()=>{n++;all('data: '+JSON.stringify(event())+'\n\n')}
server.removeAllListeners('request');server.on('request',(q,r)=>{
 const u=new URL(q.url,'http://x'),json=v=>{r.writeHead(200,{'content-type':'application/json'});r.end(JSON.stringify(v))}
 if(u.pathname==='/api/v1/devices')return json({devices:[[1,'iPhone',true,4200,true],[2,'Pixel',true,310,true]],pending:[]})
 if(u.pathname==='/api/v1/tracks/'+TRACK){const l=Array.from({length:n+1},(_,i)=>{const p=pt(i);return [p[0],p[1],Date.parse(p[2]),p[3]]});return json([l.slice(0,200),l.slice(200)])}
 if(u.pathname==='/api/v1/live/stream'){opened++;slot=u.searchParams.get('slot');r.writeHead(200,{'content-type':'text/event-stream','cache-control':'no-store'});streams.add(r);q.on('close',()=>streams.delete(r));return r.write('data: '+JSON.stringify(event())+'\n\n')}
 old(q,r)})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,width,height,phone] of [['Handy',390,660,true],['Handy quer',844,390,true],['Rechner',1280,800,false]]){
   n=460;begin=Date.now()-460*5e3
   const c=await browser.newContext({locale:'de-DE',viewport:{width,height},colorScheme:phone?'light':'dark',serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(name+': '+e.message))
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await p.addInitScript(()=>{localStorage.setItem('lh2gpx-fx','2');localStorage.setItem('lh2gpx-acct','1')})
   await p.goto(url+'/#karte');await p.waitForFunction(()=>typeof Live==='object'&&records.length>0);await p.evaluate(()=>Live.start('tracker'))
   await p.locator('.live-dot').waitFor();await p.waitForFunction(()=>Live.state.legs.length===2&&Live.state.s.t.length>460) // der ganze Weg, nicht nur die letzten 256 Punkte
   // Anfang: auf dem Handy eine schmale Zeile. Der Punkt liegt frei, auch während neue Meldungen kommen.
   assert.equal(await p.locator('#liveHud').getAttribute('data-size'),phone?'mini':'card',name)
   const box=await p.locator('#liveHud').boundingBox();if(phone)assert.ok(box.height<=56&&box.width<width*.85,name+': schmal '+JSON.stringify(box))
   for(let i=0;i<4;i++){send();await p.waitForTimeout(300)}
   const open=()=>p.waitForFunction(()=>{const a=document.querySelector('.live-dot').getBoundingClientRect(),b=document.querySelector('#liveHud').getBoundingClientRect(),x=a.x+a.width/2,y=a.y+a.height/2,h=document.querySelector('header').getBoundingClientRect().bottom;return !map.isMoving()&&x>0&&x<innerWidth&&y>h&&y<innerHeight&&(x<b.left||x>b.right||y<b.top||y>b.bottom)})
   await open();assert.match(await p.locator('#liveSpeed').innerText(),/^\d+(,\d)? km\/h$/);assert.match(await p.locator('#liveAgo').innerText(),/^(jetzt|vor \d+ s)$/)
   if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/live-'+width+'-start.png'})
   // Größen: mehr, ganz groß, Zittern der Knöpfe ausgeschlossen (dieselben Elemente bleiben), axe
   await p.evaluate(()=>{document.querySelector('#liveMore').dataset.same='1';Live.size('card')});assert.ok(await p.locator('.live-facts').isVisible());assert.match(await p.locator('.live-facts').innerText(),/Strecke[\s\S]*km[\s\S]*Dauer[\s\S]*38 min|Strecke[\s\S]*km[\s\S]*Dauer[\s\S]*39 min/)
   if(!phone||height>500)await open()
   await p.locator('#liveMore').click();assert.ok(await p.locator('.lv-plot').isVisible());send();await p.waitForTimeout(300);assert.equal(await p.locator('#liveMore').getAttribute('data-same'),'1')
   const h=await p.locator('#liveHud').evaluate(e=>[e.getBoundingClientRect().top,document.querySelector('header').getBoundingClientRect().bottom,e.scrollWidth-e.clientWidth]);assert.ok(h[0]>=h[1]&&h[2]<=0,name+': passt '+h)
   await p.addScriptTag({content:axe});await p.waitForTimeout(500);const r=await p.evaluate(()=>axe.run(document.querySelector('#liveHud'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes.map(x=>x.target+' '+(x.any[0]?.message||''))),[],name+': axe')
   if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/live-'+width+'-full.png'})
   // Verlauf: zurückspulen, neue Meldungen ändern die gewählte Stelle nicht, zurück zu jetzt
   await p.locator('#liveSeek').evaluate(e=>{e.value=300;e.dispatchEvent(new Event('input',{bubbles:true}))});assert.equal(await p.locator('.live-badge').innerText(),'VERLAUF')
   const at=await p.evaluate(()=>Live.state.at);send();await p.waitForTimeout(300);assert.equal(await p.evaluate(()=>Live.state.at),at);await p.locator('#livePlay').click();await p.waitForFunction(a=>Live.state.at>a+5000,at);assert.equal(await p.locator('#livePlay').innerText(),'Pause')
   await p.locator('#liveNow').click();assert.equal(await p.evaluate(()=>Live.state.at),null);assert.equal(await p.locator('.live-badge').innerText(),'LIVE')
   // Nur Karte: Kopfzeile und Werkzeuge weg, Escape holt alles zurück
   await p.locator('#liveFree').click();assert.equal(await p.locator('#liveHud').getAttribute('data-size'),'mini');assert.equal(await p.locator('header').isVisible(),false);assert.equal(await p.locator('.mapbar').isVisible(),false)
   assert.deepEqual(await p.locator('#map canvas').first().evaluate(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,Math.round(r.width),Math.round(r.height)]}),[0,0,width,height],name+': Karte füllt den Bildschirm')
   // Folgen → Mitdrehen → Norden; selbst schieben beendet das Folgen
   await p.locator('#liveFollow').click();for(let i=0;i<2;i++){send();await p.waitForTimeout(300)}await p.waitForFunction(()=>map.getPitch()>50&&Math.abs(map.getBearing()-42)<8&&map.getZoom()>15.9);await open()
   if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/live-'+width+'-frei.png'})
   await p.locator('#liveFollow').click();await p.waitForFunction(()=>Math.abs(map.getBearing())<1&&Live.state.follow&&!Live.state.turn)
   await p.mouse.move(width/2,90);await p.mouse.down();await p.mouse.move(width/2+70,120,{steps:4});await p.mouse.up();await p.waitForFunction(()=>!Live.state.follow);assert.equal(await p.locator('#liveFollow').getAttribute('aria-pressed'),'false')
   await p.keyboard.press('Escape');assert.ok(await p.locator('header').isVisible())
   // Der Server beendet die Verbindung regelmäßig: Punkt und Weg bleiben stehen, die neue Verbindung kommt von selbst
   const before=opened;for(const s of [...streams])s.end();assert.ok(await p.locator('.live-dot').isVisible());await p.waitForFunction(()=>Live.state.legs.length>0&&Live.state.now);for(let i=0;i<50&&opened===before;i++)await p.waitForTimeout(100);assert.ok(opened>before,name+': neu verbunden');assert.ok(await p.locator('.live-dot').isVisible())
   assert.equal(await p.evaluate(()=>Live.state.legs.length),2)
   // Andere Seite und zurück: Live ruht und läuft weiter
   await p.evaluate(()=>{location.hash='tage'});for(let i=0;i<150&&streams.size;i++)await p.waitForTimeout(100);assert.equal(streams.size,0);await p.evaluate(()=>{location.hash='karte'});for(let i=0;i<150&&!streams.size;i++)await p.waitForTimeout(100);assert.equal(streams.size,1,name+': nach dem Seitenwechsel')
   // Echte Browser blenden über: #karte erscheint erst deutlich nach dem Adresswechsel
   await p.evaluate(()=>{document.querySelector('#karte').hidden=true});for(let i=0;i<150&&streams.size;i++)await p.waitForTimeout(100);assert.equal(streams.size,0);await p.evaluate(()=>{document.querySelector('#karte').hidden=false});for(let i=0;i<150&&!streams.size;i++)await p.waitForTimeout(100);assert.equal(streams.size,1,name+': nach dem Überblenden')
   // Zweites Gerät steht mit Namen auf der Karte, Antippen wählt es
   await p.evaluate(()=>Live.size('full'));await p.locator('.lv-devices [data-slot="2"]').click();for(let i=0;i<50&&slot!=='2';i++)await p.waitForTimeout(100);assert.equal(slot,'2');await p.locator('.live-dot').waitFor()
   // Nichts Sichtbares mehr (Privatzone, Gerät entfernt): Punkt und Weg verschwinden sofort
   all('data: null\n\n');await p.locator('.live-dot').waitFor({state:'detached'});assert.deepEqual(await p.evaluate(()=>[Live.state.legs.length,Live.state.now]),[0,null]);assert.match(await p.locator('.live-wait').innerText(),/Warte auf einen sichtbaren Standort/)
   // Neu geladen (das Handy tut das gern): Live geht weiter, bis man es beendet
   await p.reload();await p.locator('#liveHud').waitFor();await p.locator('#liveStop').click();assert.equal(await p.locator('#liveHud').isVisible(),false);assert.equal(await p.evaluate(()=>sessionStorage.getItem('lh2gpx-live')),null);await c.close()
  }
  assert.deepEqual(errors,[]);console.log('Live-Modus geprüft')
 }finally{await browser?.close();server.close();for(const s of streams)s.destroy()}
})().catch(e=>{console.error(e);process.exitCode=1})
