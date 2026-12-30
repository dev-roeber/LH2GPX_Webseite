'use strict'
/* Schnellsuche und geordnete Filter mit nachgestelltem Webkonto (Server aus insights.cjs): Tastatur, Zeitraum, Funktionen, Einstellungen, axe. */
const {server,chromium}=require('./insights.cjs'),assert=require('node:assert/strict'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8')
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,width,height,colorScheme] of [['Rechner',1280,900,'dark'],['Handy',390,844,'light']]){
   const p=await browser.newPage({locale:'de-DE',viewport:{width,height},colorScheme});p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(name+': '+e.message))
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await p.addInitScript(()=>{localStorage.setItem('lh2gpx-fx','2');localStorage.setItem('lh2gpx-acct','1')})
   await p.goto(url+'/#tage');await p.waitForFunction(()=>typeof days==='object'&&new Set(days.map(d=>d.day.slice(0,4))).size===4&&!!document.querySelector('#query'))
   const chosen=()=>p.locator('.qk [aria-selected=true] b').innerText(),ask=async t=>{await p.locator('#quick').click();await p.locator('.qk input').fill(t)}
   // Ohne Eingabe: alle Funktionen mit Namen, Pfeile wandern durch die Kacheln, Escape schließt und gibt den Fokus zurück
   await p.keyboard.press('Control+k');assert.ok(await p.locator('.qk [role=option]').count()>=25,name+': alle Funktionen');assert.equal(await chosen(),'Übersicht')
   await p.keyboard.press('ArrowRight');await p.keyboard.press('ArrowRight');assert.equal(await chosen(),'Deine Tage')
   await p.addScriptTag({content:axe});const r=await p.evaluate(()=>axe.run(document.querySelector('.qk'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes[0].target),[],name+': axe')
   assert.equal(await p.evaluate(()=>document.querySelector('.qk').scrollWidth-document.querySelector('.qk').clientWidth),0,name+': kein seitliches Scrollen')
   await p.keyboard.press('Escape');await p.locator('.qk').waitFor({state:'detached'})
   // Zeitraum: filtert die Tage, der Filterknopf zeigt es an, Zurücksetzen holt alles zurück
   const all=await p.locator('#results h2').innerText(),y=new Date().getUTCFullYear()-1
   await ask('Juli '+y);assert.equal(await chosen(),'Juli '+y);await p.keyboard.press('Enter')
   await p.waitForFunction(a=>document.querySelector('#results h2').textContent!==a,all);assert.equal(await p.locator('#dayMore b').innerText(),'2')
   assert.ok(await p.evaluate(y=>document.querySelector('#results [data-day]').dataset.day.startsWith(y+'-07'),y))
   assert.equal(await p.locator('#since').isVisible(),false);await p.locator('#dayMore').click();assert.equal(await p.locator('#since').inputValue(),y+'-07-01')
   await p.locator('#reset').click();assert.equal(await p.locator('#results h2').innerText(),all,name+': zurückgesetzt')
   // Einzelner Tag, Einstellungen, Kartenfunktion
   const day=await p.evaluate(()=>days.at(-1).day);await ask(day);await p.keyboard.press('Enter');await p.waitForFunction(d=>selectedDay===d,day)
   await ask('Punktabstand');await p.locator('.qk [role=option]',{hasText:'In den Einstellungen suchen'}).click();await p.locator('#setHits button',{hasText:'Punktabstand'}).waitFor()
   await ask('heatmap');await p.keyboard.press('Enter');await p.waitForFunction(()=>!document.querySelector('#karte').hidden&&document.querySelector('#heat').getAttribute('aria-pressed')==='true')
   await ask('Oldenburg');await p.locator('.qk [role=option]',{hasText:'Als Ort suchen'}).click();await p.waitForFunction(()=>document.querySelector('.pf-box input')?.value==='Oldenburg')
   await p.close()
  }
  assert.deepEqual(errors,[]);console.log('Schnellsuche geprüft')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
