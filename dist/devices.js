'use strict'
/* Geräte und Abgleich: koppeln, erlauben, trennen. Die Ansicht wartet am Server (GET /devices?wait=20&have=…) und
   geht von selbst weiter, sobald in der App „Anfrage senden“ getippt wurde oder ein Gerät abgeglichen hat. */
const Devices=(()=>{
 const line=d=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>'
 const PHONE=line('M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Zm3 16.5h2'),CLOUD=line('M7 18H6a5 5 0 0 1-.7-9.95A7 7 0 0 1 19 10a4 4 0 0 1 0 8H7')
 const SYSTEM={ios:'iOS',android:'Android'},GAP=1500
 async function call(path='',method='GET',body,signal){
  const r=await fetch('/api/v1/devices'+path,{method,cache:'no-store',redirect:'error',signal,headers:{'X-Web1':'1',...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)})
  if(!r.ok)throw r.status
  return r.json()
 }
 // Server vor Version 2.56 liefern nur die ersten Felder.
 const device=([slot,name,live,points,sync,system,model,since,seen,sent])=>({slot,name:name||'Gerät',live,points:+points||0,sync,system,model,since,seen,sent})
 const request=([id,name,system,model,check,left])=>({id,name:name||'Gerät',system,model,check,until:Date.now()+(left||120)*1e3})
 const ago=t=>{const s=(Date.now()-Date.parse(t))/1e3;return s<90?'gerade eben':s<3600?'vor '+Math.round(s/60)+' Min.':s<86400?'vor '+Math.round(s/3600)+' Std.':date(new Date(t).toLocaleDateString('sv-SE'))}
 const latest=ds=>ds.map(d=>d.seen).filter(Boolean).sort((a,b)=>Date.parse(a)-Date.parse(b)).at(-1)
 const count=n=>n+(n===1?' Gerät verbunden':' Geräte verbunden'),say1=(n,t)=>!t?count(n):n===1?n+' Gerät verbunden, abgeglichen '+ago(t):n+' Geräte verbunden, abgeglichen '+ago(t)
 const kind=d=>[d.model&&d.model!==d.name?d.model:'',SYSTEM[d.system]].filter(Boolean).join(' · ')
 // Kurzer Stand für „Meine Daten“
 async function summary(){const ds=(await call()).devices.map(device),t=latest(ds);return ds.length?say1(ds.length,t):''}
 const toggle=(id,title,text,on)=>'<label class="switch dv-switch"><span><b>'+title+'</b><small>'+text+'</small></span><input type="checkbox" role="switch" '+id+(on?' checked':'')+'></label>'
 const SYNC='Strecken, Fotos, Privatzonen und Einstellungen in beide Richtungen.',LIVE='Zeigt deinen Standort auf der Live-Karte, wenn du in der App das Senden startest.'

 async function auth(action){
  const link=action==='link',r=await fetch('/api/v1/auth/'+action,{method:'POST',cache:'no-store',redirect:'error',headers:{'X-Web1':'1','Content-Type':'application/json'},body:link?'{"confirm":true}':'{}',signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw r.status
  return r.json()
 }
 function open(returned=false){
  show('Geräte und Abgleich','<div id="dvBox"><div class="dv-hero" data-state="idle"><div class="dv-link" aria-hidden="true">'+PHONE+'<i></i><i></i><i></i>'+CLOUD+'</div><p id="dvSay" role="status">Geräte werden geprüft …</p></div><div id="mdPair"></div><div id="dvList"></div><button type="button" class="ui-btn ui-btn--ghost" id="mdRefresh">Geräte aktualisieren</button></div>')
  const box=$('#dvBox'),pane=$('#mdPair'),list=$('#dvList'),say=$('#dvSay'),hero=box.querySelector('.dv-hero')
  let data=null,rev='',code=null,pair='',cards='',wait=null,timer=null,done=null,round=0,busy=false,stopped=false,slow=2000
  const active=()=>box.isConnected&&modal.open&&!stopped
  const tell=(text,state)=>{if(say.textContent!==text)say.textContent=text;hero.dataset.state=state||'idle'}
  const clock=setInterval(()=>active()?tick():end(),1000)
  function end(){stopped=true;clearInterval(clock);clearTimeout(timer);wait?.abort();document.removeEventListener('visibilitychange',wake)}
  modal.addEventListener('close',()=>{end();if($('#mdRemote')&&location.hash==='#mehr')MyData.refreshSpace()},{once:true})
  const wake=()=>{if(!active())return end();if(document.hidden)wait?.abort();else look(true)}
  document.addEventListener('visibilitychange',wake)

  /* Eine Warteschleife: höchstens eine offene Anfrage, im Hintergrund keine. */
  async function look(now){
   if(!active()||busy||document.hidden)return
   clearTimeout(timer);wait?.abort()
   const mine=++round,stop=wait=new AbortController(),begin=Date.now(),limit=setTimeout(()=>stop.abort(),35000)
   let next=GAP
   try{
    const d=await call(rev&&!now?'?wait=20&have='+rev:'','GET',null,stop.signal)
    if(mine!==round||!active())return
    if(!d.rev)next=3000 // älterer Server: regelmäßig fragen
    rev=d.rev||'';slow=2000;take(d)
   }catch(e){
    if(mine!==round||!active())return
    if(e===401)return login(false)
    if(typeof e==='number'&&e<500&&e!==429)return problem(e)
    next=slow=Math.min(20000,slow*2);if(!data)tell('Keine Verbindung zum Server. Ich versuche es weiter.')
   }finally{clearTimeout(limit)}
   if(mine===round)timer=setTimeout(look,Math.max(0,next-(Date.now()-begin)))
  }
  async function act(path,method,body){
   if(busy)return
   busy=true;clearTimeout(timer);round++;wait?.abort();box.setAttribute('aria-busy','true')
   try{return await call(path,method,body,AbortSignal.timeout(12000))}
   catch(e){if(active()){if(e===401)login(false);else say2(e===409?'Die Anfrage ist abgelaufen. Erstelle einen neuen Code.':e===429?'Zu viele Anfragen. Bitte später erneut versuchen.':'Das hat nicht geklappt. Bitte erneut versuchen.')}}
   finally{busy=false;box.removeAttribute('aria-busy');cards='';if(active()&&!box.querySelector('#dvLogin'))look(true)}
  }
  const say2=text=>window.say(text)
  function problem(e){tell(e===404?'Das Verbinden von Geräten ist noch nicht freigeschaltet.':e===403?'Melde dich zuerst an.':'Kopplung nicht verfügbar. Bitte Geräte erneut abrufen.')}

  function take(d){
   const before=data;data={devices:d.devices.map(device),pending:d.pending.map(request)}
   if(data.pending.length)code=null
   // Neu dazugekommen: kurz feiern, auch wenn in einem anderen Fenster bestätigt wurde
   if(before){const fresh=data.devices.find(x=>!before.devices.some(y=>y.slot===x.slot));if(fresh)done={name:fresh.name,sync:fresh.sync,until:Date.now()+9000};if(fresh)modal.scrollTop=0}
   draw()
  }
  function draw(){drawPair();drawList();head()}
  function head(){
   if(!data)return
   const p=data.pending[0],n=data.devices.length,t=latest(data.devices)
   if(p)return tell('„'+p.name+'“ möchte sich verbinden.','ask')
   if(code)return tell('Warte auf dein Gerät. Es geht hier von selbst weiter.','wait')
   if(done&&Date.now()<done.until)return tell(done.sync?'„'+done.name+'“ ist verbunden und gleicht jetzt ab.':'„'+done.name+'“ ist verbunden.','done')
   tell(!n?'Verbinde dein Handy, dann sind Strecken und Fotos überall gleich.':say1(n,t),data.devices.some(x=>x.sync)?'on':'idle')
  }
  function drawPair(){
   const p=data.pending[0],key=p?'p'+p.id:code?'c'+code.code:'n'+data.devices.length
   if(key===pair)return;pair=key
   if(p){
    pane.innerHTML='<section class="dv-card dv-ask" aria-label="Anfrage bestätigen"><div class="dv-name"><span class="dv-mark">'+PHONE+'</span><div><b>'+esc(p.name)+'</b><small>'+esc(kind(p)||'LH2GPX-App')+'</small></div></div>'+
     // Ältere Apps zeigen keine Prüfzahl
     (p.system&&p.check?'<div class="dv-check"><small>Prüfzahl</small><strong>'+esc(p.check)+'</strong><small>Steht in der App dieselbe Zahl? Dann ist es dein Gerät.</small></div>':'<p>Bestätige nur dein eigenes Gerät.</p>')+
     toggle('id="dvSync"','App-Abgleich',SYNC,true)+toggle('id="dvLive"','Live-Empfang',LIVE,false)+
     '<div class="dv-go"><button type="button" class="ui-btn ui-btn--primary" id="dvYes">Gerät bestätigen</button><button type="button" class="ui-btn ui-btn--secondary" id="dvNo">Ablehnen</button></div><small class="dv-left"></small></section>'
    $('#dvYes').onclick=()=>act('/pairings/'+encodeURIComponent(p.id)+'/confirm','POST',{accept:true,sync:$('#dvSync').checked,tracking:$('#dvLive').checked})
    $('#dvNo').onclick=()=>act('/pairings/'+encodeURIComponent(p.id)+'/confirm','POST',{accept:false})
    pane.scrollIntoView({block:'nearest'});$('#dvYes').focus({preventScroll:true})
   }else if(code){
    const near=matchMedia('(pointer:coarse)').matches
    pane.innerHTML='<section class="dv-card dv-code"><ol class="dv-steps"><li>In der App dein Webkonto öffnen</li><li>Code scannen oder eingeben</li><li>„Anfrage senden“ tippen</li></ol>'+
     (near?'<a class="ui-btn ui-btn--primary" id="dvHere">App auf diesem Handy öffnen</a><small>Der Code wird dabei kopiert. Öffnet sich nichts, füge ihn in der App ein.</small>':'')+
     '<img width="220" height="220" alt="Einmaliger Kopplungs-QR-Code"><div class="dv-plain"><code></code><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" id="dvCopy">Kopieren</button></div><div class="dv-time"><i></i></div><small class="dv-left"></small></section>'
    pane.querySelector('img').src='data:image/png;base64,'+code.qr;pane.querySelector('code').textContent=code.code
    const copy=()=>navigator.clipboard?.writeText(code.code)
    $('#dvCopy').onclick=()=>copy()?.then(()=>say2('Code kopiert'),()=>say2('Kopieren nicht möglich. Halte den Code gedrückt.'))
    if(near){$('#dvHere').href='lh2gpx://pair#'+code.code;$('#dvHere').addEventListener('click',()=>{copy()?.catch(()=>{})})}
   }else{
    pane.innerHTML=data.devices.length<3?'<button type="button" class="ui-btn '+(data.devices.length?'ui-btn--secondary':'ui-btn--primary')+' ui-btn--block" id="dvNew">'+(data.devices.length?'Weiteres Gerät verbinden':'QR-Code erstellen')+'</button>':'<p>Drei Geräte sind das Maximum. Trenne eines, um ein anderes zu verbinden.</p>'
    if($('#dvNew'))$('#dvNew').onclick=create
   }
   tick()
  }
  async function create(){
   const d=await act('/pairings','POST');if(!d||!active())return
   if(!/^[A-Z2-7]{20}$/.test(d.code)||!(d.ttl>0)||!d.qr)return problem(0)
   const ms=Math.min(600,d.ttl)*1e3;code={code:d.code,qr:d.qr,until:Date.now()+ms,ms};done=null
   if(data)draw()
  }
  function tick(){
   if(!data)return
   const p=data.pending[0],at=p||code
   if(at){
    const left=Math.ceil((at.until-Date.now())/1e3),small=pane.querySelector('.dv-left')
    if(left<=0){if(p)data.pending=[];code=null;pair='';draw();say2(p?'Die Anfrage ist abgelaufen. Erstelle einen neuen Code.':'Code abgelaufen. Erstelle einen neuen Code.');return}
    if(small)small.textContent='Noch '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' Minuten gültig'
    if(code)pane.querySelector('.dv-time i').style.scale=Math.max(0,(code.until-Date.now())/code.ms)+' 1'
   }
   for(const t of list.querySelectorAll('[data-ago]')){const s='Abgeglichen '+ago(t.dataset.ago);if(t.textContent!==s)t.textContent=s}
   head()
  }
  function drawList(){
   const key=JSON.stringify(data.devices.map(d=>[d.slot,d.name,d.live,d.points,d.sync,d.seen]));if(key===cards)return
   // Während jemand eine Rückfrage liest oder einen Schalter bedient, bleibt die Karte stehen.
   if(list.querySelector('.dv-sure'))return
   const at=document.activeElement?.closest?.('#dvList [data-k]')?.dataset.k;cards=key
   list.innerHTML=data.devices.map(d=>'<section class="dv-card" aria-label="'+esc(d.name)+'"><div class="dv-name"><span class="dv-mark'+(d.sync?' is-on':'')+'">'+PHONE+'</span><div><b>'+esc(d.name)+'</b>'+(kind(d)?'<small>'+esc(kind(d))+'</small>':'')+'<small class="dv-state'+(d.sync?' is-on':'')+'" '+(d.sync&&d.seen?'data-ago="'+esc(d.seen)+'"':'')+'>'+(!d.sync?'App-Abgleich aus':d.seen?'Abgeglichen '+ago(d.seen):'Warte auf den ersten Abgleich')+'</small></div></div>'+
    toggle('data-k="s'+d.slot+'"','App-Abgleich',SYNC,d.sync)+toggle('data-k="l'+d.slot+'"','Live-Empfang',LIVE,d.live)+
    '<small>'+(d.points===0?'Noch kein Live-Standort angekommen.':d.points===1?'1 Live-Standort gespeichert.':num(d.points)+' Live-Standorte gespeichert.')+'</small><div class="dv-go">'+(d.live?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-k="m'+d.slot+'">Live-Karte öffnen</button>':'')+'<button type="button" class="ui-btn ui-btn--ghost ui-btn--sm dv-off" data-k="x'+d.slot+'">Gerät trennen</button></div></section>').join('')
   if(at)list.querySelector('[data-k="'+at+'"]')?.focus({preventScroll:true})
   for(const el of list.querySelectorAll('[data-k]')){
    const k=el.dataset.k[0],d=data.devices.find(x=>x.slot===+el.dataset.k.slice(1))
    if(k==='s'||k==='l')el.onchange=()=>act('/'+d.slot+(k==='s'?'/sync':'/tracking')+'?enabled='+el.checked,'POST')
    else if(k==='m')el.onclick=()=>{close();location.hash='karte';Live.start('tracker')}
    else el.onclick=()=>{
     const go=el.parentNode;go.classList.add('dv-sure');go.innerHTML='<p>„'+esc(d.name)+'“ trennen? Deine Strecken bleiben im Webkonto. Zum Verbinden brauchst du einen neuen Code.</p><button type="button" class="ui-btn ui-btn--danger ui-btn--sm">Ja, trennen</button><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm">Abbrechen</button>'
     const [yes,no]=go.querySelectorAll('button')
     yes.onclick=()=>{go.classList.remove('dv-sure');act('/'+d.slot,'DELETE')};no.onclick=()=>{go.classList.remove('dv-sure');cards='';drawList();list.querySelector('[data-k="x'+d.slot+'"]')?.focus({preventScroll:true})};no.focus({preventScroll:true})
    }
   }
  }

  // Ohne frische Anmeldung: erst anmelden, dann das Webkonto verknüpfen
  function login(canLink,text){
   round++;clearTimeout(timer);code=null;pair=cards='';list.replaceChildren();tell(text||'Melde dich an, um dein Gerät zu verbinden.')
   pane.innerHTML='<button type="button" class="ui-btn ui-btn--primary ui-btn--block" id="dvLogin">'+(canLink?'Webkonto verknüpfen':'Erneut anmelden')+'</button>'
   const b=$('#dvLogin')
   b.onclick=async()=>{
    b.disabled=true
    try{
     if(canLink){if(!(await auth('link')).linked)throw Error();if(active()){pane.replaceChildren();look(true)}}
     else{if(!(await auth('challenge')).reauthenticate)throw Error();if(active())location.assign('/login.html?reauth=1&next='+encodeURIComponent('/?tracker=link#mehr'))}
    }catch(e){if(active())login(false,e===429?'Zu viele Versuche. Bitte später anmelden.':e===401||e===409?'Anmeldung abgelaufen. Bitte erneut anmelden.':'Verknüpfung nicht verfügbar. Bitte später erneut versuchen.')}
   }
   if(!canLink)return
   b.disabled=true
   fetch('/auth/me',{cache:'no-store',redirect:'error'}).then(r=>r.ok?r.json():Promise.reject()).then(u=>{
    if(!b.isConnected)return
    if(!u.user)throw Error()
    tell('Anmeldung „'+u.user+'“ mit LH2GPX Web verknüpfen? Beim ersten Mal wird ein Webkonto angelegt. Lokale GPS-Daten bleiben auf diesem Gerät.');b.disabled=false
   }).catch(()=>{if(b.isConnected)login(false)})
  }
  $('#mdRefresh').onclick=()=>{if($('#dvLogin'))return;look(true)}
  if(returned)login(true);else look(true)
 }
 return {open,summary,auth}
})()
