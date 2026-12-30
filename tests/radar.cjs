// Regenradar mit nachgestelltem Wetterdienst: ein Regengebiet zieht mit bekanntem Tempo nach Osten, dazu ein Gewitter.
// Geprüft: wenig Abrufe, richtige Uhrzeit, Klartext, Vorhersage, Regler, Film, Wegzeit, Blitze, Ausfall und 3D-Gelände.
const {chromium,devices}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),{deflateSync,crc32}=require('node:zlib'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
// Europa: Regen (Radius 25 km Kartenmaß) steht über Paris. Zeiten auf dem Server: drei Stunden, alle zehn Minuten.
const EU={x:-4096e3,y:11264e3},PX=2.35*Math.PI/180*6378137,PY=6378137*Math.log(Math.tan(Math.PI/4+48.85*Math.PI/360)),euNow=Math.floor((Date.now()-4*6e4)/3e5)*5
const euTimes=[...Array(19).keys()].map(i=>Math.floor(euNow/10)*10-180+i*10).concat(euNow%10?[euNow]:[]);// Je Gerät ein eigener Schalter: Beide laufen nebeneinander, sonst schaltet das schnellere dem anderen das Europabild ab.
const EUS={desktop:{up:false,trip:false,world:false,asked:[],old:[]},iphone:{up:false,trip:false,world:false,asked:[],old:[]}}
function europe(path){
 if(path.endsWith('index.json'))return ['application/json',JSON.stringify({times:euTimes})]
 const [,t,file]=path.match(/radar\/(\d+)\/(\w+)/),wide=file==='eu',m=wide?8000:1600,w=wide?1216:160,h=wide?960:160,n=+file
 if(!euTimes.includes(+t))return
 const c=n%38,r=n/38|0,at=(c,r)=>{const a=EU.x+c*256e3,b=EU.y-r*256e3,X=Math.max(a,Math.min(a+256e3,PX)),Y=Math.min(b,Math.max(b-256e3,PY));return Math.hypot(X-PX,Y-PY)<26e3}
 if(file==='map')return ['text/plain',[...Array(1140).keys()].map(i=>i%38<12?'-':at(i%38,i/38|0)?'1':'0').join('')]
 const d=Buffer.alloc(w*h*4),x0=wide?EU.x:EU.x+c*256e3,y0=wide?EU.y:EU.y-r*256e3
 for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++,i+=4){const v=Math.hypot(x0+(x+.5)*m-PX,y0-(y+.5)*m-PY)<25e3?7*17:0;d[i]=d[i+1]=d[i+2]=v;d[i+3]=255}
 return ['image/png',png(w,h,d)]
}
// Welt: Über Sydney schätzt der Satellit Schnee, sonst ist es trocken. Das Wettermodell sagt überall Schnee voraus, das Archiv überall starken Regen.
const SYD=[151.2,-33.87],G=2*Math.PI*6378137/128,sydC=Math.floor((SYD[0]/360+.5)*128),sydR=Math.floor((64-24)-6378137*Math.log(Math.tan(Math.PI/4+SYD[1]*Math.PI/360))/G)
const hour0=Math.floor(euNow/60)*60,flat=(w,h,f)=>['image/png',png(w,h,Buffer.from(Array.from({length:w*h},(_,i)=>f(i/w|0))),1)]
function world(path){
 if(path.endsWith('index.json'))return ['application/json',JSON.stringify({times:euTimes,de:[],model:{run:7,hours:[...Array(12).keys()].map(i=>hour0-120+i*60)}})]
 if(/world\/m\/7\/\d+-\d+\.png$/.test(path))return flat(181,362,y=>y<181?80:3)
 if(path.endsWith('/map'))return ['text/plain',[...Array(9216).keys()].map(i=>i===sydR*128+sydC?'1':'D').join('')+'\n'+'D'.repeat(144)]
 if(path.endsWith('/f'+(sydR*128+sydC)+'.png'))return flat(128,128,()=>7|3<<4|128)
}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(/^\/geo\/radar\//.test(u.pathname)){const e=EUS[/iPhone/.test(req.headers['user-agent'])?'iphone':'desktop'];e.asked.push(u.pathname);const trip=e.trip&&u.pathname.includes('/'+euTimes[8]+'/')&&u.pathname.endsWith('.png'),a=e.up&&!trip&&europe(u.pathname);if(trip)e.trip=false;if(!a){res.statusCode=404;return res.end('')}res.setHeader('content-type',a[0]);return res.end(a[1])}
 const me=EUS[/iPhone/.test(req.headers['user-agent'])?'iphone':'desktop'],a=/^\/geo\/world\//.test(u.pathname)&&me.world&&world(u.pathname);if(a){res.setHeader('content-type',a[0]);return res.end(a[1])}
 if(u.pathname==='/api/v1/weather/day'&&u.searchParams.has('rain')){me.old.push(u.search);const a=flat(256,256,()=>10|128);res.setHeader('content-type',a[0]);return res.end(a[1])}
 if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
// n: 4 Farbe mit Deckkraft, 1 Graustufen wie die Bilder des eigenen Servers
function png(w,h,px,n=4){
 const raw=Buffer.alloc((w*n+1)*h);for(let y=0;y<h;y++)px.copy(raw,y*(w*n+1)+1,y*w*n,(y+1)*w*n)
 const part=(t,d)=>{const b=Buffer.alloc(12+d.length);b.writeUInt32BE(d.length);b.write(t,4,'latin1');d.copy(b,8);b.writeUInt32BE(crc32(b.subarray(4,8+d.length)),8+d.length);return b}
 const head=Buffer.alloc(13);head.writeUInt32BE(w);head.writeUInt32BE(h,4);head[8]=8;head[9]=n===4?6:0
 return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),part('IHDR',head),part('IDAT',deflateSync(raw)),part('IEND',Buffer.alloc(0))])
}
// Mitte der Karte: 53° N, 8° O. Der Regen (Radius 25 km Kartenmaß) kommt von Westen und ist in 60 min über der Mitte.
const R=6378137,CX=8*Math.PI/180*R,CY=R*Math.log(Math.tan(Math.PI/4+53*Math.PI/360)),PACE=64e3/36e5
const now0=Date.now()
function sky(url){
 const q=new URL(url).searchParams,w=+q.get('width'),h=+q.get('height'),[x0,y0,x1,y1]=q.get('bbox').split(',').map(Number),t=Date.parse(q.get('time')),d=Buffer.alloc(w*h*4),bolt=/Blitz/.test(q.get('layers'))
 const rx=CX+(t-now0-36e5)*PACE,set=(i,c,a)=>{d[i]=c[0];d[i+1]=c[1];d[i+2]=c[2];d[i+3]=a}
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const X=x0+(x+.5)/w*(x1-x0),Y=y1-(y+.5)/h*(y1-y0),i=(y*w+x)*4
  if(bolt){if(Math.hypot(X-CX,Y-CY-33e3)<3e3)set(i,[223,252,38],255);continue}
  const r=Math.hypot(X-rx,Y-CY);if(r<12e3)set(i,[255,255,1],255);else if(r<25e3)set(i,[77,179,27],255)}
 return png(w,h,d)
}
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const run=async(name,opts)=>{
   const ctx=await browser.newContext({...opts,serviceWorkers:'block',locale:'de-DE'}),page=await ctx.newPage(),errors=[],asked=[],eu=EUS[name];let down=false
   page.on('pageerror',e=>errors.push(e.message))
   // Safari verändert ausgelesene Bildpunkte zum Schutz vor Wiedererkennung um eine Stufe. Das darf keine falsche Niederschlagsart ergeben.
   if(name==='iphone')await page.addInitScript(()=>{const f=CanvasRenderingContext2D.prototype.getImageData;CanvasRenderingContext2D.prototype.getImageData=function(...a){const q=f.apply(this,a),d=q.data;for(let i=0;i<d.length;i+=4)if(d[i+3])for(let c=0;c<3;c++)d[i+c]+=(i/4*7+c)%3-1;return q}})
   await ctx.route(u=>u.hostname!=='127.0.0.1',r=>{const u=r.request().url();if(!/maps\.dwd\.de/.test(u))return r.abort()
    if(/WFS/.test(u))return r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'{"type":"FeatureCollection","features":[]}'}) // Wetterwarnungen: tests/warn.cjs
    asked.push(u);return down?r.fulfill({status:503,body:''}):r.fulfill({contentType:'image/png',headers:{'access-control-allow-origin':'*'},body:sky(u)})})
   await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
   await page.waitForFunction(()=>typeof MX==='object'&&typeof map==='object'&&!!selected&&!!replay,null,{timeout:20000})
   const ask=n=>asked.filter(u=>u.includes('Niederschlagsradar')).length,text=()=>page.locator('.rd-head').innerText()
   await page.evaluate(()=>{map.stop();map.jumpTo({center:[8,53],zoom:10,pitch:0,bearing:0})})
   await page.waitForFunction(()=>/Regen in etwa/.test(document.querySelector('.rd-head').textContent)&&MX.radar.state.frames>=13,null,{timeout:20000})
   // Jetzt statt Wegzeit, obwohl ein alter Weg gewählt ist
   const head=await text(),shown=await page.evaluate(()=>MX.radar.state.shown)
   assert.ok(Math.abs(shown-Date.now())<6*6e4,name+': zeigt jetzt, nicht die Zeit des Wegs')
   assert.match(head,/^Regen jetzt \d\d:\d\d Uhr/)
   const min=+head.match(/in etwa (\d+) Min/)[1];assert.ok(min>=25&&min<=50,name+': Regen in '+min+' min statt etwa 37')
   assert.ok(ask()<=30,name+': '+ask()+' Radarbilder für die erste Ansicht')
   // Schwenken in der Umgebung lädt nichts nach
   // Alle fünf Minuten beginnt ein neuer Messlauf, dann lädt die Vorhersage zu Recht neu. Diesen Wechsel abwarten, damit er nicht in die Messung fällt.
   // Der Abstand zählt nach dem Beruhigen: auf langsamen Rechnern dauert das länger als der Puffer.
   // Die Seite selbst bemerkt den neuen Lauf erst bei ihrer Prüfung je Minute. Hier sofort prüfen, sonst lädt sie ihn mitten in der Messung.
   const rest=()=>3e5-(Date.now()-18e4)%3e5
   for(let n=-1;n!==ask()||rest()<8e3;){if(rest()<8e3)await page.waitForTimeout(rest()+1500);await page.evaluate(()=>MX.radar.update());n=ask();await page.waitForTimeout(1500)}
   const n0=ask();await page.evaluate(()=>map.jumpTo({center:[8.02,53.01]}));await page.waitForTimeout(1200);assert.equal(ask(),n0,name+': Schwenken lädt nichts neu')
   await page.evaluate(()=>map.jumpTo({center:[8,53]}))
   // Verlauf, Zugrichtung, Blitze
   await page.locator('.rd-head').click()
   await page.waitForFunction(()=>MX.radar.state.frames>=25&&!document.querySelector('.rd-wait')&&/Blitze/.test(document.querySelector('.rd-info').textContent),null,{timeout:20000})
   const info=await page.locator('.rd-info').innerText();assert.match(info,/nach Osten, etwa (35|40) km\/h/);const km=+info.match(/Blitze (\d+) km/)[1];assert.ok(km>=16&&km<=21,name+': Blitze '+km+' km')
   const bars=await page.locator('.rd-chart rect[fill]').count();assert.ok(bars>=4&&bars<=6,name+': '+bars+' Regenbalken')
   // Regler: in 60 Minuten steht der Kern über der Mitte
   await page.locator('.rd-chart input').evaluate(e=>{e.value=180;e.dispatchEvent(new Event('input',{bubbles:true}))})
   // Kurz vor Mitternacht liegt die Vorhersage schon am nächsten Tag und nennt das Datum.
   await page.waitForFunction(()=>/Vorhersage (\d+\.\d+\. )?\d\d:\d\d Uhr/.test(document.querySelector('.rd-head').textContent))
   assert.match(await text(),/Mäßiger Regen/)
   const mid=await page.evaluate(()=>{const c=map.getSource('radar').getCanvas(),b=MX.radar.state.box,R=6378137,x=(8*Math.PI/180*R-b.x)/b.px/b.w*c.width,y=(b.y-R*Math.log(Math.tan(Math.PI/4+53*Math.PI/360)))/b.px/b.h*c.height;return [...c.getContext('2d').getImageData(x,y,1,1).data]})
   assert.ok(mid[0]>200&&mid[1]>200&&mid[2]<60&&mid[3]>150,name+': Kern gelb in der Mitte, ist '+mid)
   const box=await page.locator('.mx-radar').boundingBox(),wide=await page.evaluate(()=>innerWidth);assert.ok(box.x>=0&&box.x+box.width<=wide,name+': Leiste passt ins Bild')
   await page.locator('.rd-reset').click();await page.waitForFunction(()=>/Regen jetzt/.test(document.querySelector('.rd-head').textContent))
   // Film läuft und hält an
   await page.locator('.rd-play').click();const p0=await page.evaluate(()=>MX.radar.state.shown);await page.waitForFunction(t=>MX.radar.state.playing&&MX.radar.state.shown!==t,p0,{timeout:10000})
   await page.locator('.rd-play').click();assert.equal(await page.evaluate(()=>MX.radar.state.playing),false)
   // Weg von gestern: beim Verschieben der Zeitachse gilt seine Zeit, „Meine Position“ stellt zurück auf jetzt
   await page.evaluate(()=>{const t=Date.now()-864e5,r={...replay,id:'radar-test',pts:replay.pts.map((p,i)=>[p[0],p[1],t+i*1000,p[3]]),start:t};MX.radar.now();setupReplay(r)})
   await page.evaluate(()=>{map.jumpTo({center:[8,53],zoom:10});const s=document.querySelector('#seek');s.value=500;s.dispatchEvent(new Event('input'))})
   await page.waitForFunction(()=>/Regen am Weg/.test(document.querySelector('.rd-head').textContent)&&Math.abs(MX.radar.state.shown-series.at(percent).p[2])<6e5)
   assert.match(await text(),/am Weg|Kartenmitte/)
   await page.evaluate(()=>{map.jumpTo({center:[8,53],zoom:10});MX.here([53,8])})
   await page.waitForFunction(()=>/Regen jetzt/.test(document.querySelector('.rd-head').textContent)&&/bei dir/.test(document.querySelector('.rd-foot').textContent))
   // Schnell weg und zurück: verworfene Abrufe werden nachgeholt
   await page.evaluate(async()=>{map.jumpTo({center:[13,50]});await new Promise(ok=>setTimeout(ok,760));map.jumpTo({center:[11,48.5]});await new Promise(ok=>setTimeout(ok,760));map.jumpTo({center:[13,50]})})
   await page.waitForFunction(()=>!document.querySelector('.rd-wait'),null,{timeout:20000})
   // Ganz Deutschland
   await page.evaluate(()=>map.jumpTo({center:[10,51],zoom:5.5}));await page.waitForFunction(()=>MX.radar.state.box?.key==='de'&&!!map.getLayer('radar'))
   // Einklappen: nur der runde Knopf bleibt
   await page.locator('.mx-radar .mx-fold').click();assert.ok((await page.locator('.mx-radar').boundingBox()).width<=46,name+': eingeklappt');await page.locator('.mx-radar .mx-fold').click();assert.ok(await page.locator('.rd-play').isVisible())
   // Ausschalten räumt auf
   await page.evaluate(()=>{cfg.radar=false;MX.radar.refresh()});await page.waitForFunction(()=>!map.getLayer('radar')&&document.querySelector('.mx-radar').hidden)
   // Außerhalb Deutschlands: ohne Europabild wie bisher aus, mit Europabild Regen dort, ohne Vorhersage und mit eigener Quelle
   await page.evaluate(()=>{cfg.radar=true;map.jumpTo({center:[2.35,48.85],zoom:10});MX.radar.refresh()});await page.waitForTimeout(900);assert.ok(!await page.evaluate(()=>!!map.getLayer('radar')),name+': Paris ohne Europabild')
   eu.up=eu.trip=true;eu.asked.length=0;await page.evaluate(()=>MX.radar.again());asked.length=0
   await page.waitForFunction(()=>MX.radar.state.box?.eu&&!!map.getLayer('radar')&&/Mäßiger Regen/.test(document.querySelector('.rd-head').textContent),null,{timeout:60000})
   assert.match(await text(),/^Regen jetzt \d\d:\d\d Uhr/);assert.equal(await page.evaluate(()=>MX.radar.state.shown/6e4),euTimes.at(-1),name+': neueste Messung')
   // Verlauf offen: 14 Zeiten, je höchstens die 4 Kacheln mit Regen statt aller 9, dazu ein Bild, das beim ersten Mal scheitert
   assert.ok(eu.asked.filter(p=>p.endsWith('.png')).length<=60,name+': '+eu.asked.length+' Abrufe für den Verlauf')
   const paris=await page.evaluate(()=>{const c=map.getSource('radar').getCanvas(),b=MX.radar.state.box,R=6378137,x=(2.35*Math.PI/180*R-b.x)/b.px/b.w*c.width,y=(b.y-R*Math.log(Math.tan(Math.PI/4+48.85*Math.PI/360)))/b.px/b.h*c.height,q=c.getContext('2d'),f=30e3/b.px/b.w*c.width;return [[...q.getImageData(x,y,1,1).data],[...q.getImageData(x+f,y,1,1).data],document.querySelector('.maplibregl-ctrl-attrib-inner')?.innerHTML]})
   assert.ok(paris[0][0]>200&&paris[0][1]>200&&paris[0][3]>150&&paris[1][3]===0,name+': Regen über Paris, ist '+JSON.stringify(paris));assert.match(paris[2],/EUMETNET OPERA.*CC BY 4\.0/)
   if(await page.locator('.rd-body').isHidden())await page.locator('.rd-head').click()
   await page.waitForFunction(()=>!document.querySelector('.rd-wait')&&document.querySelectorAll('.rd-chart rect[fill]').length>=12,null,{timeout:60000}).catch(async e=>{throw Error(name+': Verlauf unvollständig '+await page.evaluate(()=>document.querySelector('.rd-chart svg').innerHTML.replace(/ (y|height|width|fill|class)="[^"]*"/g,'')+JSON.stringify([MX.radar.state,document.querySelectorAll('.rd-wait').length,document.querySelector('.rd-head').innerText,Date.now()]))+' '+euTimes+' '+eu.asked.slice(-6),{cause:e})})
   assert.match(await page.locator('.rd-foot').innerText(),/Vorhersage nur kurz · Quelle: EUMETNET OPERA/);assert.match(await page.locator('.rd-info').innerText(),/^(Der Regen steht fast\.)?$/)
   await page.locator('.rd-play').click();await page.waitForFunction(()=>MX.radar.state.playing&&MX.radar.state.shown<Date.now()-36e5,null,{timeout:30000});await page.locator('.rd-play').click()
   assert.equal(asked.filter(u=>/Niederschlag|Blitz/.test(u)).length,0,name+': der Wetterdienst wird im Ausland nicht gefragt')
   await page.evaluate(()=>{MX.radar.now();map.jumpTo({center:[2.35,48.85],zoom:4})});await page.waitForFunction(()=>MX.radar.state.box?.key==='eu')
   // Fällt Europa mitten im Laden aus, bleibt das deutsche Radar davon unberührt
   await page.evaluate(()=>map.jumpTo({center:[-3,53],zoom:10}));await page.waitForFunction(()=>MX.radar.state.box?.c<18);eu.up=false
   await page.evaluate(()=>map.jumpTo({center:[8,53],zoom:10}));await page.waitForFunction(()=>MX.radar.state.box&&!MX.radar.state.box.eu&&/Deutscher Wetterdienst/.test(document.querySelector('.maplibregl-ctrl-attrib-inner').innerHTML),null,{timeout:60000})
   assert.ok(!(await text()).includes('nicht erreichbar'),name+': Ausfall in Europa betrifft Deutschland nicht')
   await page.evaluate(()=>{cfg.radar=false;MX.radar.refresh()})
   // Verlassen der Seite bricht offene Abrufe ab und zählt nicht als Ausfall
   const stay=await page.evaluate(async()=>{cfg.radar=true;map.jumpTo({center:[11,49],zoom:10});MX.radar.refresh();await new Promise(ok=>setTimeout(ok,60));dispatchEvent(new Event('beforeunload'));await new Promise(ok=>setTimeout(ok,2300));MX.radar.refresh();return !document.querySelector('.rd-head').textContent.includes('nicht erreichbar')});assert.ok(stay)
   await page.waitForFunction(()=>!!map.getLayer('radar')&&MX.radar.state.shown);await page.evaluate(()=>{cfg.radar=false;MX.radar.refresh()})
   // Der Rest der Welt: Satellit und Wettermodell. Schnee heißt Schnee, eine Schätzung heißt Schätzung.
   eu.world=true;await page.evaluate(()=>{cfg.radar=true;MX.radar.now();map.jumpTo({center:[151.2,-33.87],zoom:10});MX.radar.again()})
   await page.waitForFunction(()=>MX.radar.state.box?.src==='world'&&/^Schnee jetzt/.test(document.querySelector('.rd-head').textContent),null,{timeout:30000}).catch(async e=>{throw Error(name+': Sydney '+await page.evaluate(()=>document.querySelector('.rd-head').innerText+JSON.stringify(MX.radar.state)),{cause:e})})
   assert.match(await text(),/schneefall.*· geschätzt/i)
   if(await page.locator('.rd-body').isHidden())await page.locator('.rd-head').click()
   await page.waitForFunction(()=>/Hier gibt es kein Radar/.test(document.querySelector('.rd-info').textContent)&&/Quelle: NOAA/.test(document.querySelector('.rd-foot').textContent));assert.equal(await page.locator('.rd-kinds > span').count(),5)
   const flake=await page.evaluate(()=>{const c=map.getSource('radar').getCanvas(),b=MX.radar.state.box,R=6378137,x=(151.2*Math.PI/180*R-b.x)/b.px/b.w*c.width,y=(b.y-R*Math.log(Math.tan(Math.PI/4-33.87*Math.PI/360)))/b.px/b.h*c.height;return [...c.getContext('2d').getImageData(x,y,1,1).data]})
   const kinds=await page.evaluate(()=>MX.radar.kinds());assert.deepEqual(kinds,[3],name+': nur Schnee, ist '+kinds)
   assert.ok(flake[2]>flake[0]+50&&flake[2]>flake[1]+30&&flake[3]>150,name+': Schnee ist blau, ist '+flake)
   await page.locator('.rd-chart input').evaluate(e=>{e.value=e.max;e.dispatchEvent(new Event('input',{bubbles:true}))})
   await page.waitForFunction(()=>/^Vorhersage/.test(document.querySelector('.rd-head').textContent)&&/schneefall/i.test(document.querySelector('.rd-head').textContent)&&/Wettermodell, nur grob/.test(document.querySelector('.rd-info').textContent)&&MX.radar.state.shown>Date.now()+4*36e5,null,{timeout:20000})
   // In Deutschland misst weiter der DWD, das Modell liefert dort nur die Art
   await page.evaluate(()=>{MX.radar.now();map.jumpTo({center:[8,53],zoom:10})});await page.waitForFunction(()=>MX.radar.state.box?.src==='de'&&/Schneefall/i.test(document.querySelector('.rd-head').textContent),null,{timeout:30000})
   // Alter Weg in Australien: Regen von damals aus dem Archiv, mit Jahr im Datum
   assert.equal(eu.old.length,0,name+': das Archiv wird nur für alte Zeiten gefragt')
   await page.evaluate(()=>{const t=Date.UTC(2021,6,14,12),r={...replay,id:'radar-alt',pts:replay.pts.map((p,i)=>[-33.87,151.2+i*1e-5,t+i*1000,p[3]]),start:t};setupReplay(r);map.jumpTo({center:[151.2,-33.87],zoom:10});const s=document.querySelector('#seek');s.value=500;s.dispatchEvent(new Event('input'))})
   await page.waitForFunction(()=>MX.radar.state.box?.src==='past'&&/Regen am Weg 14\.7\.21/.test(document.querySelector('.rd-head').textContent)&&/geschätzt/.test(document.querySelector('.rd-head').textContent),null,{timeout:30000}).catch(async e=>{throw Error(name+': Archiv '+await page.evaluate(()=>document.querySelector('.rd-head').innerText+JSON.stringify(MX.radar.state)),{cause:e})})
   assert.match(eu.old[0],/rain=\d+&z=5&x=\d+&y=\d+/);assert.equal(+eu.old[0].match(/rain=(\d+)/)[1]%30,0)
   await page.evaluate(()=>{cfg.radar=false;MX.radar.refresh()});eu.world=false
   await page.evaluate(()=>{MX.radar.now();cfg.radar=false;MX.radar.refresh()})
   // Ausfall des Wetterdienstes: ruhiger Hinweis, keine Endlosabrufe
   down=true;asked.length=0;await page.evaluate(()=>{cfg.radar=true;map.jumpTo({center:[12,50],zoom:10});MX.radar.refresh()})
   await page.waitForTimeout(3000);assert.ok(asked.length<=20,name+': '+asked.length+' Abrufe bei Ausfall')
   assert.deepEqual(errors,[],name+': Fehler auf der Seite');await ctx.close()
  }
  await Promise.all([run('desktop',{viewport:{width:1440,height:900}}),run('iphone',devices['iPhone 13'])])
  console.log('PASS: Regenradar (jetzt, Vorhersage, Verlauf, Zugrichtung, Blitze, Film, Ausfall, Europa, Welt, Schnee, Archiv)')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser?.close();server.close()}
})()
