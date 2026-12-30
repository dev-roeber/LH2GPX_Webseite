'use strict'
/* „Mehr“ und Admin-Cockpit mit nachgestellter API: Inhalte, Bedienung, 3D-Flächen, Barrierefreiheit (axe, hell und dunkel).
   LH2GPX_SHOTS=/pfad speichert zusätzlich Bildschirmfotos. */
const {chromium,webkit}=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const {createServer}=require('node:http'),{readFile}=require('node:fs/promises'),{resolve,extname,sep}=require('node:path'),assert=require('node:assert/strict')
const root=resolve('dist'),axe=require('node:fs').readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'),shots=process.env.LH2GPX_SHOTS
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.woff':'font/woff'}
const iso=min=>new Date(Date.now()-min*6e4).toISOString(),GB=2**30
const uid=i=>'00000000-0000-4000-8000-'+String(i).padStart(12,'0')
const people=[['Alex Beispiel','admin',1.9,4],['Kim Muster','user',3.4,5],['Robin Test','user',.7,1],['Sam Probe','user',.2,1],['Toni Demo','user',.05,1]]
const users=people.map(([n,role,gb,q],i)=>({user_id:uid(i),email:n.split(' ')[0].toLowerCase()+'@example.org',display_name:n,role,disabled:i===3,used_bytes:Math.round(gb*GB),quota_bytes:q*GB,last_login_at:iso(40+i*900),sessions:3-i%3,devices:i%3,imports:4+i,providers:i%2?['password']:['passkey','google'],email_verified:true}))
const ua=['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Safari/605','Mozilla/5.0 (Windows NT 10.0) Chrome/140 Safari/537','Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Safari/605']
const acts=['login.password','login.passkey','login.google','admin.user.update','passkey.add','account.export','login.password','admin.session.revoke']
const audit=Array.from({length:160},(_,i)=>({id:400-i,created_at:iso(i*i*.55+i*7),actor_user_id:uid(i%5),target_user_id:i%4===3?uid(1):null,action:acts[i*7%8],detail:i%4===3?{role:'user'}:{},actor_email:users[i%5].email,target_email:i%4===3?users[1].email:null}))
const overview={accounts:{total:5,active:4,disabled:1,admins:1,new_7d:1,logins_24h:6,logins_7d:31},storage:{used_bytes:users.reduce((s,u)=>s+u.used_bytes,0),quota_bytes:12*GB},sessions_active:9,identities_by_provider:{password:3,google:2,passkey:4},
 activity_7d:[4,7,3,9,6,2,8].map((l,i)=>({day:new Date(Date.now()-(6-i)*864e5).toISOString().slice(0,10),logins:l,events:l*2+i%3*4})),
 top_storage:[...users].sort((a,b)=>b.used_bytes-a.used_bytes),auth_config:{google:true,apple:false,password:true,passkey:true,registration:false},
 system:{db_migration:24,devices_total:4,devices_sync_enabled:3,errors_24h:2,errors_unique:3,shares_active:5,imports_by_state:{done:41,running:1},exports_by_state:{}},
 backups:{dump:{at:'',age_s:36e3,bytes:1e6},base:{at:'',age_s:9*86400,bytes:1e6}},runtime:{uptime_s:356400,db_size_bytes:2.1*GB,imports_active:1,exports_active:0,disk_free_bytes:62*GB,disk_total_bytes:100*GB,mem_rss_bytes:148e6,load_1m:.42,db_ping_ms:1.8,db_connections:11,db_max_connections:100}}
const calls=[]
// Datenverkehr: Messbeginn vor 40 Tagen, ein Tag Lücke; deutsche Tage
const berlin=ms=>new Date(ms).toLocaleString('sv-SE',{timeZone:'Europe/Berlin'}).slice(0,10),plus=(d,n)=>new Date(Date.parse(d+'T12:00Z')+n*864e5).toISOString().slice(0,10),today=berlin(Date.now())
const GAP=plus(today,-12),share={code:.42,media:.2,geo:.21,api:.13,page:.03,other:.01}
let trafficMode='ok'
const hourVal=(d,h)=>{const s=Date.parse(d)/864e5;return Math.round((2+Math.sin(h/24*6.28-2.2))*(3+s%5)*6e5)},nowH=+new Date().toLocaleString('sv-SE',{timeZone:'Europe/Berlin'}).slice(11,13)
const hoursOf=d=>d===GAP||d>today||d<plus(today,-40)?[]:Array.from({length:d===today?nowH+1:24},(_,h)=>[d,h,hourVal(d,h),Math.round(hourVal(d,h)/9),20+h])
const traffic=u=>{const live={sent_per_s:184320,received_per_s:5120,requests_per_min:96,observed_minutes:48,last:new Date().toISOString(),minutes:Array.from({length:60},(_,i)=>i<12?[0,0,0]:[Math.round(4e5*(2+Math.sin(i*.7)+Math.sin(i*.23))),9000,14])}
 if(u.searchParams.has('live'))return {live}
 const day=u.searchParams.get('day')||today,days=[];if(trafficMode==='empty')return {live:{...live,sent_per_s:0,last:null},today,day,since:null,days:[],hours:[]}
 for(let i=-40;i<=0;i++){const d=plus(today,i),hs=hoursOf(d);if(!hs.length)continue;const t=[2,3,4].map(k=>hs.reduce((s,h)=>s+h[k],0));days.push({day:d,kinds:Object.fromEntries(Object.entries(share).map(([k,f])=>[k,t.map(x=>Math.round(x*f))]))})}
 return {live,today,day,zone:'Europe/Berlin',since:plus(today,-40)+'T00:00:00+01:00',days,hours:Array.from({length:7},(_,i)=>hoursOf(plus(day,i-6))).flat()}}
const admin={
 traffic,
 overview:()=>overview,
 users:u=>({users:users.filter(x=>x.email.includes(u.searchParams.get('q')||'')),total_users:users.length}),
 sessions:()=>({sessions:Array.from({length:9},(_,i)=>({id:uid(90+i),user_id:uid(i%5),email:users[i%5].email,display_name:'',role:users[i%5].role,user_agent:ua[i%3],ip_hint:'203.0.113.0/24',last_seen_at:iso(i*50),expires:iso(-4e4),current:i===0}))}),
 errors:()=>({errors:[['client','TypeError: Load failed','web.js:311',14],['api','ReadTimeout','/api/v1/weather/day',3],['client','WebGL context lost','scene3d.js:88',1]].map(([kind,message,place,count],i)=>({fingerprint:'f'+i,kind,message,place,count,release:'1.0.0',first:iso(9000),last:iso(200*i+30)}))}),
 audit:u=>{const a=audit.filter(e=>e.action.startsWith(u.searchParams.get('action')||'')),o=+u.searchParams.get('offset')||0;return {entries:a.slice(o,o+(+u.searchParams.get('limit')||100))}},
}
const recs={},years=[]
for(let y=2019;y<=2026;y++){const tracks=[];for(let m=0;m<12;m++)for(let d=0;d<Math.round(3+5*(1+Math.sin(m*.55-1.5+y))*(m>2&&m<10?1.3:.5));d++){
  const t=Date.UTC(y,m,1+d*2,9);if(t>Date.now())continue
  tracks.push(['t'+y+m+d,0,0,3,t,t+36e5,9000+d*700,3,y%2?4:null,['google','gpx','tracker'][(m+d)%3],[0,1,2,3].map(i=>[53.1+i*.01,8.2+i*.01+m*.002,t+i*12e5,y%2?10+i:null])])}
 recs['records/'+y]={tracks,events:[]};years.push([y,tracks.length,0])}
const api={'auth/me':{plan:'free',role:'admin',devices:[1,2],device_limit:3,quota:4*GB,used:19e8,parts:{google:12e8,gpx:4e8,tracker:2e8,mixed:1e8}},records:years.reverse(),...recs}
const server=createServer(async(q,r)=>{
 const u=new URL(q.url,'http://localhost'),json=(d,c=200)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(d))}
 if(u.pathname==='/auth/providers')return json({signed_in:true})
 if(u.pathname==='/auth/me')return json({user:'alex',display_name:'Alex Beispiel',role:'admin'})
 if(u.pathname.startsWith('/api/v1/admin/')){const [k,id]=u.pathname.slice(14).split('/');calls.push(q.method+' '+k)
  if(q.method!=='GET')return json({})
  if(k==='users'&&id)return json({...users.find(x=>x.user_id===id),identities:[{provider:'password',label:'Passwort',last_used_at:iso(9)}],sessions:[],devices:[],audit:audit.slice(0,4)})
  return k in admin&&!(k==='traffic'&&trafficMode==='off')?json(admin[k](u)):json({},404)}
 if(u.pathname.startsWith('/api/v1/')){const k=u.pathname.slice(8);return k in api?json(api[k]):json({},404)}
 try{const p=resolve(root,'.'+u.pathname.replace(/\/$/,'/index.html'));if(!p.startsWith(root+sep))throw 0;const b=await readFile(p);r.writeHead(200,{'content-type':mime[extname(p)]||'application/octet-stream'});r.end(b)}catch{r.writeHead(404);r.end()}
})
;(async()=>{
 let browser
 try{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
  const url='http://127.0.0.1:'+server.address().port,wk=process.env.LH2GPX_BROWSER==='webkit'
  browser=await (wk?webkit:chromium).launch({executablePath:(wk?process.env.LH2GPX_WEBKIT:process.env.LH2GPX_CHROMIUM)||undefined,args:wk?[]:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const errors=[]
  const open=async(path,w,scheme,extra={})=>{const p=await browser.newPage({locale:'de-DE',viewport:{width:w,height:w<500?844:900},colorScheme:scheme,...extra});p.setDefaultTimeout(30000);p.on('pageerror',e=>errors.push(path+': '+e.message));p.on('dialog',d=>d.accept())
   // Ohne fremde Server: Ein kurzer Ausfall des Kartendienstes erscheint in WebKit sonst als Seitenfehler.
   await p.route(u=>u.hostname!=='127.0.0.1',r=>r.abort())
   await p.goto(url+path);return p}
  const audited=async(p,name)=>{
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0,name+': kein seitliches Scrollen')
   await p.addScriptTag({content:axe})
   const r=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}))
   assert.deepEqual(r.violations.map(v=>v.id+' '+v.nodes.slice(0,3).map(n=>n.target.join(' ')+' '+(n.any[0]?.message||'').slice(0,140)).join(' | ')),[],name)
   if(shots)await p.screenshot({fullPage:name.includes('verkehr'),path:resolve(shots,name+'.png')})
  }
  // Nicht leer: die Bühne hat sichtbar etwas gezeichnet
  const drawn=(p,s)=>p.waitForFunction(s=>{const c=document.querySelector(s+' canvas');if(!c?.width)return false;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=64)if(d[i]>200)n++;return n>40},s)

  /* ---------- Mehr ---------- */
  let p=await open('/#mehr',1280,'light')
  await p.waitForFunction(()=>+document.querySelector('#mdCount')?.dataset.count>100)
  if(!wk)await drawn(p,'#mdStage')
  await p.locator('#mdRemote progress').waitFor({state:'attached'})
  assert.match(await p.locator('#setCheck').innerText(),/1\/5[\s\S]*Geländehöhen/)
  await p.locator('#setFind').fill('punktab');await p.locator('#setHits button').first().click()
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.config),'gap')
  await p.locator('[data-config="gap"][value="25"]').check()
  assert.equal(await p.evaluate(()=>cfg.gap),25)
  assert.ok(await p.locator('#setGps').isVisible());assert.ok(!await p.locator('#mdData').isVisible()) // immer nur ein Bereich, die Suche öffnet den richtigen
  await p.locator('[data-goto="setLook"]').click();await p.locator('[data-config="unit"][value="mi"]').check()
  assert.equal(await p.evaluate(()=>cfg.unit),'mi')
  await p.locator('[data-goto="setPriv"]').click();await p.locator('#setRadius').fill('3')
  await p.waitForFunction(()=>cfg.radius===500)
  await p.waitForFunction(()=>/2\/5/.test(document.querySelector('#setCheck').innerText))
  assert.match(await p.locator('#setRadiusOut').innerText(),/500 m/)
  await p.waitForFunction(()=>document.querySelector('[data-goto="setPriv"]').hasAttribute('aria-current'))
  await p.locator('[data-goto="alles"]').click();for(const s of ['#mdData','.md-space','#setLook','#setAbout'])assert.ok(await p.locator(s).isVisible(),s)
  await p.locator('[data-config="motion"]').uncheck()
  assert.equal(await p.evaluate(()=>Motion.still()),true)
  await p.close()

  /* ---------- Admin ---------- */
  p=await open('/admin.html',1280,'dark')
  await p.locator('#heroTitle',{hasText:'Läuft, mit Hinweisen.'}).waitFor()
  assert.match(await p.locator('#heroSignals').innerText(),/Wochensicherung: vor 9 Tagen[\s\S]*Laufende Sicherung: noch keine Meldung/)
  assert.match(await p.locator('#systemKv').textContent(),/Tagessicherung\s*vor 10 h/)
  if(!wk)for(const s of ['#coreStage','#activityStage','#storageStage'])await drawn(p,s)
  await p.locator('.adm-kpi',{hasText:'Fehler'}).click()
  assert.equal(new URL(p.url()).hash,'#errors')
  await p.selectOption('#errSort','count')
  assert.match(await p.locator('#errorsList article').first().innerText(),/Load failed/)
  await p.keyboard.press('Escape');await p.locator('h1').click()
  await p.keyboard.press('Control+k');await p.locator('#cmdInput').fill('audit-log');await p.keyboard.press('Enter')
  assert.equal(await p.locator('#panel-audit').isVisible(),true)
  assert.match(await p.locator('#auditList').innerText(),/Anmeldung mit Passkey/)
  assert.equal(await p.locator('.adm-event').count(),100)
  await p.locator('#auditMore').click();await p.waitForFunction(()=>document.querySelectorAll('.adm-event').length===160)
  assert.equal(await p.locator('#auditMore').isVisible(),false)
  await p.locator('.adm-nav [data-tab="security"]').click()
  await p.locator('#sessionSearch').fill('kim@');await p.waitForFunction(()=>document.querySelectorAll('#globalSessionsList article').length===2)
  await p.locator('.adm-nav [data-tab="overview"]').click()
  await p.locator('[data-open-user]').first().click();await p.locator('#sheetUsage',{hasText:'3.40 GB'}).waitFor()
  await p.keyboard.press('Escape')

  /* ---------- Datenverkehr ---------- */
  assert.match(await p.locator('#kpiTraffic').innerText(),/MB[\s\S]*KB\/s jetzt/)
  await p.locator('#kpiTraffic').click()
  assert.equal(new URL(p.url()).hash,'#traffic')
  await p.waitForFunction(()=>document.querySelector('#trRate').textContent==='180 KB/s')
  if(!wk)for(const s of ['#trStage','#trChart','#trKindTower','#trYear']){await p.locator(s).scrollIntoViewIfNeeded({timeout:4000});await drawn(p,s).catch(()=>{throw Error('leer: '+s)})}
  assert.match(await p.locator('#trLiveText').innerText(),/48 Minuten seit dem Serverstart/)
  const title=()=>p.locator('#trTitle').innerText(),table=async()=>(await p.locator('#trTable').textContent())
  assert.equal(await title(),'Heute')
  for(const [i,t] of [[1,'Gestern'],[2,'7 Tage'],[3,'30 Tage'],[5,'Seit Messbeginn']]){await p.locator('#trPeriods button').nth(i).click();assert.equal(await title(),t);assert.equal(await p.locator('#trPeriods [aria-pressed="true"]').count(),1)}
  assert.match(await p.locator('#trPeriods button').nth(3).innerText(),/29 von 30 Tagen/)
  // Älterer Tag: Stunden werden nachgeladen und stimmen mit der Quelle überein
  const old=plus(today,-20);await p.locator('#trDate').fill(old)
  await p.waitForFunction(()=>/^\S+tag, |^Mittwoch, /.test(document.querySelector('#trTitle').textContent)&&!document.querySelector('#trTable').textContent.includes('keine Daten'))
  const oldSum=hoursOf(old).reduce((s,h)=>s+h[2],0);assert.ok((await p.locator('#trFacts').innerText()).includes((oldSum/2**20).toFixed(oldSum/2**20<100?1:0).replace('.',',')+' MB'))
  assert.equal(await p.locator('#trCal [aria-pressed="true"]').getAttribute('data-tr-day'),old)
  // Lücke: keine Daten statt 0
  await p.locator('#trDate').fill(GAP);await p.locator('#trNone',{hasText:'Keine Daten'}).waitFor();assert.equal(await p.locator('#trBody').isVisible(),false)
  await p.locator('#trNext').click();await p.locator('#trBody').waitFor()
  await p.locator('[data-tr-metric="2"]').click();assert.match(await table(),/Abrufe/)
  await p.locator('#trMonths button').last().click();assert.equal(await p.locator('#trPrev').isDisabled(),true)
  await p.close()
  if(shots){const q=await open('/admin.html#traffic',1440,'light');for(const [i,s] of [[2,'#trChart'],[3,'#trKindTower'],[0,'#trYear']]){await q.locator('#trPeriods button').nth(i).click();await q.locator(s).scrollIntoViewIfNeeded();await q.waitForTimeout(1500);await q.screenshot({path:resolve(shots,'zoom'+i+'.png')})}await q.close()}
  trafficMode='off';p=await open('/admin.html#traffic',1280,'light');await p.locator('#trOff',{hasText:'noch nicht freigeschaltet'}).waitFor();assert.equal(await p.locator('#adminState').innerText(),'');await p.close()
  trafficMode='empty';p=await open('/admin.html#traffic',1280,'light');await p.locator('#trNone',{hasText:'noch keinen Abruf'}).waitFor();await p.close()
  trafficMode='ok'
  assert.ok(!calls.some(c=>!c.startsWith('GET')),'nur Lesezugriffe: '+calls)

  /* ---------- Barrierefreiheit, ohne Bewegung ---------- */
  // Höchstens vier Seiten zugleich: Elf auf einmal dauerten auf vollen CI-Rechnern länger als die Wartezeit.
  const views=[['/#mehr',390,'light','mehr-handy-hell'],['/#mehr',1280,'dark','mehr-desktop-dunkel'],['/admin.html',390,'dark','admin-handy-dunkel'],['/admin.html',1280,'light','admin-desktop-hell'],['/admin.html#traffic',390,'light','admin-verkehr-handy-hell'],['/admin.html#traffic',390,'dark','admin-verkehr-handy-dunkel'],['/admin.html#traffic',1280,'light','admin-verkehr-hell'],['/admin.html#traffic',1280,'dark','admin-verkehr-dunkel'],['/admin.html#users',390,'light','admin-konten'],['/admin.html#errors',1280,'dark','admin-fehler'],['/admin.html#audit',390,'light','admin-audit'],['/admin.html#security',1280,'light','admin-sitzungen']]
  await Promise.all([0,1,2,3].map(async()=>{for(let v;v=views.shift();){const [path,w,s,name]=v
   const q=await open(path,w,s,{reducedMotion:'reduce'})
   if(!path.includes('admin'))await q.locator('#mehr [data-goto=alles]').click()
   await q.locator(path.includes('admin')?'#adminApp':'#mdRemote progress').waitFor();await q.waitForTimeout(900)
   await audited(q,name);await q.close()
  }}))
  assert.deepEqual(errors,[])
  console.log('PASS: Mehr und Admin-Cockpit')
 }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exit(1)})
