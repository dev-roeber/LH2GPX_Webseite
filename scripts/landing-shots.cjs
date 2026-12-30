/* Erneuert die Kachelbilder der Landingpage (dist/lp-app-*.webp) aus der laufenden App mit den Beispieljahren.
   Nach jeder größeren Änderung der App: node scripts/landing-shots.cjs [name …]   Braucht Playwright und Netz (Karten, Wetter).
   Jede Szene öffnet dieselbe Funktion wie die Kachel in index.html (data-lp-app), im Fenster in voller Größe. */
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path')
const DIST=path.join(__dirname,'../dist'),MIME={html:'text/html',js:'text/javascript',css:'text/css',json:'application/json',png:'image/png',webp:'image/webp',woff:'font/woff'}
// Name, Funktion, Wartezeit in ms, Ausschnitt [Mitte x, oben, Breite] im Fenster 1280×900 (Höhe = Breite·5/8), was vor dem Bild noch zu tun ist, Design
const plain=p=>p.addStyleTag({content:'#side,.mapbar,#dayStrip,#player,#timeChip,.locator,.mx-warn,.mx-scenehud,.mx-wx,.mx-wx3,.mx-duo,.mx-fold,.maplibregl-ctrl-top-right{display:none!important}main#karte{display:block!important}#geo{width:100%!important;height:100%!important}'}).then(()=>p.evaluate(()=>map.resize()))
const bare=p=>p.addStyleTag({content:'.hm-hero #hmText,.hm-what,.st-tip,.hm-tip,#monat .st-hero-text,#monat .mo-hero>:first-child{visibility:hidden!important}'}).then(()=>p.waitForTimeout(300))
const SHOTS=[
 ['uebersicht','start:Dein Jahr als Gebirge',6000,[770,140,820],bare],
 ['radar','karte:Regenradar',3000,[640,122,1240],async p=>{await plain(p);await p.evaluate(()=>map.jumpTo({center:[7,51.2],zoom:5.4}));await p.waitForTimeout(9000)}],
 ['reisen','reisen:',8000,[806,212,760]],
 ['relief','relief:Stilfser Joch',10000,[640,126,1000]],
 // Schluss des Films: Globus mit allen Wegen. Der Kopf mit Jahr und Monat liegt oben, die Leiste unten bleibt außerhalb.
 ['film','statistik:Lebensfilm',1000,[640,130,1020],async p=>{await p.waitForFunction(()=>typeof LifeFilm==='object'&&LifeFilm.ui?.p,null,{timeout:60000});await p.waitForTimeout(6000);await p.evaluate(()=>{const u=LifeFilm.ui;u.pause();u.seek(u.p.secs*.985)});await p.waitForTimeout(7000)}],
 ['rekorde','statistik:Rekorde',10000,[380,210,690]],
 ['monat','monat:Neuester Monat',6000,[850,196,620],bare],
 // Erst das Satellitenbild, dann das Gelände: Beides zusammen ist der Software-Grafik zu viel.
 ['gelaende','karte:',1500,[640,122,1240],async p=>{await plain(p);await p.evaluate(()=>{Object.assign(cfg,{layer:'sat',light:'hour',lightHour:16,radar:false,wx3d:false});MX.mapBase(true)});await p.waitForTimeout(5000)
  await p.evaluate(()=>LandingApp.open(document.querySelector('[data-lp-win]'),'karte:3D-Karte'));await p.waitForTimeout(4000)
  await p.evaluate(()=>{const r=selected.pts[Math.round(selected.pts.length*.5)];map.jumpTo({center:[r[1],r[0]],zoom:12.7,pitch:60,bearing:228})});await p.waitForFunction(()=>map.queryTerrainElevation(map.getCenter())>100,null,{timeout:60000,polling:500});await p.waitForTimeout(9000);await p.evaluate(()=>map.jumpTo({bearing:227}));await p.waitForTimeout(3000)},'light']
]
const server=http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);if(p==='/')p='/index.html';const f=path.join(DIST,p)
 if(!f.startsWith(DIST+path.sep)||!fs.existsSync(f)){r.writeHead(/^\/(api|auth)\//.test(p)?401:404);return r.end('{}')}
 r.writeHead(200,{'content-type':MIME[f.split('.').pop()]||'application/octet-stream'});fs.createReadStream(f).pipe(r)})
;(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const only=process.argv.slice(2),proxy=process.env.HTTPS_PROXY
 const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],proxy:proxy?{server:proxy,bypass:'127.0.0.1'}:undefined})
 const one=async([name,key,wait,[cx,top,wd],after,theme='dark'])=>{
  const ctx=await browser.newContext({viewport:{width:1280,height:900},colorScheme:theme,locale:'de-DE',serviceWorkers:'block'}),p=await ctx.newPage();p.on('pageerror',e=>console.warn(name,e.message))
  await p.goto('http://127.0.0.1:'+server.address().port+'/')
  await p.evaluate(()=>{document.querySelector('.lp-story').remove();document.querySelector('[data-lp-win]').scrollIntoView()});await p.locator('.lp-win.on').waitFor({timeout:60000})
  await p.locator('[data-lp-big]').click();await p.evaluate(k=>LandingApp.open(document.querySelector('[data-lp-win]'),k),key);await p.waitForTimeout(wait)
  if(after)await after(p)
  const png=await p.screenshot(),out=path.join(DIST,'lp-app-'+name+'.webp')
  // Zuschneiden und als WebP packen, im Browser: keine weitere Abhängigkeit
  const url=await p.evaluate(async([b,x,y,w])=>{const im=new Image();im.src='data:image/png;base64,'+b;await im.decode();const c=document.createElement('canvas');c.width=960;c.height=600;c.getContext('2d').drawImage(im,x-w/2,y,w,w*.625,0,0,960,600);return c.toDataURL('image/webp',.8)},[png.toString('base64'),cx,top,wd])
  fs.writeFileSync(out,Buffer.from(url.split(',')[1],'base64'));console.log(name,fs.statSync(out).size);await ctx.close()}
 // Drei gleichzeitig: Die Software-Grafik ist sonst der Engpass
 const todo=SHOTS.filter(x=>!only.length||only.includes(x[0]));try{await Promise.all([1,2,3].map(async()=>{for(let x;x=todo.shift();)await one(x)}))}
 finally{await browser.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
