const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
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
  browser=await chromium.launch({headless:true,executablePath:process.env.LH2GPX_CHROMIUM||undefined,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const ctx=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true})
  const page=await ctx.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  const url='http://127.0.0.1:'+server.address().port
  await page.goto(url);await page.locator('#side .hero').waitFor()
  await page.locator('#atlasMap').click();await page.locator('#atlasCanvas').waitFor()
  await page.waitForFunction(()=>document.querySelector('#atlasInfo').textContent.includes('Liniensegmente'))
  await page.locator('#atlasSpin').click();await page.locator('#atlasIn').click();await page.locator('#close').click()
  await page.locator('nav a[href="#statistik"]').click()
  await page.locator('.calendar-viz').waitFor();assert.ok(await page.locator('.calendar-cell').count()>=365)
  await page.locator('nav a[href="#mehr"]').click()
  await page.locator('[data-config="theme"]').selectOption('dark')
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  await page.locator('header [data-action="import"]').click()
  const rows=[{latitudeE7:530000000,longitudeE7:80000000,timestampMs:'1760000000000'},{latitudeE7:530000010,longitudeE7:80000010,timestampMs:'1760000002000'}]
  await page.locator('#files').setInputFiles({name:'Records.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({locations:rows}))})
  await page.locator('#merge').waitFor({timeout:20000});await page.locator('#merge').click()
  await page.waitForFunction(()=>records.length===1)
  await page.locator('nav a[href="#mehr"]').click()
  await page.locator('#backup').click();await page.locator('#backupPass').fill('browser-test-passphrase')
  const download=page.waitForEvent('download');await page.locator('#backupSave').click();const dl=await download
  assert.equal(dl.suggestedFilename(),'LH2GPX-Sicherung.json')
  const path=await dl.path();const encrypted=JSON.parse(await readFile(path,'utf8'));assert.equal(encrypted.format,'lh2gpx-encrypted')
  await page.locator('#backupFile').setInputFiles(path);await page.locator('#backupRestore').click();await page.waitForFunction(()=>!document.querySelector('#modal').open)
  assert.equal(await page.evaluate(()=>records.length),1)
  await page.reload();await page.waitForFunction(()=>records.length===1);assert.equal(await page.locator('html').getAttribute('data-theme'),'dark')
  await page.goto(url+'/tour.html#tour');await page.locator('#trailname').waitFor()
  await page.waitForFunction(()=>document.querySelector('#trailname').textContent.length>0)
  await page.locator('#orbit').click();await page.locator('#orbit').click()
  const xml='<gpx version="1.1" xmlns="http://www.topografix.com/GPX/1/1"><trk><trkseg><trkpt lat="53" lon="8"/><trkpt lat="53.001" lon="8.001"/></trkseg></trk></gpx>'
  await page.locator('#gpx').setInputFiles({name:'route.gpx',mimeType:'application/gpx+xml',buffer:Buffer.from(xml)})
  await page.waitForFunction(()=>document.querySelector('#result').textContent.includes('Punkte eingelesen'))
  await page.goto(url+'/entdecken.html#tour');await page.waitForURL('**/tour.html#tour')
  await page.goto(url+'/entdecken.html#faq');await page.waitForURL('**/#mehr')
  assert.deepEqual(errors,[])
  console.log('PASS: mobile layout, WebGL globe, calendar, dark theme, JSON import, encrypted backup + restore, persistence, independent terrain lab, legacy redirects')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
