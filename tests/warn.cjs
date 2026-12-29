// Wetterwarnungen mit nachgestelltem Wetterdienst: zwei Warnungen in der Kartenmitte, eine daneben.
// Geprüft: Zeile, voller Text, Flächen, Ortswechsel, Einklappen, Zusammenspiel mit dem Radar, Ausfall und Datenschutz.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
const iso=h=>new Date(Date.now()+h*36e5).toISOString(),box=(a,b,c,d)=>[[[a,b],[c,b],[c,d],[a,d],[a,b]]]
const f=(EVENT,SEVERITY,a,b,ring,o={})=>({type:'Feature',properties:{IDENTIFIER:EVENT,EVENT,SEVERITY,STATUS:'Actual',MSGTYPE:'Alert',ONSET:iso(a),EXPIRES:iso(b),ALTITUDE:0,CEILING:9842.5197,DESCRIPTION:'Es treten Böen auf. <img src=x onerror="window.pwned=1">',INSTRUCTION:'Gegenstände sichern.',...o},geometry:{type:'MultiPolygon',coordinates:[ring]}})
const land={type:'FeatureCollection',features:[f('WINDBÖEN','Minor',-2,30,box(7.5,52.7,8.5,53.3)),f('SCHWERE STURMBÖEN','Severe',-1,5,box(7.8,52.9,8.2,53.1)),f('FROST','Minor',-1,5,box(9,52.7,9.5,53.3))]}
const dot=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==','base64')
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const run=async(name,opts)=>{
   const ctx=await browser.newContext({...opts,serviceWorkers:'block',locale:'de-DE'}),page=await ctx.newPage(),errors=[],asked=[];let down=false
   page.on('pageerror',e=>errors.push(e.message))
   await ctx.route(u=>u.hostname!=='127.0.0.1',r=>{const u=r.request().url(),headers={'access-control-allow-origin':'*'};if(!/maps\.dwd\.de/.test(u))return r.abort()
    if(!/WFS/.test(u))return r.fulfill({contentType:'image/png',headers,body:dot})
    asked.push(u);if(down)return r.fulfill({status:503,headers,body:''})
    return r.fulfill({contentType:'application/json',headers,body:JSON.stringify(/Gemeinden/.test(u)?land:{type:'FeatureCollection',features:[]})})})
   await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
   await page.waitForFunction(()=>typeof MX==='object'&&typeof map==='object'&&!!selected&&!!replay,null,{timeout:20000})
   const jump=c=>page.evaluate(center=>{map.stop();map.jumpTo({center,zoom:10,pitch:0,bearing:0})},c),head=re=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('.wn-head').textContent)&&!document.querySelector('.mx-warn').hidden,re,{timeout:15000})
   // Die schwerste Warnung steht vorn
   await jump([8,53]);await head('^Schwere Sturmböen \\+1bis ')
   assert.equal(await page.locator('.mx-warn').getAttribute('data-level'),'3')
   assert.ok(await page.evaluate(()=>!!map.getLayer('warn-fill')&&!!map.getLayer('warn-line')),name+': Flächen auf der Karte')
   // Der Kartenstil darf die Flächen nicht verdecken
   await page.evaluate(()=>MX.mapBase(true));await page.waitForTimeout(1500)
   const order=await page.evaluate(()=>map.getStyle().layers.map(l=>l.id));if(order.includes('radar'))assert.ok(order.indexOf('warn-fill')<order.indexOf('radar'),name+': unter dem Regen')
   assert.ok(order.indexOf('warn-fill')>order.findLastIndex(i=>/^base-/.test(i)&&!/label|text|poi/.test(i)),name+': über der Grundkarte '+order.slice(0,30))
   assert.equal(asked.length,3,name+': ein Abruf je Ebene');assert.ok(asked.every(u=>!/bbox|cql|filter/i.test(u)),name+': Ort bleibt auf dem Gerät')
   // Ausklappen: voller Text, kein fremdes HTML
   await page.locator('.wn-head').click();assert.equal(await page.locator('.wn-item').count(),2)
   assert.match(await page.locator('.wn-body').innerText(),/Unwetterwarnung · Stufe 3 von 4[\s\S]*Gegenstände sichern[\s\S]*Deutscher Wetterdienst, Stand/)
   assert.equal(await page.locator('.wn-body img').count(),0)
   const fits=async()=>{const b=await page.locator('.mx-warn').boundingBox(),v=page.viewportSize();assert.ok(b.x>=0&&b.x+b.width<=v.width&&b.y+b.height<=v.height,name+': passt ins Bild '+JSON.stringify(b))};await fits()
   // Radar und Warnungen: nie übereinander, nur eine Leiste offen
   await page.waitForFunction(()=>!document.querySelector('.mx-radar').hidden)
   const apart=async()=>{const a=await page.locator('.mx-radar').boundingBox(),b=await page.locator('.mx-warn').boundingBox();assert.ok(a.y+a.height<=b.y||a.x+a.width<=b.x,name+': Radar und Warnung überlappen')}
   await page.waitForTimeout(200);await apart()
   // Auf dem Handy steht das Radar kurz gefasst als runder Knopf in der Zeile, sobald nichts offen ist.
   const radar=async()=>{if(await page.locator('.mx-duo').isVisible())await page.locator('.mx-duo').click();else await page.locator('.rd-head').click()}
   // Auch während des Nachrückens darf sich nichts überdecken: jedes Bild prüfen, nicht nur das Ende.
   await page.evaluate(()=>{window.hits=0;window.watching=true;const r=s=>document.querySelector(s).getBoundingClientRect(),step=()=>{const a=r('.mx-radar'),b=r('.mx-warn');if(a.width&&b.width&&a.right>b.left+.5&&b.right>a.left+.5&&a.bottom>b.top+.5&&b.bottom>a.top+.5)hits++;if(watching)requestAnimationFrame(step)};requestAnimationFrame(step)})
   await radar();await page.waitForTimeout(200);assert.equal(await page.locator('.wn-body').isVisible(),false);await apart()
   await page.locator('.wn-head').click();await page.waitForTimeout(200);assert.equal(await page.locator('.rd-body').isVisible(),false);await page.locator('.wn-head').click();await page.waitForTimeout(400)
   assert.equal(await page.evaluate(()=>{watching=false;return hits}),0,name+': Radar und Warnung überdecken sich beim Nachrücken')
   // Andere Orte: Schwenken fragt nicht neu
   await jump([8.6,53]);await head('^Keine Warnung in der KartenmitteWarngebiete');assert.equal(await page.locator('.mx-warn').getAttribute('data-level'),'0')
   await jump([9.2,53]);await head('^Frostbis ')
   await jump([12,51]);await page.waitForFunction(()=>document.querySelector('.mx-warn').hidden)
   assert.equal(asked.length,3,name+': Schwenken lädt nichts neu')
   // Einklappen
   await jump([8,53]);await head('Sturmböen');if(!await page.locator('.mx-warn .mx-fold').isVisible())await page.locator('.wn-head').click();await page.locator('.mx-warn .mx-fold').click();assert.ok((await page.locator('.mx-warn').boundingBox()).width<=46,name+': eingeklappt')
   await page.locator('.mx-warn .mx-fold').click();assert.ok(await page.locator('.wn-head').isVisible())
   // Aus und wieder an
   await page.evaluate(()=>{cfg.warnings=false;MX.warn.refresh()});assert.equal(await page.evaluate(()=>!!map.getLayer('warn-fill')||!document.querySelector('.mx-warn').hidden),false)
   await page.evaluate(()=>{cfg.warnings=true;MX.warn.refresh()});await head('Sturmböen')
   assert.deepEqual(errors,[],name+': Fehler auf der Seite')
   // Ausfall von Anfang an: ehrlicher Hinweis statt „keine Warnung“
   down=true;asked.length=0;await page.reload();await page.waitForFunction(()=>typeof MX==='object'&&!!selected&&!!replay,null,{timeout:20000})
   await jump([8,53]);await head('Gerade nicht abrufbar');await page.locator('.wn-head').click();assert.match(await page.locator('.wn-body').innerText(),/heißt nicht, dass es keine Warnungen gibt/)
   await jump([8.1,53]);await page.waitForTimeout(800);assert.equal(asked.length,3,name+': keine Endlosabrufe')
   assert.deepEqual(errors,[],name+': Fehler auf der Seite');await ctx.close()
  }
  await Promise.all([run('desktop',{viewport:{width:1440,height:900}}),run('iphone',devices['iPhone 13'])])
  console.log('PASS: Wetterwarnungen (Ort, Text, Flächen, Einklappen, Radar, Ausfall)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
