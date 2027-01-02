'use strict'
/* Kalender der Karte (daybar.js): Tag, Monat, Jahr und Zeitraum wählen, Wischen, Jahresübersicht, Tastatur, Englisch, axe. */
const {server,chromium}=require('./insights.cjs'),assert=require('node:assert/strict'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8')
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,width,height,scheme] of [['Handy',375,667,'light'],['Rechner',1280,800,'dark']]){
   const c=await browser.newContext({locale:'de-DE',viewport:{width,height},colorScheme:scheme,hasTouch:name==='Handy',serviceWorkers:'block'}),p=await c.newPage();p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(name+': '+e.message))
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort());await p.addInitScript(()=>localStorage.setItem('lh2gpx-acct','1'))
   await p.goto(url+'/#karte');await p.waitForFunction(()=>records.length>0&&dated().length>1);await p.locator('.ds-cal').waitFor()
   const open=()=>p.locator('.ds-cal').click(),shot=n=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/cal-'+width+'-'+n+'.png'})
   const clean=async n=>{await p.waitForTimeout(450);const r=await p.evaluate(()=>axe.run(document.querySelector('#modal'),{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}));assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes.map(x=>x.target+' '+(x.any[0]?.message||''))),[],name+': '+n)
    assert.ok(await p.evaluate(()=>{const b=document.querySelector('#calBox');return b.scrollWidth<=b.clientWidth+1}),name+': '+n+' passt in die Breite')}
   await p.addScriptTag({content:axe})
   const info=await p.evaluate(()=>{const ds=dated().map(d=>d.day);return {last:ds[0],months:[...new Set(ds.map(d=>d.slice(0,7)))].sort(),years:[...new Set(ds.map(d=>d.slice(0,4)))].sort()}})
   // Ein Tag
   await open();await clean('Monat');await shot('monat')
   const size=await p.locator('.cal-grid button.cal-day').first().boundingBox();assert.ok(size.width>=40&&size.height>=44,name+': Tippfläche '+JSON.stringify(size))
   await p.locator('.cal-day[data-day="'+info.last+'"]').click();await p.waitForFunction(d=>scope===d,info.last);assert.equal(await p.locator('#modal').evaluate(e=>e.open),false)
   await open();assert.equal(await p.locator('.cal-day[aria-pressed=true]').getAttribute('data-day'),info.last)
   // Blättern nur zu Monaten mit Daten, mit Knopf (Fokus bleibt) und Wischen
   const title=()=>p.locator('#calTitle b').innerText(),now=await title()
   if(info.months.length>1){
    await p.locator('[data-step="-1"]').click();const before=await title();assert.notEqual(before,now);assert.ok(await p.evaluate(()=>document.querySelector('#calBox').contains(document.activeElement)))
    await p.evaluate(()=>{const g=document.querySelector('.cal-swipe'),t=(type,x)=>{const e=new Event(type,{bubbles:true,cancelable:true}),l=[{clientX:x,clientY:300}];e.touches=type==='touchstart'?l:[];e.changedTouches=l;g.dispatchEvent(e)};t('touchstart',300);t('touchend',180)})
    assert.equal(await title(),now)
   }
   // Jahresübersicht, von dort in einen Monat
   await p.locator('#calTitle').click();assert.equal(await p.locator('.cal-months .cal-day').count(),12);await clean('Jahr');await shot('jahr')
   await p.locator('.cal-months button').first().click();assert.equal(await p.locator('.cal-grid').count(),1)
   // Ganzer Monat und ganzes Jahr
   const first=await p.locator('.cal-grid button[data-day]').first().getAttribute('data-day'),m=first.slice(0,7)
   await p.locator('.cal-more [data-span^="'+m+'-01..'+m+'"]').click();await p.waitForFunction(m=>!scope&&cfg.range.startsWith(m+'-01..'),m)
   assert.match(await p.evaluate(()=>periodTitle()),/^\p{L}+ \d{4}$/u);await p.waitForFunction(()=>/^\p{L}{3} \d{4}$/u.test(document.querySelector('.ds-all b').innerText))
   assert.ok(await p.evaluate(m=>period().every(d=>d.day.startsWith(m)),m))
   await open();await p.locator('.cal-more [data-span$="-12-31"]').last().click();await p.waitForFunction(y=>cfg.range===y+'-01-01..'+y+'-12-31',m.slice(0,4));await p.waitForFunction(y=>document.querySelector('.ds-all b').innerText===y,m.slice(0,4))
   // Zeitraum: zwei Tage, auch rückwärts und auch Tage ohne Daten
   await open();await p.locator('#calSpan').click();const mo=await p.locator('.cal-day[data-day]').first().getAttribute('data-day');await p.locator('.cal-day[data-day="'+mo.slice(0,8)+'20"]').click();await clean('Zeitraum');await shot('zeitraum')
   await p.locator('.cal-day[data-day="'+mo.slice(0,8)+'05"]').click();await p.waitForFunction(r=>cfg.range===r,mo.slice(0,8)+'05..'+mo.slice(0,8)+'20')
   await open();assert.equal(await p.locator('.cal-day.is-in').count(),14);assert.equal(await p.locator('.cal-day[data-day]').count()>0,true)
   // Pfeiltasten gehen von Tag zu Tag
   const bs=p.locator('.cal-grid button.cal-day');if(await bs.count()>1){await bs.first().focus();await p.keyboard.press('ArrowRight');assert.equal(await bs.nth(1).evaluate(e=>e===document.activeElement),true)}
   // Alle
   await p.locator('[data-q=range][data-v=all]').click();await p.waitForFunction(()=>cfg.range==='all'&&!scope);await p.waitForFunction(()=>document.querySelector('.ds-all b').innerText==='Alle')
   if(name==='Handy'){await p.goto(url+'/?lang=en#karte');await p.waitForFunction(()=>records.length>0);await open();await p.waitForTimeout(300);assert.match(await p.locator('#calBox').innerText(),/All[\s\S]*days? with data[\s\S]*All of [A-Z][a-z]+\s+All of \d{4}\s+Period/);await shot('en')}
   await c.close()
  }
  assert.deepEqual(errors,[]);console.log('Kalender geprüft')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
