'use strict'
/* LH2GPX · Seite „Mehr“: Bereichsleiste mit Suche, Daten-Check und Einstellungen.
   Eingaben mit [data-config] speichern direkt in cfg und im Webkonto. */
const Settings=(()=>{
 const P={
  sun:'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v2m0 16v2M4 12H2m20 0h-2M5 5l1.5 1.5m11 11L19 19M19 5l-1.5 1.5M6.500 17.500 5 19',
  gps:'M12 2v4m0 12v4M2 12h4m12 0h4M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z',
  shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5z',device:'M4 4h16v12H4zM8 20h8m-4-4v4',info:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v6m0-10h.01',
  data:'M3 6a9 3 0 0 1 18 0v12a9 3 0 0 1-18 0zm0 0a9 3 0 0 0 18 0M3 12a9 3 0 0 0 18 0',cloud:'M7 18H6a5 5 0 0 1-.7-9.950A7 7 0 0 1 19 10a4 4 0 0 1 0 8z',
  ok:'m5 12.500 4.500 4.500L19 7',todo:'M12 7v6m0 4h.01',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  cube:'m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10',doc:'M14 2H6v20h12V6zM14 2v4h4M9 12h6m-6 4h6',play:'M8 5v14l11-7z',file:'M12 3v12m-5-5 5 5 5-5M4 20h16'
 }
 const svg=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+P[k]+'"/></svg>'
 const hint=(t,id)=>'<small class="hint"'+(id?' id="'+id+'"':'')+'>'+t+'</small>'
 const RADII=[0,100,200,500,1000]
 const SECTIONS=[['mdData','data','Daten'],['mdStore','cloud','Speicher'],['setLook','sun','Darstellung'],['setGps','gps','Aufnahme'],['setPriv','shield','Privatsphäre'],['setDevice','device','Gerät'],['setAbout','info','Über'],['alles','cube','Alles']]
 let area='mdData'
 const partOf=e=>e.closest('#mdStore,.md-space')?'mdStore':e.closest('[data-sec]')?.id
 const nav=()=>'<div class="set-nav" role="navigation" aria-label="Bereiche auf dieser Seite"><div class="set-chips">'+SECTIONS.map(([id,k,t],i)=>'<button type="button" data-goto="'+id+'"'+(id===area?' aria-current="true"':'')+'>'+svg(k)+t+'</button>').join('')+'</div>'+
  '<div class="set-find">'+svg('search')+'<input type="search" id="setFind" placeholder="Einstellung finden" aria-label="Einstellung oder Funktion finden" autocomplete="off"><div id="setHits" class="set-hits" hidden></div></div></div>'

 /* ---------- Bausteine ---------- */
 const sw=(k,t,h)=>'<label class="set-row set-switch"><span><b>'+t+'</b>'+hint(h)+'</span><input type="checkbox" role="switch" data-config="'+k+'" '+(cfg[k]?'checked':'')+'><i aria-hidden="true"></i></label>'
 const seg=(k,t,h,opts)=>'<fieldset class="set-row set-seg"><legend>'+t+'</legend><div>'+opts.map(([v,l])=>'<label><input type="radio" name="set-'+k+'" data-config="'+k+'" value="'+v+'" '+(String(cfg[k])===String(v)?'checked':'')+'><span>'+l+'</span></label>').join('')+'</div>'+hint(h)+'</fieldset>'
 const theme=(v,t)=>'<label class="set-theme set-theme--'+v+'"><input type="radio" name="set-theme" data-config="theme" value="'+v+'" '+((cfg.theme||'system')===v?'checked':'')+'><span class="set-mini" aria-hidden="true"><svg viewBox="0 0 120 70" preserveAspectRatio="xMidYMid slice"><path class="a" d="M0 52 30 26l16 13 22-25 26 29 26-14v41H0Z"/><path class="b" d="M0 60Q34 38 66 52t54-10v28H0Z"/><path class="c" d="M8 61Q34 40 58 50t50-20"/><circle class="d" cx="108" cy="30" r="4"/></svg></span><span>'+t+'</span></label>'
 const card=(id,k,t,sub,html)=>'<section class="card set-card" id="'+id+'" data-sec aria-labelledby="'+id+'H"><div class="set-head"><span class="md-mark">'+svg(k)+'</span><div><h2 id="'+id+'H">'+t+'</h2><p>'+sub+'</p></div></div>'+html+'</section>'
 /* Die Nummer steht nur einmal in index.html (Fußzeile), scripts/version.cjs setzt sie. „Neu“ verschwindet nach dem ersten Ansehen. */
 const SEEN='lh2gpx-version',version=()=>document.querySelector('[data-app-version]')?.textContent||''
 const news=()=>{const v=version();let seen=v;try{seen=localStorage.getItem(SEEN)||''}catch{}
  return '<a class="set-link" id="setNews" href="'+(typeof Lang!=='undefined'&&Lang.lang==='en'?'whats-new.html':'neuigkeiten.html')+'">'+svg('spark')+'<span>Neuigkeiten<small>Version '+esc(v)+'</small></span>'+(seen===v?'':'<b class="set-new">Neu</b>')+'</a>'}
 addEventListener('click',e=>{if(e.target.closest?.('#setNews'))try{localStorage.setItem(SEEN,version())}catch{}})
 const link=(href,k,t,sub)=>'<a class="set-link" href="'+href+'">'+svg(k)+'<span>'+t+'<small>'+sub+'</small></span></a>'

 /* ---------- Daten-Check ---------- */
 function hasHeights(r){const n=r.pts.length,s=Math.max(1,Math.floor(n/24));for(let i=0;i<n;i+=s)if(r.pts[i][3]!=null)return true;return r.pts[n-1]?.[3]!=null}
 function audit(){
  const tracks=records.filter(r=>r.kind==='track'&&r.pts?.length),high=tracks.filter(hasHeights).length
  const undated=days.filter(d=>!/^\d{4}-/.test(d.day)).reduce((s,d)=>s+d.items.length,0),zones=cfg.zones.length
  return [
   {ok:!undated,t:'Zeitangaben',s:undated?num(undated)+' Einträge ohne Datum':'Alle Einträge haben ein Datum'},
   {ok:high===tracks.length,t:'Geländehöhen',s:num(high)+' von '+num(tracks.length)+' Strecken mit Höhen',a:'heights',l:'Ergänzen'},
   {ok:zones>0,t:'Privatzone',s:zones?num(zones)+(zones===1?' Ort geschützt':' Orte geschützt'):'Noch kein Ort geschützt',a:'zone',l:'Anlegen'},
   {ok:cfg.radius>0,t:'Endpunktschutz',s:cfg.radius>0?cfg.radius+' m an Start und Ziel':'Beim Export ausgeschaltet',a:'radius',l:'Einstellen'},
   {ok:!!cfg.pin,t:'Sichtschutz-PIN',s:cfg.pin?'PIN ist gesetzt':'Kein Schutz beim Öffnen',a:'pin',l:'Setzen'},
  ]
 }
 function check(){
  const list=audit(),ok=list.filter(x=>x.ok).length,p=ok/list.length
  return '<div class="card md-box set-check" id="setCheck"><div class="set-check-top"><div class="set-ring" style="--p:'+p+'"><svg viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="36"/><circle class="on" pathLength="100" cx="42" cy="42" r="36"/></svg><b>'+ok+'/'+list.length+'</b></div><div><h2>Daten-Check</h2><p>'+(p===1?'Alles vollständig und geschützt.':'Noch '+(list.length-ok)+(list.length-ok===1?' Empfehlung':' Empfehlungen')+' für Qualität und Schutz.')+'</p></div></div><ul>'+
   list.map((x,i)=>'<li class="'+(x.ok?'ok':'todo')+'" style="--i:'+i+'"><i>'+svg(x.ok?'ok':'todo')+'</i><span><b>'+x.t+'</b><small>'+x.s+'</small></span>'+(!x.ok&&x.a?'<button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-fix="'+x.a+'" aria-label="'+x.t+' '+x.l.toLowerCase()+'">'+x.l+'</button>':'')+'</li>').join('')+'</ul></div>'
 }

 function view(){
  const lv=typeof Tier==='object'?Tier.pref():'2'
  return '<h2 class="md-settings">Einstellungen</h2>'+
  '<div class="set-grid">'+
  card('setLook','sun','Darstellung','So sieht LH2GPX bei dir aus.',
   '<fieldset class="set-row set-themes"><legend>Design</legend><div>'+theme('system','Wie Gerät')+theme('light','Hell')+theme('dark','Dunkel')+'</div></fieldset>'+
   '<fieldset class="set-row set-seg"><legend>Sprache</legend><div translate="no">'+[['de','Deutsch'],['en','English']].map(([v,l])=>'<label><input type="radio" name="set-lang" data-lang="'+v+'" '+(Lang.lang===v?'checked':'')+'><span lang="'+v+'">'+l+'</span></label>').join('')+'</div></fieldset>'+
   seg('unit','Einheiten','Für Strecken und Tempo.',[['km','Kilometer'],['mi','Meilen']])+
   seg('timezone','Tagesgrenzen','Wann ein Tag beginnt: Ortszeit ist meist richtig.',[['local','Ortszeit'],['UTC','UTC (Weltzeit)']])+
   sw('motion','Animationen','Kamerafahrten, Übergänge und Effekte auf allen Seiten. Aus = ruhiger, spart Akku.')+
   sw('hideOutliers','GPS-Ausreißer ausblenden','Lässt Messpunkte weg, die kurz weit neben deinem Weg liegen. Gespeichert bleiben sie. Gilt für Karte und Statistik im Webkonto.')+
   sw('roads','Wege an Straßen anpassen','Zeigt Auto-, Rad- und Fußwege auf der Karte auf der wahrscheinlichsten Straße. Kilometer und gespeicherte Punkte ändern sich nicht. Für Deutschland, die Niederlande, Dänemark, Schweden und Norwegen, berechnet auf unserem Server.')+
   sw('homePage','Übersicht beim Öffnen','Zeigt zuerst die Übersicht. Aus = gleich die Karte.')+
   sw('memory','Heute vor einem Jahr','Zeigt beim Öffnen der Karte einen Tag aus einem früheren Jahr.')+
   sw('noticeMemory','Rückblick als Mitteilung','Meldet „Heute vor einem Jahr“ morgens um 9 Uhr, hier und in den Apps.')+
   sw('noticeMonth','Monatsbericht als Mitteilung','Meldet am 1. den Bericht über den letzten Monat, hier und in den Apps.'))+
  card('setGps','gps','Aufnahme','Standard für Wege, die du hier aufzeichnest.',
   '<label class="set-row set-select"><b>Unterwegs mit</b><select data-config="mode">'+['Zu Fuß','Wandern','Fahrrad','Auto','Bahn','Sonstiges'].map(v=>'<option '+(cfg.mode===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label>'+
   seg('gap','Punktabstand','Kleiner = genauer, größer = weniger Daten.',[[5,'5 m'],[10,'10 m'],[25,'25 m']])+
   '<div class="set-dots" aria-hidden="true"><svg viewBox="0 0 320 54"><path d="M8 40Q60 0 112 28T216 24T312 14"/><path class="p" pathLength="320" d="M8 40Q60 0 112 28T216 24T312 14"/></svg></div>'+
   sw('autoPause','Auto-Pause bei Stillstand','Pausiert die Aufnahme, wenn du stehst.')+
   sw('haptic','Vibration, wenn verfügbar','Kurzes Feedback bei Start, Stopp und Pause.')+
   '<p class="set-note">Erlaube den Standortzugriff und lass die Seite geöffnet. Wenn du den Bildschirm sperrst, kann die Aufnahme pausieren.</p><a class="ui-btn ui-btn--secondary" href="#karte">Karte öffnen</a>')+
  '</div>'+
  card('setPriv','shield','Privatsphäre','Privatzonen schützen deine Standorte im Webkonto, beim Export und im App-Abgleich.',
   '<div class="set-priv"><div><div class="set-stage" id="setStage"></div>'+
   '<label class="set-row set-range" for="setRadius"><span><b>Endpunktschutz</b><output id="setRadiusOut" for="setRadius"></output></span><input type="range" id="setRadius" min="0" max="4" step="1" value="'+Math.max(0,RADII.indexOf(cfg.radius))+'" aria-describedby="setRadiusHint">'+hint('Schneidet beim Export Anfang und Ende jedes Wegs ab, damit z. B. deine Haustür nicht sichtbar ist.','setRadiusHint')+'</label></div><div class="set-stack">'+
   '<div class="set-row"><b>Privatzonen</b>'+(cfg.zones.length?'<ul class="set-zones">'+cfg.zones.map((z,i)=>'<li><i style="--r:'+(8+Math.min(16,Math.sqrt(z.radius)*.6)).toFixed(0)+'px" aria-hidden="true"></i><span><b>'+esc(z.name)+'</b><small>'+num(z.radius)+' m Radius</small></span><button type="button" class="ui-btn ui-btn--secondary ui-btn--sm" data-zone="'+i+'" aria-label="Privatzone '+esc(z.name)+' entfernen">Entfernen</button></li>').join('')+'</ul>':hint('Noch keine Zone. Ein Ort mit Radius, z. B. Zuhause: Strecken und Foto-Standorte darin werden ausgeblendet.'))+
   '<button type="button" class="ui-btn ui-btn--secondary ui-btn--block" id="newZone">Privatzone hinzufügen</button></div>'+
   '<div class="set-row"><b>Sichtschutz</b>'+hint('Beim Öffnen musst du deine PIN eingeben. Der Sichtschutz ist keine Verschlüsselung.')+'<button type="button" class="ui-btn ui-btn--secondary ui-btn--block" id="pin">'+(cfg.pin?'PIN ändern oder entfernen':'Sichtschutz-PIN setzen')+'</button></div>'+
   sw('autoLock','Beim Tabwechsel ausblenden','Verdeckt die Seite, sobald du den Tab verlässt.')+'</div></div>')+
  '<div class="set-grid">'+
  card('setDevice','device','Dieses Gerät','Leistung und Offline-Kopie in diesem Browser.',
   '<label class="set-row set-select"><b>3D-Effekte</b><select id="setTier">'+[['auto','Automatisch'],['2','Alle Effekte'],['1','Reduziert'],['0','Flach (2D)']].map(([v,t])=>'<option value="'+v+'" '+(lv===v?'selected':'')+'>'+t+'</option>').join('')+'</select>'+hint('Gilt für Karte und Grafiken auf diesem Gerät.')+'</label>'+
   '<dl class="set-facts"><div><dt>Verbindung</dt><dd id="setNet"></dd></div><div><dt>Offline-Kopie</dt><dd id="setOff">Wird geprüft …</dd></div><div><dt>Browser-Speicher</dt><dd id="setUse">–</dd></div></dl>'+
   '<button type="button" class="ui-btn ui-btn--secondary" id="setReload">Neueste Version laden</button>')+
  card('setAbout','info','Über LH2GPX','Webkonto auf deinem eigenen Server mit Synchronisierung zur iOS-App.',
   '<div class="set-links">'+news()+link('tour.html','cube','3D-Streckenlabor','Strecken als Relief')+link('tour.html#tour','play','3D-Touren','Geführte Kamerafahrt')+link('google-zeitachse-exportieren.html','file','Zeitachse exportieren','Anleitung')+link('datenschutz.html','shield','Datenschutz','Speicherung &amp; Rechte')+link('impressum.html','doc','Impressum','Kontakt')+'</div>'+
   '<p class="set-note">Straßenkarte und Wetterabfragen sind optional. Für Wetter werden gerundete Ortsdaten an Open-Meteo gesendet, für Karten und Gelände die angeforderten Kacheln an OpenFreeMap, OpenStreetMap, OpenTopoMap, EOX, LGLN oder AWS.</p><p class="set-lic"><a href="MAPLIBRE-LICENSE.txt">MapLibre-Lizenz</a><a href="OFL.txt">DM Sans</a></p>')+
  '</div>'
 }

 /* ---------- Verhalten ---------- */
 async function apply(k,v,from){
  prefsVersion++;cfg[k]=typeof cfg[k]==='number'?+v:v
  if(k==='motion')Motion.setApp(cfg.motion)
  k==='theme'&&from?Motion.reveal(from,()=>applyTheme()):applyTheme()
  await save();const sent=pushServerSetting(k)
  if((k==='hideOutliers'||k==='roads')&&sent){await sent;Cloud.clear();await reload()}
  if(k==='timezone'){await recompute();render()}
 }
 /* Immer nur ein Bereich ist zu sehen, „Alles“ zeigt die ganze Seite. Ohne Leiste (Gast) steht alles untereinander. */
 function show(id=area,moved){
  const bar=$('#mehr .set-nav');if(!bar)return;area=id;const whole=id==='alles',set=id.startsWith('set'),seen=[],put=(s,on)=>all('#mehr '+s).forEach(e=>{e.classList.toggle('st-off',!on);if(on)seen.push(e)})
  put('#mdData',whole||id==='mdData');put('#mdStore',whole||id==='mdStore');put('.md-space',whole||id==='mdStore');put('.md-settings',whole);put('.set-grid',whole||set);$('#mehr .set-grid')?.classList.toggle('is-one',set)
  for(const s of all('#mehr .set-grid>[data-sec]'))s.classList.toggle('st-off',!whole&&s.id!==id)
  for(const b of bar.querySelectorAll('[data-goto]')){const on=b.dataset.goto===id;if(!on){b.removeAttribute('aria-current');continue}b.setAttribute('aria-current','true');const p=b.parentElement;p.scrollTo?.({left:b.offsetLeft-p.clientWidth/2+b.offsetWidth/2,behavior:moved&&!Motion.still()?'smooth':'auto'})}
  if(!moved)return
  const top=bar.previousElementSibling?.getBoundingClientRect().bottom,stop=parseFloat(getComputedStyle(bar).top)||0;if(top<stop)scrollTo({top:scrollY+top-stop+12,behavior:'instant'})
  if(!Motion.still())seen.forEach(e=>e.animate([{opacity:.4,transform:'translateY(16px)'},{opacity:1,transform:'none'}],{duration:380,easing:'cubic-bezier(.2,.8,.2,1)'}))
 }
 const jump=(el,focus)=>{if(!el)return;if(el.closest('.st-off'))show(partOf(el));el.scrollIntoView({behavior:Motion.still()?'auto':'smooth',block:'start'});if(focus){el.classList.remove('set-flash');void el.offsetWidth;el.classList.add('set-flash');(el.matches('button,a')?el:el.querySelector('input,select,button,a'))?.focus({preventScroll:true})}}
 function bind(){
  all('[data-config]').forEach(el=>el.onchange=()=>{
   apply(el.dataset.config,el.type==='checkbox'?el.checked:el.value,el.closest('label'))
   if(el.dataset.config==='gap')dots()
  })
  dots()
  // Endpunktschutz mit 3D-Vorschau
  const range=$('#setRadius'),out=$('#setRadiusOut'),preview=typeof Stage3D==='undefined'?null:Stage3D.mount($('#setStage'),{scene:'zone',label:'3D-Vorschau: ein Weg mit geschütztem Start und Ziel',yaw:.35,pitch:.6,dist:3.9,y:.08,fit:1.5})
  const say2=()=>{const r=RADII[+range.value];out.textContent=r?r+' m':'Aus';range.setAttribute('aria-valuetext',r?r+' Meter':'Aus');range.style.setProperty('--f',+range.value/4);preview?.update({radius:r})}
  range.oninput=say2;range.onchange=()=>apply('radius',RADII[+range.value]).then(recheck);say2()
  // Daten-Check
  function recheck(){const c=$('#setCheck');if(c){c.outerHTML=check();fixes()}}
  function fixes(){all('[data-fix]').forEach(b=>b.onclick=()=>({heights:()=>$('#heightLookup').click(),zone:()=>$('#newZone').click(),pin:()=>$('#pin').click(),radius:()=>jump($('.set-range'),true)})[b.dataset.fix]())}
  fixes()
  // Bereichsleiste
  all('#mehr [data-goto]').forEach(b=>b.onclick=()=>show(b.dataset.goto,true));show()
  find()
  // Dieses Gerät
  $('#setTier').onchange=e=>{Tier.set(e.target.value);say('3D-Effekte: '+e.target.selectedOptions[0].textContent)}
  const net=$('#setNet'),line=()=>{if(!net.isConnected){removeEventListener('online',line);removeEventListener('offline',line);return}net.textContent=navigator.onLine?'Online':'Offline';net.className=navigator.onLine?'on':'off'}
  addEventListener('online',line);addEventListener('offline',line);line()
  $('#setOff').textContent=navigator.serviceWorker?.controller?'Bereit':'Nicht aktiv'
  navigator.storage?.estimate?.().then(e=>{const u=$('#setUse');if(u&&e.usage!=null)u.textContent=num(e.usage/1048576,1)+' MB'}).catch(()=>{})
  $('#setReload').onclick=async e=>{e.currentTarget.disabled=true;try{const r=await navigator.serviceWorker?.getRegistration();await r?.update()}catch{}location.reload()}
 }
 function dots(){const p=$('.set-dots .p');if(p)p.style.strokeDasharray='0 '+(cfg.gap*1.6)}
 // Suche über alle Zeilen, Kacheln und Einstellungen dieser Seite
 function find(){
  const q=$('#setFind'),box=$('#setHits');if(!q)return
  let hits=[]
  const items=()=>all('#mehr .md-row,#mehr .md-tile,#mehr .md-quick button,#mehr .set-row,#mehr .set-link').filter(e=>!e.disabled&&!e.closest('[hidden]'))
  const title=e=>(e.querySelector('legend,b,span:not(.md-mark)')?.childNodes[0]?.textContent||e.textContent).trim()
  const run=()=>{
   const s=q.value.trim().toLowerCase();box.hidden=!s;if(!s)return
   hits=items().filter(e=>e.textContent.toLowerCase().includes(s)).slice(0,7)
   box.innerHTML=hits.length?hits.map((e,i)=>'<button type="button" data-hit="'+i+'">'+esc(title(e))+'<small>'+esc(SECTIONS.find(x=>x[0]===partOf(e))?.[2]||'Speicher')+'</small></button>').join(''):'<p>Nichts gefunden.</p>'
  }
  const go=i=>{const e=hits[i];if(!e)return;q.value='';box.hidden=true;jump(e,true)}
  q.oninput=run
  q.onkeydown=e=>{if(e.key==='Escape'){q.value='';run()}else if(e.key==='Enter'){e.preventDefault();go(0)}else if(e.key==='ArrowDown'){e.preventDefault();box.querySelector('button')?.focus()}}
  box.onkeydown=e=>{const n=e.key==='ArrowDown'?e.target.nextElementSibling:e.key==='ArrowUp'?e.target.previousElementSibling||q:e.key==='Escape'?q:null;if(n){e.preventDefault();n.focus()}}
  box.onclick=e=>{const b=e.target.closest('[data-hit]');if(b)go(+b.dataset.hit)}
  q.parentElement.onfocusout=e=>{if(!q.parentElement.contains(e.relatedTarget))setTimeout(()=>{box.hidden=true},120)}
  q.onfocus=run
 }
 return {nav,view,check,bind,show}
})()
