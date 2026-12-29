'use strict'
/* Anmeldeseite mit nachgestellter API: Anmelden, Registrieren mit Passkey-Angebot, Fehler, Dienst aus, Weiterleitung, 320 px, axe.
   LH2GPX_SHOTS=/pfad schreibt Bildschirmfotos (mit laufender Bewegung und voller Auflösung, auch wenn der Rechner langsam zeichnet). */
const assert=require('node:assert/strict'),http=require('http'),fs=require('fs'),path=require('path'),pw=require(process.env.LH2GPX_PLAYWRIGHT||'playwright')
const engine=process.env.LH2GPX_BROWSER||'chromium',shots=process.env.LH2GPX_SHOTS,dir=path.join(__dirname,'../dist')
const type={'.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json'}
let axe='';try{axe=fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8')}catch{console.log('axe-core fehlt, Prüfung übersprungen')}
let api={},calls=[]
const server=http.createServer((q,r)=>{
 const u=q.url.split('?')[0],json=(c,d)=>{r.writeHead(c,{'content-type':'application/json'});r.end(JSON.stringify(d))}
 if(u.startsWith('/auth/')){let b='';q.on('data',x=>b+=x);q.on('end',()=>{calls.push([u,b?JSON.parse(b):null,q.headers['x-web1']]);const f=api[u];f?json(...f(b?JSON.parse(b):{})):json(404,{})});return}
 fs.readFile(path.join(dir,u==='/'?'index.html':u),(e,d)=>{r.writeHead(e?404:200,{'content-type':type[path.extname(u)||'.html']||'application/octet-stream'});r.end(d)})})
const base=()=>'http://localhost:'+server.address().port
const full={'/auth/providers':()=>[200,{providers:['google','apple'],password:true,passkey:true,registration:true}],'/auth/me':()=>[401,{}],
 '/auth/login':b=>b.password==='richtig-und-lang'?[200,{ok:true,next:b.next}]:[401,{error:'http_error'}],
 '/auth/register':b=>[201,{ok:true,next:b.next}],
 '/auth/passkey/login/options':()=>[200,{challenge_id:'c',options:{challenge:'AAAA',rpId:'localhost',timeout:60000,allowCredentials:[]}}],
 '/auth/passkey/register/options':()=>[200,{challenge_id:'r',options:{challenge:'AAAA',rp:{name:'LH2GPX',id:'localhost'},user:{id:'AAAA',name:'a@example.org',displayName:'A'},pubKeyCredParams:[{type:'public-key',alg:-7}],excludeCredentials:[]}}],
 '/auth/passkey/register/verify':()=>[201,{id:'1'}]}
;(async()=>{
 await new Promise(ok=>server.listen(0,'localhost',ok));const browser=await pw[engine].launch(),errors=[]
 const open=async(url,opt={})=>{const c=await browser.newContext({locale:'de-DE',viewport:{width:1280,height:900},...opt}),p=await c.newPage();p.on('pageerror',e=>errors.push(url+': '+e.message));calls=[];await p.goto(base()+url);return p}
 const check=async(p,name)=>{if(!axe)return;await p.addScriptTag({content:axe});const v=await p.evaluate(()=>axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}).then(r=>r.violations.map(v=>v.id+' '+v.nodes.map(n=>n.target+' '+(n.any[0]?.message||'')).join(' | '))));assert.deepEqual(v,[],name+': axe')}
 try{
  api=full
  // Anmelden: falsches Passwort, dann richtig, mit Rücksprung
  let p=await open('/login.html?next=%2Fimpressum.html')
  await p.locator('#passkeyLogin').waitFor();assert.equal(await p.locator('#providers a').count(),2)
  await check(p,'Anmelden')
  await p.locator('#user').fill('kein-text');await p.locator('#password').fill('falsch');assert.ok(await p.locator('#userHint').isVisible(),'Hinweis zur E-Mail')
  await p.locator('#submit').click();assert.ok(!calls.some(c=>c[0]==='/auth/login'),'ungültige E-Mail wird nicht gesendet')
  await p.locator('#user').fill('a@example.org');await p.locator('#submit').click();await p.getByText('E-Mail oder Passwort stimmt nicht.').waitFor()
  assert.equal(await p.locator('#submit').innerText(),'Anmelden');await check(p,'Fehler')
  await p.locator('#reveal').click();assert.equal(await p.locator('#password').getAttribute('type'),'text')
  await p.locator('#forgot').click();await p.locator('dialog[open]').getByText('Verstanden').click()
  await p.locator('#password').fill('richtig-und-lang');await p.locator('#submit').click();await p.waitForURL('**/impressum.html');await p.context().close()

  // Registrieren: Stärke, Passkey-Angebot, weiter
  p=await open('/login.html?mode=register&next=%2Fimpressum.html');await p.locator('#nameWrap').waitFor()
  assert.ok(!(await p.locator('#passkeyLogin').isVisible()));await p.locator('#user').fill('a@example.org');await p.locator('#password').fill('kurz')
  assert.equal(await p.locator('#passHint').innerText(),'Noch 6 Zeichen.');await p.locator('#submit').click();assert.ok(!calls.some(c=>c[0]==='/auth/register'))
  await p.locator('#password').fill('Mond über dem Pass 7');assert.equal(await p.locator('#meter').getAttribute('data-n'),'3');await check(p,'Registrieren')
  if(engine==='chromium'){const cdp=await p.context().newCDPSession(p);await cdp.send('WebAuthn.enable');await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,isUserVerified:true}})}
  const pk=await p.evaluate(()=>!!window.PublicKeyCredential);await p.locator('#submit').click()
  if(pk){await p.locator('#passkeyPane').waitFor();await check(p,'Passkey-Angebot')
   if(engine==='chromium'){await p.locator('#passkeyAdd').click();await p.waitForURL('**/impressum.html');const v=calls.find(c=>c[0]==='/auth/passkey/register/verify');assert.ok(v&&v[1].credential.response.attestationObject&&v[2]==='1','Passkey gespeichert')}
   else await p.locator('#passkeySkip').click()}
  await p.waitForURL('**/impressum.html');await p.context().close()

  // Fremde Ziele werden nie angesprungen
  for(const bad of ['//evil.example','/\\evil.example','/\t/evil.example','https://evil.example']){p=await open('/login.html?next='+encodeURIComponent(bad));const h=await p.locator('#providers a').first().getAttribute('href');assert.ok(h.endsWith('next=.%2F'),bad+' → '+h);await p.context().close()}

  // Passwort vergessen: ohne Mailversand nur Hinweise, mit Mailversand Link anfordern und einlösen
  p=await open('/login.html');await p.locator('#passkeyLogin').waitFor();await p.locator('#forgot').click();await p.locator('dialog[open]').getByText('Impressum').waitFor();assert.equal(await p.locator('#resetMail').count(),0);await p.context().close()
  api={...full,'/auth/providers':()=>[200,{...full['/auth/providers']()[1],reset:true}],'/auth/password/forgot':()=>[202,{ok:true}],'/auth/password/reset':b=>b.token==='abc'?[200,{ok:true}]:[400,{error:'http_error'}]}
  p=await open('/login.html');await p.locator('#passkeyLogin').waitFor();await p.locator('#user').fill('a@example.org');await p.locator('#forgot').click();await p.waitForTimeout(500);await check(p,'Link anfordern')
  await p.getByText('Link senden').click();await p.getByText('ist der Link unterwegs').waitFor();assert.equal(calls.find(c=>c[0]==='/auth/password/forgot')[1].email,'a@example.org');await p.context().close()
  for(const token of ['alt','abc']){p=await open('/login.html#reset='+token);await p.locator('#newPass').waitFor();assert.ok(!p.url().includes('reset'),'Schlüssel nicht mehr in der Adresse');await p.locator('#newPass').fill('ein-neues-passwort')
   if(token==='alt'){await p.locator('#resetSave').click();await p.getByText('Der Link ist abgelaufen').waitFor();await check(p,'Neues Passwort')}
   else{await p.locator('#resetSave').click();await p.getByText('Neues Passwort gespeichert').waitFor();assert.ok(await p.locator('#loginForm').isVisible())}
   await p.context().close()}
  api=full

  // Erneut bestätigen, Meldung aus der Adresse, Dienst nicht erreichbar, 320 px
  p=await open('/login.html?reauth=1&error=Anmeldung%20abgebrochen.');await p.getByText('Kurz bestätigen').waitFor();assert.ok(await p.locator('#loginError').isVisible());assert.ok(!(await p.locator('#modeTabs').isVisible()));await p.context().close()
  api={};p=await open('/login.html');await p.locator('#retry').waitFor();assert.ok(!(await p.locator('#loginForm').isVisible()));api=full;await p.locator('#retry').click();await p.locator('#passkeyLogin').waitFor();await p.context().close()
  for(const w of [320,390,768,1024]){p=await open('/login.html?mode=register',{viewport:{width:w,height:700}});await p.locator('#nameWrap').waitFor();const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert.ok(over<=1,w+' px: '+over+' px zu breit');await p.context().close()}
  assert.deepEqual(errors,[],'Seitenfehler')

  if(shots){
   const snap=async(name,opt,fn,url='/login.html')=>{const c=await browser.newContext({locale:'de-DE',viewport:{width:1440,height:900},...opt}),q=await c.newPage()
    if(!opt.reducedMotion)await q.addInitScript(()=>{Object.defineProperty(navigator,'webdriver',{get:()=>false});sessionStorage.setItem('lh2gpx-fx-auto','2')})
    if(!opt.reducedMotion)await q.route('**/login3d.js',async r=>r.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(dir,'login3d.js'),'utf8').replace('if(dt>30)slow+=dt;','')}))
    await q.goto(base()+url);await q.locator('#hud').waitFor();if(fn)await fn(q);else await q.waitForTimeout(9000);await q.screenshot({path:path.join(shots,name+'.png')});await c.close()}
   const fill=async q=>{await q.locator('#user').fill('anna@example.org');await q.locator('#password').fill('Mond über dem Pass 7');await q.waitForTimeout(+process.env.LH2GPX_WAIT||9000)}
   const list={desktop:[{colorScheme:'light'},null],dunkel:[{colorScheme:'dark'},fill],register:[{colorScheme:'dark'},fill,'/login.html?mode=register'],iphone:[{...pw.devices['iPhone 15']},null],ruhig:[{reducedMotion:'reduce'},fill]}
   await Promise.all(Object.entries(list).filter(([k])=>!process.env.LH2GPX_ONLY||process.env.LH2GPX_ONLY.split(',').includes(k)).map(([k,a])=>snap('login-'+k,...a)))
  }
  console.log('PASS: login ('+engine+')')
 }catch(e){console.error(e);process.exitCode=1}finally{await browser.close();server.close()}
})()
