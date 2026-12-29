'use strict'
/* Konverter auf json-zu-gpx.html: Google-Zeitachse (JSON, ZIP) oder GPX → GPX, KML, GeoJSON.
   Liest mit demselben Leser wie der Import und schreibt stückweise. Einziger Abruf: die Beispieldatei von dieser Seite. */
const Convert=(()=>{
 const C=typeof Core==='object'?Core:require('./core.js'),E=typeof Engine==='object'?Engine:require('./engine.js')
 const MAX=1500000,STEP=200,MIME={gpx:'application/gpx+xml',kml:'application/vnd.google-earth.kml+xml',geojson:'application/geo+json'}
 const dated=r=>/^\d{4}-/.test(r.day)
 function pick(rows,from='',to=''){return from||to?rows.filter(r=>dated(r)&&(!from||r.day>=from)&&(!to||r.day<=to)):rows}
 // Hülle und Inhalt trennen, damit viele kleine Stücke eine gültige Datei ergeben.
 const CUT={gpx:s=>[s.indexOf('>',s.indexOf('<gpx'))+1,s.lastIndexOf('</gpx>')],kml:s=>[s.indexOf('</name>')+7,s.lastIndexOf('</Document>')],geojson:s=>[s.indexOf('[')+1,s.length-2]}
 async function write(rows,format,pause=()=>{}){
  if(!CUT[format])throw Error('Unbekanntes Format.')
  const parts=[];let count=0,head='',tail='',full=false
  // GPX verlangt Wegpunkte vor Tracks.
  for(const kind of ['visit','track']){
   const list=C.stitch(rows.filter(r=>r.kind===kind))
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
  const add=r=>{count+=r.pts.length;rows.push(r);if(count>MAX)throw Error('Mehr als 1,5 Millionen Punkte sind für den Browser zu viel. Im kostenlosen Webkonto gehen große Dateien.')}
  worker?.terminate();worker=null
  if(ext==='gpx'){if(file.size>8e7)throw Error('Bitte höchstens 80 MB GPX.');C.gpx(await file.text()).forEach(add)}
  else if(ext==='json'||ext==='zip'){
   const w=worker=new Worker('import-worker.js'),profile={points:20000,entries:400}
   await new Promise((ok,no)=>{
    w.onerror=()=>no(Error('Die Datei konnte nicht gelesen werden.'))
    w.onmessage=({data:d})=>{try{if(d.error)return no(Error(d.error));if(d.progress!=null)progress(d.progress);if(d.batch){d.batch.forEach(add);w.postMessage({ack:true,profile})}if(d.complete)ok()}catch(e){no(e)}}
    w.postMessage({file,profile})
   }).finally(()=>w.terminate())
  }else throw Error('Hier gehen JSON, ZIP und GPX. KML, FIT, TCX und weitere Formate liest dein Webkonto beim Import.')
  if(!rows.length)throw Error('In dieser Datei stehen keine Wege oder Orte.')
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
  const $=s=>root.querySelector(s),num=n=>n.toLocaleString('de-DE'),day=d=>d.split('-').reverse().join('.'),plural=(n,a,b)=>num(n)+' '+(n===1?a:b)
  const input=$('input[type=file]'),state=$('[role=status]'),out=$('.cv-out'),from=$('[name=from]'),to=$('[name=to]'),save=$('[data-save]')
  let rows=null,job=0,name='LH2GPX'
  const chosen=()=>pick(rows,from.value===from.min?'':from.value,to.value===to.max?'':to.value)
  function update(){
   if(!rows)return;const list=chosen(),f=facts(list)
   $('dl').replaceChildren(...[['Punkte',num(f.points)],['Strecke',num(Math.round(f.m/1000))+' km'],['Wege',num(f.tracks)],['Orte',num(f.visits)],['Tage',num(f.days)]].map(([k,v])=>{const d=document.createElement('div'),t=document.createElement('dt'),b=document.createElement('dd');t.textContent=k;b.textContent=v;d.append(t,b);return d}))
   $('.cv-skip').textContent=f.skipped?plural(f.skipped,'Google-Aktivität hat','Google-Aktivitäten haben')+' nur Start und Ziel, aber keinen aufgezeichneten Weg. Sie fehlen in der Datei, weil sonst erfundene Luftlinien entstünden.':''
   save.disabled=!f.points;plot($('canvas'),list)
  }
  async function run(file){
   if(!file)return;const mine=++job;rows=null;out.hidden=true;state.textContent=file.name+' wird gelesen …'
   try{
    const got=await read(file,p=>{if(mine===job)state.textContent=file.name+' wird gelesen … '+Math.round(p*100)+' %'});if(mine!==job)return
    rows=got;name=file.name.replace(/\.[^.]+$/,'')||'LH2GPX';const f=facts(rows)
    for(const i of [from,to]){i.min=f.from;i.max=f.to;i.disabled=!f.from}from.value=f.from;to.value=f.to
    state.textContent=file.name+' ist gelesen'+(f.from?', '+day(f.from)+(f.to!==f.from?' bis '+day(f.to):''):'')+'. Nichts wurde hochgeladen.'
    out.hidden=false;update()
   }catch(e){if(mine===job)state.textContent=e.message}finally{input.value=''}
  }
  input.onchange=()=>run(input.files[0]);$('[data-choose]').onclick=()=>input.click()
  const drop=$('.cv-drop');drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');run(e.dataTransfer.files[0])}
  $('[data-sample]').onclick=async()=>{try{const r=await fetch('beispiel-zeitachse.json');if(!r.ok)throw 0;run(new File([await r.blob()],'Beispiel-Zeitachse.json'))}catch{state.textContent='Das Beispiel konnte nicht geladen werden.'}}
  from.onchange=to.onchange=()=>{if(from.value&&to.value&&from.value>to.value)to.value=from.value;update()}
  save.onclick=async()=>{
   const format=$('[name=format]:checked').value;save.disabled=true
   try{const r=await write(chosen(),format,()=>new Promise(ok=>setTimeout(ok))),a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob(r.parts,{type:MIME[format]}));a.download=name+'.'+format;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
    state.textContent=a.download+' ist fertig: '+plural(r.count,'Punkt','Punkte')+'.'}
   catch(e){state.textContent=e.message}finally{save.disabled=false}}
  addEventListener('resize',()=>{if(rows&&!out.hidden)plot($('canvas'),chosen())})
  root.classList.add('on')
 }
 if(typeof document==='object'){const root=document.querySelector('[data-convert]');if(root)mount(root)}
 return {pick,write,facts}
})()
if(typeof module!=='undefined')module.exports=Convert
