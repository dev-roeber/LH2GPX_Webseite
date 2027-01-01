// Englische Oberfläche: Umschalten auf allen Seiten, kein deutscher Text übrig, Deutsch bleibt ohne Wahl unverändert.
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
// Wörter, die nur im Deutschen vorkommen, verraten vergessene Texte.
const D=require('../dist/lang-en.js'),words=s=>s.toLowerCase().match(/[a-zäöüß]{3,}/g)||[],known=new Set(Object.entries(D).flatMap(([k,v])=>words(v||k))),german=[...new Set(Object.keys(D).flatMap(words))].filter(w=>!known.has(w))
const leftovers=german=>{const w=new Set(german),bad=s=>(s?.toLowerCase().match(/[a-zäöüß]{3,}/g)||[]).some(x=>w.has(x)),out=[],it=document.createTreeWalker(document.documentElement,4)
 while(it.nextNode()){const n=it.currentNode;if(!n.parentElement.closest('script,style,template,[translate=no]')&&bad(n.data))out.push(n.data.trim())}
 for(const e of document.querySelectorAll('[aria-label],[title],[placeholder],[alt]'))for(const k of ['aria-label','title','placeholder','alt'])if(bad(e.getAttribute(k)))out.push(k+': '+e.getAttribute(k))
 return [...new Set(out)]}
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost');if(/^\/(api|auth)\//.test(u.pathname)){res.statusCode=401;res.setHeader('content-type','application/json');return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0;const b=await readFile(p);res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(b)}catch{res.statusCode=404;res.end('')}})
;(async()=>{let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+server.address().port,errors=[]
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const ctx=await browser.newContext({locale:'en-GB',viewport:{width:1280,height:900},serviceWorkers:'block'}),p=await ctx.newPage();p.setDefaultTimeout(20000);p.on('pageerror',e=>errors.push(e.message))
  const lang=()=>p.evaluate(()=>document.documentElement.lang),clean=async at=>assert.deepEqual(await p.evaluate(leftovers,german),[],at+': deutscher Text auf Englisch')
  // Deutsche Startseite bleibt auch im englischen Browser deutsch (so liest sie auch Google), Seiten außerhalb der Suche folgen dem Browser.
  await p.goto(base+'/');assert.equal(await lang(),'de');assert.match(await p.locator('#lp-h1').textContent(),/Deine/)
  await p.goto(base+'/login.html');assert.equal(await lang(),'en');await p.locator('[data-lang-toggle]').click();await p.waitForFunction(()=>document.documentElement.lang==='de')
  // Von der englischen Startseite geht es englisch weiter.
  await p.goto(base+'/en.html');assert.equal(await lang(),'en');await p.locator('a.pill[href="./#karte"]').click();await p.waitForURL(/#karte/);await p.locator('#side .list > *').first().waitFor();assert.equal(await lang(),'en')
  await p.waitForTimeout(1500);await clean('Karte');assert.equal(await p.title().then(t=>/LH2GPX/.test(t)),true)
  for(const [hash,text] of [['tage','Your days'],['reisen','Your trips'],['statistik','Statistics'],['monat','Monthly report'],['jahr','Annual report'],['mehr','My data']]){await p.evaluate(h=>{location.hash=h},hash);await p.locator('#'+hash+' h1',{hasText:text}).waitFor();await p.waitForTimeout(700);await clean(hash)}
  // Übersetzte Auswahlfelder behalten ihren deutschen Wert.
  await p.locator('select[data-config="mode"]').selectOption({label:'Hiking'});assert.equal(await p.evaluate(()=>cfg.mode),'Wandern')
  for(const pg of ['/','/login.html','/demo.html','/tour.html','/404.html']){await p.goto(base+pg);await p.waitForTimeout(1500);assert.equal(await lang(),'en');await clean(pg)}
  // Zurück über die Einstellungen.
  await p.goto(base+'/#mehr');await p.locator('.set-seg label',{hasText:'Deutsch'}).click();await p.waitForFunction(()=>document.documentElement.lang==='de');await p.locator('#mehr h1',{hasText:'Meine Daten'}).waitFor()
  assert.deepEqual(errors,[]);console.log('ok Sprache')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
