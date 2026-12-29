'use strict'
/* Konverter auf json-zu-gpx.html und google-timeline-to-gpx.html (englisch): Google-Zeitachse (JSON, ZIP) oder GPX → GPX, KML, GeoJSON.
   Liest mit demselben Leser wie der Import und schreibt stückweise. Einziger Abruf: die Beispieldatei von dieser Seite. */
const Convert=(()=>{
 const C=typeof Core==='object'?Core:require('./core.js'),E=typeof Engine==='object'?Engine:require('./engine.js')
 const MAX=1500000,STEP=200,MIME={gpx:'application/gpx+xml',kml:'application/vnd.google-earth.kml+xml',geojson:'application/geo+json'}
 const EN=typeof document==='object'&&document.documentElement.lang==='en',say=(de,en)=>EN?en:de,stop=(de,en)=>Object.assign(Error(say(de,en)),{own:true})
 // Auf Englisch: Namen, die der Leser selbst vergibt, und seine häufigsten Fehler. Der Leser bleibt deutsch.
 const NAMES={Standortverlauf:'Location history',Zeitachsenpfad:'Timeline path','Aktivitätspfad':'Activity path',Aufenthalt:'Stay',Wegpunkt:'Waypoint'}
 const ERRORS={'Keine JSON-Datei im ZIP.':'There is no JSON file in this ZIP.','Keine verwertbaren Zeitachseneinträge gefunden.':'No usable Timeline entries found in this file.','Ungültige JSON-Struktur oder unvollständige Datei.':'The JSON is damaged or incomplete.','ZIP verschlüsselt, zu groß oder unbekannte Kompression.':'The ZIP is encrypted, too large or uses an unknown compression.','ZIP zu groß oder ungültig.':'The ZIP is too large or invalid.','GPX ist ungültig.':'This GPX file is invalid.'}
 const fail=e=>EN&&!e.own?ERRORS[e.message]||'The file could not be read.':e.message
 const dated=r=>/^\d{4}-/.test(r.day)
 function pick(rows,from='',to=''){return from||to?rows.filter(r=>dated(r)&&(!from||r.day>=from)&&(!to||r.day<=to)):rows}
 // Hülle und Inhalt trennen, damit viele kleine Stücke eine gültige Datei ergeben.
 const CUT={gpx:s=>[s.indexOf('>',s.indexOf('<gpx'))+1,s.lastIndexOf('</gpx>')],kml:s=>[s.indexOf('</name>')+7,s.lastIndexOf('</Document>')],geojson:s=>[s.indexOf('[')+1,s.length-2]}
 async function write(rows,format,pause=()=>{},names={}){
  if(!CUT[format])throw Error('Unbekanntes Format.')
  const parts=[];let count=0,head='',tail='',full=false
  // GPX verlangt Wegpunkte vor Tracks.
  for(const kind of ['visit','track']){
   const list=C.stitch(rows.filter(r=>r.kind===kind)).map(r=>Object.hasOwn(names,r.name)?{...r,name:names[r.name]}:r)
   for(let i=0;i<list.length||(!head&&kind==='track');i+=STEP){
    const x=C.exportXML(list.slice(i,i+STEP)),s=format==='gpx'?x.xml:C.convertGPX(x.xml,format),[a,b]=CUT[format](s)
    if(!head){head=s.slice(0,a);tail=s.slice(b)}
    if(b>a){if(full&&format==='geojson')parts.push(',');parts.push(s.slice(a,b));full=true}
    count+=x.count;await pause()
   }
  }
  return {count,parts:[head,...parts,tail]}
 }
 function facts(rows){
  const days=rows.filter(dated).map(r=>r.day).sort(),of=k=>rows.filter(r=>r.kind===k)
  return {points:rows.reduce((a,r)=>a+(r.kind==='activity'?0:r.pts.length),0),m:of('track').reduce((a,r)=>a+E.metrics(r).m,0),tracks:C.stitch(of('track')).length,visits:of('visit').length,skipped:of('activity').length,days:new Set(days).size,from:days[0]||'',to:days.at(-1)||''}
 }
 let worker=null
 async function read(file,progress){
  const ext=file.name.split('.').pop().toLowerCase(),rows=[];let count=0
  const add=r=>{count+=r.pts.length;rows.push(r);if(count>MAX)throw stop('Mehr als 1,5 Millionen Punkte sind für den Browser zu viel. Im kostenlosen Webkonto gehen große Dateien.','More than 1.5 million points are too many for the browser. The free web account handles large files.')}
  worker?.terminate();worker=null
  if(ext==='gpx'){if(file.size>8e7)throw stop('Bitte höchstens 80 MB GPX.','GPX files can be up to 80 MB here.');C.gpx(await file.text()).forEach(add)}
  else if(ext==='json'||ext==='zip'){
   const w=worker=new Worker('import-worker.js'),profile={points:20000,entries:400}
   await new Promise((ok,no)=>{
    w.onerror=()=>no(stop('Die Datei konnte nicht gelesen werden.','The file could not be read.'))
    w.onmessage=({data:d})=>{try{if(d.error)return no(Error(d.error));if(d.progress!=null)progress(d.progress);if(d.batch){d.batch.forEach(add);w.postMessage({ack:true,profile})}if(d.complete)ok()}catch(e){no(e)}}
    w.postMessage({file,profile})
   }).finally(()=>w.terminate())
  }else throw stop('Hier gehen JSON, ZIP und GPX. KML, FIT, TCX und weitere Formate liest dein Webkonto beim Import.','This converter takes JSON, ZIP and GPX. Your web account also imports KML, FIT, TCX and more.')
  if(!rows.length)throw stop('In dieser Datei stehen keine Wege oder Orte.','There are no tracks or places in this file.')
  return rows
 }
 // Nur Linien, keine Hintergrundkarte: Kartenbilder würden einem fremden Server die Gegend verraten.
 function plot(cv,rows){
  const lines=rows.filter(r=>r.kind==='track'&&r.pts.length>1),pts=[];let n=0;for(const r of rows)n+=r.pts.length
  const every=Math.max(1,Math.ceil(n/40000));for(const r of rows)for(let i=0;i<r.pts.length;i+=every)pts.push(r.pts[i])
  const dpr=Math.min(2,devicePixelRatio||1),w=cv.clientWidth,h=cv.clientHeight,g=cv.getContext('2d');cv.width=w*dpr;cv.height=h*dpr;if(!pts.length)return
  const span=k=>{const a=pts.map(p=>p[k]).sort((x,y)=>x-y);return [a[Math.floor(a.length*.01)],a[Math.ceil((a.length-1)*.99)]]},[a0,a1]=span(0),[o0,o1]=span(1),cos=Math.cos((a0+a1)/2*Math.PI/180)
  const k=Math.min((w-32)/Math.max(1e-5,(o1-o0)*cos),(h-32)/Math.max(1e-5,a1-a0)),xy=p=>[w/2+(p[1]-(o0+o1)/2)*cos*k,h/2-(p[0]-(a0+a1)/2)*k]
  const css=getComputedStyle(cv),color=css.getPropertyValue('--accent');g.scale(dpr,dpr);g.lineWidth=1.8;g.lineJoin=g.lineCap='round';g.strokeStyle=g.fillStyle=color;g.globalAlpha=.75
  for(const r of lines){const s=Math.max(1,Math.min(every,Math.floor(r.pts.length/2)));g.beginPath();let prev=null;for(let i=0;i<r.pts.length;i+=s){const p=r.pts[i];prev&&!E.gap(prev,p)?g.lineTo(...xy(p)):g.moveTo(...xy(p));prev=p}g.stroke()}
  for(const r of rows)if(r.kind==='visit'){g.beginPath();g.arc(...xy(r.pts[0]),2.6,0,7);g.fill()}
 }
 function mount(root){
  const $=s=>root.querySelector(s),num=n=>n.toLocaleString(say('de-DE','en-GB')),day=d=>EN?new Date(d+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):d.split('-').reverse().join('.'),plural=(n,a,b)=>num(n)+' '+(n===1?a:b)
  const input=$('input[type=file]'),state=$('[role=status]'),out=$('.cv-out'),from=$('[name=from]'),to=$('[name=to]'),save=$('[data-save]')
  let rows=null,job=0,name='LH2GPX'
  const chosen=()=>pick(rows,from.value===from.min?'':from.value,to.value===to.max?'':to.value)
  function update(){
   if(!rows)return;const list=chosen(),f=facts(list)
   $('dl').replaceChildren(...[[say('Punkte','Points'),num(f.points)],[say('Strecke','Distance'),num(Math.round(f.m/1000))+' km'+say('',' / '+num(Math.round(f.m/1609.344))+' mi')],[say('Wege','Tracks'),num(f.tracks)],[say('Orte','Places'),num(f.visits)],[say('Tage','Days'),num(f.days)]].map(([k,v])=>{const d=document.createElement('div'),t=document.createElement('dt'),b=document.createElement('dd');t.textContent=k;b.textContent=v;d.append(t,b);return d}))
   $('.cv-skip').textContent=f.skipped?say(plural(f.skipped,'Google-Aktivität hat','Google-Aktivitäten haben')+' nur Start und Ziel, aber keinen aufgezeichneten Weg. Sie fehlen in der Datei, weil sonst erfundene Luftlinien entstünden.',plural(f.skipped,'Google activity has','Google activities have')+' only a start and an end, but no recorded path. Left out, because it would become an invented straight line.'):''
   save.disabled=!f.points;plot($('canvas'),list)
  }
  const reading=file=>say(file.name+' wird gelesen …','Reading '+file.name+' …')
  async function run(file){
   if(!file)return;const mine=++job;rows=null;out.hidden=true;state.textContent=reading(file)
   try{
    const got=await read(file,p=>{if(mine===job)state.textContent=reading(file)+' '+Math.round(p*100)+' %'});if(mine!==job)return
    rows=got;name=file.name.replace(/\.[^.]+$/,'')||'LH2GPX';const f=facts(rows)
    for(const i of [from,to]){i.min=f.from;i.max=f.to;i.disabled=!f.from}from.value=f.from;to.value=f.to
    state.textContent=file.name+say(' ist gelesen',' is ready')+(f.from?', '+day(f.from)+(f.to!==f.from?say(' bis ',' to ')+day(f.to):''):'')+say('. Nichts wurde hochgeladen.','. Nothing was uploaded.')
    out.hidden=false;update()
   }catch(e){if(mine===job)state.textContent=fail(e)}finally{input.value=''}
  }
  input.onchange=()=>run(input.files[0]);$('[data-choose]').onclick=()=>input.click()
  const drop=$('.cv-drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');run(e.dataTransfer.files[0])}
  $('[data-sample]').onclick=async()=>{try{const r=await fetch('beispiel-zeitachse.json');if(!r.ok)throw 0;run(new File([await r.blob()],say('Beispiel-Zeitachse.json','Sample-Timeline.json')))}catch{state.textContent=say('Das Beispiel konnte nicht geladen werden.','The sample could not be loaded.')}}
  from.onchange=to.onchange=()=>{if(from.value&&to.value&&from.value>to.value)to.value=from.value;update()}
  save.onclick=async()=>{
   const format=$('[name=format]:checked').value;save.disabled=true
   try{const r=await write(chosen(),format,()=>new Promise(ok=>setTimeout(ok)),EN?NAMES:{}),a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(r.parts,{type:MIME[format]}));a.download=name+'.'+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    state.textContent=say(a.download+' ist fertig: '+plural(r.count,'Punkt','Punkte')+'.',a.download+' is ready: '+plural(r.count,'point','points')+'.')}
   catch(e){state.textContent=fail(e)}finally{save.disabled=false}}
  addEventListener('resize',()=>{if(rows&&!out.hidden)plot($('canvas'),chosen())})
  root.classList.add('on')
 }
 if(typeof document==='object'){const root=document.querySelector('[data-convert]');if(root)mount(root)}
 return {pick,write,facts}
})()
if(typeof module!=='undefined')module.exports=Convert
