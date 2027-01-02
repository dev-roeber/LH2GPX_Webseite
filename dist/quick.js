'use strict'
/* LH2GPX · Schnellsuche: ein Feld für alles. Findet Tage, Monate, Reisen, Seiten, Kartenfunktionen und Einstellungen, reicht Orte an die
   Ortssuche weiter. Ohne Eingabe stehen alle Funktionen mit Namen da. Öffnen: Lupe in der Kopfzeile, Strg/⌘+K oder „/“.
   Rechnet nur im Browser. Die Wege selbst bleiben, wo sie sind: Jede Zeile löst den vorhandenen Knopf aus. */
const Quick=(()=>{
 const MONTHS=['januar','februar','märz','april','mai','juni','juli','august','september','oktober','november','dezember'],EN=['january','february','march','april','may','june','july','august','september','october','november','december']
 const fold=s=>String(s).toLowerCase().replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
 const pad=n=>String(n).padStart(2,'0')
 /* Was meint die Eingabe als Datum? Rückgabe: {from,to} als JJJJ-MM-TT oder {md:'MM-TT'} für einen Tag in jedem Jahr, sonst null. */
 function when(text,now=new Date()){
  const s=fold(text).trim().replace(/\s+/g,' '),day=(y,m,d)=>{const t=new Date(Date.UTC(y,m-1,d));return t.getUTCMonth()===m-1&&t.getUTCDate()===d?y+'-'+pad(m)+'-'+pad(d):null},one=k=>k&&{from:k,to:k}
  const back=n=>{const t=new Date(now.getFullYear(),now.getMonth(),now.getDate()-n);return one(day(t.getFullYear(),t.getMonth()+1,t.getDate()))}
  if(s==='heute'||s==='today')return back(0);if(s==='gestern'||s==='yesterday')return back(1);if(s==='vorgestern')return back(2)
  let m=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);if(m)return one(day(+m[1],+m[2],+m[3]))
  const year=y=>y.length===2?2000+ +y:+y
  m=/^(\d{1,2})\. ?(\d{1,2})\.? ?(\d{4}|\d{2})?$/.exec(s);if(m)return m[3]?one(day(year(m[3]),+m[2],+m[1])):day(2024,+m[2],+m[1])?{md:pad(m[2])+'-'+pad(m[1])}:null
  m=/^(\d{4})$/.exec(s);if(m)return +s>=1970&&+s<=2100?{from:s+'-01-01',to:s+'-12-31'}:null
  m=/^(\d{1,2})[./](\d{4})$/.exec(s);if(m)return +m[1]>=1&&+m[1]<=12?{from:m[2]+'-'+pad(m[1])+'-01',to:m[2]+'-'+pad(m[1])+'-31'}:null
  m=/^(?:(\d{1,2})\.? )?([a-z]{3,})\.?(?: (\d{4}))?$/.exec(s);if(!m)return null
  let i=MONTHS.findIndex(x=>fold(x).startsWith(m[2]));if(i<0)i=EN.findIndex(x=>x.startsWith(m[2]));if(i<0)return null
  if(m[1])return m[3]?one(day(+m[3],i+1,+m[1])):day(2024,i+1,+m[1])?{md:pad(i+1)+'-'+pad(m[1])}:null
  return m[3]?{from:m[3]+'-'+pad(i+1)+'-01',to:m[3]+'-'+pad(i+1)+'-31'}:{month:pad(i+1)}
 }
 const hits=(w,k)=>w.md?k.slice(5)===w.md:w.month?k.slice(5,7)===w.month:k>=w.from&&k<=w.to
 /* Rang: Anfang des Namens vor Wortanfang vor Stichwort. 0 = passt nicht. Jedes Wort der Eingabe muss vorkommen. */
 function rank(q,name,more=''){
  const n=fold(name),all=n+' '+fold(more),words=fold(q).split(/\s+/).filter(Boolean);if(!words.length||!words.every(w=>all.includes(w)))return 0
  const w=words[0];return n.startsWith(fold(q).trim())?4:n.split(/[\s-]+/).some(x=>x.startsWith(w))?3:n.includes(w)?2:1
 }
 if(typeof document==='undefined')return {when,hits,rank,fold}

 const go=hash=>()=>{location.hash=hash},el=s=>document.querySelector(s)
 // Erst die Karte zeigen, dann den vorhandenen Knopf drücken: So bleiben Zustand und Rückmeldung an einer Stelle.
 const onMap=f=>()=>{const run=()=>requestAnimationFrame(()=>requestAnimationFrame(f));if(document.querySelector('#karte').hidden){addEventListener('hashchange',run,{once:true});location.hash='karte'}else run()}
 const press=id=>onMap(()=>el(id)?.click())
 const stat=f=>()=>{const run=()=>setTimeout(f,60);if(location.hash!=='#statistik'){addEventListener('hashchange',run,{once:true});location.hash='statistik'}else run()}
 const has=id=>()=>{const b=el(id);return !!b&&!b.hidden&&!b.disabled}
 // Gruppe, Zeichen, Name, Erklärung, Stichwörter, Aktion, verfügbar?
 const ALL=[
  ['Ansehen','home','Übersicht','Dein Stand auf einen Blick','start heute dashboard',go('start')],
  ['Ansehen','map','Karte','Alle Wege auf der Karte','',go('karte')],
  ['Ansehen','calendar','Deine Tage','Kalender und einzelne Tage','liste monat kalender',go('tage')],
  ['Ansehen','route','Deine Reisen','Mehrtägige Reisen','urlaub ausflug',go('reisen')],
  ['Ansehen','chart','Statistik','Kilometer, Rekorde, Vergleiche','zahlen auswertung jahr',go('statistik')],
  ['Ansehen','play','Rundflug durch alle Reisen','Ziel für Ziel über den Globus','globus film',()=>{go('reisen')();setTimeout(()=>el('[data-tour]')?.click(),700)}],
  ['Ansehen','spark','Rekorde','Längster Tag, höchster Punkt in 3D','bestwerte serie',stat(()=>StatPage.show('stBest',true))],
  ['Ansehen','calendar','Monatsbericht','Ein Monat im Überblick','bericht pdf',go('monat')],
  ['Ansehen','calendar','Jahresbericht','Ein Jahr im Überblick','bericht rückblick jahr',go('jahr')],
  ['Ansehen','doc','Neuigkeiten','Alle Versionen und Änderungen','changelog version neu update',()=>{location.href=Lang.lang==='en'?'whats-new.html':'neuigkeiten.html'}],
  ['Ansehen','cube','3D-Streckenlabor','Wege als Relief drehen','tour gelände',()=>{location.href='tour.html'}],
  ['Ansehen','spark','Jahr in 3D','Dein Jahr als 3D-Kalender','rückblick',stat(()=>el('#year3d')?.click())],
  ['Ansehen','play','Lebensfilm','Alle Jahre als Film','video rückblick',stat(()=>el('#lifeFilm')?.click())],
  ['Karte','search','Ort suchen','Orte und Adressen weltweit','adresse stadt finden',press('#placeFind'),has('#placeFind')],
  ['Karte','layers','Kartenstil','Luftbild, Nacht, Gelände, Farben','satellit dunkel hintergrund ebenen gebäude wege',press('#style'),has('#style')],
  ['Karte','mountain','3D-Karte','Karte neigen, mit Gelände','kippen gebäude',press('#tilt'),has('#tilt')],
  ['Karte','globe','Globus','Deine Reisen auf der Weltkugel','welt atlas',press('#atlasMap'),has('#atlasMap')],
  ['Karte','heat','Heatmap','Wo du am häufigsten warst','dichte',press('#heat'),has('#heat')],
  ['Karte','live','Live','Neueste Standorte verfolgen','tracking jetzt',press('#live'),has('#live')],
  ['Karte','clock','Wann war ich hier?','Stelle antippen, Tage sehen','besuch',press('#hereWhen'),has('#hereWhen')],
  ['Karte','target','Meine Position','Zum eigenen Standort springen','gps standort',press('#locate'),has('#locate')],
  ['Karte','fit','Alles zeigen','Karte auf deine Wege einpassen','einpassen zoom',press('#fit'),has('#fit')],
  ['Werkzeuge','route','Messen','Entfernung und Höhenprofil','lineal höhe strecke',onMap(()=>MapTools.runTool('measure'))],
  ['Werkzeuge','layers','Karten vergleichen','Zwei Stile oder zwei Jahre','regler schieber',onMap(()=>MapTools.runTool('slider'))],
  ['Werkzeuge','image','Kartenbild speichern','Ausschnitt als Bild','screenshot foto png',onMap(()=>MapTools.runTool('shot'))],
  ['Werkzeuge','mountain','Steilheit','Hänge nach Neigung färben','lawine hang',onMap(()=>MapTools.runTool('slope'))],
  ['Werkzeuge','plane','Freiflug','Frei über das Gelände fliegen','gamepad tastatur',onMap(()=>MapTools.runTool('fly'))],
  ['Werkzeuge','info','Wissen zum Ort','Wikipedia zur Kartenmitte','wikipedia lexikon',onMap(()=>MapTools.runTool('wiki'))],
  ['Werkzeuge','spark','Filter & Favoriten','Wege filtern, Orte merken','auswahl lasso werkzeuge',press('#mapTools'),has('#mapTools')],
  ['Daten','plus','Importieren','Zeitachse, GPX, FIT, KML …','hochladen datei google',()=>importDialog()],
  ['Daten','record','Aufnahme','Weg jetzt aufzeichnen','tracker gps start',press('#record'),has('#record')],
  ['Daten','cloud','Meine Daten','Export, Sicherung, Geräte','speicher löschen download backup freigaben',go('mehr')],
  ['Daten','bell','Mitteilungen','Rückblick, Berichte, Meldungen der App','nachrichten glocke benachrichtigungen',()=>Notices.open(),()=>Notices.signed()],
  ['Daten','user','Konto','Profil, Passkeys, Sitzungen','abmelden passwort sicherheit',()=>{location.href='account.html'},()=>{try{return localStorage.getItem('lh2gpx-acct')==='1'}catch{return false}}],
  ['Daten','auto','Hell oder dunkel','Design wechseln','theme farbe nacht',()=>el('#themeToggle').click()],
  ['Daten','lock','Sichtschutz','Ansicht sofort verdecken','pin sperren privat',()=>el('#shield').click()]]
 const real=d=>/^\d{4}-/.test(d.day)
 let box=null,rows=[],at=0

 function find(q){
  const out=[],w=when(q)
  if(w){
   const ds=days.filter(d=>real(d)&&hits(w,d.day)).sort((a,b)=>b.day.localeCompare(a.day))
   if(ds.length>1&&w.from&&w.from!==w.to)out.push({g:'Zeitraum',i:'calendar',t:w.to.endsWith('12-31')&&w.from.endsWith('01-01')?w.from.slice(0,4):new Date(w.from+'T12:00Z').toLocaleDateString(Lang.lang==='en'?'en-GB':'de-DE',{month:'long',year:'numeric',timeZone:'UTC'}),s:num(ds.length)+' Tage · '+dist(sum(ds,'m')),f:()=>range(w)})
   for(const d of ds.slice(0,6))out.push(dayRow(d))
  }
  const fn=ALL.map(a=>[rank(q,Lang.t(a[2])+' '+a[2],Lang.t(a[3])+' '+a[3]+' '+a[4]+' '+Lang.t(a[4])),a]).filter(x=>x[0]&&(!x[1][6]||x[1][6]())).sort((a,b)=>b[0]-a[0]).slice(0,6)
  for(const [,a] of fn)out.push(row(a))
  if(!w&&q.length>1){
   try{for(const t of Trips.list().filter(t=>rank(q,Trips.title(t))).slice(0,4))out.push({g:'Reisen',i:'route',t:Trips.title(t),s:date(t.from)+' bis '+date(t.to),f:go('reise='+t.from+'..'+t.to)})}catch(e){console.warn(e)}
   const s=fold(q);let n=0;for(const d of days){if(n>4)break;const hit=real(d)&&d.items.map(r=>r.title||r.name).find(n=>n&&fold(n).includes(s));if(hit){out.push(dayRow(d,hit));n++}}
  }
  if(q.length>1){
   if(!w)out.push({g:'Weitersuchen',i:'pin',t:'Als Ort suchen',s:q,own:true,f:onMap(()=>{if(!el('.pf-box'))el('#placeFind').click();const i=el('.pf-box input');if(i){i.value=q;i.dispatchEvent(new Event('input',{bubbles:true}))}})})
   out.push({g:'Weitersuchen',i:'more',t:'In den Einstellungen suchen',s:q,own:true,f:()=>{const run=()=>setTimeout(()=>{const i=el('#setFind');if(i){i.value=q;i.focus();i.dispatchEvent(new Event('input',{bubbles:true}))}},80);if(location.hash==='#mehr')run();else{addEventListener('hashchange',run,{once:true});location.hash='mehr'}}})
  }
  return out
 }
 const row=a=>({g:a[0],i:a[1],t:a[2],s:a[3],f:a[5]})
 const dayRow=(d,name)=>({g:'Tage',i:'calendar',t:date(d.day),s:(name?name+' · ':'')+dist(d.m),own:!!name,f:()=>DaysPage.open(d.day)})
 function range(w){DaysPage.range(w.from,w.to)}

 function draw(){
  const q=box.querySelector('input').value.trim(),list=box.querySelector('.qk-list'),tiles=!q
  rows=q?find(q):ALL.filter(a=>!a[6]||a[6]()).map(row);at=0
  let g='',html='';rows.forEach((r,i)=>{if(r.g!==g){html+=(g?'</div></div>':'')+'<div class="qk-group" role="group" aria-label="'+r.g+'"><h3 aria-hidden="true">'+r.g+'</h3><div class="qk-rows">';g=r.g}
   html+='<div role="option" id="qk'+i+'" data-qk="'+i+'" aria-selected="false" style="--i:'+Math.min(i,24)+'"><i aria-hidden="true">'+icon(r.i)+'</i><span><b>'+esc(r.t)+'</b><small'+(r.own?' translate="no"':'')+'>'+esc(r.s)+'</small></span></div>'})
  list.classList.toggle('tiles',tiles);list.innerHTML=html?html+'</div></div>':''
  box.querySelector('[role=status]').textContent=rows.length?'':'Dazu passt nichts.';pick(0)
 }
 function pick(i,keep){
  if(!rows.length){box.querySelector('input').removeAttribute('aria-activedescendant');return}
  at=(i+rows.length)%rows.length
  for(const o of box.querySelectorAll('[data-qk]'))o.setAttribute('aria-selected',String(+o.dataset.qk===at))
  box.querySelector('input').setAttribute('aria-activedescendant','qk'+at);if(keep)box.querySelector('#qk'+at).scrollIntoView({block:'nearest'})
 }
 function run(i){const r=rows[i];if(!r)return;close();r.f()}
 // In den Kacheln geht es mit den Pfeilen auch nach links und rechts, hoch und runter zur nächstgelegenen Kachel.
 function step(key){
  const list=[...box.querySelectorAll('[data-qk]')],now=list[at]?.getBoundingClientRect();if(!now)return
  if(!box.querySelector('.tiles')||key==='ArrowLeft'||key==='ArrowRight')return pick(at+(key==='ArrowDown'||key==='ArrowRight'?1:-1),true)
  const down=key==='ArrowDown',x=now.left+now.width/2;let best=null
  list.forEach((e,i)=>{const b=e.getBoundingClientRect(),dy=down?b.top-now.top:now.top-b.top;if(dy<4)return;const s=dy*4+Math.abs(b.left+b.width/2-x);if(!best||s<best[0])best=[s,i]})
  pick(best?best[1]:down?0:rows.length-1,true)
 }
 function open(){
  if(box||document.querySelector('dialog[open]')||!el('#curtain').hidden||document.documentElement.classList.contains('landing-mode'))return
  box=document.createElement('dialog');box.className='qk';box.setAttribute('aria-label','Suchen und Funktionen')
  box.innerHTML='<div class="qk-head">'+icon('search')+'<input type="search" role="combobox" aria-label="Tag, Ort, Funktion oder Einstellung suchen" aria-expanded="true" aria-controls="qkList" aria-autocomplete="list" placeholder="Tag, Ort oder Funktion" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" maxlength="80"><button type="button" class="ui-btn icon" aria-label="Schließen">'+icon('close')+'</button></div>'+
   '<div class="qk-list" id="qkList" role="listbox" aria-label="Treffer" tabindex="-1"></div><p role="status"></p><p class="qk-tip">Zum Beispiel „23.12.“, „Juli 2025“, „gestern“ oder „messen“</p>'
  const input=box.querySelector('input'),was=document.activeElement
  box.addEventListener('close',()=>{const b=box;box=null;b?.remove();if(document.activeElement===document.body)was?.focus?.({preventScroll:true})})
  box.onclick=e=>{const o=e.target.closest('[data-qk]');if(o)run(+o.dataset.qk);else if(e.target===box||e.target.closest('.qk-head button'))close()}
  box.onpointermove=e=>{const o=e.target.closest('[data-qk]');if(o&&e.pointerType==='mouse'&&+o.dataset.qk!==at)pick(+o.dataset.qk)}
  input.oninput=draw
  input.onkeydown=e=>{const side=e.key==='ArrowLeft'||e.key==='ArrowRight';if(e.key==='ArrowDown'||e.key==='ArrowUp'||side&&!input.value){e.preventDefault();step(e.key)}else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();run(at)}}
  document.body.append(box);box.showModal();draw();input.focus({preventScroll:true})
 }
 function close(){box?.close()}
 addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='k'){if(document.documentElement.classList.contains('landing-mode'))return;e.preventDefault();box?close():open()}
  else if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest?.('input,select,textarea,[contenteditable]')&&!box){const n=document.querySelector('dialog[open]');if(!n&&!document.documentElement.classList.contains('landing-mode')){e.preventDefault();open()}}
 })
 el('#quick')?.addEventListener('click',open)
 return {open,close,find,when,hits,rank,fold}
})()
if(typeof module==='object')module.exports=Quick
