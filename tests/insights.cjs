'use strict'
/* „Tage“, „Statistik“ und „3D“ mit nachgestelltem Webkonto: Inhalte, Bedienung, 3D-Flächen, Barrierefreiheit (axe).
   LH2GPX_SHOTS=/pfad speichert Bildschirmfotos, LH2GPX_NET=1 lässt Höhen- und Luftbildkacheln zu (nur für Bilder). */
const {chromium,webkit}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),axe=require('node:fs').readFileSync(process.env.LH2GPX_AXE||require.resolve('axe-core/axe.min.js'),'utf8'),shots=process.env.LH2GPX_SHOTS,net=!!process.env.LH2GPX_NET
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
/* Erfundene Wege im Harz: fester Verlauf je Nummer, damit jeder Lauf gleich aussieht. */
const NOW=new Date(),Y=new Date(NOW-2e2*864e5).getUTCFullYear() /* Letztes Jahr, in dem auch die Reise im Juli schon liegt: ein angefangenes Jahr hat noch zu wenig Daten */,rnd=n=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
const AWAY=[190,197] // Reise: diese Jahrestage, 4° weiter südlich
function loop(seed,t,km,speed,south=0){const pts=[],n=90,r=km/6.6/111;let at=t,prev=null
 for(let i=0;i<=n;i++){const a=i/n*Math.PI*2,q=r*(1+.35*Math.sin(a*3+seed)+.18*Math.cos(a*5-seed)),lat=51.752-south+q*Math.sin(a),lon=10.6+rnd(seed)*.03+q*1.6*Math.cos(a)
  const ele=620+240*Math.sin(a+seed)*Math.sin(a+seed)+30*Math.sin(a*7);if(prev)at+=Math.hypot(lat-prev[0],(lon-prev[1])*.62)*111320/(speed*(.7+.6*rnd(seed+i)))*1000
  prev=[lat,lon];pts.push([+lat.toFixed(5),+lon.toFixed(5),Math.round(at),Math.round(ele)])}
 return pts}
const len=p=>p.reduce((s,q,i)=>i?s+Math.hypot(q[0]-p[i-1][0],(q[1]-p[i-1][1])*.62)*111320:0,0)
const recs={},years=[]
for(let y=Y-3;y<=Y;y++){const tracks=[],events=[]
 for(let d=0;d<366;d++){const k=y*400+d,day=Date.UTC(y,0,1+d);if(day>NOW-864e5||new Date(day).getUTCFullYear()!==y||!(d>=AWAY[0]&&d<AWAY[1]-(y%2)*2)&&rnd(k)>.34+.28*Math.sin(d/366*Math.PI))continue
  const a=loop(k,day+(7+rnd(k+1)*3)*36e5,4+rnd(k+2)*(d%7>4?26:9),rnd(k+3)>.5?4.6:1.5,d>=AWAY[0]&&d<AWAY[1]-(y%2)*2-1?4:0);tracks.push(['t'+k,0,0,90,a[0][2],a.at(-1)[2],len(a),180+rnd(k)*300,91,'gpx',a])
  const from=a.at(-1)[2]+6e5;events.push(['e'+k,0,'visit',from,from+2.5*36e5,a.at(-1)[0],a.at(-1)[1],null,null,'Berghütte','',0,'google'])
  if(rnd(k+5)>.45){const b=loop(k+.5,from+3.4*36e5,3+rnd(k+6)*5,1.4,d>=AWAY[0]&&d<AWAY[1]-(y%2)*2-1?4:0);tracks.push(['u'+k,0,0,90,b[0][2],b.at(-1)[2],len(b),90,91,'tracker',b])}}
 recs['records/'+y]={tracks,events};years.push([y,tracks.length,events.length])}
const api={'auth/me':{plan:'free',role:'user',devices:[1],device_limit:3,quota:4e9,used:1e9,parts:{}},records:years.reverse(),...recs,photos:[]}
const server=createServer(async(q,r)=>{
 const u=new URL(q.url,'http://localhost'),json=(d,c=200)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(d))}
 if(u.pathname==='/auth/providers')return json({signed_in:true})
 if(u.pathname==='/auth/me')return json({user:'alex',display_name:'Alex Beispiel',role:'user'})
 if(u.pathname.startsWith('/api/v1/')){const k=u.pathname.slice(8);return k in api?json(api[k]):json({},404)}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0;const b=await readFile(p);r.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});r.end(b)}catch{r.writeHead(404);r.end()}
})
module.exports={server,chromium}
if(require.main===module)(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const url='http://127.0.0.1:'+server.address().port,wk=process.env.LH2GPX_BROWSER==='webkit'
  browser=await (wk?webkit:chromium).launch({executablePath:(wk?process.env.LH2GPX_WEBKIT:process.env.LH2GPX_CHROMIUM)||undefined,args:wk?[]:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const errors=[],faults=[]
  // Drei 3D-Seiten rechnen gleichzeitig ohne Grafikkarte; auf vollen CI-Rechnern dauert der Aufbau über 20 s.
  const open=async(path,w,scheme,extra={},acct=true,before=()=>{})=>{const p=await browser.newPage({locale:'de-DE',viewport:{width:w,height:w<500?844:900},colorScheme:scheme,...extra});p.setDefaultTimeout(60000);p.on('pageerror',e=>errors.push(path+': '+e.message))
   if(!net)await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort())
   await p.addInitScript(a=>{localStorage.setItem('lh2gpx-fx','2');if(a)localStorage.setItem('lh2gpx-acct','1')},acct);await before(p);await p.goto(url+path);return p}
  const audited=async(p,name,part)=>{
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name+': kein seitliches Scrollen')
   // Vom Seitenanfang aus messen: die feste Kopfzeile verdeckt sonst je nach Scrollstand Knöpfe zur Hälfte.
   await p.evaluate(()=>scrollTo(0,0))
   await p.addScriptTag({content:axe})
   // Farbwechsel (Hover, Auswahl) erst zu Ende laufen lassen: mitten im Übergang ist kein Kontrast messbar.
   await p.waitForTimeout(100);await p.waitForFunction(()=>!document.getAnimations().some(a=>a instanceof CSSTransition&&a.playState==='running'))
   const r=await p.evaluate(part=>axe.run(part||document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}),part)
   const bad=r.violations.map(v=>v.id+' '+v.nodes.slice(0,3).map(n=>n.target.join(' ')+' '+(n.any[0]?.message||'').slice(0,140)).join(' | '));if(bad.length)faults.push(name+': '+bad.join(' ; '))
   if(shots)await p.screenshot({path:resolve(shots,name+'.png')})
  }
  const text=(p,s)=>p.locator(s).first().innerText()

  const days=async()=>{
   // Ältere Jahre erst nach dem Öffnen der Einstellungen liefern: Der offene Tag muss dabei stehen bleiben.
   let free;const wait=new Promise(k=>{free=k}),p=await open('/#tage',1280,'light',{},true,p=>p.route(u=>u.pathname==='/api/v1/records/'+(Y-1),async r=>{await wait;await r.continue()}))
   await p.locator('#dayDetail .rv-stage').waitFor()
   const first=await text(p,'.dy-head h2')
   await p.locator('.rv').evaluate(e=>{e.dataset.same='1'});const n=await p.evaluate(()=>days.length);free();await p.waitForFunction(n=>days.length>n&&new Set(days.map(d=>d.day.slice(0,4))).size===4,n)
   await p.waitForFunction(()=>document.querySelector('.dy-past'));assert.equal(await p.locator('.rv').getAttribute('data-same'),'1','Relief bleibt beim Nachladen stehen')
   if(!wk){await p.waitForFunction(()=>[...document.querySelectorAll('.rv-sign:not(.off)')].some(e=>/translate/.test(e.style.transform)))
    await p.locator('.rv [data-do=tune]').click();await p.locator('[data-rv=color][value=speed]').check({force:true})
    assert.match(await text(p,'[data-key]'),/km\/h/);assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('lh2gpx-relief')).color),'speed')
    await p.locator('.rv [data-do=big]').click();await p.locator('dialog.rv-full canvas').waitFor();await p.keyboard.press('Escape');await p.locator('dialog.rv-full').waitFor({state:'detached'})}
   // Echte Uhrzeit: Die Sonne steht an jeder Stelle anders. Andere Wege der Gegend lassen sich abschalten.
   if(!wk){const sun=()=>p.locator('.rv [data-sun]').innerText();await p.locator('.rv .rv-seek').fill('0');await p.waitForFunction(()=>/hoch|Dämmerung|Nacht/.test(document.querySelector('.rv [data-sun]').textContent));const a=await sun();await p.locator('.rv .rv-seek').fill('1000');await p.waitForFunction(a=>document.querySelector('.rv [data-sun]').textContent!==a,a)
    assert.match(await text(p,'.rv [data-ways]'),/weiterer? Weg/);await p.locator('[data-rv=ways]').uncheck({force:true});await p.locator('.rv [data-ways]').waitFor({state:'hidden'});await p.locator('[data-rv=ways]').check({force:true})
    await p.locator('[data-rv=light][value="0"]').check({force:true});await p.locator('.rv canvas').scrollIntoViewIfNeeded();await p.locator('.rv [data-sun]').waitFor({state:'hidden'})}
   await p.locator('.rv .rv-seek').fill('500');assert.match(await text(p,'.rv-now'),/km .*m/)
   // Bleibt der Tageswechsel aus (bisher nur in WebKit auf CI), zeigt das Protokoll, wo der Klick geblieben ist.
   await p.evaluate(()=>{const log=window.clickLog=[],at=()=>Math.round(performance.now());for(const t of ['pointerdown','pointerup','pointercancel','click'])addEventListener(t,e=>log.push([at(),t,e.target.outerHTML.slice(0,80)]),true)
    new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)if(n.querySelector?.('.dy-head h2')||n.matches?.('.dy-head,.dy-head button'))log.push([at(),'neu',n.className,document.querySelector('.dy-head h2')?.innerText])}).observe(document.querySelector('#tage'),{childList:true,subtree:true})})
   await p.locator('.dy-head button').first().click()
   await p.waitForFunction(t=>document.querySelector('.dy-head h2').innerText!==t,first).catch(async e=>{console.error('Tageswechsel',first,errors,JSON.stringify(await p.evaluate(()=>[clickLog,selectedDay,document.querySelector('.dy-head').innerHTML.slice(0,600)])));throw e})
   const all=await p.locator('.dy-list h2').first().innerText();await p.locator('.pg-chips button',{hasText:'Wochenende'}).click()
   await p.waitForFunction(t=>document.querySelector('.dy-list h2').innerText!==t,all);await p.close()
  }
  const stats=async()=>{
   const p=await open('/#statistik',1280,'light')
   await p.locator('#stTop').waitFor();assert.match(await text(p,'#stTop .st-big'),/km/)
   // Ältere Jahre laden nach und bauen die Seite neu auf: erst danach bedienen.
   await p.waitForFunction(()=>new Set(days.map(d=>d.day.slice(0,4))).size>=4&&document.querySelector('[data-goto=tripDays]'))
   // Zeitspirale: umschalten, Beschreibung wechselt, zurück. Münzen: nächste Marke steht als Text daneben.
   await p.locator('[data-form=helix]').click();assert.match(await text(p,'.st-tip'),/Umlauf/);assert.match(await p.locator('#stStage canvas').getAttribute('aria-label'),/Zeitspirale/);await p.locator('[data-form=""]').click();assert.match(await p.locator('#stStage canvas').getAttribute('aria-label'),/Jahresring/)
   assert.match(await text(p,'.st-medal'),/\d+ von 13[\s\S]*Als Nächstes: .+, noch /)
   // Bereiche: immer nur einer ist zu sehen, die Wahl übersteht das Neuzeichnen, reveal() öffnet den richtigen, gedruckt wird alles.
   const seen=()=>p.evaluate(()=>['stTop','statLab','stWeek','stBest','tripDays','stMonths','stYears','tripCmp'].filter(i=>document.getElementById(i).offsetParent).join())
   assert.equal(await seen(),'stTop')
   for(const [tab,want] of [['Verlauf','statLab'],['Muster','stWeek'],['Rekorde','stBest'],['Reisen','tripDays'],['Monate','stMonths'],['Vergleich','stYears,tripCmp']]){await p.locator('.pg-nav button',{hasText:tab}).click();assert.equal(await seen(),want,tab);assert.equal(await p.locator('.pg-nav [aria-current]').innerText(),tab)}
   await p.waitForFunction(()=>{const s=document.querySelector('.st-curves svg');return s&&Math.abs(s.getBoundingClientRect().width-s.parentNode.clientWidth)<2})
   await p.evaluate(()=>stats());assert.equal(await seen(),'stYears,tripCmp');await p.emulateMedia({media:'print'});assert.equal((await seen()).split(',').length,8,'Druck zeigt alles');await p.emulateMedia({media:'screen'})
   await p.evaluate(()=>{StatPage.reveal(document.querySelector('#stGoal'))});assert.equal(await seen(),'stTop');await p.locator('.pg-nav button',{hasText:'Alles'}).click();assert.equal((await seen()).split(',').length,8)
   await p.locator('.st-goal-form input').fill('9000')
   // Laden Jahre genau beim Klicken nach, darf der Klick nicht verloren gehen.
   await p.locator('.st-goal-form button').hover();await p.mouse.down();await p.evaluate(()=>{window.reloaded=reload(true)});await p.waitForTimeout(400);await p.mouse.up()
   await p.locator('.st-ring').waitFor();assert.match(await text(p,'.st-goal-row'),/von 9\.000 km/);assert.equal(await p.evaluate(()=>cfg.goalYear),9e6)
   // Die Fortschrittsanzeige schwebt: Beim Erscheinen und Verschwinden bleibt der Inhalt stehen.
   const bar=await p.evaluate(async()=>{
    await reloaded;const top=()=>document.querySelector('main:not([hidden])').getBoundingClientRect().top+scrollY,was=top(),a=LH2GPXKit.activity.start('probe',{title:'Probe'}),n=()=>[...document.querySelectorAll('.ui-activity-dock .ui-prog__name')].filter(e=>e.textContent==='Probe').length
    const shown=n(),moved=top()-was;a.remove();return {shown,moved:Math.round(moved),after:n(),back:Math.round(top()-was)}})
   assert.deepEqual(bar,{shown:1,moved:0,after:0,back:0})
   assert.ok(await p.locator('#stBest [data-rec]').count()>=8)
   // Das Neuladen von eben baut die Seite noch einmal auf, die Jahreslinien kommen erst im nächsten Bild.
   await p.waitForFunction(()=>document.querySelectorAll('.st-line').length>=4)
   // Beim Fokussieren scrollt die Seite. Läge die Maus dann über einem Diagramm, wählte sie dort schon einen Tag.
   await p.mouse.move(0,0)
   await p.locator('.st-curves svg').focus();await p.keyboard.press('End');assert.match(await text(p,'.st-curves .vl-tip'),/31\. Dezember/)
   // Reisen: je Jahr eine erkannt, Darstellung und eigener Zeitraum
   const J='#tripDays ';assert.equal(await p.locator(J+'[data-side=a] option').count(),await p.evaluate(()=>Journey.state.found.length));assert.ok(await p.evaluate(()=>Journey.state.found.length)>=3)
   assert.equal(await p.locator(J+'.jr-way').count(),2);assert.equal(await p.evaluate(()=>{const s=document.querySelector('.jr-maps svg');return Math.abs(s.getBoundingClientRect().width-s.getAttribute('width'))<2}),true,'Karte in echter Größe');assert.match(await text(p,J+'.jr-facts'),/Strecke[\s\S]*km/)
   await p.locator(J+'.vl-svg').focus();await p.keyboard.press('ArrowRight');assert.match(await text(p,J+'.vl-tip'),/Reisetag 1[\s\S]*km/)
   await p.locator(J+'[data-jv=up]').click();await p.locator(J+'[data-sum="1"]').click();await p.locator(J+'.tc-line.a').waitFor();assert.match(await p.locator(J+'.vl-svg').getAttribute('aria-label'),/Aufstieg aufsummiert/)
   await p.locator(J+'[data-side=b] [data-to]').fill(Y-3+'-01-02');await p.locator(J+'.jr-error:not([hidden])').waitFor()
   await p.locator(J+'[data-side=b] [data-from]').fill(Y-3+'-06-01');await p.locator(J+'[data-side=b] [data-to]').fill(Y-3+'-06-14')
   await p.waitForFunction(()=>document.querySelector('#tripDays [data-side=b] select').selectedOptions[0].text==='Eigener Zeitraum');assert.match(await text(p,J+'.jr-facts'),/14 Tage/)
   await p.locator('#year').selectOption('all').catch(()=>{});await p.locator('#stTop .st-big').waitFor()
   // Vitrine: Rekord wählen wechselt Titel und Relief, dasselbe Relief übersteht das Neuzeichnen, der Knopf öffnet den Tag.
   const rec=p.locator('#stBest [data-rec]').nth(2);await rec.click();assert.equal(await rec.getAttribute('aria-pressed'),'true');assert.equal(await text(p,'.rk-text strong'),await rec.locator('b').innerText())
   assert.equal(await p.locator('.rk-relief canvas').count(),1);await p.evaluate(()=>{document.querySelector('.rk-relief canvas').dataset.same='1';return stats()});assert.equal(await p.locator('.rk-relief canvas[data-same]').count(),1);assert.equal(await p.locator('#stBest [aria-pressed=true]').count(),1)
   await p.locator('#stBest [data-open]').click();await p.locator('.dy-head h2').waitFor();await p.close()
  }
  // Reisen: Übersicht, eigene Seite, Weg zur großen Karte und zurück zu den Tagen
  const trips=async()=>{
   for(const [w,scheme] of [[390,'light'],[1280,'dark']]){
    const p=await open('/#reisen',w,scheme);await p.waitForFunction(()=>document.querySelectorAll('.tp-card').length>=3)
    assert.match(await p.title(),/^Deine Reisen/)
    // Globus: Jahr und Sortierung ordnen die Karten, Antippen eines Ziels öffnet die Reise
    const cards=await p.locator('.tp-card').count(),at=()=>p.locator('.tp-card').first().getAttribute('href');assert.match(await text(p,'.tp-hero'),/\d Reisen[\s\S]*Weiteste Reise/)
    await p.locator('.tp-bar [data-year="'+(Y-1)+'"]').click();assert.ok(await p.locator('.tp-card').count()<cards&&(await at()).includes('='+(Y-1)));await p.locator('.tp-bar [data-year=all]').click()
    await p.locator('.tp-bar select').selectOption('long');const len=await p.evaluate(()=>[...document.querySelectorAll('.tp-card>span:last-child')].map(e=>parseInt(e.textContent)));assert.deepEqual(len,len.slice().sort((a,b)=>b-a));await p.locator('.tp-bar select').selectOption('new')
    await p.locator('.tp-globe canvas').waitFor();
    // Rundflug: Karte zeigt die erste Reise, erneutes Drücken beendet ihn
    // Alles in der Seite mitschreiben: Auf vollen Rechnern vergeht zwischen zwei Abfragen von außen mehr als eine Etappe.
    const seen=await p.evaluate(async()=>{const b=document.querySelector('[data-tour]'),c=document.querySelector('.tp-now'),log=[];const o=new MutationObserver(()=>{const t=c.innerText;if(t&&t!==log.at(-1))log.push(t)});o.observe(c,{childList:true});b.click();const on=b.getAttribute('aria-pressed')
     while(log.length<2)await new Promise(k=>setTimeout(k,50));if(!c.hidden)b.click();o.disconnect();return {on,log,off:b.getAttribute('aria-pressed'),hidden:c.hidden}})
    assert.deepEqual([seen.on,seen.off,seen.hidden],['true','false',true]);assert.match(seen.log[0],/^1 von \d+[\s\S]*Auf Reisen bisher/);assert.match(seen.log[1],/^2 von/)
    await audited(p,'reisen-'+w,'#reisen')
    // Echtes Gelände: aus der Skizze wird ein Reliefbild, kein WebGL-Kontext bleibt übrig, beim Sortieren kommt es aus dem Speicher.
    await p.evaluate(()=>{localStorage.setItem('lh2gpx-fx','2');DEM.surface=async(g,n)=>Object.assign(Float32Array.from({length:n*n},(_,i)=>400+300*Math.sin(i%n/9)*Math.cos(i/n/9)),{res:30,regional:false});DEM.water=async()=>null;document.querySelector('.tp-bar [data-year=all]').click()})
    await p.locator('.tp-grid').scrollIntoViewIfNeeded();await p.locator('.tp-relief').first().waitFor();await p.waitForFunction(()=>!document.querySelector('.tp-dark')&&!Scene3D.live.size)
    assert.ok(await p.evaluate(()=>{const c=document.querySelector('.tp-relief'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)n+=d[i]>200;return n/(d.length/4)})>.15,'Relief ist gezeichnet')
    assert.ok(await p.evaluate(()=>{document.querySelector('.tp-bar [data-year=all]').click();return document.querySelectorAll('.tp-relief').length})>0)
    await p.locator('.tp-globe [data-zoom=in]').click();await p.locator('.tp-globe [data-zoom=fit]').click();await p.locator('.tp-card').first().click();await p.locator('.tp-days li').first().waitFor()
    assert.match(p.url(),/#reise=\d{4}-\d\d-\d\d\.\.\d{4}/);assert.match(await p.title(),/Juli \d{4}/);assert.match(await text(p,'.tp-facts'),/Tage[\s\S]*km/)
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'Reise passt in die Breite')
    if(shots)await p.screenshot({path:shots+'/reise-'+w+'.png',fullPage:true})
    const km=await p.evaluate(()=>{const [,a,b]=location.hash.match(/=(.*)\.\.(.*)/);return Trips.record(a+'..'+b).m});assert.ok(km>1e4)
    await p.locator('.tp-days button').first().click();await p.locator('.dy-head h2').waitFor();await p.goBack();await p.locator('[data-do=map]').click()
    await p.waitForFunction(()=>location.hash==='#karte'&&selected?.id.startsWith('trip:')&&scope?.includes('..'));await p.evaluate(()=>{window.before=days;reload(true)})
    await p.waitForFunction(()=>days!==before&&scope?.includes('..')&&selected?.id.startsWith('trip:'));await p.goBack();await p.locator('[data-do=film]').click();await p.locator('#flyBtn[aria-pressed=true]').waitFor({state:'attached'});await p.evaluate(()=>{location.hash='reise=2001-01-01..2001-01-04'})
    await p.locator('h1',{hasText:'Reise nicht gefunden'}).waitFor();await p.close()}
  }
  // Monatsbericht: aus der Statistik öffnen, Vergleich, Orte, Länder, Tag öffnen. Dazu Länder und Ausreißer in der Statistik.
  const month=async()=>{
   const m=(y,a)=>({[y]:{DE:Array(12).fill(20),AT:Array.from({length:12},(_,i)=>i===6?a:0)}}),stat=y=>({year:y,modes:{},weeks:{},months:Array(12).fill(0),visits:0,streak:1,current_streak:0,places:[],outliers:7,countries:m(y,6)})
   await Promise.all([[390,'light'],[1280,'dark']].map(async([w,scheme])=>{
    const sent=[],p=await open('/#statistik',w,scheme,{reducedMotion:'reduce',serviceWorkers:'block'},true,p=>Promise.all([p.route(u=>u.pathname.startsWith('/api/v1/stats/'),r=>r.fulfill({json:stat(new URL(r.request().url()).pathname.split('/').pop())})),
     p.route(u=>u.pathname==='/api/v1/settings',r=>{if(r.request().method()==='PUT')sent.push(r.request().postDataJSON());return r.fulfill({json:{data:{}}})})]))
    await p.locator('.pg-nav button',{hasText:'Alles'}).click();await p.waitForFunction(()=>Cloud.complete()&&document.querySelectorAll('.st-line').length>=4);await p.locator('#year').selectOption(String(Y-1));await p.locator('#stLands').waitFor()
    assert.match(await text(p,'#stLands'),/2 Ländern[\s\S]*Deutschland[\s\S]*240 Tage[\s\S]*Österreich[\s\S]*6 Tage/);assert.match(await text(p,'#serverStats'),/7 GPS-Ausreißer sind ausgeblendet/)
    await p.evaluate(y=>{location.hash='monat='+y+'-07'},Y-1);await p.locator('#monat .st-best button').first().waitFor();assert.match(await p.title(),/^Monatsbericht Juli/)
    assert.match(await text(p,'.mo-line'),/(mehr|weniger|genauso viel)[\s\S]*Juni[\s\S]*Juli/);assert.equal(await p.locator('.mo-days>*').count(),31);await p.locator('#moNew',{hasText:'schon kanntest'}).waitFor();assert.match(await text(p,'#moLands'),/Österreich[\s\S]*6 Tage/)
    assert.equal(await p.locator('nav a[aria-current=page]').first().getAttribute('href'),'#statistik');assert.ok(await p.locator('#monat a[href^="#reise="]').count())
    await audited(p,'monat-'+w,'#monat')
    await p.evaluate(y=>{location.hash='monat='+y+'-07'},Y-3);await p.locator('.mo-new button').first().waitFor()
    await audited(p,'monat-neu-'+w,'#monat');if(shots)await p.screenshot({path:shots+'/monat-ganz-'+w+'.png',fullPage:true})
    await p.locator('.mo-days button').first().click();await p.locator('.dy-head h2').waitFor()
    await p.evaluate(()=>{location.hash='mehr'});await p.locator('#mehr [data-goto=setLook]').click();await Promise.all([p.waitForResponse(r=>r.request().method()==='PUT'&&r.url().endsWith('/settings')),p.locator('[data-config=hideOutliers]').dispatchEvent('click')]);await p.waitForFunction(()=>cfg.hideOutliers===false&&Cloud.complete());assert.deepEqual(sent,[{outliers:true}])
    // Jahresbericht: Vergleich, Monate mit Vorjahr, größter Tag, Länder, Gebirge umschalten, Sprung in den Monat
    await p.evaluate(y=>{location.hash='jahr='+y},Y-1);await p.locator('#jahr .st-best button').first().waitFor();assert.match(await p.title(),/^Jahresbericht \d{4}/);assert.equal(await p.locator('nav a[aria-current=page]').first().getAttribute('href'),'#statistik')
    assert.match(await text(p,'.yr-line'),/(mehr|weniger|Genauso viel)[\s\S]*(Platz \d von 4 Jahren|stärkstes Jahr)/);assert.equal(await p.locator('.yr-months>a').count(),12);assert.equal(await p.locator('.yr-trips a').count(),1);await p.locator('#yrNew',{hasText:'schon kanntest'}).waitFor();assert.match(await text(p,'#yrLands'),/Deutschland[\s\S]*240 Tage/)
    assert.equal(await p.evaluate(()=>{const d=days.filter(x=>x.day.startsWith(location.hash.slice(6))).reduce((a,b)=>b.m>a.m?b:a);return document.querySelector('.yr-top [data-day]').dataset.day===d.day||document.querySelector('.yr-top button[data-day]').dataset.day===d.day}),true)
    await p.locator('.yr-hero [data-show=up]').click();assert.match(await p.locator('#yrStage canvas').getAttribute('aria-label'),/Aufstieg je Tag im Jahr/);await audited(p,'jahr-'+w,'#jahr')
    await p.locator('.yr-months>a').nth(6).click();await p.waitForFunction(()=>/^#monat=\d{4}-07$/.test(location.hash)&&document.querySelector('#monat h1')?.textContent.startsWith('Monatsbericht Juli'))
    await p.evaluate(()=>{location.hash='jahr=1999'});await p.locator('#jahr').getByText('liegen noch keine Daten vor').waitFor()
    await p.evaluate(()=>{location.hash='monat=1999-01'});await p.getByText('Für diesen Monat liegen noch keine Daten vor').waitFor();await p.close()}))
  }
  // Reisebuch: abbrechen, dann ein echtes PDF mit Titel, Überblick, einer Seite je Tag und Quellen
  const book=async()=>{
   const p=await open('/#reisen',390,'light');await p.waitForFunction(()=>document.querySelectorAll('.tp-card').length>=3);await p.locator('.tp-card').first().click()
   assert.equal(await p.evaluate(()=>typeof Book),'undefined','Dateien erst bei Bedarf');await p.locator('[data-do=book]').click();await p.locator('#bookForm').waitFor()
   assert.equal(await p.evaluate(()=>modal.scrollWidth<=modal.clientWidth),true,'Reisebuch passt in die Breite');// Erst messen, wenn der Dialog eingeblendet ist: halb durchsichtig stimmt der Kontrast nicht.
   await p.evaluate(()=>Promise.all(modal.getAnimations({subtree:true}).map(a=>a.finished)));await audited(p,'reisebuch','#modal')
   await p.locator('#bookForm button').click();await p.locator('.bk-acts button',{hasText:'Abbrechen'}).click();await p.locator('#bookForm').waitFor()
   await p.locator('[name=title]').fill('Harz (Süd) mit Ráďo 日本');await p.locator('[name=format]').selectOption('square');await p.locator('#bookForm button').click()
   await p.locator('.bk-acts button',{hasText:'PDF speichern'}).waitFor({timeout:120000});assert.match(await text(p,'.bk-run p'),/Fertig: \d+ Seiten/)
   const [head,pages,want]=await p.evaluate(async()=>{const s=await (await fetch(document.querySelector('.bk-acts a').href)).blob().then(b=>b.arrayBuffer()).then(b=>new TextDecoder('latin1').decode(b)),[,a,b]=location.hash.match(/=(.*)\.\.(.*)/);return [s.slice(0,5),s.match(/\/Type\/Page\//g).length,Trips.inside(a+'..'+b).length+3]})
   assert.equal(head,'%PDF-');assert.equal(pages,want);assert.equal(await p.locator('.bk-scene').count(),0);await p.close()
  }
  // Rückblick auf der Karte: Inhalt, ansehen, danach für heute weg, Film, Abschalten
  const memory=async()=>{
   const M='#memory ';await Promise.all([[390,'light'],[1280,'dark']].map(async([w,scheme])=>{
    // Ohne Service Worker: In WebKit laufen Anfragen sonst an den nachgestellten Antworten vorbei, sobald er übernimmt.
    const p=await open('/#karte',w,scheme,{reducedMotion:'reduce',serviceWorkers:'block'},true,p=>Promise.all([
     p.route(u=>u.pathname==='/api/v1/weather/day',r=>{const d=new URL(r.request().url()).searchParams.get('day'),v=x=>Array(24).fill(x);return r.fulfill({json:{time:v(0).map((_,i)=>d+'T'+String(i).padStart(2,'0')+':00'),temperature_2m:v(-2),weather_code:v(73),precipitation:v(1),cloud_cover:v(90),wind_speed_10m:v(9)}})}),
     p.route(u=>u.pathname==='/api/v1/photos'&&u.search.includes('day='),r=>r.fulfill({json:[{id:'p1'}]})),p.route(u=>u.pathname==='/api/v1/photos/p1',async r=>r.fulfill({body:await readFile(resolve(root,'sample.webp')),contentType:'image/webp'}))]))
    await p.locator(M+'.mem-photo').waitFor();await p.locator(M+'.mem-wx b').waitFor();assert.match(await text(p,M+'h2'),/^(Heute|Um diese Zeit) vor /);assert.match(await text(p,M+'p'),/\d{4} · .*km/)
    // Rechts und unten nichts verdecken: Karte liegt über Zeitachse und Leiste.
    assert.ok(await p.evaluate(()=>{const a=document.querySelector('#memory').getBoundingClientRect(),b=document.querySelector('#player');return b.hidden||a.bottom<=b.getBoundingClientRect().top}),'Zeitachse bleibt frei')
    // Nur die Rückblick-Karte: Ortsmarken darunter lassen sich mit der Landkarte verschieben.
    await audited(p,'rueckblick-'+w,'#memory')
    const day=await p.evaluate(()=>{reload(true);return Rhythm.memories(days,new Date().toLocaleDateString('sv'))[0].d.day});await p.waitForTimeout(300);assert.equal(await p.locator('#memory').count(),1,'bleibt beim Nachladen')
    if(w<500){await p.locator(M+'[data-do=day]').click();await p.locator('.dy-head h2').waitFor();assert.equal(await p.evaluate(()=>selectedDay),day);await p.goBack()}
    else{await p.locator(M+'[data-do=film]').click();await p.locator('#flyBtn[aria-pressed=true]').waitFor({state:'attached'});assert.equal(await p.evaluate(()=>scope),day)}
    assert.equal(await p.locator('#memory').count(),0)
    // Zweiter Besuch als neue Seite mit gleichem Speicher: Ein Neuladen bricht laufende Kartenbilder ab, WebKit meldet das als Seitenfehler.
    const q=await open('/#karte',w,scheme,{reducedMotion:'reduce',storageState:await p.context().storageState()});await p.close()
    await q.waitForFunction(()=>Cloud.complete()&&new Set(days.map(d=>d.day.slice(0,4))).size===4);await q.waitForTimeout(300);assert.equal(await q.locator('#memory').count(),0,'heute erledigt')
    await q.evaluate(()=>{localStorage.removeItem('lh2gpx-memory');Memory.update()});assert.equal(await q.locator('#memory').count(),1)
    await q.evaluate(()=>{cfg.memory=false;Memory.update()});assert.equal(await q.locator('#memory').count(),0,'abgeschaltet');await q.close()}))
  }
  // Lebensfilm: läuft, springt nach Kapitel, zeichnet Licht auf den Globus, Film Bild für Bild mit nachgestelltem Encoder
  const life=async()=>{
   const p=await open('/#statistik',390,'light',{serviceWorkers:'block'},true,p=>Promise.all([p.route(u=>u.pathname==='/mediabunny.js',r=>r.fulfill({contentType:'text/javascript',body:`export const canEncodeAudio=async()=>false;export class Mp4OutputFormat{}export class StreamTarget{constructor(s){this.w=s.getWriter()}}
    export class EncodedPacket{constructor(...a){this.a=a}}export class EncodedVideoPacketSource{async add(k){(window.packets??=[]).push([k.a[1],k.a[2]])}}
    export class Output{constructor(o){this.w=o.target.w}addVideoTrack(){}addAudioTrack(){}async start(){await this.w.write({data:new Uint8Array(16),position:0})}async finalize(){await this.w.write({data:new Uint8Array(5<<20),position:16});await this.w.write({data:new Uint8Array([7]),position:3})}}`})),
    p.addInitScript(()=>{window.VideoFrame=class{constructor(c,o){Object.assign(this,o,{w:c.width,h:c.height})}close(){}};window.VideoEncoder=class{static async isConfigSupported(){return {supported:true}}constructor(o){this.o=o;this.state='unconfigured';this.encodeQueueSize=0}configure(){this.state='configured'}
     encode(f,{keyFrame}){(window.film??=[]).push([f.timestamp/1e6,f.w,f.h]);this.o.output({type:keyFrame?'key':'delta',timestamp:f.timestamp,duration:f.duration,byteLength:4,copyTo(d){d.fill(1)}},{decoderConfig:{codec:'avc1',codedWidth:f.w,codedHeight:f.h}})}async flush(){}close(){this.state='closed'}}})]))
   await p.locator('.pg-nav button',{hasText:'Alles'}).click()
   await p.waitForFunction(()=>Cloud.complete()&&document.querySelectorAll('.st-line').length>=4)
   await p.evaluate(()=>{cfg.online=false});await p.locator('#lifeFilm').click();await p.waitForFunction(()=>typeof LifeFilm==="object"&&LifeFilm.ui?.playing);await p.locator('.lf [data-l=play]').click()
   const at=()=>p.locator('.lf input').getAttribute('aria-valuetext');await p.locator('.lf input').fill('1000');assert.match(await at(),/Abspann, [\d.]+ km/)
   await p.locator('.lf input').fill('0');await p.locator('.lf [data-l=next]').click();assert.equal(await at(),String(Y-3))
   const lit=()=>p.evaluate(()=>new Promise(ok=>{const m=LifeFilm.ui.map;m.once('render',()=>{const c=document.createElement('canvas');c.width=c.height=80;const g=c.getContext('2d');g.drawImage(m.getCanvas(),0,0,80,80);const d=g.getImageData(0,0,80,80).data;let n=0;for(let i=0;i<d.length;i+=4)if(Math.max(d[i],d[i+1],d[i+2])>140)n++;ok(n)});m.triggerRepaint()}))
   const dark=await lit();await p.evaluate(()=>LifeFilm.ui.seek(LifeFilm.ui.p.shots[0].to-.1));const light=await lit();assert.ok(light>5,'Lichtspuren sichtbar: '+dark+', '+light);await p.evaluate(()=>{LifeFilm.ui.lights.at(0)});assert.ok(await lit()<light-5,'ohne Wege kein Licht')
   await audited(p,'lebensfilm','.lf')
   // Anpassen: eine Reise abwählen, dann hat sie keinen Kameraflug mehr; Musik aus bleibt gemerkt
   const flown=()=>p.evaluate(()=>LifeFilm.ui.p.shots.filter(s=>s.trip).length),before=await flown(),known=await p.evaluate(()=>LifeFilm.ui.p.all.length)
   await p.locator('.lf [data-l=edit]').click();await p.locator('.lf-form').waitFor();assert.equal(await p.locator('.lf-form [data-trip]').count(),known)
   if(before){await p.locator('.lf-form [data-trip]:checked').first().uncheck();assert.equal(await p.locator('.lf-form [data-v=auto]').isChecked(),false);await p.locator('.lf-form [data-v=music]').uncheck();await p.locator('.ui-sheet button',{hasText:'Übernehmen'}).click()
    await p.waitForFunction(n=>LifeFilm.ui.p.shots.filter(s=>s.trip).length===n&&LifeFilm.ui.playing,before-1);await p.locator('.lf [data-l=play]').click();assert.equal(await p.locator('.lf [data-l=sound]').getAttribute('aria-pressed'),'false');await p.evaluate(()=>{cfg.lifeTrips=null})}
   else await p.keyboard.press('Escape')
   await p.locator('.lf [data-l=video]').click();assert.match(await text(p,'.film-form [data-v=sum]'),/60 Sekunden, 720 × 1280/);await p.locator('.ui-sheet button',{hasText:'Video erstellen'}).click()
   // Abschnitte liegen auf dem Gerät: anhalten, neu laden, fortsetzen, fertiges Video nach erneutem Neuladen speichern
   const next=()=>p.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('lh2gpx-film',1);r.onsuccess=()=>{const q=r.result.transaction('f').objectStore('f').get('job');q.onsuccess=()=>{r.result.close();ok(q.result?.next??-1)}}}))
   // Ein paar Bilder echt zeichnen, danach nur noch Ablauf und Speichern prüfen: ohne Grafikkarte kostet jedes Kartenbild über eine Sekunde und bremst die Nachbartests.
   const ease=n=>p.waitForFunction(n=>typeof LifeFilm==='object'&&LifeFilm.ui?.rec&&window.film?.length>=n&&(LifeFilm.ui.map.redraw=LifeFilm.ui.map.triggerRepaint=()=>{},true),n,{timeout:90000,polling:50})
   await ease(4);await p.waitForFunction(()=>window.film?.length>65,null,{timeout:90000});assert.deepEqual(await p.evaluate(()=>film[3].map(x=>Math.round(x*30)/30)),[.1,720,1280])
   await p.keyboard.press('Escape');await p.waitForFunction(()=>!LifeFilm.ui.rec);const had=await next();assert.ok(had>=1,'Abschnitt gesichert')
   // Rest abkürzen: bis auf den letzten Abschnitt gelten alle als fertig
   await p.evaluate(()=>new Promise(ok=>{const r=indexedDB.open('lh2gpx-film',1);r.onsuccess=()=>{const t=r.result.transaction('f','readwrite'),o=t.objectStore('f'),q=o.get('job'),a=o.get('part/00000');a.onsuccess=()=>{const j=q.result;for(let i=j.next;i<j.parts-1;i++)o.put(a.result,'part/'+String(i).padStart(5,'0'));j.next=j.parts-1;o.put(j,'job')};t.oncomplete=()=>{r.result.close();localStorage.setItem('lh2gpx-film','part');ok()}}}))
   await p.evaluate(()=>{cfg.online=false;return save()}) // sonst wartet jedes Bild auf Kacheln, die es im Test nicht gibt
   await p.reload();await p.locator('.ui-toast button',{hasText:'Fortsetzen'}).click();const from=Date.now();await ease(1);await p.locator('.film-done').waitFor({timeout:300000}).catch(async e=>{throw Error('Fortsetzen hängt bei „'+await p.locator('.lf-note').textContent().catch(()=>'')+'“, Bilder: '+await p.evaluate(()=>window.film?.length)+'\n'+e.message)});console.log('Lebensfilm fortgesetzt in '+Math.round((Date.now()-from)/1000)+' s')
   assert.ok(await p.evaluate(()=>film.length<=60&&film[0][0]>50&&packets.length>100),'nur der letzte Abschnitt wird gezeichnet')
   await p.reload();await p.locator('.ui-toast button',{hasText:'Öffnen'}).click();await p.locator('.film-done').waitFor()
   const [d]=await Promise.all([p.waitForEvent('download'),p.locator('.ui-sheet button',{hasText:/^(Speichern|Als Datei laden)$/}).click()]),bytes=require('node:fs').readFileSync(await d.path());assert.match(d.suggestedFilename(),/^lh2gpx-lebensfilm-.*\.mp4$/);assert.equal(bytes.length,(5<<20)+16);assert.equal(bytes[3],7,'nachgetragene Länge am Dateianfang')
   await p.keyboard.press('Escape');await p.locator('.film-done').waitFor({state:'detached'})
   await p.locator('.pg-nav button',{hasText:'Alles'}).click();await p.evaluate(()=>{cfg.online=false});await p.locator('#lifeFilm').click();await p.waitForFunction(()=>LifeFilm.ui?.playing);await p.locator('.lf [data-l=video]').click();await p.locator('.lf-last [data-r=drop]').click();await p.locator('.lf-last').waitFor({state:'detached'});await p.keyboard.press('Escape')
   await p.locator('.lf [data-l=close]').click();await p.locator('.lf').waitFor({state:'detached'});await p.close()
  }
  const lab=async()=>{
   // Das neueste Jahr lädt zuerst und hat noch keinen Weg, wie am Jahresanfang.
   const p=await open('/tour.html',1280,'light',{},true,async p=>{await p.route(u=>u.pathname==='/api/v1/records',r=>r.fulfill({json:[[Y+1,0,0],...years]}));await p.route(u=>u.pathname==='/api/v1/records/'+(Y+1),r=>r.fulfill({json:{tracks:[],events:[]}}))})
   await p.locator('#shelf [aria-pressed=true]').waitFor();assert.match(await text(p,'#kind'),/Webkonto/i)
   await p.locator('#waysSort').selectOption('km');const km=(await p.locator('#shelf b').allInnerTexts()).slice(0,20).map(t=>parseFloat(t.replace(',','.')));assert.deepEqual(km,km.slice().sort((a,b)=>b-a))
   await p.locator('[data-kind=day]').click();await p.locator('#shelf button').first().click();await p.locator('#shelf button').first().and(p.locator('[aria-pressed=true]')).waitFor()
   assert.match(await text(p,'#slopeKey'),/steil bergauf/);await p.locator('[data-series=speed]').click();assert.match(await text(p,'#seriesNote'),/km\/h/)
   await p.locator('#spots button',{hasText:'Höchster Punkt'}).click();assert.ok(+await p.locator('#position').inputValue()>0)
   await p.locator('#cine').click();assert.ok(await p.evaluate(()=>document.body.classList.contains('lab-wide')));await p.keyboard.press('Escape');assert.equal(await p.evaluate(()=>document.body.classList.contains('lab-wide')),false)
   await p.close()
   // Ohne Konto: Beispieljahre im Regal, der Bergtag offen, keine Abfrage der Wege
   const q=await open('/tour.html',390,'light',{},false);await q.locator('#waysHint a').waitFor();await q.locator('#shelf [aria-pressed=true]').waitFor();assert.match(await text(q,'#kind'),/Beispieltour/i);assert.match(await text(q,'#trailname'),/Stilfser Joch/);assert.ok(await q.locator('#shelf button').count()>20);await q.close()
  }
  const still=async([path,w,s,name,ready])=>{
   const p=await open(path,w,s,{reducedMotion:'reduce'});if(path==='/#statistik')await p.locator('.pg-nav button',{hasText:'Alles'}).click();await p.locator(ready).first().waitFor();await p.waitForTimeout(900)
   if(path==='/tour.html')await p.locator('#look').click()
   if(path==='/#tage'){
    const segments=await p.locator('.dy-lane .dy-segment').evaluateAll(nodes=>nodes.map(n=>{
     const lane=n.closest('.dy-lane').getBoundingClientRect(),mark=n.querySelector('.dy-mark').getBoundingClientRect(),hit=n.querySelector('button').getBoundingClientRect(),from=parseFloat(n.style.getPropertyValue('--from')),span=parseFloat(n.style.getPropertyValue('--span'))
     return {w:hit.width,h:hit.height,left:hit.left,right:hit.right,top:hit.top,bottom:hit.bottom,within:hit.left>=lane.left-.1&&hit.right<=lane.right+.1,scaled:Math.abs(mark.left-lane.left-lane.width*from/100)<1&&Math.abs(mark.width-Math.max(4,lane.width*span/100))<1}
    }))
    assert.ok(segments.length>0,name+': Zeitband vorhanden')
    assert.ok(segments.every(x=>x.w>=23.9&&x.h>=23.9&&x.within&&x.scaled),name+': Trefferflächen mindestens 24px, Zeitband maßstabsgetreu: '+JSON.stringify(segments))
    assert.ok(segments.every((a,i)=>segments.slice(i+1).every(b=>a.right<=b.left+.1||b.right<=a.left+.1||a.bottom<=b.top+.1||b.bottom<=a.top+.1)),name+': keine überlappenden Trefferflächen')
   }
   await audited(p,name);await p.close()
  }
  const D='#dayDetail .rv',S='.st-curves svg',L='#shelf [aria-pressed=true]'
  await Promise.all([days(),stats(),trips(),lab()])
  await Promise.all([memory(),month()])
  // Der Lebensfilm lastet den Rechner ohne Grafikkarte allein aus, daneben liefen andere Seiten in die Zeitgrenze.
  await life()
  // Das Reisebuch rechnet acht große Reliefs: ohne Grafikkarte über eine Minute, neben anderen 3D-Seiten über der Zeitgrenze.
  await book()
  await Promise.all([['/#tage',390,'light','tage-handy-hell',D],['/#tage',1280,'dark','tage-desktop-dunkel',D],['/#statistik',390,'dark','statistik-handy-dunkel',S]].map(still))
  await Promise.all([['/#statistik',1280,'light','statistik-desktop-hell',S],['/tour.html',390,'dark','3d-handy-dunkel',L],['/tour.html',1280,'light','3d-desktop-hell',L]].map(still))
  assert.deepEqual([errors,faults],[[],[]])
  console.log('PASS: Tage, Statistik und 3D-Seite')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
