// Smoke test: guest start page without page errors, also when mapx.js loads late
// (regression: "mapBase is not defined" left the desktop map empty), and a header that fits on phones.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
// Geteilte Strecke mit Höhen, einer großen Lücke und eingefrorenem Wetter
const way=(lat,t)=>Array.from({length:60},(_,i)=>[lat+i*.0006,10.45,t+i*30,1500+i*10]),two=v=>[v,v]
const shared={kind:'track',title:'Bergtour',expires:'2099-01-01T00:00:00Z',data:{day:'2026-08-15',segments:[way(46.5,0),way(46.7,3600)],metres:7900,seconds:5400,climb:1180,weather:{at:[0,3600],light:['day','night'],temperature_2m:[9,4],precipitation:[0,2],wind_speed_10m:two(22),wind_gusts_10m:two(30),wind_direction_10m:two(240),cloud_cover:two(90),visibility:two(12000),snowfall:two(0),snow_depth:two(0),weather_code:[3,63]}}}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(u.pathname.startsWith('/api/v1/public/shares/')){res.setHeader('content-type','application/json');return res.end(JSON.stringify(shared))}
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 if(u.pathname==='/mapx.js')await new Promise(ok=>setTimeout(ok,1500))
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  for(const [name,opts] of [['desktop',{viewport:{width:1440,height:900}}],['iphone',{...devices['iPhone 13']}]]){
   const ctx=await browser.newContext(opts),page=await ctx.newPage(),errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
   await page.locator('#side .list button, #side .list .item, #side .list > *').first().waitFor({timeout:15000})
   await page.evaluate(()=>{document.getElementById('account').hidden=false})
   const over=await page.evaluate(()=>{const h=document.querySelector('header');return h.scrollWidth-h.clientWidth})
   assert.deepEqual(errors,[],name+': page errors')
   assert.ok(over<=4,name+': header overflows by '+over+' px')
   if(name==='desktop'){
    const map=page.locator('#geo'),side=page.locator('#side'),focus=page.locator('#mapFocus')
    const before=await map.boundingBox(),panel=await side.boundingBox()
    assert.ok(before.x+before.width<=panel.x,'Atlas: map and sidebar must not overlap')
    await focus.click()
    assert.equal(await focus.getAttribute('aria-pressed'),'true')
    assert.ok(!(await side.isVisible()),'Atlas: focus hides only the side panel')
    assert.ok((await map.boundingBox()).width>before.width+200,'Atlas: focus enlarges map')
    await page.keyboard.press('Escape')
    assert.equal(await focus.getAttribute('aria-pressed'),'false')
    assert.ok(await side.isVisible(),'Atlas: Escape restores the panel')
    await focus.click()
    await page.setViewportSize({width:390,height:844})
    await page.waitForFunction(()=>document.querySelector('#mapFocus').getAttribute('aria-pressed')==='false')
    assert.ok(await side.isVisible(),'Atlas: responsive layout restores panel')
   }else assert.ok(!(await page.locator('#mapFocus').isVisible()),'Atlas: phone already uses full-width map')
   // Kartenstil: jeder Reiter muss sich öffnen (Regression: „pilot is not defined“)
   for(const tab of ['karte','3d','wege','heat','wetter']){
    await page.evaluate(t=>MX.styles(t),tab)
    assert.equal(await page.locator('.mx-tabs [data-tab="'+tab+'"]').getAttribute('aria-selected'),'true',name+': style tab '+tab)
   }
   assert.deepEqual(errors,[],name+': page errors in style dialog')
   await ctx.close()
   // Landingpage: Gäste ohne # sehen sie; „Ohne Konto ausprobieren“ öffnet die App
   const lc=await browser.newContext(opts),lp=await lc.newPage(),lerr=[]
   lp.on('pageerror',e=>lerr.push(e.message))
   await lp.goto('http://127.0.0.1:'+server.address().port+'/')
   await lp.locator('#landing h1').waitFor({timeout:15000})
   await lp.evaluate(()=>window.appReady)
   await lp.waitForTimeout(300)
   assert.ok(await lp.locator('#landing [data-lp-map]').isVisible(),name+': hero stage')
   assert.ok(await lp.locator('#landing .lp-cue').isVisible(),name+': scroll cue visible')
   const chapters=lp.locator('[data-lp-dot]')
   assert.equal(await chapters.count(),10,'all chapter actions are retained')
   for(const button of await chapters.all()){
    assert.ok((await button.innerText()).trim(),'chapter has visible text')
    const b=await button.boundingBox();assert.ok(b&&b.height>=44,'chapter touch target')
   }
   const mapBox=await lp.locator('#landing [data-lp-map]').boundingBox()
   assert.ok(mapBox&&mapBox.height>200,name+': hero map has real height ('+(mapBox?.height||0)+'px)')
   assert.ok(!(await lp.locator('body > header').isVisible()),name+': app header hidden on landing')
   // Echte App im Fenster: alle Reiter mit Beispieljahren, Klicks darin verlassen die Landingpage nicht
   await lp.evaluate(()=>document.querySelector('[data-lp-win]').scrollIntoView({block:'center'}))
   await lp.locator('.lp-win.on').waitFor({timeout:20000})
   assert.ok(await lp.evaluate(()=>days.length>300&&!records.length),name+': sample years')
   for(const [tab,sel] of [['tage','#dayDetail h2'],['statistik','#statLab'],['relief','#lpRelief canvas'],['karte','#geo']]){await lp.locator('.lp-win [data-tab='+tab+']').click();await lp.locator('.lp-win '+sel).first().waitFor({timeout:15000})}
   await lp.locator('.lp-win [data-tab=tage]').click();await lp.locator('.lp-win #dayMap').click()
   await lp.waitForFunction(()=>LandingApp.tab==='karte')
   assert.ok(await lp.evaluate(()=>!location.hash&&document.documentElement.classList.contains('landing-mode')),name+': window clicks stay on landing')
   assert.ok(await lp.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,name+': landing has no horizontal overflow')
   await lp.evaluate(()=>document.querySelector('[data-lp-test]').scrollIntoView())
   await lp.waitForFunction(()=>document.querySelector('[data-lp-sample]').onclick)
   await lp.locator('[data-lp-sample]').click();await lp.locator('.lp-got').waitFor({timeout:15000})
   assert.match(await lp.locator('.lp-got dl').innerText(),/102,\d+ km/,name+': file check reads the sample week')
   await lp.evaluate(()=>document.querySelectorAll('#landing a[href="#karte"]')[1].click())
   await lp.locator('body > header').waitFor({timeout:15000})
   assert.deepEqual(lerr,[],name+': landing page errors')
   await lc.close()
  }
  // Gast: zwei Beispieljahre in der ganzen App. Teilen: Flug mit Höhe und Wetter, auch ohne WebGL lesbar.
  {const c=await browser.newContext({viewport:{width:1280,height:800}}),p=await c.newPage(),err=[],base='http://127.0.0.1:'+server.address().port;p.on('pageerror',e=>err.push(e.message))
   await p.goto(base+'/#karte');await p.locator('[data-sample][aria-pressed=true]').waitFor({timeout:20000});assert.ok(await p.evaluate(()=>days.length>300&&!records.length))
   await p.locator('[data-sample]').nth(1).click();await p.waitForFunction(()=>selected?.name.startsWith('Radtour'))
   for(const [h,sel] of [['reisen','.tp-card'],['statistik','.st-big'],['tage','.dy-head h2']]){await p.evaluate(x=>{location.hash=x},h);await p.locator(sel).first().waitFor();assert.ok(await p.locator('#sampleNote').isVisible(),h+': sample note')}
   await p.goto(base+'/share.html#'+'A'.repeat(32));await p.locator('.fly-hud').waitFor({timeout:20000})
   const vals=()=>p.locator('.fly-vals').innerText(),seek=v=>p.locator('.fly-hud input').evaluate((e,v)=>{e.value=v;e.oninput()},v)
   await seek(100);assert.match(await vals(),/km · 1\.\d+ m · \d+ km\/h/);assert.match(await p.locator('.fly-wx').innerText(),/9 °C · Bedeckt/)
   await seek(990);assert.match(await p.locator('.fly-wx').innerText(),/4 °C · Regen/);assert.match(await p.locator('#step').innerText(),/4 bis 9 °C[\s\S]*Open-Meteo/)
   await p.locator('[data-f=big]').click();await p.keyboard.press('Escape');assert.equal(await p.locator('[data-f=big]').getAttribute('aria-pressed'),'false')
   assert.deepEqual(err,[],'guest and share: page errors');await c.close()
   const d=await browser.newContext(),n=await d.newPage();await n.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}})
   await n.goto(base+'/share.html#'+'A'.repeat(32));await n.locator('.fly-flat').waitFor({timeout:20000});assert.match(await n.locator('#step').innerText(),/Bergtour[\s\S]*7,9 km/);await d.close()}
  // 320 px: keine Seite darf seitlich überlaufen
  const mc=await browser.newContext({viewport:{width:320,height:568}})
  await Promise.all(['login.html','en.html','gps-heatmap-3d.html','json-zu-gpx.html','google-zeitachse-exportieren.html','datenschutz.html','impressum.html','404.html','demo.html','share.html','#karte'].map(async path=>{
   const mp=await mc.newPage(),merr=[];mp.on('pageerror',e=>merr.push(e.message))
   await mp.goto('http://127.0.0.1:'+server.address().port+'/'+path);await mp.evaluate(()=>document.fonts.ready)
   const over=await mp.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
   assert.deepEqual(merr,[],path+' 320px: page errors');assert.ok(over<=0,path+' 320px: overflows by '+over+' px')
   await mp.close()
  }))
  await mc.close()
  // Ohne WebGL 2 fehlt nur die Karte (Regression: Die ganze Seite startete nicht)
  const plain=await chromium.launch({args:['--disable-3d-apis']})
  try{
   await Promise.all([['#karte','#side .list > *'],['#tage','#dayDetail h2'],['#statistik','#statLab'],['demo.html','.show-nomap'],['','#landing h1']].map(async([path,sel])=>{
    const gp=await plain.newPage(),gerr=[];gp.on('pageerror',e=>gerr.push(e.message))
    await gp.goto('http://127.0.0.1:'+server.address().port+'/'+path);await gp.locator(sel).first().waitFor({timeout:15000})
    if(path==='#karte'){await gp.waitForFunction(()=>!document.querySelector('#mapNotice').hidden);assert.match(await gp.locator('#mapNotice').innerText(),/WebGL 2/)}
    if(path==='demo.html'){const h=await gp.locator('h1').last().innerText();await gp.locator('#dots button').nth(5).click();assert.notEqual(await gp.locator('h1').last().innerText(),h,'demo text goes on')}
    assert.deepEqual(gerr,[],'/'+path+' without WebGL: page errors')
   }))
  }finally{await plain.close()}
  console.log('PASS: smoke (no page errors, late mapx.js, header fits, landing, 320px, no WebGL)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
