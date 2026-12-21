// Smoke test: guest start page without page errors, also when mapx.js loads late
// (regression: "mapBase is not defined" left the desktop map empty), and a header that fits on phones.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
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
   const mapBox=await lp.locator('#landing [data-lp-map]').boundingBox()
   assert.ok(mapBox&&mapBox.height>200,name+': hero map has real height ('+(mapBox?.height||0)+'px)')
   assert.ok(!(await lp.locator('body > header').isVisible()),name+': app header hidden on landing')
   await lp.evaluate(()=>document.querySelectorAll('#landing a[href="#karte"]')[1].click())
   await lp.locator('body > header').waitFor({timeout:15000})
   assert.deepEqual(lerr,[],name+': landing page errors')
   await lc.close()
  }
  // 320px Login-Überlauf-Check (R10)
  const mc=await browser.newContext({viewport:{width:320,height:568}}),mp=await mc.newPage(),merr=[]
  mp.on('pageerror',e=>merr.push(e.message))
  await mp.goto('http://127.0.0.1:'+server.address().port+'/login.html')
  await mp.locator('#loginCard').waitFor({timeout:15000})
  const loginOver=await mp.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)
  assert.deepEqual(merr,[],'login320: page errors')
  assert.ok(loginOver<=2,'login320: overflows by '+loginOver+' px')
  await mc.close()
  console.log('PASS: smoke (no page errors, late mapx.js, header fits, landing, login320)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
