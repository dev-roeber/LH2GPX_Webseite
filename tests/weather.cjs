// Wetter-Vorschau mit nachgestelltem Wetterdienst: Abspielen, Schieben, Ortswechsel, Schließen, fehlende Tage, Ausfall,
// Wetterkarte mit Tagesausblick und Sonnenbogen, Schalter für die plastischen Wolken und deren Shader in WebGL.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
const H=36e5,DAY=24*H,iso=t=>new Date(t).toISOString().slice(0,10)
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const run=async(name,opts,force)=>{
   const ctx=await browser.newContext({...opts,serviceWorkers:'block',locale:'de-DE'}),page=await ctx.newPage(),errors=[],asked=[];let gone=()=>false
   page.setDefaultTimeout(60000);page.on('pageerror',e=>errors.push(e.message));if(force){page.on('console',m=>{if(m.type()==='warning'&&/shader|compile|link|wxvol/i.test(m.text()))errors.push(m.text())});await ctx.addInitScript(()=>localStorage.setItem('lh2gpx-sky','force'))}
   await ctx.route(u=>u.hostname!=='127.0.0.1',r=>r.abort())
   // Heute klar, morgen Regen mit Gewitter am Nachmittag, danach Schnee. Im Norden 20 Grad kälter.
   await page.route('**/api/v1/weather/day?**',r=>{const q=new URL(r.request().url()).searchParams,day=q.get('day'),n=Math.round((Date.parse(day)-Date.parse(iso(Date.now())))/DAY),cold=+q.get('lat')>59?20:0;asked.push(day);if(gone(n))return r.fulfill({status:502,json:{}})
    const time=Array.from({length:24},(_,i)=>day+'T'+String(i).padStart(2,'0')+':00'),f=g=>time.map((_,i)=>g(i)),code=n<1?0:n<2?63:73
    return r.fulfill({json:{time,temperature_2m:f(i=>n*2+i/4-cold),weather_code:f(i=>n===1&&i>=12&&i<16?95:code),precipitation:f(()=>n<1?0:1.5),wind_speed_10m:f(()=>12),wind_direction_10m:f(()=>225),wind_gusts_10m:f(()=>30),cloud_cover:f(()=>n<1?10:95),cloud_cover_low:f(()=>n<1?10:80),visibility:f(()=>9000)}})})
   await page.goto('http://127.0.0.1:'+server.address().port+'/#karte');await page.locator('[data-sample][aria-pressed=true]').waitFor()
   await page.evaluate(async()=>{await ready;cfg.wxConsent=true;$('#tilt').click()})
   // Wie im Menü gewählt: Nur die Auswahl selbst stößt das Zeichnen an. Ohne sie hing der Test davon ab, ob die Karte sich danach noch einmal bewegt.
   if(force){await page.waitForFunction(()=>MX.isTilted());await page.evaluate(()=>MX.styles('wetter'));await page.locator('#modal [data-sel=wxPreview]').selectOption('storm');await page.evaluate(()=>$('#modal').close());await page.waitForFunction(()=>MX.wxLevel()>0).catch(async e=>{throw Error(name+': keine plastischen Wolken, Stand '+await page.evaluate(()=>JSON.stringify({wahl:cfg.wxPreview,chip:document.querySelector('.mx-wx3')?.innerText,pitch:map.getPitch(),stufe:Tier.level(),ebene:!!map.getLayer('wxsky-cam'),versteckt:[...document.querySelectorAll('#geo canvas')].filter(c=>c.hidden).length,sichtbar:document.visibilityState}))+' '+errors,{cause:e})});await page.waitForTimeout(1500);assert.deepEqual(errors,[],name+': Shader');return ctx.close()}
   await page.waitForFunction(()=>MX.isTilted())
   // Feste helle Tageszeit in 3D: keine Nachtkarte unter Mittagshimmel
   const night=await page.evaluate(()=>MX.base());await page.evaluate(()=>{cfg.light='day';MX.apply3D()});assert.notEqual(await page.evaluate(()=>MX.base()),'night',name+': Mittag auf heller Karte');await page.evaluate(()=>{cfg.light='auto';MX.apply3D()});assert.equal(await page.evaluate(()=>MX.base()),night)
   // Wetterkarte: Sonnenbogen, Ausblick über mehrere Tage, Knopf zur Vorschau
   await page.evaluate(()=>MX.weather(null,true));await page.locator('#wxCard .wx-arc').waitFor();await page.waitForFunction(()=>document.querySelectorAll('#wxCard .wx-days:not([hidden])>*').length>=3)
   // Abends bleiben vom Tag weniger als 6 Stunden, dann beginnt der Ausblick mit morgen.
   const [days,hour]=await page.evaluate(()=>[document.querySelector('#wxCard .wx-days').textContent,new Date().getHours()]);if(hour!==18)assert.equal(/Heute/.test(days),hour<18,name+': Tagesausblick um '+hour+' Uhr: '+days)
   // Kleiner Schubs an der Karte: Der Ausblick bleibt stehen, ohne kurz zu verschwinden
   await page.evaluate(()=>{window.gap=0;const c=document.querySelector('#wxCard');new MutationObserver(()=>{if(!c.querySelector('.wx-days:not([hidden])'))gap++}).observe(c,{childList:true});const m=map.getCenter();map.jumpTo({center:[m.lng+.0005,m.lat]})});await page.waitForTimeout(1500);assert.equal(await page.evaluate(()=>gap),0,name+': Ausblick bleibt stehen')
   await page.locator('#wxCard .wx-go').click()
   assert.notEqual(await page.evaluate(()=>MX.base()),'night',name+': helle Karte, auch wenn es gerade Nacht ist')
   const bar=page.locator('.mx-cast'),now=bar.locator('.wc-now b'),info=bar.locator('.wc-now small'),range=bar.locator('input[type=range]')
   await bar.locator('.wc-temp').waitFor({state:'attached'});await page.waitForFunction(()=>MX.cast()?.set)
   assert.equal(await page.locator('#wxCard').isVisible(),false,name+': Karte zu')
   // Unter Testautomatik startet nichts von selbst; Abspielen und Anhalten
   const a=await page.evaluate(()=>MX.cast().at());await bar.locator('.wc-play').click();await page.waitForFunction(a=>MX.cast().at()>a+18e5,a);await bar.locator('.wc-play').click();const b=await page.evaluate(()=>MX.cast().at());await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>MX.cast().at()),b,name+': hält an')
   // Schieben: Uhrzeit, Werte und Sonnenlauf folgen
   const go=async t=>{await page.evaluate(k=>{const r=document.querySelector('.mx-cast input');r.value=k;r.dispatchEvent(new Event('input',{bubbles:true}))},Math.round((t-Math.floor(Date.now()/H*4)/4*H)/H*4));return info.innerText()}
   const noon=Date.parse(iso(Date.now()))+DAY+14*H;assert.match(await go(noon),/Gewitter.*1,5 mm\/h/);assert.match(await go(noon+DAY),/Schnee/);assert.match(await range.getAttribute('aria-valuetext'),/Schnee/)
   // Nachtstunden dunkeln die helle Karte ab, Tagesstunden und das Ende der Vorschau nicht
   const tone=()=>page.evaluate(()=>+(/brightness\(([\d.]+)/.exec(map.getCanvas().style.filter)?.[1]??1)),utc=t=>Math.round((t-Date.now())/H*4)/4;await page.evaluate(k=>MX.cast().set(k),utc(Date.parse(iso(Date.now()))+2*DAY));assert.ok(await tone()<.65,name+': Nacht '+await tone());await go(noon);assert.ok(await tone()>=.86,name+': Tag '+await tone());await go(noon+DAY)
   await range.focus();const k=+await range.inputValue();await page.keyboard.press('ArrowRight');assert.equal(+await range.inputValue(),k+1,name+': Pfeiltaste')
   // Neuer Ausschnitt: gleiche Stunde, anderer Ort
   const text=await now.innerText();await page.evaluate(()=>map.jumpTo({center:[10.75,60.15]}));await page.waitForFunction(()=>/^-1\d°/.test(document.querySelector('.wc-now small').textContent.replace('−','-')));assert.equal(await now.innerText(),text)
   // Die Leiste liegt frei auf der Karte und nichts ragt heraus
   const box=await page.evaluate(()=>{const g=document.querySelector('#geo').getBoundingClientRect(),c=document.querySelector('.mx-cast').getBoundingClientRect();return [c.left-g.left,g.right-c.right,innerHeight-c.bottom,document.documentElement.scrollWidth-innerWidth]});assert.ok(box.slice(0,3).every(v=>v>=0)&&box[3]<=0,name+': '+box)
   await page.keyboard.press('Escape');await bar.waitFor({state:'detached'});assert.equal(await page.evaluate(()=>!MX.cast()&&!document.querySelector('#geo').classList.contains('cast-on')),true,name+': alles zurück');assert.ok(await tone()>=.86,name+': Helligkeit zurück')
   await page.waitForFunction(()=>/°/.test(document.querySelector('.mx-wx3').innerText))
   // Fehlen Tage, endet die Vorschau vorher und sagt es
   await page.reload();await page.locator('[data-sample][aria-pressed=true]').waitFor();gone=n=>n>1;await page.evaluate(async()=>{await ready;cfg.wxConsent=true;MX.forecast()});await page.waitForFunction(()=>MX.cast()?.set)
   assert.match(await bar.locator('.wc-src').innerText(),/Weitere Tage gerade nicht abrufbar/);const end=await page.evaluate(()=>{MX.cast().set(72);return MX.cast().at()});assert.equal(iso(end),iso(Date.now()+DAY),name+': endet morgen')
   await bar.locator('.wc-x').click();await bar.waitFor({state:'detached'})
   // Ganz ohne Wetter: Hinweis statt leerer Leiste
   await page.reload();await page.locator('[data-sample][aria-pressed=true]').waitFor();gone=()=>true
   // Der Hinweis steht nur 5 s da. Auf einem langsamen Rechner kann er zwischen zwei Blicken des Tests schon wieder weg sein, deshalb wird er mitgeschrieben.
   await page.evaluate(async()=>{await ready;window.said=[];const t=document.querySelector('#toast');new MutationObserver(()=>{if(!t.hidden)said.push(t.textContent)}).observe(t,{childList:true,attributes:true});cfg.wxConsent=true;MX.forecast()})
   await page.waitForFunction(()=>said.includes('Die Wetter-Vorschau ist gerade nicht abrufbar.')).catch(async e=>{throw Error(name+': Hinweis fehlt, gezeigt wurde '+await page.evaluate(()=>JSON.stringify([said,!!MX.cast()])),{cause:e})});assert.equal(await bar.count(),0)
   // Schalter für die plastischen Wolken
   gone=()=>false;await page.evaluate(()=>MX.styles('wetter'));await page.locator('#mxCast').waitFor();const sw=page.locator('#modal').getByText('Plastische Wolken',{exact:true});const was=await page.evaluate(()=>MX.opt('wxVol'));await sw.click();assert.equal(await page.evaluate(()=>MX.opt('wxVol')),!was)
   assert.deepEqual(errors,[],name+': Fehler auf der Seite');await ctx.close()
  }
  await Promise.all([run('desktop',{viewport:{width:1280,height:800}}),run('iphone',devices['iPhone 13'])])
  // Die Wolken rechnet hier der Prozessor. Neben zwei anderen 3D-Karten kam der Shader auf GitHub nicht immer in 60 s an die Reihe.
  await run('Shader',{viewport:{width:480,height:360}},true)
  console.log('PASS: Wetter-Vorschau (Abspielen, Schieben, Ortswechsel, fehlende Tage, Ausfall), Tagesausblick, plastische Wolken')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
