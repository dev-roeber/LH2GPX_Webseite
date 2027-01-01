'use strict'
/* Übersicht (#start) mit nachgestelltem Webkonto (Server aus insights.cjs): Startseite für Angemeldete, Karten, Sprünge, axe. */
const {server,chromium}=require('./insights.cjs'),assert=require('node:assert/strict'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8')
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,width,height,colorScheme] of [['Rechner',1280,900,'dark'],['Handy',390,844,'light']]){
   const p=await browser.newPage({locale:'de-DE',viewport:{width,height},colorScheme});p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(name+': '+e.message))
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await p.addInitScript(()=>{localStorage.setItem('lh2gpx-fx','2');localStorage.setItem('lh2gpx-acct','1')})
   // Ohne Ziel in der Adresse: Angemeldete sehen die Übersicht. Alle Jahre abwarten, die Karten füllen sich nach.
   await p.goto(url+'/');await p.waitForFunction(()=>typeof days==='object'&&new Set(days.map(d=>d.day.slice(0,4))).size===4&&!document.querySelector('.hm-back')?.hidden)
   assert.equal(await p.locator('#start').isVisible(),true);assert.equal(await p.locator('#karte').isVisible(),false);assert.equal(await p.locator('nav a.active').innerText(),'Start')
   assert.match(await p.locator('.hm-hero h1').innerText(),/^Gute[nr]? .+, Alex Beispiel$/);assert.equal(await p.locator('.hm-card:visible').count(),8,name+': alle Karten')
   assert.equal(await p.locator('#hmStage canvas').count(),1);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name+': kein seitliches Scrollen')
   await p.addScriptTag({content:axe});await p.waitForTimeout(100);await p.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running'&&a.effect?.getComputedTiming().iterations!==Infinity&&a.timeline===document.timeline))
   const r=await p.evaluate(()=>axe.run(document.querySelector('#start'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes[0].target+' '+(v.nodes[0].any[0]?.message||'')),[],name+': axe')
   // Nachladen lässt Relief und Gebirge stehen
   await p.evaluate(()=>{document.querySelector('.hm-last canvas').dataset.same='1';document.querySelector('#hmStage canvas').dataset.same='1';return reload(true)});assert.equal(await p.locator('#start canvas[data-same]').count(),2)
   // Gebirge umschalten: Strecke, Aufstieg, Zeit
   const sum=()=>p.locator('.hm-hero dd').first().innerText(),km=await sum();assert.match(km,/km$/);assert.equal(await p.locator('.hm-what button:visible').count(),3)
   await p.locator('[data-show=up]').click();assert.match(await sum(),/\d m$/);assert.match(await p.locator('#hmStage canvas').getAttribute('aria-label'),/Aufstieg je Tag/);await p.locator('[data-show=moving]').click();assert.match(await sum(),/ h$/)
   assert.equal(await p.locator('.hm-what [aria-pressed=true]').innerText(),'Zeit');await p.locator('[data-show=m]').click();assert.equal(await sum(),km)
   // Sprünge: Balken öffnet den Tag, Jahresziel setzt den Fokus, „Auf der Karte“ zeigt den Weg
   const day=await p.locator('.hm-list [data-day]').first().getAttribute('data-day');await p.locator('.hm-list [data-day]').first().click();await p.waitForFunction(d=>location.hash==='#tage'&&selectedDay===d,day)
   await p.locator('nav a[href="#start"]').click();await p.locator('[data-do=ziel]').click();await p.waitForFunction(()=>document.activeElement?.closest('.st-goal-form'))
   await p.locator('nav a[href="#start"]').click();await p.locator('[data-do=zeigen]').click();await p.waitForFunction(()=>location.hash==='#karte'&&!document.querySelector('#karte').hidden&&scope===dated()[0].day)
   // Abgewählt: beim Öffnen kommt gleich die Karte
   await p.evaluate(()=>{cfg.homePage=false;return save()});await p.goto(url+'/?neu');await p.waitForFunction(()=>typeof records==='object'&&records.length>0&&!document.querySelector('#karte').hidden)
   // Karte: beginnt mit dem neuesten Tag, bleibt beim Nachladen älterer Jahre darauf und nimmt heute, sobald es Daten von heute gibt
   assert.equal(await p.evaluate(()=>scope),await p.evaluate(()=>dated()[0].day));await p.evaluate(()=>reload(true));assert.equal(await p.evaluate(()=>scope),await p.evaluate(()=>dated()[0].day),name+': Tag bleibt beim Nachladen')
   const older=await p.evaluate(async()=>{scope=dated()[1].day;selected=null;await reload(true);return [scope,dated()[1].day]});assert.equal(older[0],older[1],name+': gewählter Tag bleibt')
   const now=await p.evaluate(async()=>{
    const r=records.find(r=>r.kind==='track'),t=new Date();t.setHours(0,1,0,0);const own=[...records,C.record('track',r.pts.map((q,i)=>[q[0],q[1],q[2],+t+i*1e3]),'Heute','GPX',+t,+t+r.pts.length*1e3)]
    Cloud.records=async()=>own;firstFocus='demo';scope=null;await reload(true)
    return [scope,t.getFullYear()+'-'+String(t.getMonth()+1).padStart(2,'0')+'-'+String(t.getDate()).padStart(2,'0')]});assert.equal(now[0],now[1],name+': heute')
   await p.close()
   // Mitteilungen: Glocke mit Anzahl, Liste öffnen, entfernen, Ziel öffnen. Künftige und verworfene fehlen.
   const q=await browser.newPage({locale:'de-DE',viewport:{width,height},colorScheme,serviceWorkers:'block'}),sent=[];q.setDefaultTimeout(60000);q.on('pageerror',e=>errors.push(name+': '+e.message))
   const at=h=>new Date(Date.now()+h*36e5).toISOString(),note=(key,title,link,due,more)=>({key,kind:key.split(':')[0],title,body:'Do, 01.01.2025: 12,3 km unterwegs.',link,created:at(-2),due,read:false,dismissed:false,...more})
   const list=[note('memory:2099-01-01','Heute vor zwei Jahren','day=2097-01-01',at(9)),note('recording:a','Aufnahme unterbrochen','track=a',at(-1)),note('month:2026-01','Dein Monatsbericht für Januar','month=2026-01',at(-2)),note('import:b:done','Import fertig','import=b',at(-3),{read:true,dismissed:true})]
   await q.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await q.addInitScript(()=>{localStorage.setItem('lh2gpx-fx','2');localStorage.setItem('lh2gpx-acct','1')})
   await q.route(u=>u.pathname==='/api/v1/settings',r=>{if(r.request().method()!=='POST')return r.fulfill({json:{data:{}}});for(const n of r.request().postDataJSON().notices){sent.push(n);const x=list.find(y=>y.key===n.key);if(!x)continue;x.read=true;x.dismissed||=!!n.dismissed}return r.fulfill({json:{notices:list}})})
   await q.goto(url+'/');await q.locator('#noticeBell').waitFor();assert.equal(await q.locator('#noticeBell').innerText(),'2');assert.equal(await q.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name+': Kopfzeile mit Glocke')
   await q.locator('#noticeBell').click();assert.equal(await q.locator('#noticeList .item').count(),2);await q.addScriptTag({content:axe});await q.waitForTimeout(400)
   const m=await q.evaluate(()=>axe.run(document.querySelector('header,#modal'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(m.violations.map(v=>v.id+' '+v.nodes[0].target),[],name+': axe Mitteilungen')
   if(process.env.SHOTS)await q.screenshot({path:process.env.SHOTS+'/notices-'+width+'.png'})
   await q.locator('[data-drop="recording:a"]').click();assert.equal(await q.locator('#noticeList .item').count(),1);await q.locator('[data-key="month:2026-01"]').click();await q.waitForFunction(()=>location.hash==='#monat=2026-01'&&!document.querySelector('#modal').open)
   assert.equal(await q.locator('#noticeBell').count(),0);await q.waitForTimeout(200);assert.deepEqual(sent.map(n=>n.key),['recording:a','month:2026-01']);assert.equal(sent[0].dismissed,true);await q.close()
  }
  assert.deepEqual(errors,[]);console.log('Übersicht geprüft')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
