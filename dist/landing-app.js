'use strict'
/* LH2GPX · Landingpage, Teil „echte App“: zeigt die wirklichen Seiten der App (Übersicht, Karte, Tage, Reisen, Statistik, Monat, 3D-Relief) in einem
   Fenster statt nachgebauter Bilder. Es sind dieselben Elemente und Funktionen, nur mit Beispieljahren (demo-year.js) gefüllt.
   Dadurch zeigt die Landingpage immer den aktuellen Stand der App. Beim Wechsel in die App lädt landing.js die Seite neu.
   NEUE SEITE ODER GROSSE FUNKTION? 1. VIEW und PAGES (Seite), ACTS (Funktion) hier ergänzen, 2. Reiter und Kachel in index.html,
   3. node scripts/landing-shots.cjs erneuert alle Bilder. check.cjs meldet, wenn eine Seite der App hier fehlt.
   Dazu: Datei-Test im Browser (gleicher Leser wie beim Import) und Endpunktschutz mit der 3D-Bühne aus „Mehr“. */
const LandingApp=(()=>{
 const q=s=>document.querySelector(s),still=()=>Motion.still()
 const sleep=ms=>new Promise(r=>setTimeout(r,ms))
 let sub='',ready=null,win=null,box=null,acts=null,note=null,cur='',inside=false,job=0,drawing=0,scene=null,light=0,place='stelvio',routes=null,items=null,realScroll=null
 const active=()=>!!win
 const lib=async()=>{await loadDemoYear()
  routes??=(await(await fetch('demo-year.json')).json()).routes;items??=DemoYear.build(routes,C.record);return items}
 const VIEW={start:()=>Home.mount(),karte:()=>drawMap(),tage:()=>dayView(),reisen:()=>Trips.mount(),statistik:()=>stats(),monat:()=>Monthly.mount(),jahr:()=>Yearly.mount(),relief:()=>relief()},PAGES=['start','karte','tage','reisen','statistik','monat','jahr']
 const best=id=>items.filter(r=>r.kind==='track'&&r.name.startsWith(id)&&!/Rückweg/.test(r.name)).at(-1)
 const until=async(f,ms=6000)=>{for(let t=0;t<ms;t+=120){const v=f();if(v)return v;await sleep(120)}}
 const press=async(sel,on=true)=>{const b=await until(()=>q(sel));if(b&&(b.getAttribute('aria-pressed')==='true')!==on)b.click()}
 const bring=async sel=>{const e=await until(()=>q(sel));StatPage.reveal(e);if(e)box.scrollTo({top:box.scrollTop+e.getBoundingClientRect().top-box.getBoundingClientRect().top-12,behavior:still()?'auto':'smooth'})}
 // Jede Schaltfläche führt eine echte Funktion der App aus, keine Vorführung.
 const click=async(sel,ms)=>{const b=await until(()=>q(sel),ms);b?.click();return b}
 const wide=async()=>{Flight.close?.();selected=null;await press('#heat',false);if(MX.isTilted())await MX.setTilt(false)}
 const ACTS={
  start:[['Dein Jahr als Gebirge','Jeder Gipfel ist ein Tag der letzten zwölf Monate. Ziehen dreht, Antippen öffnet den Tag.',()=>box.scrollTo({top:0,behavior:still()?'auto':'smooth'})],['Letzte Reise','Aus einzelnen Tagen wird von selbst eine Reise.',()=>bring('[data-card=trip]')],['Rückblick','Was an diesem Datum in früheren Jahren war.',()=>bring('[data-card=back]')]],
  karte:[['Kameraflug','Die Kamera fliegt den Weg entlang, mit Tempo, Höhe und Uhrzeit.',async()=>{await choosing('Stilfser');await press('#heat',false);await until(()=>q('#flyBtn'));await sleep(still()?0:900);Flight.fly()}],
   ['Heatmap','Beide Beispieljahre übereinander. Je heller, desto öfter war jemand dort.',async()=>{Flight.close?.();cfg.range='all';selected=null;scope=null;await press('#heat')}],
   ['3D-Karte','Gelände, Häuser mit Fenstern, Bäume und Schatten nach Sonnenstand. Ziehen mit der rechten Maustaste oder zwei Fingern dreht und neigt.',async()=>{Flight.close?.();await press('#heat',false);await choosing('Stilfser');await MX.setTilt(true)}],
   ['Regenradar','Regen, Schnee und Hagel weltweit. Unten in der Leiste läuft die Vorhersage.',async()=>{await wide();const h=q('.rd-head');if(h&&!h.closest('.is-open'))h.click();map.easeTo({center:[6,50],zoom:4,bearing:0,pitch:0,duration:still()?0:1800})}],
   ['Wetter in 3D','Die nächsten drei Tage am Ort der Kartenmitte, mit Wolken, Regen, Tag und Nacht.',async()=>{Flight.close?.();await press('#heat',false);await choosing('Stilfser');if(!MX.cast())await MX.forecast()}],
   ['Messen & Höhe','Entfernung und Höhenprofil zwischen beliebigen Punkten. Tippe auf die Karte.',async()=>{Flight.close?.();await press('#heat',false);await choosing('Stilfser');if(q('#tilt').getAttribute('aria-pressed')!=='true')await MX.setTilt(true);ReliefTool.open()}],
   ['Kartenstile','Karte, Nacht, Satellit, Topo und alle 3D-Einstellungen.',()=>q('#style').click()]],
  tage:[['Bergtag','Der jüngste Tag am Stilfser Joch, mit Höhenprofil und 3D-Relief.',()=>goDay('Stilfser')],['Radtour','Hin und zurück ans Zwischenahner Meer, mit Pause am See.',()=>goDay('Radtour')],['Inselrunde','Ein Tag auf Sylt.',()=>goDay('Sylt')]],
  reisen:[['Rundflug','Alle Reisen der Reihe nach über den Globus. Antippen öffnet eine Reise.',async()=>{sub='';show('reisen');await click('#reisen [data-tour]',9000)}],['Neueste Reise','Mit Etappen, Orten, Fotos und dem Weg als Relief.',()=>click('#reisen .tp-card')]],
  monat:[['Neuester Monat','Der jüngste Monat der Beispieljahre als 3D-Kalender.',()=>{sub='';show('monat')}]],
  jahr:[['Neuestes Jahr','Das jüngste Beispieljahr als Gebirge, mit Rekorden, Reisen und neuen Orten.',()=>{sub='';show('jahr')}],['Größter Tag','Der längste Tag des Jahres als echtes Gelände.',()=>bring('.yr-top')],['Monat für Monat','Zwölf Monate neben dem Vorjahr. Antippen öffnet den Monatsbericht.',()=>bring('.yr-months')]],
  statistik:[['Verlauf','Zeitraum wählen, Vorjahr vergleichen, als Tabelle lesen.',()=>bring('#statLab')],['Wege vergleichen','Zwei Wege nebeneinander: Höhe, Tempo oder Zeit.',()=>bring('#tripCmp')],['Rekorde','Der Tag des gewählten Rekords als echtes Gelände.',async()=>{await until(()=>q('#stBest'));StatPage.show('stBest');bring('#stBest')}],['Jahr in 3D','Der Jahresrückblick als Flug über die Karte, im Vollbild.',()=>Year3D.open(year||String(days[0].day).slice(0,4))],['Lebensfilm','Alle Jahre als Lichtspuren über den Globus, als Video speicherbar.',()=>lifeFilm()]],
  relief:[]}
 async function choosing(name){const r=best(name);if(selected?.id!==r.id||cur!=='karte'){selected=null;mark('karte');pick(r)}await until(()=>selected?.id===r.id)}
 function goDay(name){const r=best(name);filter={};selectedDay=r.day;page=0;const at=days.findIndex(d=>d.day===r.day);page=Math.floor(at/20);dayView();bring('#dayDetail')}
 const RELIEF=[['stelvio','Stilfser Joch'],['amalfi','Amalfiküste'],['sf','Golden Gate'],['island','Island'],['sylt','Sylt'],['meer','Oldenburg']]
 function relief(){const r=routes.find(x=>x.id===place),h=r.pts.map(p=>p[2]);let m=0,up=0;for(let i=1;i<r.pts.length;i++){m+=C.meters(r.pts[i-1],r.pts[i]);up+=Math.max(0,h[i]-h[i-1])}
  const host=q('#lpRelief');host.hidden=false;host.innerHTML='<div class="relief"><canvas tabindex="0" aria-label="3D-Relief '+esc(r.name)+'. Ziehen zum Drehen, Plus und Minus zum Zoomen."></canvas></div><dl class="lp-rl"><div><dt>Strecke</dt><dd>'+dist(m)+'</dd></div><div><dt>Aufstieg</dt><dd>'+num(up,0)+' m</dd></div><div><dt>Höchster Punkt</dt><dd>'+num(Math.max(...h),0)+' m</dd></div><div><dt>Gelände</dt><dd data-lp-rg>wird geladen</dd></div></dl><div class="lp-rt"><button type="button" class="ui-btn ui-btn--secondary" data-rl="light">'+Scene3D.LIGHTS[light].name+'</button><label>Punkt auf der Strecke<input type="range" min="0" max="1000" value="1000" aria-label="Punkt auf der Strecke"></label><output>'+dist(m)+'</output></div>'
  scene?.dispose();scene=Scene3D.mount(host.querySelector('canvas'),r.pts.map(p=>[p[0],p[1],null,p[2]]),{interactive:true,detail:130,orbit:!still(),light,dem:()=>navigator.onLine,key:r.id})
  const state=host.querySelector('[data-lp-rg]');if(scene){scene.onReal=()=>{state.textContent='echtes Höhenmodell'};if(!navigator.onLine)state.textContent='aus den Punkten des Wegs';setTimeout(()=>{if(/^(wird geladen|loading)$/.test(state.textContent))state.textContent='aus den Punkten des Wegs'},9000)}
  host.querySelector('[data-rl]').onclick=e=>{light=(light+1)%3;scene?.setLight(light);e.currentTarget.textContent=Scene3D.LIGHTS[light].name}
  host.querySelector('input').oninput=e=>{const f=e.target.value/1000;scene?.setProgress(f);host.querySelector('output').textContent=dist(m*f)}}
 function chips(){const list=cur==='relief'?RELIEF.map(([id,n])=>[n,'',()=>{place=id;chips();relief()},id===place]):ACTS[cur]
  acts.innerHTML=list.map((a,i)=>'<button type="button" class="lp-chip" data-i="'+i+'" data-name="'+esc(a[0])+'"'+(a[3]!==undefined?' aria-pressed="'+a[3]+'"':'')+'>'+esc(a[0])+'</button>').join('')
  acts.onclick=async e=>{const b=e.target.closest('[data-i]');if(!b)return;inside=true;const a=list[b.dataset.i];b.disabled=true;const y=scrollY;try{await a[2]();if(Math.abs(scrollY-y)>4)realScroll({top:y,behavior:'instant'});if(a[1])note.textContent=a[1]}catch(err){console.warn(err);note.textContent='Das hat auf diesem Gerät nicht geklappt.'}finally{b.disabled=false}}}
 const TEXT={karte:'Deine Wege auf der Karte. Oben wählst du Tag, Kartenstil, 3D, Globus und Heatmap.',tage:'Jeder Tag mit Wegen, Aufenthalten und Höhenprofil.',statistik:'Alle Kennzahlen rechnet die App gerade aus den Punkten der Beispieljahre.',start:'Damit beginnt die App nach dem Anmelden: dein Stand auf einen Blick.',reisen:'Mehrtägige Reisen erkennt die App selbst. Zieh am Globus oder öffne eine Karte.',monat:'Ein Monat auf einer Seite, auch zum Drucken.',jahr:'Ein ganzes Jahr auf einer Seite: Gebirge, Rekorde, Reisen und neue Orte.',relief:'Dieselbe 3D-Ansicht wie im Streckenlabor. Zieh am Block, um ihn zu drehen.'}
 function mark(tab){cur=tab;for(const b of win.querySelectorAll('[role=tab]')){const on=b.dataset.tab===tab;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;if(on)q('#lpWinBody').setAttribute('aria-labelledby',b.id)}
  if(tab!=='reisen')Trips.leave();if(tab!=='monat')Monthly.leave();if(tab!=='jahr')Yearly.leave()
  for(const m of box.children)m.hidden=m.id!==(tab==='relief'?'lpRelief':tab);if(tab!=='relief'){scene?.dispose();scene=null}
  win.dataset.tab=tab;note.textContent=TEXT[tab];chips()}
 function show(tab){if(cur==='karte'&&tab!=='karte'){try{Flight.close?.()}catch{}stop()}mark(tab);box.scrollTop=0;revisionMap++
  // Reisen und Monatsbericht lesen ihr Ziel aus der Adresse. Hier steht es nur für den Aufruf darin.
  if(sub.startsWith('#'+(tab==='reisen'?'reise':tab)+'=')){const at=location.pathname+location.search;history.replaceState(null,'',at+sub);try{VIEW[tab]()}finally{history.replaceState(null,'',at)}}else VIEW[tab]()
  if(tab==='karte')requestAnimationFrame(()=>map.resize())}
 async function mount(root){
  if(win)return;const list=await lib()
  await Promise.resolve(window.appReady);await sleep(0)
  win=root;box=q('#lpWinBody');acts=win.querySelector('.lp-win-acts');note=win.querySelector('.lp-win-note')
  document.documentElement.classList.add('lp-apped')
  // Beispieljahre statt der kleinen Beispielrunde der App. Nur im Speicher dieser Seite.
  records=[];demo.splice(0,demo.length,...list);sampled=true;filter={};page=0;year='';firstFocus=true
  box.innerHTML='<div id="lpRelief" hidden></div>';for(const id of PAGES)box.prepend(q('#'+id))
  render=()=>{if(cur)show(cur)}
  await recompute();scope=selectedDay=best('Radtour').day;selected=null
  // Seitenwechsel übernimmt hier hash(): Der Wechsel der App (ui.js) würde dieselbe Ansicht ein zweites Mal zeichnen.
  window.onhashchange=null
  // Auf der Seite scrollen, ohne in der Karte hängen zu bleiben: Zoomen mit Strg/Cmd oder zwei Fingern.
  Object.assign(map._locale,{'CooperativeGesturesHandler.WindowsHelpText':'Strg halten und scrollen, um zu zoomen','CooperativeGesturesHandler.MacHelpText':'⌘ halten und scrollen, um zu zoomen','CooperativeGesturesHandler.MobileHelpText':'Karte mit zwei Fingern bewegen'})
  try{map.cooperativeGestures.enable()}catch{}
  for(const ev of ['pointerdown','click','keydown','change'])document.addEventListener(ev,e=>{inside=win.contains(e.target)||modal.contains(e.target)},true)
  // Die App springt bei neuen Ansichten an den Seitenanfang. Im Fenster ist das der Fensteranfang.
  realScroll=window.scrollTo.bind(window);window.scrollTo=(...a)=>inside?void(box.scrollTop=0):realScroll(...a)
  win.querySelector('[role=tablist]').onclick=e=>{const b=e.target.closest('[data-tab]');if(!b)return;if(b.dataset.tab!==cur||sub){sub='';inside=true;show(b.dataset.tab)}}
  win.querySelector('[role=tablist]').onkeydown=e=>{const t=[...win.querySelectorAll('[role=tab]')],i=t.indexOf(document.activeElement),d={ArrowRight:1,ArrowLeft:-1}[e.key];if(!d||i<0)return;const n=t[(i+d+t.length)%t.length];n.focus();n.click()}
  const big=win.querySelector('[data-lp-big]'),full=on=>{win.classList.toggle('lp-win--big',on);document.documentElement.classList.toggle('lp-locked',on);big.setAttribute('aria-pressed',String(on));big.textContent=on?'Verkleinern':'Groß';requestAnimationFrame(()=>map.resize())}
  big.onclick=()=>full(!win.classList.contains('lp-win--big'));big.hidden=false
  win.addEventListener('keydown',e=>{if(e.key==='Escape'&&win.classList.contains('lp-win--big')&&!modal.open){full(false);big.focus()}})
  win.classList.add('on');show('karte')
 }
 const start=root=>ready??=mount(root)
 // Kapitel und Kacheln der Landingpage: Reiter öffnen und dort die genannte Funktion auslösen. key: „reiter:Funktion“
 async function open(root,key){const [tab,name]=key.split(':');await start(root);inside=true;sub=''
  if(tab==='relief'){place=RELIEF.find(x=>x[1]===name)?.[0]||place;return show(tab)}
  if(cur!==tab)show(tab);const b=[...acts.children].find(x=>x.dataset.name===name);b?.scrollIntoView({block:'nearest',inline:'center'});b?.click()}
 // Ein Klick im Fenster setzt in der App einen neuen Hash. Hier wechselt dann nur der Reiter.
 function hash(h){const tab=h.slice(1).replace(/^reise=.*/,'reisen').replace(/^monat=.*/,'monat').replace(/^jahr=.*/,'jahr');if(!win||!VIEW[tab]||!inside)return false;sub=h.includes('=')?h:'';show(tab);return true}

 /* ---------- Datei testen: gleicher Leser wie beim Import, ohne Hochladen ---------- */
 let worker=null
 async function read(file,progress){
  const ext=file.name.split('.').pop().toLowerCase(),slim=r=>({...r,pts:r.pts.length>90?r.pts.filter((_,i)=>i%Math.ceil(r.pts.length/90)===0||i===r.pts.length-1):r.pts}),rows=[];let count=0
  const add=r=>{count+=r.pts.length;rows.push(slim(r))}
  if(ext==='gpx'){if(file.size>8e7)throw Error('Für den Test im Browser bitte höchstens 80 MB GPX.');for(const r of C.gpx(await file.text()))add(Engine.metrics(r))}
  else if(ext==='json'||ext==='zip'){worker?.terminate();const w=worker=new Worker('import-worker.js')
   await new Promise((ok,no)=>{const profile={points:20000,entries:400};w.onerror=()=>no(Error('Die Datei konnte nicht gelesen werden.'));w.onmessage=({data:d})=>{if(d.error)return no(Error(d.error));if(d.progress!=null)progress(d.progress);if(d.batch){d.batch.forEach(add);w.postMessage({ack:true,profile})}if(d.complete)ok()};w.postMessage({file,profile})}).finally(()=>w.terminate())}
  else throw Error('Hier testest du GPX, JSON und ZIP. KML, FIT, TCX und die übrigen Formate liest dein Webkonto beim Import.')
  if(!rows.length)throw Error('In dieser Datei stehen keine Wege oder Orte.')
  const list=C.summary(rows).map(d=>({...d,...Engine.summarize(d.items)})),dated=list.filter(d=>/^\d{4}-/.test(d.day)).map(d=>d.day).sort()
  return {rows,count,days:dated.length,m:list.reduce((a,d)=>a+d.m,0),visits:rows.filter(r=>r.kind==='visit').length,tracks:rows.filter(r=>r.kind==='track').length,from:dated[0],to:dated.at(-1)}}
 function plot(cv,rows){const lines=rows.filter(r=>r.pts.length>1),dots=rows.filter(r=>r.pts.length===1),pts=rows.flatMap(r=>r.pts);if(!pts.length)return
  const dpr=Math.min(2,devicePixelRatio||1),w=cv.clientWidth,h=cv.clientHeight,g=cv.getContext('2d');cv.width=w*dpr;cv.height=h*dpr
  const order=k=>pts.map(p=>p[k]).sort((a,b)=>a-b),cut=a=>[a[Math.floor(a.length*.01)],a[Math.ceil((a.length-1)*.99)]],[a0,a1]=cut(order(0)),[o0,o1]=cut(order(1)),cos=Math.cos((a0+a1)/2*Math.PI/180),k=Math.min((w-48)/Math.max(1e-5,(o1-o0)*cos),(h-48)/Math.max(1e-5,a1-a0)),xy=p=>[w/2+(p[1]-(o0+o1)/2)*cos*k,h/2-(p[0]-(a0+a1)/2)*k]
  const id=++drawing,css=getComputedStyle(cv),col=[css.getPropertyValue('--accent'),css.getPropertyValue('--sync')||'#5aa9ff','#d9863b','#b06ad9'],list=[...new Set(lines.map(r=>r.day))]
  const paint=f=>{g.setTransform(dpr,0,0,dpr,0,0);g.clearRect(0,0,w,h);g.lineWidth=2;g.lineJoin=g.lineCap='round';lines.forEach((r,i)=>{const s=Math.min(1,Math.max(0,f*1.6-i/lines.length*.6));if(!s)return;g.globalAlpha=.85;g.strokeStyle=col[list.indexOf(r.day)%col.length];g.beginPath();r.pts.slice(0,Math.max(2,Math.ceil(r.pts.length*s))).forEach((p,j)=>j?g.lineTo(...xy(p)):g.moveTo(...xy(p)));g.stroke()});g.globalAlpha=f;g.fillStyle=col[0];for(const r of dots){g.beginPath();g.arc(...xy(r.pts[0]),3.5,0,7);g.fill()}g.globalAlpha=1}
  if(still())return paint(1);let t=0;Motion.loop(dt=>{if(id!==drawing)return false;t+=dt;paint(Math.min(1,t/1800));if(t>=1800)return false})}
 function files(root){
  const input=root.querySelector('input[type=file]'),drop=root.querySelector('.lp-drop'),out=root.querySelector('.lp-got'),state=root.querySelector('[role=status]')
  async function run(file){if(!file)return;const mine=++job;root.classList.add('busy');out.hidden=true;state.textContent=file.name+' wird gelesen …'
   try{await Promise.resolve(window.appReady);const r=await read(file,p=>{if(mine===job)state.textContent=file.name+' wird gelesen … '+Math.round(p*100)+' %'});if(mine!==job)return
    state.textContent=file.name+' · gelesen in deinem Browser, nichts wurde hochgeladen.'
    out.hidden=false;out.querySelector('dl').innerHTML=[['Punkte',num(r.count,0)],['Strecke',dist(r.m)],['Tage',num(r.days,0)],['Wege',num(r.tracks,0)],['Orte',num(r.visits,0)],['Zeitraum',r.from?date(r.from)+(r.to!==r.from?' bis '+date(r.to):''):'ohne Datum']].map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('')
    plot(out.querySelector('canvas'),r.rows)}
   catch(e){if(mine===job)state.textContent=e.message}finally{if(mine===job)root.classList.remove('busy');input.value=''}}
  input.onchange=()=>run(input.files[0]);root.querySelector('[data-lp-choose]').onclick=()=>input.click()
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');run(e.dataTransfer.files[0])}
  const week=()=>DemoWeek.WEEK.flatMap(d=>d.segs.map((s,i)=>C.record('track',s,d.title+(d.segs.length>1?' '+(i+1):''),'Demo')))
  root.querySelector('[data-lp-sample]').onclick=async()=>{await Promise.resolve(window.appReady);run(new File([C.exportXML(week()).xml],'Beispielwoche.gpx'))}
  for(const b of root.querySelectorAll('[data-lp-out]'))b.onclick=async()=>{await Promise.resolve(window.appReady);const f=b.dataset.lpOut,x=C.exportXML(week()).xml;download(new Blob([f==='gpx'?x:C.convertGPX(x,f)]),'LH2GPX-Beispielwoche.'+f)}
 }
 /* ---------- Endpunktschutz ---------- */
 function privacy(root){const R=[0,100,200,500,1000],range=root.querySelector('input'),out=root.querySelector('output'),view=typeof Stage3D==='object'?Stage3D.mount(root.querySelector('.lp-zone'),{scene:'zone',label:'3D-Vorschau: ein Weg mit geschütztem Start und Ziel',yaw:.35,pitch:.6,dist:3.9,y:.08,fit:1.5}):null
  const set=()=>{const r=R[+range.value];out.textContent=r?r+' m':'Aus';range.setAttribute('aria-valuetext',r?r+' Meter':'Aus');view?.update({radius:r})};range.oninput=set;set()}
 return {mount:start,open,hash,files,privacy,active,show,get tab(){return cur}}
})()
