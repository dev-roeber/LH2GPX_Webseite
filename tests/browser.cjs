const {chromium,webkit}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/\/$/,'/index.html'))
  if(!p.startsWith(root+sep))throw Error('Invalid path')
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))
 }catch{res.statusCode=404;res.end('Not found')}
})
;(async()=>{
 let browser,side
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const isWebKit=process.env.LH2GPX_BROWSER==='webkit'
  const launch=()=>(isWebKit?webkit:chromium).launch({headless:true,executablePath:(isWebKit?process.env.LH2GPX_WEBKIT:process.env.LH2GPX_CHROMIUM)||undefined,...(!isWebKit?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})})
  browser=await launch()
  const ctx=await browser.newContext({locale:'de-DE',viewport:{width:390,height:844},acceptDownloads:true})
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  const url='http://127.0.0.1:'+server.address().port
  await page.goto(url+'/#karte');await page.locator('#side .hero').waitFor()
  if(!isWebKit){await page.locator('#atlasMap').click();await page.locator('#atlasCanvas').waitFor()
  await page.waitForFunction(()=>document.querySelector('#atlasInfo').textContent.includes('Liniensegmente'))
  await page.locator('#atlasSpin').click();await page.locator('#atlasIn').click();await page.locator('#close').click()}
  if(!isWebKit){
   for(const width of [320,360,390,430,560])for(const compact of [true,false]){
    await page.setViewportSize({width,height:844})
    const overlaps=await page.evaluate(compact=>{
     const geo=document.querySelector('#geo'),weather=document.createElement('button'),hud=document.createElement('section')
     weather.className='mx-wx3';weather.textContent='6° Nebel, bedeckt · Wind aus Südwest · Böen 21 km/h'
     hud.className='mx-scenehud'+(compact?' compact':'');hud.innerHTML=document.querySelector('.mx-scenehud').innerHTML;hud.querySelector('.mx-scenehud-height').innerHTML='1.804 <small>m</small>';hud.querySelector('.mx-scenehud-source').textContent='Amtliches DGM1 · LGLN · Raster bis 1,5 m'
     geo.append(weather,hud)
     const rect=el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}}
     const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top
     const player=document.querySelector('#player'),above=!player.offsetParent||rect(hud).bottom<=rect(player).top
     const result={above,right:rect(hud).right<=rect(geo).right-50,height:rect(hud).bottom-rect(hud).top,weather:rect(weather),hud:rect(hud),locator:rect(document.querySelector('.locator')),weatherHud:intersects(rect(weather),rect(hud)),locatorHud:intersects(rect(document.querySelector('.locator')),rect(hud))}
     weather.remove();hud.remove();return result
    },compact)
    assert.ok(overlaps.above,`3D status covers the player at ${width}px: ${JSON.stringify(overlaps)}`)
    assert.ok(overlaps.right,`3D status covers the attribution lane at ${width}px`)
    assert.ok(compact?overlaps.height<=48:overlaps.height<=150,`3D status height at ${width}px: ${overlaps.height}`)
    assert.equal(overlaps.weatherHud,false,`3D status overlaps weather chip at ${width}px`)
    assert.equal(overlaps.locatorHud,false,`3D status overlaps map locator at ${width}px: ${JSON.stringify(overlaps)}`)
   }
   await page.setViewportSize({width:390,height:844})
  }
  await page.locator('nav a[href="#statistik"]').click();await page.locator('.pg-nav button',{hasText:'Alles'}).click()
  await page.locator('.calendar-viz').waitFor();assert.ok(await page.locator('.calendar-cell').count()>=365)
  const png=page.waitForEvent('download');await page.locator('#storyImage').click();assert.match((await png).suggestedFilename(),/\.png$/)
  await page.locator('nav a[href="#mehr"]').click()
  assert.equal(await page.locator('#mdCount').innerText(),'0')
  await page.locator('#mehr [data-goto=alles]').click()
  await page.getByText(/Wir können deinen Speicher/).waitFor()
  await page.evaluate(()=>{
   const real=window.fetch
   window.fetch=(url,opts)=>url==='/api/v1/auth/me'&&opts.cache==='no-store'?Promise.resolve(Response.json({plan:'free',devices:[1],device_limit:3,quota:1073741824,used:268435456})):real(url,opts)
   window.restoreQuota=()=>{window.fetch=real}
  })
  await page.locator('#mdRefreshSpace').click()
  await page.locator('#mdRemote progress').waitFor()
  assert.match(await page.locator('#mdRemote').innerText(),/768 MiB frei/)
  assert.match(await page.locator('#mdRemote').innerText(),/1 von 3/)
  await page.evaluate(()=>window.restoreQuota())
  await page.locator('#mdTracker').click()
  await page.getByText(/noch nicht freigeschaltet/).waitFor()
  await page.evaluate(()=>{
   const real=window.fetch
   window.fetch=async(path,opts)=>{
    if(path==='/api/v1/devices'&&opts.cache==='no-store')return Response.json({devices:[],pending:[]})
    if(path==='/api/v1/devices/pairings'&&opts.method==='POST')return Response.json({code:'ABCDEFGHIJKLMNOPQRST',ttl:2,qr:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='})
    return real(path,opts)
   }
   window.restoreFetch=()=>{window.fetch=real;delete window.restoreFetch}
  })
  await page.locator('#mdRefresh').click()
  await page.getByText('QR-Code erstellen').click()
  assert.equal(await page.locator('#mdPair code').textContent(),'ABCDEFGHIJKLMNOPQRST')
  await page.getByText(/Code abgelaufen/).waitFor()
  assert.equal(await page.locator('#mdPair img').count(),0)
  await page.evaluate(()=>window.restoreFetch())
  await page.locator('#close').click()
  // Real navigation with synthetic verifier and Web-1 responses, no account writes.
  // Own browser process: WebKit's content process crashed here while the first page still held its WebGL maps.
  const second=await launch();side=second
  const pair=await second.newPage({locale:'de-DE',viewport:{width:390,height:844}})
  pair.on('crash',()=>console.error('Browser content process crashed at',pair.url()))
  pair.on('pageerror',e=>errors.push('pairing: '+e.message))
  await pair.addInitScript(()=>{
   const real=window.fetch
   window.fetch=async(path,opts={})=>{
    if(path==='auth/providers')return Response.json({password:true,providers:[]})
    if(path==='auth/me'||path==='/auth/me')return Response.json({user:'Test',features:[]})
    if(path==='auth/login')return Response.json({next:JSON.parse(opts.body).next})
    if(typeof path!=='string'||!path.startsWith('/api/v1/'))return real(path,opts)
    if(opts.headers['X-Web1']!=='1')throw Error('Missing header')
    if(path.endsWith('/challenge')&&opts.method==='POST')return Response.json({reauthenticate:true})
    if(path.endsWith('/link')&&JSON.parse(opts.body).confirm===true){
     window.linked=true
     return Response.json({linked:true})
    }
    if(!window.linked)return new Response(null,{status:401})
    if(path.endsWith('/pairings/abc/confirm'))window.confirmed=true
    if(path.startsWith('/api/v1/devices/1/sync?enabled=')&&opts.method==='POST')window.allowed=path.endsWith('=true')
    if(path.endsWith('/devices/1')&&opts.method==='DELETE')window.revoked=true
    return Response.json({devices:window.confirmed&&!window.revoked?[[1,'Testgerät',false,0,!!window.allowed]]:[],pending:window.confirmed?[]:[['abc','Testgerät']]})
   }
  })
  pair.on('dialog',d=>d.accept())
  await pair.goto(url+'/#mehr')
  await pair.locator('#mdTracker').click()
  await pair.getByText('Erneut anmelden',{exact:true}).click()
  await pair.locator('#user').fill('test@example.org')
  await pair.locator('#password').fill('synthetic-only')
  await pair.bringToFront()
  // Playwright clicks need running frames; name a frozen tab instead of a bare timeout.
  const frames=await pair.evaluate(()=>new Promise(ok=>{let n=0;const t=()=>{n++;requestAnimationFrame(t)};requestAnimationFrame(t);setTimeout(()=>ok(n),1000)}))
  console.log('login frames per second:',frames)
  await pair.locator('#submit').click()
  await pair.getByText('Webkonto verknüpfen',{exact:true}).waitFor()
  assert.equal(await pair.evaluate(()=>!!window.linked),false)
  await pair.getByText('Webkonto verknüpfen',{exact:true}).click()
  await pair.getByText('Testgerät bestätigen').click()
  await pair.getByText('Testgerät · Empfang aus').waitFor()
  await pair.getByText('Noch kein Standort angekommen.').waitFor()
  await pair.getByText('Empfang erlauben',{exact:true}).click()
  await pair.getByText('Ja, Empfang erlauben').waitFor()
  await pair.locator('#mdPair').getByText('Abbrechen').click()
  await pair.getByText('App-Abgleich erlauben',{exact:true}).click()
  await pair.getByText('App-Abgleich erlaubt · Lesen und Ändern im Webkonto').waitFor()
  await pair.getByText('Testgerät · Empfang aus').waitFor()
  await pair.getByText('App-Abgleich stoppen',{exact:true}).click()
  await pair.getByText('App-Abgleich aus · Keine Übertragung von Kontodaten').waitFor()
  await pair.getByText('Gerät entfernen').click()
  await pair.getByText('0 von 3 Geräten gekoppelt').waitFor()
  await second.close()
  await page.locator('[data-config="theme"][value="dark"]').check()
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  // Browser-only imports are retired (Webkonto only). Import flows: tests/webkonto.cjs and backend tests.
  const heights=await page.evaluate(async()=>{
   const old=window.fetch,requests=[]
   window.fetch=async (url,options)=>{
    requests.push(JSON.parse(options.body))
    return new Response(JSON.stringify([[17,'GLO-30']]))
   }
   try{return [await estimateHeights([[1,2,123,null],[1,3,456,0],[1,4,678,-1]],new AbortController().signal),requests]}
   finally{window.fetch=old}
  })
  assert.deepEqual(heights,[[[1,2,123,17,'GLO-30'],[1,3,456,0],[1,4,678,-1]],[[[1,2]]]])
  assert.deepEqual(errors,[])
  console.log('PASS: mobile layout, globe (Chromium only), calendar, PNG, dark theme, pairing, heights')
 }finally{await side?.close();await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
