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
   const ctx=await browser.newContext({...opts,locale:'de-DE'}),page=await ctx.newPage(),errors=[]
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
   const lc=await browser.newContext({...opts,locale:'de-DE'}),lp=await lc.newPage(),lerr=[]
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
   for(const [tab,sel] of [['tage','#dayDetail h2'],['statistik','#stTop'],['relief','#lpRelief canvas'],['karte','#geo']]){await lp.locator('.lp-win [data-tab='+tab+']').click();await lp.locator('.lp-win '+sel).first().waitFor({timeout:15000})}
   // Kachel öffnet die Seite im Fenster, eine Reise darin bleibt auf der Landingpage, die Monatsseite ebenso
   await lp.evaluate(()=>document.querySelector('.lp-tile[data-lp-app^="reisen"]').click());await lp.locator('.lp-win .tp-card').first().waitFor({timeout:20000})
   await lp.evaluate(()=>document.querySelector('.lp-win .tp-card').click());await lp.waitForFunction(()=>LandingApp.tab==='reisen'&&!document.querySelector('.lp-win .tp-grid')&&document.querySelector('.lp-win #reisen h1'))
   for(const [tab,sel] of [['start','.hm-hero'],['monat','#monat h1'],['jahr','#jahr .yr-months']]){await lp.locator('.lp-win [data-tab='+tab+']').click();await lp.locator('.lp-win '+sel).first().waitFor({timeout:15000})}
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
   // Direkt von der Startseite auf eine Seite der App, ohne das App-Fenster zu benutzen: Die Beispieljahre müssen nachladen.
   const ep=await lc.newPage();ep.on('pageerror',e=>lerr.push(e.message));await ep.goto('http://127.0.0.1:'+server.address().port+'/');await ep.waitForFunction(()=>typeof entered==='function')
   await ep.evaluate(async()=>{await window.appReady;location.hash='reisen'});await ep.locator('.tp-card').first().waitFor({timeout:30000});await ep.close()
   assert.deepEqual(lerr,[],name+': landing page errors')
   await lc.close()
  }
  // 3D auf dem Handy: Kompass, Legende, Höhe und Zeitachse liegen frei, alles lässt sich einklappen, „Meine Position“ holt das Wetter von hier und jetzt
  {const mc=await browser.newContext({locale:'de-DE',viewport:{width:390,height:844},permissions:['geolocation'],geolocation:{latitude:53.14,longitude:8.21}}),mp=await mc.newPage(),errors=[]
  mp.on('pageerror',e=>errors.push(e.message));mp.setDefaultTimeout(60000)
  // Hängt die Wetteranzeige, nennt der Test die letzten Wetterabrufe.
  const t0=Date.now(),calls=[],call=k=>q=>{if(/weather\/day/.test(q.url()))calls.push([Date.now()-t0,k,q.url().split('?')[1],q.failure()?.errorText].filter(Boolean).join(' '))};mp.on('request',call('fragt'));mp.on('requestfinished',call('fertig'));mp.on('requestfailed',call('gescheitert'))
  await mp.route('**/api/v1/weather/day?**',r=>{const q=new URL(r.request().url()).searchParams,time=Array.from({length:24},(_,i)=>q.get('day')+'T'+String(i).padStart(2,'0')+':00'),k=v=>time.map(()=>v)
   return r.fulfill({json:{time,temperature_2m:k(q.get('lat')==='53.14'?7:q.get('lat')>59?-3:q.get('day')<'2026-12'?20:12),weather_code:k(q.get('lat')>59?73:q.get('day')<'2026-12'?3:61),precipitation:k(1),wind_speed_10m:k(9),wind_direction_10m:k(225),cloud_cover:k(90)}})})
  await mp.goto('http://127.0.0.1:'+server.address().port+'/#karte');await mp.locator('[data-sample][aria-pressed=true]').waitFor()
  await mp.evaluate(async()=>{await ready;cfg.wxConsent=true;cfg.trackMode='speed';$('#tilt').click();drawMap(false);$('#miniTime').click()})
  const wx=t=>mp.waitForFunction(t=>document.querySelector('.mx-wx3').innerText.startsWith(t),t).catch(async e=>{throw Error(t+' erwartet, Wetteranzeige zeigt: '+await mp.evaluate(()=>document.querySelector('.mx-wx3').innerText+' '+JSON.stringify([map.getCenter(),map.isMoving(),MX.radar.state,document.hidden,navigator.onLine,performance.now()|0]))+' '+(Date.now()-t0)+' '+calls.slice(-5).join(' | '),{cause:e})})
  await wx('12°');assert.match(await mp.locator('.mx-wx3').textContent(),/Regen[\s\S]*jetzt, Kartenmitte/);await mp.locator('#mapLegend').waitFor()
  const free=()=>mp.waitForFunction(()=>{const r=['#locate','#record','#mapLegend','.mx-scenehud','#timeChip','#liveHud','.maplibregl-ctrl-group','.maplibregl-ctrl-attrib','.mapbar','#dayStrip','.mx-wx3'].flatMap(q=>[...document.querySelectorAll('#geo '+q)]).map(e=>e.getBoundingClientRect()).filter(r=>r.width)
   return r.every((a,i)=>r.slice(i+1).every(b=>a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top))})
  assert.equal(await mp.locator('#map .maplibregl-ctrl-top-right .maplibregl-ctrl-group').count(),2,'Kompass in 3D');await free()
  await mp.locator('#locate').click();await wx('7°');assert.match(await mp.locator('.mx-wx3').textContent(),/jetzt, hier/)
  await mp.waitForFunction(()=>{const c=map.getCenter();return Math.abs(c.lat-53.14)<.01&&Math.abs(c.lng-8.21)<.01},null,{timeout:20000}) // der Flug kommt an, auch wenn 3D dabei neu aufbaut
  await mp.evaluate(()=>drawMap(false));await mp.waitForTimeout(500);await wx('7°')
  await mp.evaluate(()=>seek(.4));await wx('20°')
  await mp.evaluate(()=>map.resize());await mp.waitForTimeout(800);await wx('20°') // Neuzeichnen ist kein Ortswechsel
  // Ortswechsel: Das Wetter folgt der Kartenmitte, auch wenn die Zeitachse gerade auf einem Weg stand
  await mp.evaluate(()=>map.jumpTo({center:[10.75,60.15]}));await wx('-3°');await mp.locator('.mx-wx3 .wx-snow').waitFor();assert.match(await mp.locator('.mx-wx3').textContent(),/Schneefall/)
  // Ein Ausfall an einem Ort sperrt den nächsten Ort nicht
  await mp.route('**/api/v1/weather/day?lat=30.*',r=>r.fulfill({status:502,json:{}}));await mp.evaluate(()=>map.jumpTo({center:[31.25,30.05]}));await wx('Wetter gerade nicht abrufbar')
  await mp.evaluate(()=>map.jumpTo({center:[2.35,48.85]}));await wx('12°');await mp.locator('.mx-wx3 .wx-rain').waitFor()
  await mp.evaluate(()=>MX.weather(null,true));await mp.locator('#wxCard .wx-temp',{hasText:'12°'}).waitFor();await mp.evaluate(()=>map.jumpTo({center:[10.75,60.15]}));await mp.locator('#wxCard .wx-temp',{hasText:'3°'}).waitFor();await mp.locator('#wxCard .mx-x').click()
  await mp.locator('.mx-wxfold').click();for(const q of ['.mapbar','#dayStrip','.locator'])await mp.locator(q+' .mx-fold').click()
  await free();assert.ok(!(await mp.locator('#locate').isVisible())&&!(await mp.locator('#style').isVisible()));assert.ok((await mp.locator('.mx-wx3').boundingBox()).width<=44)
  await mp.reload();await mp.locator('#dayStrip.is-folded').waitFor().catch(async e=>{throw Error('Tagesleiste nach dem Neuladen: '+JSON.stringify([errors,await mp.evaluate(()=>[document.querySelector('#dayStrip')?.outerHTML.slice(0,200),localStorage.getItem('lh2gpx-folds'),location.hash,document.body.className,document.documentElement.className,typeof days==='object'&&days.length,document.querySelector('dialog[open]')?.innerText.slice(0,200),document.readyState])]),{cause:e})});await mp.locator('.locator .mx-fold').click();assert.ok(await mp.locator('#locate').isVisible(),'eingeklappt bleibt gespeichert')
  await mp.evaluate(()=>Live.start('demo'));await mp.locator('#liveHud[data-size=mini]').waitFor();assert.ok(!(await mp.locator('#liveBody').isVisible()));await free()
  await mp.locator('#liveMore').click();await mp.locator('#liveBody').waitFor();await free();assert.deepEqual(errors,[]);await mc.close()}
  // Handy quer und Tablet: Kopfzeile passt, Knöpfe der Zeitachse bleiben in der Leiste, nichts liegt übereinander (Regression: Knöpfe abgeschnitten, Felder gestapelt)
  // Nacheinander: vier 3D-Karten zugleich lasten langsame Rechner ohne Grafikkarte aus, Klicks laufen dann ab
  for(const [width,height] of [[844,390],[667,375],[900,700],[1024,768]]){const lc=await browser.newContext({locale:'de-DE',viewport:{width,height}}),p=await lc.newPage(),err=[],at=width+'x'+height;p.on('pageerror',e=>err.push(e.message))
   await p.goto('http://127.0.0.1:'+server.address().port+'/#karte');await p.locator('[data-sample][aria-pressed=true]').waitFor({timeout:30000});await p.locator('#player').waitFor()
   await p.evaluate(async()=>{await ready;document.querySelector('#account').hidden=false;$('#tilt').click();await document.fonts.ready});await p.locator('.mx-scenehud').waitFor()
   const bad=()=>p.evaluate(()=>{const box=q=>document.querySelector(q)?.getBoundingClientRect(),out=[],W=document.documentElement.clientWidth,pl=box('#player')
    for(const e of document.querySelectorAll('header button,header a'))if(e.getBoundingClientRect().right>W+1)out.push('Kopfzeile: '+(e.id||e.textContent))
    const row=[...document.querySelectorAll('#player>.row.spread>*')].filter(e=>e.offsetWidth).map(e=>[e.id||e.ariaLabel,e.getBoundingClientRect()])
    row.forEach(([n,r],i)=>{if(r.right>pl.right+1||r.left<pl.left-1||row[i+1]&&r.right>row[i+1][1].left+1)out.push('Zeitachse: '+n)})
    const l=['.mapbar','#dayStrip','.locator','.mx-scenehud','#player','.mx-wx3'].map(q=>[q,box(q)]).filter(x=>x[1]?.width)
    l.forEach(([a,r],i)=>l.slice(i+1).forEach(([b,s])=>{if(r.left<s.right-1&&r.right>s.left+1&&r.top<s.bottom-1&&r.bottom>s.top+1)out.push(a+' über '+b)}));return out})
   for(const open of [false,true]){if(open)await p.locator('#foldTime').click();let r;for(let i=0;i<20&&(r=await bad()).length;i++)await p.waitForTimeout(250);assert.deepEqual(r,[],at+(open?' Zeitachse offen':''))}
   assert.deepEqual(err,[],at+': page errors');await lc.close()}
  // Gast: zwei Beispieljahre in der ganzen App. Teilen: Flug mit Höhe und Wetter, auch ohne WebGL lesbar.
  {const c=await browser.newContext({locale:'de-DE',viewport:{width:1280,height:800}}),p=await c.newPage(),err=[],base='http://127.0.0.1:'+server.address().port;p.on('pageerror',e=>err.push(e.message))
   await p.goto(base+'/#karte');await p.locator('[data-sample][aria-pressed=true]').waitFor({timeout:20000});assert.ok(await p.evaluate(()=>days.length>300&&!records.length))
   await p.locator('[data-sample]').nth(1).click();await p.waitForFunction(()=>selected?.name.startsWith('Radtour'))
   for(const [h,sel] of [['reisen','.tp-card'],['statistik','#statistik .st-big'],['tage','.dy-head h2']]){await p.evaluate(x=>{location.hash=x},h);await p.locator(sel).first().waitFor();assert.ok(await p.locator('#sampleNote').isVisible(),h+': sample note')}
   await p.goto(base+'/share.html#'+'A'.repeat(32));await p.locator('.fly-hud').waitFor({timeout:20000})
   const vals=()=>p.locator('.fly-vals').innerText(),seek=v=>p.locator('.fly-hud input').evaluate((e,v)=>{e.value=v;e.oninput()},v)
   await seek(100);assert.match(await vals(),/km · 1\.\d+ m · \d+ km\/h/);assert.match(await p.locator('.fly-wx').innerText(),/9 °C · Bedeckt/)
   await seek(990);assert.match(await p.locator('.fly-wx').innerText(),/4 °C · Regen/);assert.match(await p.locator('#step').innerText(),/4 bis 9 °C[\s\S]*Open-Meteo/)
   await p.locator('[data-f=big]').click();await p.keyboard.press('Escape');assert.equal(await p.locator('[data-f=big]').getAttribute('aria-pressed'),'false')
   assert.deepEqual(err,[],'guest and share: page errors');await c.close()
   const d=await browser.newContext({locale:'de-DE'}),n=await d.newPage();await n.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}})
   await n.goto(base+'/share.html#'+'A'.repeat(32));await n.locator('.fly-flat').waitFor({timeout:20000});assert.match(await n.locator('#step').innerText(),/Bergtour[\s\S]*7,9 km/);await d.close()}
  // 320 px: keine Seite darf seitlich überlaufen
  const mc=await browser.newContext({locale:'de-DE',viewport:{width:320,height:568}})
  await Promise.all(['login.html','en.html','gps-heatmap-3d.html','json-zu-gpx.html','google-zeitachse-exportieren.html','google-timeline-to-gpx.html','export-google-timeline.html','gps-heatmap-map.html','datenschutz.html','impressum.html','404.html','demo.html','share.html','#karte'].map(async path=>{
   const mp=await mc.newPage(),merr=[];mp.on('pageerror',e=>merr.push(e.message))
   await mp.goto('http://127.0.0.1:'+server.address().port+'/'+path);await mp.evaluate(()=>document.fonts.ready)
   const over=await mp.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
   assert.deepEqual(merr,[],path+' 320px: page errors');assert.ok(over<=0,path+' 320px: overflows by '+over+' px')
   await mp.close()
  }))
  await mc.close()
  // Konverter: Beispiel lesen, Zeitraum eingrenzen, Datei speichern, nichts nach außen senden
  {const vc=await browser.newContext({locale:'de-DE',viewport:{width:390,height:844},acceptDownloads:true}),v=await vc.newPage(),verr=[],sent=[];v.on('pageerror',e=>verr.push(e.message));v.on('request',r=>{if(r.method()!=='GET'||!/^(blob:)?http:\/\/127\.0\.0\.1/.test(r.url()))sent.push(r.method()+' '+r.url())})
   await v.goto('http://127.0.0.1:'+server.address().port+'/json-zu-gpx.html');await v.locator('[data-sample]').click();await v.locator('.cv-out').waitFor({timeout:20000});assert.match(await v.locator('.cv-out dl').innerText(),/Tage\s+7/)
   await v.locator('[name=to]').fill('2026-05-05');await v.locator('[name=to]').dispatchEvent('change');assert.match(await v.locator('.cv-out dl').innerText(),/Tage\s+2/)
   const [file]=await Promise.all([v.waitForEvent('download'),v.locator('[data-save]').click()]);assert.equal(file.suggestedFilename(),'Beispiel-Zeitachse.gpx');assert.match(require('fs').readFileSync(await file.path(),'utf8'),/<trkpt [\s\S]*<\/gpx>$/)
   // Englische Seite: gleiche Rechnung, englische Texte und Namen in der Datei
   await v.goto('http://127.0.0.1:'+server.address().port+'/google-timeline-to-gpx.html');await v.locator('[data-sample]').click();await v.locator('.cv-out').waitFor({timeout:20000});assert.match(await v.locator('.cv-out dl').innerText(),/Distance\s+\d+ km \/ \d+ mi[\s\S]*Days\s+7/);assert.match(await v.locator('.cv [role=status]').innerText(),/^Sample-Timeline\.json is ready, 4 May 2026 to 10 May 2026\. Nothing was uploaded\.$/)
   const [enFile]=await Promise.all([v.waitForEvent('download'),v.locator('[data-save]').click()]);assert.equal(enFile.suggestedFilename(),'Sample-Timeline.gpx');assert.doesNotMatch(require('fs').readFileSync(await enFile.path(),'utf8'),/Zeitachsenpfad|Aufenthalt|Standortverlauf/)
   await v.locator('input[type=file]').setInputFiles({name:'broken.json',mimeType:'application/json',buffer:Buffer.from('{"a":')});await v.waitForFunction(()=>/damaged|usable|could not/.test(document.querySelector('.cv [role=status]').textContent))
   assert.deepEqual(verr,[]);assert.deepEqual(sent,[]);await vc.close()}
  // Ohne WebGL 2 fehlt nur die Karte (Regression: Die ganze Seite startete nicht)
  const plain=await chromium.launch({args:['--disable-3d-apis']})
  try{
   await Promise.all([['#karte','#side .list > *'],['#tage','#dayDetail h2'],['#statistik','#stTop'],['demo.html','.show-nomap'],['','#landing h1']].map(async([path,sel])=>{
    const gp=await plain.newPage(),gerr=[];gp.on('pageerror',e=>gerr.push(e.message))
    await gp.goto('http://127.0.0.1:'+server.address().port+'/'+path);await gp.locator(sel).first().waitFor({timeout:15000})
    if(path==='#karte'){await gp.waitForFunction(()=>!document.querySelector('#mapNotice').hidden);assert.match(await gp.locator('#mapNotice').innerText(),/WebGL 2/)
     const f=await gp.evaluate(()=>FlatMap.state());assert.ok(f.ways>0&&f.sel,'simple map shows tracks');await gp.locator('.flat [data-z="1"]').click();assert.ok((await gp.evaluate(()=>FlatMap.state())).view.z>f.view.z)}
    if(path==='demo.html'){const h=await gp.locator('#step h2').innerText();await gp.locator('#dots button').nth(5).click();assert.notEqual(await gp.locator('#step h2').innerText(),h,'demo text goes on')}
    assert.deepEqual(gerr,[],'/'+path+' without WebGL: page errors')
   }))
  }finally{await plain.close()}
  console.log('PASS: smoke (no page errors, late mapx.js, header fits, landing, 320px, no WebGL)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
