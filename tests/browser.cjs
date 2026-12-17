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
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const isWebKit=process.env.LH2GPX_BROWSER==='webkit'
  browser=await (isWebKit?webkit:chromium).launch({headless:true,executablePath:(isWebKit?process.env.LH2GPX_WEBKIT:process.env.LH2GPX_CHROMIUM)||undefined,...(!isWebKit?{args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})})
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true})
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  const url='http://127.0.0.1:'+server.address().port
  await page.goto(url);await page.locator('#side .hero').waitFor()
  if(!isWebKit){await page.locator('#atlasMap').click();await page.locator('#atlasCanvas').waitFor()
  await page.waitForFunction(()=>document.querySelector('#atlasInfo').textContent.includes('Liniensegmente'))
  await page.locator('#atlasSpin').click();await page.locator('#atlasIn').click();await page.locator('#close').click()}
  await page.locator('nav a[href="#statistik"]').click()
  await page.locator('.calendar-viz').waitFor();assert.ok(await page.locator('.calendar-cell').count()>=365)
  const png=page.waitForEvent('download');await page.locator('#storyImage').click();assert.match((await png).suggestedFilename(),/\.png$/)
  await page.locator('nav a[href="#mehr"]').click()
  assert.equal(await page.locator('#mdCount').innerText(),'0')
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
  const pair=await ctx.newPage()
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
    if(path.endsWith('/devices/1')&&opts.method==='DELETE')window.revoked=true
    return Response.json({devices:window.confirmed&&!window.revoked?[[1,'Testgerät',false,0]]:[],pending:window.confirmed?[]:[['abc','Testgerät']]})
   }
  })
  pair.on('dialog',d=>d.accept())
  await pair.goto(url+'/#mehr')
  await pair.locator('#mdTracker').click()
  await pair.getByText('Erneut anmelden',{exact:true}).click()
  await pair.locator('#user').fill('test@example.org')
  await pair.locator('#password').fill('synthetic-only')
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
  await pair.getByText('Gerät entfernen').click()
  await pair.getByText('0 von 3 Geräten gekoppelt').waitFor()
  await pair.close()
  await page.locator('[data-config="theme"]').selectOption('dark')
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  await page.locator('header [data-action="import"]').click()
  const rows=[{latitudeE7:530000000,longitudeE7:80000000,timestampMs:'1760000000000'},{latitudeE7:530000010,longitudeE7:80000010,timestampMs:'1760000002000'}]
  await page.locator('#files').setInputFiles({name:'Records.json',mimeType:'application/json',buffer:Buffer.concat([Buffer.alloc(4*1024*1024-20,32),Buffer.from(JSON.stringify({locations:rows}))])})
  assert.equal(await page.locator('#files').inputValue(),'')
  try{await page.locator('#merge').waitFor({timeout:30000})}catch(e){console.error('Import diagnostics:',await page.locator('#body').innerText(),errors);throw e}
  const source=await page.evaluate(()=>get(0,'journal'));assert.equal(source.kind,'chunk-source-v1');assert.equal(source.chunks,2)
  await page.locator('#merge').click()
  await page.waitForFunction(()=>records.length===1)
  // Seed the durable preview, exactly as completed import staging would.
  // Large collections of short Timeline entries are expensive to merge.
  const large=Number(process.env.LH2GPX_LARGE||12000)
  await page.evaluate(async n=>{
   const rows=[]
   for(let i=0;i<n;i++){let t=Date.UTC(2026,0,1)+i*300001
    const r=Engine.metrics(Core.record('visit',[[53+(i%100)*.0001,8,t,null]],'Synthetic '+i,'Google',t,t+1000))
    r.id='synthetic-'+String(i).padStart(8,'0');rows.push(r)}
   const packed=Engine.metrics(Core.record('track',Array.from({length:500},(_,i)=>[53,8+i*.00001,Date.UTC(2026,0,1)+i*1000,null]),'Packed test','GPX'));packed.id='packed-test'
   await tx(['pending','queued','journal'],true,o=>{
    rows.forEach(r=>o('pending').put(r,r.id));o('pending').put(summaryRow(packed),packed.id);o('queued').put(packed.pts,packed.id)
    o('journal').put({when:100,files:['synthetic.json'],i:1,ready:true,count:n+1,points:n+500,fresh:n+1,duplicates:0,similar:0,holes:0,flags:0,meta:0,ignored:0,ms:100,bytes:49073357,status:'Vorschau bereit',signatures:[]},'job')
   })
  },large)
  await page.locator('header [data-action="import"]').click()
  // Occupied lock: explicit feedback; the preview survives and can be retried.
  if(await page.evaluate(()=>!!navigator.locks)){
   await page.evaluate(()=>{window.releaseTestLock=null;return new Promise(ok=>navigator.locks.request('lh2gpx-import',()=>new Promise(release=>{window.releaseTestLock=release;ok()})))})
   await page.locator('#merge').click()
   await page.waitForFunction(()=>document.querySelector('.commit-status').textContent.includes('anderen Tab'))
   assert.equal(await page.evaluate(async()=>!!await get('job','journal')),true)
   await page.evaluate(()=>window.releaseTestLock())
  }
  await page.locator('#merge').click()
  await page.locator('.commit-status').waitFor({state:'visible'});console.log('Merge started:',large+1,'staged entries')
  await page.waitForFunction(n=>records.length===n+2,large,{timeout:Math.max(120000,large*6)})
  await page.waitForFunction(()=>!document.querySelector('#modal').open);console.log('Merge finished:',large+1,'staged entries')
  assert.equal(await page.evaluate(async()=>!!await get('job','journal')),false)
  assert.equal(await page.evaluate(async()=>(await get('packed-test','geometry')).length),500)
  // A deliberately aborted transaction must retain the old collection and preview.
  await page.evaluate(async()=>{let r=await get('packed-test','routes')
   await tx(['pending','journal'],true,o=>{o('pending').put({...r,id:'must-rollback'},'must-rollback');o('journal').put({when:99,ready:true,files:['test.json'],count:1},'job')})
   try{await commitStaged({when:99,files:['test.json']},'replace',()=>{throw Error('simulated failure')});throw Error('expected failure')}catch(e){if(e.message!=='simulated failure')throw e}
   if(!await get('packed-test','routes')||!await get('job','journal'))throw Error('atomic rollback failed')
   await commitStaged({when:99,files:['test.json']},'discard')
  })
  // Repeat with exact duplicates, keeping existing records and geometry.
  await page.evaluate(async()=>{const r=await get('packed-test','routes')
   await tx(['pending','queued','journal'],true,o=>{o('pending').put(r,r.id);o('journal').put({when:101,files:['duplicate.json'],i:1,ready:true,count:1,points:500,fresh:0,duplicates:1,similar:0,holes:0,flags:0,meta:0,ignored:0,ms:1,bytes:1,status:'Vorschau bereit',signatures:[]},'job')})})
  await page.locator('header [data-action="import"]').click();await page.locator('#merge').click()
  await page.waitForFunction(()=>!document.querySelector('#modal').open)
  assert.equal(await page.evaluate(()=>records.length),large+2)
  // Restore one record for remaining existing test expectations.
  await page.evaluate(async()=>{await tx(['routes','geometry','stats'],true,o=>{o('routes').clear();o('geometry').clear();o('stats').clear()});await reload()})
  await page.locator('header [data-action="import"]').click()
  await page.locator('#files').setInputFiles({name:'Records.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({locations:rows}))})
  await page.locator('#merge').waitFor({timeout:20000});await page.locator('#merge').click()
  await page.waitForFunction(()=>records.length===1)
  // Offline contour guard: lines checkbox must not load S3 contours while offline.
  await page.locator('#style').click()
  assert.equal(await page.locator('[data-mx="lines"]').isDisabled(),true)
  assert.equal(await page.locator('[data-mx="lines"]').isChecked(),false)
  assert.equal(await page.locator('.style-card[aria-checked=true]').getAttribute('data-base'),'local')
  assert.equal(await page.evaluate(()=>Boolean(cfg.lines)||Boolean(map.getSource('base-lines'))),false)
  await page.locator('#close').click()
  // Deutsche Bezeichnungen und Zeitraum-Auswahl
  assert.deepEqual(await page.evaluate(()=>[label({kind:'activity',name:'in passenger vehicle',mode:'in passenger vehicle'}),label({kind:'activity',name:'WALKING',mode:'WALKING'}),label({kind:'visit',name:'Unknown'}),label({kind:'visit',name:'Home'})]),['Auto','Zu Fuß','Aufenthalt','Zuhause'])
  await page.locator('#side [data-range="all"]').click()
  await page.waitForFunction(()=>cfg.range==='all'&&document.querySelector('#side [data-range="all"]')?.getAttribute('aria-pressed')==='true')
  await page.locator('#rangeCustom').click();await page.locator('#rgFrom').waitFor();await page.locator('#rgAll').click()
  // Konto-Stream hat keine Geräte-ID. Nie Punkte verschiedener Geräte verbinden.
  await page.evaluate(()=>{
   const real=window.fetch,Source=window.EventSource
   window.fetch=(url,opts)=>url==='/api/v1/devices'?Promise.resolve(Response.json({devices:[[1,'Test',true,1]]})):real(url,opts)
   window.EventSource=class {
    constructor(url){window.stream=this;this.url=url}
    close(){this.closed=true}
    send(data){this.onmessage({data:JSON.stringify(data),target:this})}
   }
   window.restoreLive=()=>{window.fetch=real;window.EventSource=Source}
  })
  await page.locator('#live').click();await page.locator('[data-src="tracker"]').click()
  await page.waitForFunction(()=>window.stream?.url==='/api/v1/live/stream')
  await page.evaluate(()=>window.stream.send(null))
  await page.getByText(/Noch kein Standort da/).waitFor()
  await page.evaluate(()=>{
   window.stream.send([new Date().toISOString(),51,9,null,null])
   window.stream.send([new Date().toISOString(),52,10,null,null])
  })
  await page.locator('.live-dot').waitFor()
  assert.equal(await page.evaluate(()=>Live.state.pts.length),1)
  await page.locator('#liveStop').click()
  assert.equal(await page.evaluate(()=>window.stream.closed&&Live.state.pts.length===0),true)
  await page.evaluate(()=>window.restoreLive())
  // Live-Modus mit Simulation: HUD, Punkt, Beenden
  await page.locator('#live').click();await page.locator('[data-src="demo"]').click()
  await page.waitForFunction(()=>Live.state.pts.length>=2&&!document.querySelector('#liveHud').hidden)
  assert.equal(await page.locator('.live-dot').count(),1)
  assert.deepEqual(await page.evaluate(()=>Live.parse({type:'FeatureCollection',features:[{type:'Feature',geometry:{type:'Point',coordinates:[8.2,53.1]},properties:{time:1760000000}}]}).map(p=>[p.lat,p.lon,p.time])),[[53.1,8.2,1760000000000]])
  await page.locator('#liveStop').click();await page.waitForFunction(()=>!Live.state.on&&document.querySelector('#liveHud').hidden)
  // Manual photo (without GPS match) must open cleanly without TypeError.
  await page.locator('nav a[href="#tage"]').click()
  const png1x1=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
  await page.locator('#pictures').setInputFiles({name:'manual.png',mimeType:'image/png',buffer:png1x1})
  await page.locator('.gallery button').first().waitFor({timeout:15000})
  await page.locator('.gallery button').first().click()
  await page.locator('#modal .bigPhoto').waitFor({timeout:10000})
  assert.match(await page.locator('#body').innerText(),/manuell/)
  await page.locator('#close').click()
  await page.locator('nav a[href="#mehr"]').click()
  await page.locator('#mdSearch').click()
  await page.locator('#mdQuery').fill('zz_unbekannt_zz')
  await page.getByText('0 Treffer',{exact:true}).waitFor()
  await page.locator('#mdReset').click()
  assert.ok(await page.locator('.md-result').count()>0)
  await page.locator('#close').click()
  await page.locator('#mdExport').click()
  await page.locator('#allGPX').waitFor()
  await page.locator('#close').click()
  await page.locator('#backup').click();await page.locator('#backupPass').fill('browser-test-passphrase')
  const download=page.waitForEvent('download');await page.locator('#backupSave').click();const dl=await download
  assert.equal(dl.suggestedFilename(),'LH2GPX-Sicherung.json')
  const path=await dl.path();const encrypted=JSON.parse(await readFile(path,'utf8'));assert.equal(encrypted.format,'lh2gpx-encrypted')
  await page.locator('#backupFile').setInputFiles(path);await page.locator('#backupRestore').click();await page.waitForFunction(()=>!document.querySelector('#modal').open)
  assert.equal(await page.evaluate(()=>records.length),1)
  // Repeated restore must deduplicate photos as well as routes.
  await page.locator('#backup').click();await page.locator('#backupPass').fill('browser-test-passphrase')
  await page.locator('#backupFile').setInputFiles(path);await page.locator('#backupRestore').click();await page.waitForFunction(()=>!document.querySelector('#modal').open)
  assert.equal(await page.evaluate(async()=>(await keys('gallery')).length),1)
  await page.reload();await page.waitForFunction(()=>records.length===1);if(page.url().endsWith('#mehr'))await page.getByText(/Wir können deinen Speicher/).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  await page.goto(url+'/tour.html#tour');await page.locator('#trailname').waitFor()
  await page.waitForFunction(()=>document.querySelector('#trailname').textContent.length>0)
  if(!isWebKit)await page.waitForFunction(()=>document.querySelector('.viewport').dataset.renderer==='webgl')
  await page.locator('#orbit').click();await page.locator('#orbit').click()
  const xml='<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="53" lon="8"/><trkpt lat="53.001" lon="8.001"/></trkseg></trk></gpx>'
  await page.locator('#gpx').setInputFiles({name:'route.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(xml)})
  await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Punkte eingelesen'))
  await page.goto(url+'/entdecken.html#tour');await page.waitForURL('**/tour.html#tour')
  await page.goto(url+'/entdecken.html#faq');await page.waitForURL('**/#mehr');await page.getByText(/Wir können deinen Speicher/).waitFor()
  await page.goto(url);await page.locator('#side').waitFor()
  await page.evaluate(()=>{
   const t=Date.UTC(2026,1,1,6)
   setupReplay(Engine.metrics(Core.record('track',Array.from({length:121},(_,i)=>[53+i*.001,8+i*.0001,t+i*60000,null]),'Zeitachse','GPX')))
  })
  await page.waitForTimeout(700)
  assert(await page.locator('#timeBody').isHidden())
  await page.locator('#foldTime').click()
  await page.locator('#seek').fill('500')
  await page.locator('#followTime').click()
  assert.equal(await page.locator('#followTime').getAttribute('aria-pressed'),'true')
  assert.equal(await page.locator('#seek').evaluate(el=>el.parentElement.style.getPropertyValue('--p')),'0.5')
  await page.locator('#foldTime').click()
  assert(await page.locator('#timeBody').isHidden())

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
  console.log('PASS: mobile layout, globe (Chromium only), calendar, PNG, dark theme, JSON import, large merge, contention, atomic rollback, duplicate merge, encrypted backup + restore, persistence, terrain lab, redirects')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
