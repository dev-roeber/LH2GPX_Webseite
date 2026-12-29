'use strict'
;(()=>{
 const $=s=>document.querySelector(s),q=new URLSearchParams(location.search)
 const next=(n=>{try{return n&&n.startsWith('/')&&new URL(n,location.href).origin===location.origin?n:'./'}catch{return './'}})(q.get('next'))
 const err=m=>{const e=$('#loginError');const txt=m?(window.LH2GPXKit?.errText?LH2GPXKit.errText(m,m):m):'';e.hidden=!txt;e.textContent=txt}
 try{const t=localStorage.getItem('lh2gpx-theme');if(t)document.documentElement.dataset.theme=t}catch{}

 // Base64url helpers for WebAuthn
 const b64uToBuf=s=>{const pad='='.repeat((4-s.length%4)%4);const bin=atob((s+pad).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(bin,c=>c.charCodeAt(0))}
 const bufToB64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')

 // Szene: das Licht fährt die Passstraße so weit hinauf, wie das Formular ausgefüllt ist
 let scene=null,stage={goal:.16,near:0},won=false
 const calm=()=>navigator.webdriver||Motion.still()
 const drive=(goal,near)=>{stage={goal,near};scene?.set(stage)}
 const fmt=n=>Math.round(n).toLocaleString('de-DE')+' m'
 async function openScene(){
  const box=$('#scene'),cv=box.querySelector('canvas'),hud=$('#hud');let shown='',spot=0
  scene=await Login3D.mount(cv,{ready:()=>box.classList.add('on'),head:(h,km)=>{if(performance.now()<spot)return;const t=fmt(h);if(t!==shown){shown=t;$('#hudAlt').textContent=t;$('#hudKm').textContent='km '+km.toLocaleString('de-DE',{minimumFractionDigits:1,maximumFractionDigits:1})}}})
  if(!scene)return
  hud.hidden=false;scene.set(stage);if(won)scene.win()
  const toggle=$('#sceneToggle');toggle.hidden=!scene.moving()
  toggle.onclick=()=>{const p=!scene.paused();scene.pause(p);toggle.setAttribute('aria-pressed',String(p));toggle.setAttribute('aria-label',p?'Animation fortsetzen':'Animation anhalten')}
  if(!scene.moving())return
  let d=null
  addEventListener('pointermove',e=>{if(e.pointerType==='mouse')scene.look(e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1)},{passive:true})
  cv.onpointerdown=e=>{d={x:e.clientX,y:e.clientY,t:e.timeStamp,far:0};cv.setPointerCapture?.(e.pointerId)}
  cv.onpointermove=e=>{if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;d.far+=Math.abs(dx)+Math.abs(dy);scene.turn(-dx*.004,e.pointerType==='mouse'?dy*.003:0,e.timeStamp-d.t);d.x=e.clientX;d.y=e.clientY;d.t=e.timeStamp}
  cv.onpointerup=e=>{const tap=d&&d.far<7;d=null;scene.release();if(tap){const h=scene.ping(e.clientX,e.clientY);if(h){spot=performance.now()+2600;shown='';$('#hudAlt').textContent=fmt(h);$('#hudKm').textContent='hier getippt'}}}
  cv.onpointercancel=()=>{d=null;scene.release()}
 }
 // Erst das Formular, dann die Szene: sie darf den ersten Eindruck nicht bremsen
 addEventListener('hashchange',()=>openReset())
 addEventListener('load',()=>(window.requestIdleCallback||(f=>setTimeout(f,120)))(()=>openScene().catch(e=>console.warn('3D-Szene:',e)),{timeout:900}))

 // Karte neigt sich leicht zum Mauszeiger, außer während der Eingabe
 const card=$('#loginCard')
 if(matchMedia('(hover:hover) and (pointer:fine)').matches)addEventListener('pointermove',e=>{
  if(calm()||innerWidth<=900)return
  const b=card.getBoundingClientRect(),x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height,typing=card.matches(':focus-within'),on=x>-.1&&x<1.1&&y>-.1&&y<1.1
  card.style.setProperty('--ry',typing||!on?'0deg':((x-.5)*4).toFixed(2)+'deg');card.style.setProperty('--rx',typing||!on?'0deg':((.5-y)*3).toFixed(2)+'deg')
  card.style.setProperty('--shine',on?1:0);card.style.setProperty('--mx',x*100+'%');card.style.setProperty('--my',y*100+'%')
 },{passive:true})

 const logos={google:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z"/><path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.8H1.8v3A11.5 11.5 0 0 0 12 23.5Z"/><path fill="#FBBC05" d="M5.6 14.1a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z"/><path fill="#EA4335" d="M12 4.6c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.7l3.8 3C6.5 6.6 9 4.6 12 4.6Z"/></svg>',apple:'<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.4 12.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9-1.7 0-3.3 1-4.2 2.6-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8 2.3-1.3 3.1-2.5c1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4.1ZM13.9 5c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4Z"/></svg>'}
 const names={google:'Google',apple:'Apple'}
 const LAST='lh2gpx-login-via',last=()=>{try{return localStorage.getItem(LAST)}catch{return null}},remember=k=>{try{localStorage.setItem(LAST,k)}catch{}}
 const reauth=q.has('reauth'),hidden=(s,v)=>{$(s).hidden=v},validMail=v=>/^[^@\s]{1,64}@[^@\s]{1,255}\.[^@\s]{2,63}$/.test(v)
 let mode='login',config=null
 const label=()=>mode==='register'?'Konto erstellen':'Anmelden'
 const setLabel=t=>{$('#submit').firstElementChild.textContent=t}

 function fill(){ // Fortschritt des Formulars → Fahrt und Kamera
  const mail=validMail($('#user').value.trim()),pw=$('#password').value,ok=mode==='register'?pw.length>=10:pw.length>0
  $('#user').parentElement.classList.toggle('ok',mail)
  drive(.16+(mail?.34:0)+(ok?.32:0),(mail?.45:0)+(ok?.45:0))
 }
 function strength(){
  const v=$('#password').value,reg=mode==='register',m=$('#meter'),h=$('#passHint');m.hidden=h.hidden=!reg;if(!reg)return
  const kinds=[/[a-zäöüß]/,/[A-ZÄÖÜ]/,/\d/,/[^\wäöüß]/i].filter(r=>r.test(v)).length,name=$('#user').value.split('@')[0].toLowerCase(),weak=/^(.)\1+$/.test(v)||/passwor|123456|qwert/i.test(v)||(name.length>3&&v.toLowerCase().includes(name))
  const n=!v?0:v.length<10||weak?1:v.length>=16||(v.length>=12&&kinds>=3)?3:2;m.dataset.n=n
  h.textContent=!v?'Mindestens 10 Zeichen. Ein kurzer Satz ist leicht zu merken.':v.length<10?'Noch '+(10-v.length)+' Zeichen.':weak?'Lang genug, aber leicht zu erraten.':n===3?'Starkes Passwort.':'Gutes Passwort. Länger ist noch sicherer.'
 }
 function setMode(m,quiet){
  const turn=m!==mode&&!quiet;mode=m;document.body.dataset.mode=m;err('');mailHint('')
  for(const b of document.querySelectorAll('#modeTabs [data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===m))
  const reg=m==='register';hidden('#nameWrap',!reg);hidden('#forgot',reg);hidden('#perks',!reg)
  $('#loginTitle').textContent=reauth&&!reg?'Kurz bestätigen':label();setLabel(label())
  $('#heroTitle').textContent=reg?'Leg los.':reauth?'Bist du es?':'Willkommen zurück.'
  $('#heroText').textContent=reg?'Dein kostenloses Webkonto ist in einer Minute fertig.':reauth?'Für diesen Schritt melde dich bitte noch einmal an.':'Deine Wege, Geräte und Einstellungen warten auf dich.'
  $('#password').setAttribute('autocomplete',reg?'new-password':'current-password')
  $('#loginFine').textContent=reg?'Mit der Registrierung gelten die Datenschutzhinweise.':'Die Grundfunktionen kannst du auch ohne Konto nutzen.'
  heading();layout();strength();fill()
  if(turn&&!calm()&&card.animate){const s=reg?1:-1;card.animate([{transform:'perspective(1100px) rotateY('+s*16+'deg) scale(.97)'},{transform:'none'}],{duration:520,easing:'cubic-bezier(.16,1,.3,1)'})}
 }
 for(const b of document.querySelectorAll('#modeTabs [data-mode]'))b.onclick=()=>setMode(b.dataset.mode)
 const mailHint=t=>{const h=$('#userHint');h.textContent=t;h.hidden=!t;$('#user').toggleAttribute('aria-invalid',!!t);if(t)$('#user').setAttribute('aria-invalid','true')}
 $('#user').oninput=()=>{if(validMail($('#user').value.trim()))mailHint('');fill()}
 $('#user').onblur=()=>{const v=$('#user').value.trim();mailHint(v&&!validMail(v)?'Das sieht noch nicht wie eine E-Mail-Adresse aus.':'')}
 $('#password').oninput=()=>{strength();fill()}
 const caps=e=>{if(e.getModifierState)hidden('#capsHint',!e.getModifierState('CapsLock'))}
 $('#password').onkeydown=$('#password').onkeyup=caps;$('#password').onblur=()=>hidden('#capsHint',true)

 function fail(text){
  err(text);scene?.fail();fill()
  if(!calm()&&card.animate)card.animate([0,-8,7,-5,3,0].map(x=>({transform:'translateX('+x+'px)'})),{duration:380})
 }
 const why=(x,fallback)=>x instanceof TypeError?'Keine Verbindung zum Anmeldedienst. Bitte prüfe dein Netz und versuche es erneut.':LH2GPXKit.errText(x.message,fallback)
 // Der Dienst antwortet bewusst nur mit einem Statuscode (http_error), den Text wählt die Seite
 const SAY={400:'bad_request',403:'account_disabled',422:'bad_request',429:'rate_limited'},AT={'auth/password/reset':{400:'Der Link ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an.'},'auth/login':{401:'invalid_credentials'},'auth/register':{403:'registration_closed',409:'email_exists'},'auth/passkey/login/verify':{401:'Diesen Passkey kennt LH2GPX nicht oder die Anfrage ist abgelaufen. Bitte versuche es erneut.'}}
 async function post(url,body,extra){
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...extra},body:JSON.stringify(body||{}),credentials:'same-origin'}),d=await r.json().catch(()=>({}))
  if(!r.ok)throw Error(AT[url]?.[r.status]||SAY[r.status]||(r.status>=500?'database_unavailable':''));return d
 }

 // Geschafft: Licht erreicht die Passhöhe, die Sonne geht auf, dann weiter
 async function finishLogin(target){
  const go=()=>location.replace(target||next);if(calm())return go()
  won=true;scene?.win();const wait=ms=>new Promise(r=>setTimeout(r,ms))
  if(scene?.moving()&&!scene.paused()){card.animate?.([{opacity:1,transform:'none'},{opacity:0,transform:'perspective(1100px) translateY(24px) rotateX(14deg) scale(.94)'}],{duration:460,delay:180,fill:'forwards',easing:'cubic-bezier(.4,0,1,1)'});await wait(1300)}
  document.body.animate?.([{opacity:1},{opacity:0}],{duration:260,fill:'forwards'});await wait(260);go()
 }

 // Der Umschalter ist sichtbar die Überschrift; ohne ihn braucht die Karte eine eigene
 const heading=()=>$('#loginTitle').classList.toggle('ui-sr',!$('#modeTabs').hidden)
 function layout(){
  if(!config)return
  const reg=mode==='register',pk=config.canPasskey&&!reg,box=$('#providers')
  $('#passkeyLogin').hidden=!pk;box.hidden=!box.children.length
  $('#divider').hidden=(!pk&&box.hidden)||!config.password;$('#alt').hidden=!pk&&box.hidden
  for(const a of box.children)a.setAttribute('aria-label',(reg?'Konto erstellen mit ':'Anmelden mit ')+(names[a.dataset.k]||a.dataset.k))
 }
 async function load(){
  hidden('#offline',true)
  try{
   const r=await fetch('auth/providers',{cache:'no-store'});if(!r.ok)throw Error()
   const p=await r.json(),box=$('#providers');config={...p,canPasskey:Boolean(p.passkey&&window.PublicKeyCredential)}
   box.replaceChildren(...(p.providers||[]).map(k=>{const a=document.createElement('a');a.className='provider '+k;a.dataset.k=k;a.href='auth/oidc/'+encodeURIComponent(k)+'/start?next='+encodeURIComponent(next);a.innerHTML=(logos[k]||'')+'<span></span>';a.lastChild.textContent=names[k]||k;a.onclick=()=>{remember(k);drive(.9,1)};return a}))
   const used=last(),el=used==='passkey'?$('#passkeyLogin'):used&&[...box.children].find(a=>a.dataset.k===used)
   if(el){const s=document.createElement('span');s.className='last';s.textContent='Zuletzt genutzt';el.append(s)}
   $('#modeTabs').hidden=!(p.password&&p.registration)||reauth;$('#loginForm').hidden=!p.password
   for(const n of document.querySelectorAll('.login-wait'))n.classList.remove('login-wait')
   heading()
   if(q.get('mode')==='register'&&p.password&&p.registration&&!reauth)setMode('register',true);else layout()
   if(config.canPasskey)suggest()
  }catch{ // Der Hinweis übernimmt genau den Platz des Formulars, sonst springt alles darunter nach oben
   const pane=$('#authPane'),note=$('#offline'),was=pane.offsetHeight
   hidden('#offline',false);for(const s of ['#loginForm','#modeTabs','#alt'])hidden(s,true);heading()
   note.style.minHeight=note.offsetHeight+was-pane.offsetHeight+'px'
  }
 }
 $('#retry').onclick=()=>location.reload()

 // ---------- Passkeys ----------
 let asking=null
 async function ask(opt){
  const d=await post('auth/passkey/login/options',{email:opt.email||null}),pub=d.options
  pub.challenge=b64uToBuf(pub.challenge)
  if(Array.isArray(pub.allowCredentials))pub.allowCredentials=pub.allowCredentials.map(c=>({...c,id:b64uToBuf(c.id)}))
  const cred=await navigator.credentials.get({publicKey:pub,...opt.get});if(!cred)throw Error('Passkey-Anmeldung abgebrochen.')
  const s=cred.response
  drive(.92,1)
  const v=await post('auth/passkey/login/verify',{challenge_id:d.challenge_id,next,credential:{id:cred.id,rawId:bufToB64u(cred.rawId),type:cred.type,response:{clientDataJSON:bufToB64u(s.clientDataJSON),authenticatorData:bufToB64u(s.authenticatorData),signature:bufToB64u(s.signature),userHandle:s.userHandle?bufToB64u(s.userHandle):null}}})
  remember('passkey');await finishLogin(v.next)
 }
 // Der Browser schlägt vorhandene Passkeys direkt im E-Mail-Feld vor (Conditional UI). Die Anfrage gilt fünf Minuten.
 async function suggest(){
  if(!await PublicKeyCredential.isConditionalMediationAvailable?.().catch(()=>false))return
  const c=asking=new AbortController(),old=setTimeout(()=>{if(asking===c&&!document.hidden){c.abort();suggest()}},280000)
  try{await ask({get:{mediation:'conditional',signal:c.signal}})}catch(x){if(!c.signal.aborted&&!['AbortError','NotAllowedError'].includes(x.name)&&stage.goal>.9)fail(why(x,'Passkey-Anmeldung fehlgeschlagen.'))}finally{clearTimeout(old)}
 }
 $('#passkeyLogin').onclick=async()=>{
  const b=$('#passkeyLogin');err('');asking?.abort();asking=null;b.setAttribute('aria-busy','true');drive(.7,.8)
  try{await ask({email:$('#user').value.trim()})}
  catch(x){x.name==='NotAllowedError'?(err('Passkey-Anmeldung abgebrochen.'),fill()):fail(why(x,'Passkey-Anmeldung fehlgeschlagen.'));suggest()}finally{b.removeAttribute('aria-busy')}
 }
 // Nach der Registrierung: Passkey anbieten
 function offerPasskey(target){
  hidden('#authPane',true);hidden('#passkeyPane',false);card.setAttribute('aria-labelledby','doneTitle');$('#doneTitle').focus();drive(.94,1);scene?.set({dawn:.35})
  $('#passkeySkip').onclick=()=>finishLogin(target)
  $('#passkeyAdd').onclick=async()=>{
   const b=$('#passkeyAdd'),e=$('#doneError'),h={'X-Web1':'1'};e.hidden=true;b.disabled=true
   try{
    const d=await post('auth/passkey/register/options',{},h),pub=d.options
    pub.challenge=b64uToBuf(pub.challenge);pub.user.id=b64uToBuf(pub.user.id);pub.excludeCredentials=(pub.excludeCredentials||[]).map(c=>({...c,id:b64uToBuf(c.id)}))
    const cred=await navigator.credentials.create({publicKey:pub});if(!cred)throw Error('Passkey-Erstellung abgebrochen.')
    await post('auth/passkey/register/verify',{challenge_id:d.challenge_id,label:'Passkey',credential:{id:cred.id,rawId:bufToB64u(cred.rawId),type:cred.type,response:{clientDataJSON:bufToB64u(cred.response.clientDataJSON),attestationObject:bufToB64u(cred.response.attestationObject),transports:cred.response.getTransports?.()||[]}}},h)
    remember('passkey');await finishLogin(target)
   }catch(x){e.textContent=x.name==='NotAllowedError'?'Abgebrochen. Du kannst es noch einmal versuchen oder später im Konto nachholen.':why(x,'Das hat nicht geklappt. Du kannst den Passkey später im Konto einrichten.');e.hidden=false;b.disabled=false}
  }
 }

 $('#reveal').onclick=e=>{const i=$('#password'),show=i.type==='password';i.type=show?'text':'password';e.currentTarget.setAttribute('aria-pressed',String(show));e.currentTarget.setAttribute('aria-label',show?'Passwort verbergen':'Passwort anzeigen');i.focus()}

 // „Passwort vergessen“: mit Mailversand ein Link, ohne ihn ehrlich die Wege, die heute funktionieren
 $('#forgot').onclick=()=>{
  const body=document.createElement('div');body.className='stack'
  const others='<p>Du hast einen Passkey, Google oder Apple eingerichtet? Dann melde dich damit an. Unter „Konto &amp; Sicherheit“ kannst du das alte Passwort entfernen und ein neues festlegen.</p>'
  if(!config?.reset){
   body.innerHTML=others+'<p>Kein anderer Anmeldeweg eingerichtet? Dann schreib uns. Die Adresse steht im <a href="impressum.html">Impressum</a>.</p>'
   return LH2GPXKit.sheet({title:'Passwort vergessen?',body,actions:[{label:'Verstanden',kind:'primary'}]})
  }
  body.innerHTML='<p>Wir schicken dir einen Link, mit dem du ein neues Passwort festlegst. Er gilt 30 Minuten.</p><form class="login-form" novalidate><div class="field"><label for="resetMail">E-Mail</label><input id="resetMail" type="email" inputmode="email" autocomplete="email" autocapitalize="none" spellcheck="false" aria-describedby="resetNote"><p class="hint" id="resetNote" role="status"></p></div><button class="ui-btn ui-btn--primary ui-btn--block login-submit"><span>Link senden</span></button></form>'+others
  const sheet=LH2GPXKit.sheet({title:'Passwort vergessen?',body,actions:[{label:'Schließen',kind:'secondary'}]}),form=body.querySelector('form'),mail=form.querySelector('input'),note=form.querySelector('.hint'),b=form.querySelector('button')
  mail.value=$('#user').value.trim();mail.focus()
  form.onsubmit=async e=>{
   e.preventDefault();const v=mail.value.trim(),say=(t,bad)=>{note.textContent=t;note.classList.toggle('bad',!!bad)}
   if(!validMail(v)){say('Bitte gib eine gültige E-Mail-Adresse ein.',true);return mail.focus()}
   say('');b.setAttribute('aria-busy','true')
   try{await post('auth/password/forgot',{email:v});say('Wenn es zu dieser Adresse ein Konto mit Passwort gibt, ist der Link unterwegs. Schau auch im Spam-Ordner nach.');b.hidden=true}
   catch(x){say(why(x,'Das hat nicht geklappt. Bitte versuche es später noch einmal.'),true)}finally{b.removeAttribute('aria-busy')}
  }
  return sheet
 }
 // Link aus der E-Mail: #reset=… Der Schlüssel verschwindet sofort aus Adresszeile und Verlauf.
 function openReset(){
  const token=new URLSearchParams(location.hash.slice(1)).get('reset');if(!token)return false
  history.replaceState(null,'',location.pathname+location.search)
  hidden('#authPane',true);hidden('#passkeyPane',true);hidden('#resetPane',false);card.setAttribute('aria-labelledby','resetTitle')
  $('#heroTitle').textContent='Neues Passwort.';$('#heroText').textContent='Danach bist du auf allen Geräten abgemeldet und meldest dich neu an.'
  $('#newPass').focus()
  $('#newPass').oninput=()=>{const n=$('#newPass').value.length;$('#newHint').textContent=n&&n<10?'Noch '+(10-n)+' Zeichen.':'Mindestens 10 Zeichen. Ein kurzer Satz ist leicht zu merken.';drive(.3+Math.min(n,10)*.05,Math.min(n,10)*.09)}
  $('#resetForm').onsubmit=async e=>{
   e.preventDefault();const b=$('#resetSave'),box=$('#resetError'),password=$('#newPass').value,say=t=>{box.textContent=t;box.hidden=!t;if(t)scene?.fail()}
   say('');if(password.length<10||password.length>128){say('Das Passwort muss 10 bis 128 Zeichen lang sein.');return $('#newPass').focus()}
   b.setAttribute('aria-busy','true')
   try{await post('auth/password/reset',{token,password});hidden('#resetPane',true);hidden('#authPane',false);card.setAttribute('aria-labelledby','loginTitle');setMode('login',true);LH2GPXKit.toast('Neues Passwort gespeichert. Melde dich jetzt an.');$('#user').focus()}
   catch(x){say(why(x,'Das hat nicht geklappt. Bitte fordere einen neuen Link an.'))}finally{b.removeAttribute('aria-busy')}
  }
  return true
 }

 $('#loginForm').onsubmit=async e=>{
  e.preventDefault();err('')
  const b=$('#submit'),user=$('#user').value.trim(),password=$('#password').value,display_name=$('#displayName').value.trim(),reg=mode==='register'
  if(!validMail(user)){mailHint(user?'Bitte gib eine gültige E-Mail-Adresse ein.':'Bitte gib deine E-Mail-Adresse ein.');return $('#user').focus()}
  if(!password||(reg&&password.length<10)){fail(reg?'Das Passwort muss mindestens 10 Zeichen lang sein.':'Bitte gib dein Passwort ein.');return $('#password').focus()}
  asking?.abort();asking=null;b.setAttribute('aria-busy','true');setLabel('Prüfe …');drive(.92,1)
  try{
   const d=await post(reg?'auth/register':'auth/login',reg?{email:user,password,display_name,next}:{user,password,next})
   setLabel(reg?'Konto erstellt':'Willkommen');remember('password')
   if(reg&&config?.canPasskey)return offerPasskey(d.next)
   await finishLogin(d.next)
  }catch(x){b.removeAttribute('aria-busy');setLabel(label());fail(why(x,reg?'Konto konnte nicht erstellt werden.':'Anmeldung fehlgeschlagen.'));$('#password').select()}
 }

 setMode('login',true);if(q.get('error'))err(q.get('error'));load()
 if(!openReset())fetch('auth/me',{cache:'no-store'}).then(r=>r.ok&&r.json()).then(me=>{if(me&&!reauth&&!q.get('error'))location.replace(next)}).catch(()=>{})
})()
