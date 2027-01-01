// Smoke test: the app shows only Webkonto data (mocked API) and offers the move of an old browser collection.
const {chromium}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const t0=Date.UTC(2021,4,1,9),pts=[0,1,2,3].map(i=>[53.1+i*.003,8.2+i*.003,t0+i*60000,10+i])
const api={
 'auth/me':{plan:'free',devices:[],device_limit:3,quota:2**30,used:0},
 'records':[[2021,4,2],[2020,0,1]],
 'stats/0000':{current_streak:0,streak:2,steepest_day:null,weeks:{},modes:{},visits:3},
 'stats/2021':{current_streak:1,streak:1,steepest_day:{day:'2021-05-01',climb:3},weeks:{'2021-W17':1200},modes:{WALKING:1300},visits:1,places:[{name:'Café',lat:53.1,lon:8.2,visits:3,hours:2.5,first:'2021-05-01',last:'2021-05-09'}]},
 'photos':[{id:'p1',name:'Bild.jpg',day:'2021-05-01',track:'a1',dist:5}],
 'records/2020':{tracks:[],events:[['b2',0,'visit',Date.UTC(2020,1,1),Date.UTC(2020,1,1,1),52,8,null,null,'Alt','',null,'gpx']]},
 'records/2021':{tracks:[['a1',0,0,3,t0,t0+180000,1200,3,4,'google',pts]],names:{a1:'Runde & Meer'},
  events:[['a1',0,'visit',t0-3600000,t0,53.1,8.2,null,null,'Café','',null,'google'],['a1',1,'activity',t0,t0+180000,53.1,8.2,53.109,8.209,null,'WALKING',1300,'google']]},
}
let early=true;const open=new Set()
const asked={},near=[],found=[],tiles=[],saved=[],named=[]
const server=createServer(async(req,res)=>{
 const u=new URL(req.url,'http://localhost')
 if(u.pathname.startsWith('/api/v1/')){const key=u.pathname.slice(8);res.setHeader('content-type','application/json')
  // Der öffentliche Server lässt die Schnittstelle nur mit diesem Kopf durch.
  if(key==='tracks'&&req.headers['x-web1']!=='1'){res.statusCode=404;return res.end('{}')}
  if(key==='tracks'&&u.searchParams.has('place')){const wide=u.searchParams.get('wide')==='true',q=u.searchParams.get('place');found.push([q,wide,u.searchParams.has('lat')])
   return res.end(JSON.stringify(wide?[{name:'Rue de Rivoli',detail:'75001 Paris, Frankreich',lat:48.86,lon:2.34,kind:'a',box:[2.33,48.85,2.35,48.87]}]:q.startsWith('Lange')?[{name:'Lange Straße <i>',detail:'26122 Oldenburg',lat:53.14,lon:8.21,kind:'a'}]:[]))}
  if(key==='tracks'&&u.searchParams.has('lat')){near.push(+u.searchParams.get('radius'));return res.end(JSON.stringify({total:2,seconds:5400,first:new Date(t0-864e5).toISOString(),day_count:2,days:[{day:'2021-05-01',start:new Date(t0).toISOString(),end:new Date(t0+54e5).toISOString(),seconds:5400,name:'Café <b>'},{day:'2021-04-30',start:new Date(t0-864e5).toISOString(),end:new Date(t0-864e5).toISOString(),seconds:0,name:null}]}))}
  if(key in api)return res.end(JSON.stringify(api[key]))
  if(key==='tracks/a1/points'){const on=u.searchParams.get('roads')==='true',row=p=>[...p,null];return res.end(JSON.stringify(on?[row(pts[0]),[53.1,8.21,t0+30000,10.5,null],...pts.slice(1).map(row)]:pts.map(row)))}
  if(key.startsWith('map/vectors/')){tiles.push(u.search);const n=asked[u.pathname]=(asked[u.pathname]||0)+1;res.setHeader('content-type','application/vnd.mapbox-vector-tile');const soon=early&&!/0\/0\/0/.test(key)&&n<3;open[soon?'add':'delete'](u.pathname);res.setHeader('etag','W/"s4-u1-v1-'+(soon?'p0123456789abcdef':'1-0-0')+'"');return res.end('')}
  if(key==='settings'&&req.method==='POST'){let t='';for await(const d of req)t+=d;const n=JSON.parse(t).names;if(n){named.push(...n);return res.end(JSON.stringify({notices:[],renamed:n.map(x=>x.track)}))}}
  if(key==='settings'){if(req.method==='PUT'){let t='';for await(const d of req)t+=d;saved.push(JSON.parse(t))}return res.end('{"data":{}}')}
  res.statusCode=404;return res.end('{}')}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0
  res.setHeader('content-type',mime[extname(p)]||'application/octet-stream');res.end(await readFile(p))}catch{res.statusCode=404;res.end('')}
})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({locale:'de-DE',viewport:{width:1280,height:900}}),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+server.address().port+'/#karte')
  await page.locator('#side .tag',{hasText:'Webkonto'}).waitFor()
  // „Wann war ich hier?“: Tippen sucht, wählt aber keinen Weg; ein Treffer öffnet den Tag
  await page.locator('#hereWhen').click()
  await page.locator('#map canvas.maplibregl-canvas').click({position:{x:400,y:520}})
  await page.locator('.hw-box [role=status]',{hasText:'An 2 Tagen hier, zusammen 1 h 30 min'}).waitFor()
  assert.equal(await page.locator('.hw-box li').count(),2)
  assert.match(await page.locator('.hw-box li small').innerText(),/Café <b>/)
  await page.locator('.hw-box select').selectOption('1000')
  await page.waitForFunction(()=>document.querySelectorAll('.hw-box li').length===2)
  assert.equal(near.at(-1),1000)
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT})
  await page.locator('.hw-box li button').first().click()
  assert.match(await page.evaluate(()=>cfg.range),/^2021-05-01\.\.2021-05-01$/)
  assert.equal(await page.locator('.hw-box').count(),0)
  // Streckenname aus dem Webkonto: sichtbar, umbenennbar, für die Auswertung bleibt es eine Google-Strecke
  await page.evaluate(()=>{selected=records.find(r=>r.cloud?.track==='a1'&&r.kind==='track');drawMap()})
  await page.locator('#side .item b',{hasText:'Runde & Meer'}).waitFor();await page.waitForFunction(()=>document.querySelector('#track').textContent.startsWith('Runde & Meer'))
  await page.locator('#renameSel').click();await page.locator('#trackName').fill(' Abends <b> ');await page.locator('#renameForm button').click()
  await page.locator('#side .item b',{hasText:'Abends <b>'}).waitFor();assert.deepEqual(named,[{track:'a1',name:'Abends <b>'}])
  assert.equal(await page.evaluate(()=>selected.name),'Standortverlauf')
  assert.ok(await page.evaluate(()=>{const s=document.querySelector('#side').getBoundingClientRect();return [...document.querySelectorAll('#side .spread button,#renameSel')].every(b=>b.getBoundingClientRect().right<=s.right&&b.scrollWidth<=b.clientWidth+1)}))
  if(process.env.SHOT){await page.locator('#renameSel').scrollIntoViewIfNeeded();await page.screenshot({path:process.env.SHOT.replace('.png','-name.png')})}
  // An Straßen angepasst: mehr Punkte, aber die gemessenen Kilometer. Auch ein einzelner Tag kommt von den Serverkacheln.
  await page.waitForFunction(()=>selected&&replay?.id===selected.id&&replay.pts.length===5&&!!map.getLayer('account-vectors'))
  assert.equal(await page.evaluate(()=>Math.round(series.d.at(-1))),1200);assert.match(tiles.at(-1),/start=2021-05-01/)
  // Läuft eine Aufzeichnung, kommen die vorläufigen Kacheln von selbst noch einmal, fertige nicht.
  await assert.doesNotReject((async()=>{for(let i=0;i<80&&!Object.values(asked).some(n=>n===3);i++)await page.waitForTimeout(250);assert.ok(Object.values(asked).some(n=>n===3),JSON.stringify(asked))})());early=false
  // Neu gezeichnet ohne neue Daten: Die fertigen Kacheln bleiben liegen, nur der Stand wird erfragt.
  // Was eben noch vorläufig kam, wird vorher ein letztes Mal geholt. Gezählt wird nur, was noch auf der Karte liegt.
  {const due=async()=>{const now=await page.evaluate(()=>{const m=map.style.tileManagers['account-vectors'];return m?m.getVisibleCoordinates().map(t=>['/api/v1/map/vectors',t.canonical.z,t.canonical.x,t.canonical.y].join('/')+'.mvt'):[]});return now.filter(k=>open.has(k))}
   for(let i=0;i<120&&(await due()).length;i++)await page.waitForTimeout(250);assert.deepEqual(await due(),[])
   await page.waitForFunction(()=>map.areTilesLoaded());const rest=()=>JSON.stringify(Object.entries(asked).filter(([k])=>!/0\/0\/0/.test(k))),was=rest(),probes=asked['/api/v1/map/vectors/0/0/0.mvt']
   await page.evaluate(()=>drawMap(false));await page.waitForTimeout(800);assert.equal(rest(),was);assert.equal(asked['/api/v1/map/vectors/0/0/0.mvt'],probes+1);assert.ok(await page.evaluate(()=>!!map.getLayer('account-vectors')))}
  assert.deepEqual(await page.evaluate(async()=>[(await loadRoute(selected)).pts.length,(await Cloud.full(selected)).road]),[4,undefined])
  // Ortssuche: Verzeichnis, eigene Orte, Adresse vom Server, weltweit nur wenn nötig
  await page.locator('#placeFind').click()
  const field=page.locator('.pf-box input'),first=page.locator('.pf-box li').first()
  await field.fill('café');await first.filter({hasText:'Dein Ort'}).waitFor()
  await field.fill('Eiffelturm');await first.filter({hasText:'Frankreich'}).waitFor()
  await page.waitForTimeout(900);assert.ok(!found.some(f=>f[1]))
  await field.fill('Lange Str');await page.locator('.pf-box li',{hasText:'Lange Straße <i>'}).waitFor()
  await field.fill('Rue de Rivoli Paris');await first.filter({hasText:'75001 Paris'}).waitFor()
  assert.deepEqual(found.filter(f=>f[1]),[['Rue de Rivoli Paris',true,false]])
  if(process.env.SHOT)await page.screenshot({path:process.env.SHOT.replace('.png','-suche.png')})
  await field.press('Enter')
  await page.waitForFunction(()=>{const c=map.getCenter();return Math.abs(c.lat-48.86)<.02&&Math.abs(c.lng-2.34)<.02&&!map.isMoving()})
  assert.equal(await page.locator('.pf-pin').count(),1)
  await page.locator('[data-pf-here]').click()
  await page.locator('.hw-box [role=status]',{hasText:'An 2 Tagen hier'}).waitFor()
  assert.equal(await page.locator('.pf-box,.pf-pin').count(),0)
  await page.locator('.hw-box [data-hw="x"]').click()
  await page.locator('nav a[href="#statistik"]').click()
  await page.locator('#serverStats',{hasText:'Bester Bergtag'}).waitFor()
  await page.locator('#serverStats',{hasText:'Café'}).waitFor()
  await page.selectOption('#year','Alle Daten')
  await page.waitForFunction(()=>[...document.querySelectorAll('#statistik h2')].some(h=>h.textContent==='Jahre'))
  await page.locator('#serverStats',{hasText:'Längste: 2 Tage'}).waitFor()
  await page.locator('nav a[href="#tage"]').click()
  await page.locator('#photo h3',{hasText:'Fotos · 1'}).waitFor()
  await page.locator('nav a[href="#mehr"]').click()
  await page.waitForFunction(()=>document.querySelector('#mdCount')?.dataset.count==='4')
  assert.match(await page.locator('.md-caption').innerText(),/Im Webkonto/)
  assert.equal(await page.locator('#mdMove').count(),0)
  await page.locator('[data-config=roads]').dispatchEvent('click');for(let i=0;i<100&&!saved.length;i++)await page.waitForTimeout(100) // erst speichern, dann neu laden
  await page.waitForFunction(()=>cfg.roads===false&&Cloud.complete());assert.deepEqual(saved,[{roads:false}])
  await page.locator('nav a[href="#karte"]').first().click();await page.waitForFunction(()=>replay?.pts.length===4&&!map.getLayer('account-vectors'));await page.locator('nav a[href="#mehr"]').click()
  const refreshed=page.waitForResponse(r=>r.url().includes('/api/v1/records?'))
  await page.locator('#mdSync').click()
  assert.equal((await refreshed).status(),200)
  await page.waitForFunction(()=>document.querySelector('#mdCount')?.dataset.count==='4'&&!document.querySelector('#mdSync')?.disabled)
  assert.deepEqual(errors,[])
  console.log('webkonto ok')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
