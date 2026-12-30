// Kartenwerkzeuge mit nachgestellten Kartendiensten: Messen, Vergleichsregler, Kartenbild, Steilheit, Farben für Farbsehschwäche, Freiflug und Wissen zum Ort.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
// PNG aus einer Farbfunktion, für Kartenbild (einfarbig) und Gelände (Hang von West nach Ost)
const crc=b=>{let c=~0;for(const x of b){c^=x;for(let k=0;k<8;k++)c=c>>>1^(c&1?0xedb88320:0)}return ~c>>>0},chunk=(t,d)=>{const b=Buffer.concat([Buffer.from(t),d]),l=Buffer.alloc(4),e=Buffer.alloc(4);l.writeUInt32BE(d.length);e.writeUInt32BE(crc(b));return Buffer.concat([l,b,e])}
const png=f=>{const raw=Buffer.alloc(256*769);for(let y=0;y<256;y++)for(let x=0;x<256;x++)raw.set(f(x,y),y*769+1+x*3);const h=Buffer.alloc(13);h.writeUInt32BE(256,0);h.writeUInt32BE(256,4);h[8]=8;h[9]=2;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',h),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])}
const hill=png(x=>{const v=Math.round((32768+100+x*8)*256);return [v>>16,v>>8&255,v&255]}),blue=png(()=>[30,60,200]),green=png(()=>[60,160,60])
const F='https://tiles.openfreemap.org/',style={version:8,glyphs:F+'fonts/{fontstack}/{range}.pbf',sources:{openmaptiles:{type:'vector',url:F+'planet'}},layers:[{id:'background',type:'background',paint:{'background-color':'#dddddd'}},{id:'water',type:'fill',source:'openmaptiles','source-layer':'water',paint:{'fill-color':'#88bbee'}}]}
const pages=[{title:'Schloss Rastede',extract:'Das Schloss <img src=x onerror="window.pwned=1"> ist ein Bau.',description:'Bauwerk',coordinates:[{lat:53.02,lon:8}]},{title:'Rastede',extract:'Rastede ist eine Gemeinde.',description:'Gemeinde',coordinates:[{lat:53,lon:8.001}]}]
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const run=async(name,opts)=>{
   const ctx=await browser.newContext({...opts,serviceWorkers:'block',locale:'de-DE',acceptDownloads:true}),page=await ctx.newPage(),errors=[],wiki=[];let down=false
   page.on('pageerror',e=>errors.push(e.stack||e.message))
   await ctx.route(u=>u.hostname!=='127.0.0.1',r=>{const u=r.request().url(),headers={'access-control-allow-origin':'*'},img=body=>r.fulfill({contentType:'image/png',headers,body})
    if(u.startsWith(F+'styles/'))return r.fulfill({json:style,headers})
    if(u===F+'planet')return r.fulfill({json:{tilejson:'3.0.0',tiles:[F+'t/{z}/{x}/{y}.pbf'],minzoom:0,maxzoom:14},headers})
    if(u.startsWith(F))return r.fulfill({status:200,body:'',headers})
    if(/elevation-tiles/.test(u))return img(hill)
    if(/eox/.test(u))return img(blue)
    if(/openstreetmap\.org/.test(u))return img(green)
    if(/wikipedia/.test(u)){wiki.push(new URL(u));if(down)return r.abort();const q=new URL(u).searchParams;return r.fulfill({json:{query:{pages:q.get('titles')?[{title:q.get('titles'),extract:'Mehrere Orte.',pageprops:{disambiguation:''}}]:pages}},headers})}
    return r.abort()})
   await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
   await page.waitForFunction(()=>typeof MX==='object'&&typeof map==='object'&&!!selected&&!!replay&&!!map.getLayer('trk-casing')&&map.isStyleLoaded(),null,{timeout:30000})
   assert.equal(await page.evaluate(()=>typeof MapExtra),'undefined',name+': Werkzeuge laden erst beim Öffnen')
   const tool=async k=>{await page.evaluate(()=>document.querySelector('#mapTools').click());await page.locator('[data-mt-tool="'+k+'"]').click()}
   const jump=(c,z)=>page.evaluate(([center,zoom])=>{map.stop();map.jumpTo({center,zoom,pitch:0,bearing:0})},[c,z]),inside=async sel=>{await page.evaluate(()=>scrollTo(0,0));const b=await page.locator(sel).boundingBox(),v=page.viewportSize();assert.ok(b.x>=0&&b.x+b.width<=v.width&&b.y>=0&&b.y+b.height<=v.height,name+': '+sel+' passt ins Bild '+JSON.stringify(b))}
   /* Messen: drei Punkte, einer zurück, ohne Netz nur Entfernungen */
   await jump([8,47],13);await tool('measure');const text=()=>page.locator('[data-rt-text]').innerText()
   // Zwei schnelle Tipps: Der erste Abruf wird verworfen, der zweite braucht dieselbe Höhenkachel
   await page.evaluate(()=>Promise.all([ReliefTool.add([47.2,8.3]),ReliefTool.add([47.201,8.301])]));assert.match(await text(),/bergauf/,name+': zwei schnelle Tipps');await page.locator('[data-rt="new"]').click()
   for(const p of [[47,8],[47,8.01],[47.005,8.01]])await page.evaluate(p=>ReliefTool.add(p),p)
   await page.waitForFunction(()=>/über 3 Punkte.*bergauf/.test(document.querySelector('[data-rt-text]').textContent),null,{timeout:15000})
   const d=await page.evaluate(()=>({x:ReliefTool.data.x.at(-1),n:ReliefTool.data.list.length,corner:ReliefTool.data.list.some(p=>p[0]===47&&Math.abs(p[1]-8.01)<1e-9),h:[ReliefTool.data.ground[0],ReliefTool.data.ground.at(-1)]}))
   assert.ok(Math.abs(d.x-(758.3+556))<4&&d.corner&&d.h.every(Number.isFinite),name+': '+JSON.stringify(d));await inside('.rt-box')
   await page.locator('[data-rt="undo"]').click();await page.waitForFunction(()=>/^0,76 km Luftlinie.*bergauf/.test(document.querySelector('[data-rt-text]').textContent),null,{timeout:15000})
   await page.evaluate(()=>{cfg.online=false});await page.evaluate(()=>ReliefTool.add([47.005,8.01]));assert.match(await text(),/^1,31 km über 3 Punkte.*nur mit der Online-Karte/);await page.evaluate(()=>{cfg.online=true})
   await page.locator('[data-rt="x"]').click();assert.equal(await page.evaluate(()=>!!map.getLayer('relief-cut')),false)
   /* Steilheit: 8 m je Bildpunkt sind bei Zoom 13 rund 31° */
   await tool('slope');await page.waitForFunction(()=>map.getLayer('base-steep')&&/ab 15°/.test(document.querySelector('.mx-legend').textContent),null,{timeout:15000})
   const steep=await page.evaluate(async()=>{const im=new Image(),h=await DEM.tile(13,4278,2876);return DEM.slopes(h,DEM.metresPerPixel(47,13))[128*256+128]});assert.ok(steep>25&&steep<36,name+': '+steep)
   await tool('slope');await page.waitForFunction(()=>!map.getLayer('base-steep'))
   /* Farben */
   const col=()=>page.evaluate(()=>JSON.stringify(map.getPaintProperty('trk','line-color'))),old=await col();await page.evaluate(()=>MX.styles('karte'));await page.locator('[data-mx="safeColors"]').evaluate(e=>e.click());await page.waitForFunction(o=>JSON.stringify(map.getPaintProperty('trk','line-color'))!==o,old)
   assert.match(await page.locator('.mx-radar-bar').evaluate(e=>e.style.background),/191, 227, 255/);await page.evaluate(()=>document.querySelector('#modal').close())
   /* Vergleichsregler: rechts liegt das Satellitenbild, links nicht. Beide Karten bleiben gleich ausgerichtet. */
   await tool('slider');await page.waitForFunction(()=>typeof MapExtra==='object'&&MapExtra.right?.isStyleLoaded()&&MapExtra.right.getLayer('base-r'),null,{timeout:20000});await inside('.sl-head')
   await page.evaluate(()=>map.jumpTo({center:[8.2,53.1],zoom:11,bearing:20}));assert.deepEqual(await page.evaluate(()=>{const f=m=>[m.getZoom(),m.getBearing(),+m.getCenter().lng.toFixed(6)];return JSON.stringify(f(map))===JSON.stringify(f(MapExtra.right))}),true,name+': gleiche Ansicht')
   assert.ok(await page.evaluate(()=>!!MapExtra.right.getLayer('trk')),name+': Wege auch rechts')
   await page.locator('.sl-line').focus();for(let i=0;i<5;i++)await page.keyboard.press('PageDown');assert.equal(await page.locator('.sl-line').getAttribute('aria-valuenow'),'3');await page.keyboard.press('End');assert.equal(await page.locator('.sl-line').getAttribute('aria-valuenow'),'97')
   {const b=await page.locator('.sl-line i').boundingBox();await page.mouse.move(b.x+10,b.y+22);await page.mouse.down();const m=await page.locator('#map').boundingBox();await page.mouse.move(m.x+m.width*.3,b.y+22,{steps:4});await page.mouse.up();assert.ok(Math.abs(await page.locator('.sl-line').getAttribute('aria-valuenow')-30)<3,name+': Ziehen')}
   /* Kartenbild mit beiden Hälften */
   await page.waitForFunction(()=>MapExtra.right.areTilesLoaded(),null,{timeout:15000});await page.waitForTimeout(400)
   const pic=await page.evaluate(async()=>{const {blob,w,h}=await MapExtra.picture(),b=await createImageBitmap(blob),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(b,0,0);const cv=map.getCanvas(),p=x=>[...g.getImageData(Math.round(w*x),Math.round(cv.height*.93),1,1).data].slice(0,3);return {left:p(.1),right:p(.9),more:h-cv.height}})
   assert.ok(pic.right[2]>pic.right[0]+80,name+': rechts Satellit '+JSON.stringify(pic));assert.ok(!(pic.left[2]>pic.left[0]+80),name+': links Karte '+JSON.stringify(pic));assert.ok(pic.more>15,name+': Quellenangabe')
   /* Jahre: eigene Wege treten zurück und kommen wieder */
   {await page.locator('[data-sl="mode"]').selectOption('year');await page.waitForFunction(()=>map.getLayer('slide-year-line')&&MapExtra.right.getLayer?.('slide-year-line'),null,{timeout:20000})
    assert.equal(await page.evaluate(()=>map.getLayoutProperty('trk','visibility')),'none');assert.equal(await page.evaluate(()=>!!MapExtra.right.getLayer('trk')),false)}
   await page.locator('.sl-head button').click();assert.deepEqual(await page.evaluate(()=>[!!document.querySelector('.sl-pane'),!!map.getLayer('slide-year-line'),map.getLayoutProperty('trk','visibility')||'visible',MapExtra.active]),[false,false,'visible',''])
   await tool('shot');const dl=page.waitForEvent('download');await page.locator('.ui-sheet').getByRole('button',{name:'Speichern'}).click();assert.match((await dl).suggestedFilename(),/^lh2gpx-karte-\d{4}-\d\d-\d\d\.png$/);await page.locator('.ui-sheet').getByRole('button',{name:'Schließen'}).click()
   /* Freiflug: W fliegt vorwärts, Gamepad dreht, Esc beendet */
   await page.evaluate(()=>{window.pads=[];Object.defineProperty(navigator,'getGamepads',{value:()=>window.pads,configurable:true})})
   await tool('fly');await page.locator('.fl-box').waitFor();await inside('.fl-box');await page.waitForFunction(()=>MX.isTilted()&&!map.isMoving(),null,{timeout:20000})
   const cam=()=>page.evaluate(()=>[map.getCenter().lat,map.getCenter().lng,map.getBearing()]),c0=await cam()
   assert.equal(await page.evaluate(()=>settle),0,name+': Nach einem eigenen Ziel rückt die Karte nicht mehr auf den Weg zurück')
   await page.keyboard.down('KeyW');await page.waitForFunction(c=>Math.hypot(map.getCenter().lat-c[0],map.getCenter().lng-c[1])>.0005,c0,{timeout:15000});await page.keyboard.up('KeyW')
   await page.evaluate(()=>{window.pads=[{connected:true,axes:[0,0,1,0],buttons:Array.from({length:17},()=>({value:0}))}]});const turns=async what=>{const b=(await cam())[2];await page.waitForFunction(b=>Math.abs(map.getBearing()-b)>2,b,{timeout:15000}).catch(async e=>{throw Error(name+': '+what+' '+JSON.stringify([errors,await page.evaluate(()=>[map.isMoving(),map.getBearing(),document.hidden,MapExtra.active,document.querySelector('.fl-box')?.innerText])]),{cause:e})})};await turns('Gamepad dreht nicht')
   // Ein einzelner Fehler beim Bewegen der Karte beendet den Flug nicht
   await page.evaluate(()=>map.once('move',()=>{throw Error('Testfehler')}));await page.waitForFunction(()=>!map._oneTimeListeners?.move?.length);await turns('Flug steht nach einem Fehler');assert.deepEqual(errors.splice(0).filter(m=>!/Testfehler/.test(m)),[]);assert.match(await page.locator('.fl-pad').innerText(),/Gamepad verbunden/)
   await page.evaluate(()=>{window.pads=[]});await page.keyboard.press('Escape');await page.locator('.fl-box').waitFor({state:'detached'});assert.ok(await page.evaluate(()=>map.keyboard.isEnabled()))
   /* Wissen zum Ort: Wikipedia erst nach dem Tipp, mehrdeutige Namen zählen nicht, fremdes HTML bleibt Text */
   await page.evaluate(()=>MX.setTilt(false));await page.waitForFunction(()=>!map.isMoving());await jump([8,53],11)
   await page.evaluate(()=>MapTools.use('wiki',{lat:53,lon:8,name:'Rastede',ask:true}));const ask=page.locator('.wk').getByRole('button',{name:'Wissen zum Ort'});await ask.waitFor();assert.equal(await page.locator('.wk-top b').innerText(),'Rastede');assert.equal(wiki.length,0,name+': kein Abruf vor dem Tipp')
   await ask.click();await page.locator('.wk [role=status] p').first().waitFor();await inside('.wk');assert.equal(await page.locator('.wk-top b').innerText(),'Rastede');assert.match(await page.locator('.wk').innerText(),/Gemeinde[\s\S]*Weiterlesen[\s\S]*CC BY-SA/);assert.equal(wiki.length,2);assert.equal(wiki[1].searchParams.get('ggscoord'),'53.000|8.000')
   await page.locator('[data-wk]').first().click();assert.equal(await page.locator('.wk img').count(),0);assert.equal(await page.evaluate(()=>window.pwned),undefined)
   down=true;await tool('wiki');await page.waitForFunction(()=>/nicht erreichbar/.test(document.querySelector('.wk')?.textContent||''))
   assert.deepEqual(errors,[],name+': Fehler auf der Seite');await ctx.close()
  }
  await Promise.all([run('desktop',{viewport:{width:1280,height:800}}),run('iphone',devices['iPhone 13'])])
  console.log('PASS: Kartenwerkzeuge (Messen, Regler, Bild, Steilheit, Farben, Freiflug, Wissen zum Ort)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
