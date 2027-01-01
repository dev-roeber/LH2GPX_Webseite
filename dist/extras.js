'use strict'
// Visualisierung und Export.
const extraJSON=(obj,name)=>download(new Blob([JSON.stringify(obj)],{type:'application/json'}),name)
function csvCell(s){s=String(s??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
function statsCSV(ds){
 const rows=[['Tag','Distanz_m','Aufstieg_m','Abstieg_m','Zeit_s','Aufenthalte','Lücken'].map(Lang.t),...ds.map(d=>[d.day,d.m,d.up,d.down,d.seconds,d.visits,d.gaps])]
 download(new Blob(['\ufeff'+rows.map(r=>r.map(csvCell).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}),'LH2GPX-Statistik.csv')
}
async function geoExport(kind){
 if(cfg.radius||cfg.zones.length)throw Error('Für geschützte Exporte bitte GPX nutzen; GeoJSON und KML würden genaue Standorte enthalten.')
 if(!confirm('Exakte Koordinaten ohne Privatzonenschutz exportieren?'))return
 const features=[]
 for(const row of records){
  const r=await loadRoute(row);if(r.kind==='activity')continue
  let seg=[],parts=[]
  for(const p of r.pts){if(seg.length&&Engine.gap(seg.at(-1),p)){parts.push(seg);seg=[]}seg.push(p)}if(seg.length)parts.push(seg)
  const coords=p=>[p[1],p[0],...(p[3]==null?[]:[p[3]])]
  for(const part of parts){features.push({type:'Feature',properties:{name:r.title||r.name,source:r.source,day:r.day},geometry:part.length===1?{type:'Point',coordinates:coords(part[0])}:{type:'LineString',coordinates:part.map(coords)}})}
 }
 if(kind==='geojson')return extraJSON({type:'FeatureCollection',features},'LH2GPX.geojson')
 const xml=features.map(f=>'<Placemark><name>'+esc(f.properties.name).replace(/[\x00-\x08\x0b-\x1f]/g,'')+'</name>'+(f.geometry.type==='Point'?'<Point><coordinates>'+f.geometry.coordinates.join(',')+'</coordinates></Point>':'<LineString><coordinates>'+f.geometry.coordinates.map(c=>c.join(',')).join(' ')+'</coordinates></LineString>')+'</Placemark>').join('')
 download(new Blob(['<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>'+xml+'</Document></kml>'],{type:'application/vnd.google-earth.kml+xml'}),'LH2GPX.kml')
}
function extraSettings(){
 if($('#backup'))$('#backup').onclick=()=>MyData.manage();$('#openAtlas').onclick=atlasDialog
 if($('#mdExport'))$('#mdExport').onclick=()=>{
  show('Daten exportieren','<div class="stack"><label>Zeitraum für GPX und CSV<select id="mdPeriod"><option value="all">Gesamte Sammlung</option><option value="map">Karte · '+esc(periodTitle())+'</option></select></label><p>Bei GeoJSON und KML speicherst du alle Wege mit genauen Standorten.</p><button class="ui-btn ui-btn--secondary" id="allGPX">Zeitraum als GPX</button><button class="ui-btn ui-btn--secondary" id="csvExport">Tagesstatistik als CSV</button><button class="ui-btn ui-btn--secondary" id="geoExport">Sammlung als GeoJSON</button><button class="ui-btn ui-btn--secondary" id="kmlExport">Sammlung als KML</button></div>')
  const selection=()=>$('#mdPeriod').value==='map'?period():days
  $('#allGPX').onclick=()=>exportDialog(selection().flatMap(d=>d.items))
  $('#csvExport').onclick=()=>statsCSV(selection())
  $('#geoExport').onclick=()=>geoExport('geojson')
  $('#kmlExport').onclick=()=>geoExport('kml')
 }
 $('#guide').onclick=()=>show('Hilfe · einfach erklärt','<div class="stack"><p><b>1. Importieren:</b> Datei auswählen, kurz prüfen, übernehmen. Fertig.</p><p><b>2. Entdecken:</b> Deine Wege auf der Karte, als Höhenprofil, auf dem 3D-Globus und in der Statistik ansehen.</p><p><b>3. Sichern:</b> Privatzonen festlegen und deine Daten bei Bedarf als Datei herunterladen.</p>'+
   '<h3>Kurz erklärt</h3><dl class="glossary">'+[
    ['Google-Zeitachse','Der Standortverlauf, den Google auf deinem Handy aufzeichnet. Du exportierst ihn in der Google-Maps-App oder über Google Takeout.'],
    ['GPX','Ein übliches Dateiformat für Wege. Fast jede Wander-, Rad- oder Sportuhr-App kann es lesen und schreiben.'],
    ['Im Webkonto','Importe liegen in deinem Webkonto auf dem LH2GPX-Server. Nur du siehst sie, auf jedem Gerät, nachdem du dich angemeldet hast.'],
    ['Webkonto','Dein Online-Speicher bei LH2GPX. Nur was du ausdrücklich hochlädst, liegt dort. Dafür ist es auf allen Geräten da.'],
    ['Sicherung','Eine Kopie deiner Daten als Datei. Du findest sie unter „Sicherung“ oder als GPX, CSV, GeoJSON und KML unter „Exportieren“.'],
    ['Privatzone','Ein Kreis um einen privaten Ort. Wege darin werden beim Teilen und Exportieren ausgeblendet.'],
    ['Tracker','Die LH2GPX-App auf deinem iPhone. Einmal gekoppelt, schickt sie deine Position live in dein Webkonto.']
   ].map(([t,d])=>'<dt>'+t+'</dt><dd>'+d+'</dd>').join('')+'</dl></div>')
}
function visualStats(ds){
 const root=$('#stCal');if(!root||!ds.length)return
 const max=Math.max(1,...ds.map(d=>d.m)),byDate=new Map(ds.map(d=>[d.day,d]))
 const parsed=Number(year),calYear=Number.isFinite(parsed)&&parsed>=1970?parsed:Math.max(...ds.map(d=>Number(d.day.slice(0,4))).filter(v=>Number.isFinite(v)&&v>=1970))
 const start=Date.UTC(calYear,0,1),n=Math.round((Date.UTC(calYear+1,0,1)-start)/86400000),pad=(new Date(start).getUTCDay()+6)%7
 const calendar='<span aria-hidden="true"></span>'.repeat(pad)+Array.from({length:n},(_,i)=>{const day=C.day(start+i*86400000),d=byDate.get(day);return '<button class="calendar-cell" data-vday="'+day+'" '+(!d?'disabled':'')+' style="--level:'+(d?0.18+.82*d.m/max:0)+'" title="'+day+' · '+dist(d?.m||0)+'" aria-label="'+day+' · '+dist(d?.m||0)+'"></button>'}).join('')
 root.innerHTML='<section class="card viz-panel"><h2>Aktivitätskalender '+calYear+'</h2><div class="calendar-viz" role="group" aria-label="Tagesdistanzen">'+calendar+'</div><p><small>Kräftiger = mehr Strecke. Tippe auf einen Tag, um ihn zu öffnen.</small></p><div class="row wrap"><button class="ui-btn ui-btn--secondary" id="vizAtlas">3D-Globus</button><button class="ui-btn ui-btn--secondary" id="vizCSV">CSV</button><button class="ui-btn ui-btn--secondary" id="vizPrint">Drucken / PDF</button></div></section>'
 {const v=root.querySelector('.calendar-viz'),l=[...v.querySelectorAll('button:not(:disabled)')].at(-1);if(l)v.scrollLeft=l.offsetLeft-v.clientWidth+60} // jüngste Tage zuerst sichtbar
 all('[data-vday]').forEach(b=>b.onclick=()=>StatPage.openDay(b.dataset.vday))
 $('#vizAtlas').onclick=atlasDialog;$('#vizCSV').onclick=()=>statsCSV(ds);$('#vizPrint').onclick=()=>window.print()
}

function mapFilterDialog(){
 show('Kartenfilter','<div class="stack"><label>Datentyp<select id="mfKind"><option value="all">Alle</option><option value="track">Tracks</option><option value="visit">Aufenthalte</option><option value="activity">Aktivitäten</option></select></label><label>Quelle<select id="mfSource"><option value="all">Alle</option><option>Google</option><option>GPX</option><option>GPS</option><option>Demo</option></select></label><label>Zeitraum<button type="button" id="mfRange" class="field-btn">'+esc(periodTitle())+'</button></label><label>Trackfarbe<input type="color" id="mfColor" value="'+esc(cfg.trackColor||'#4379a3')+'"></label><button class="ui-btn ui-btn--primary" id="mfApply">Anwenden</button></div>')
 $('#mfKind').value=mapFilter.kind;$('#mfSource').value=mapFilter.source;$('#mfRange').onclick=rangeDialog
 $('#mfApply').onclick=async()=>{mapFilter={kind:$('#mfKind').value,source:$('#mfSource').value,};cfg.trackColor=$('#mfColor').value;await save();close();drawMap()}
}
function speedChart(canvas,pts){
 const ctx=canvas.getContext('2d');canvas.width=900;canvas.height=170
 const values=[]
 for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],dt=(b[2]-a[2])/1000
  if(a[2]==null||b[2]==null||dt<=0||Engine.gap(a,b)){values.push(null);continue}
  const v=C.meters(a,b)/dt*3.6;values.push(v<=1200?v:null)
 }
 const max=values.reduce((a,b)=>Math.max(a,b??0),0)
 if(!max){ctx.fillStyle='#809c91';ctx.font='24px sans-serif';ctx.fillText('Keine verwertbaren Geschwindigkeiten',16,85);return}
 const gradient=ctx.createLinearGradient(0,0,0,170);gradient.addColorStop(0,'#52d7ab88');gradient.addColorStop(1,'#52d7ab00')
 let run=[]
 function draw(){if(!run.length)return;ctx.beginPath();ctx.moveTo(run[0][0],150);for(const [x,y] of run)ctx.lineTo(x,y);ctx.lineTo(run.at(-1)[0],150);ctx.fillStyle=gradient;ctx.fill();ctx.beginPath();run.forEach(([x,y],i)=>ctx[i?'lineTo':'moveTo'](x,y));ctx.strokeStyle='#37ae85';ctx.lineWidth=3;ctx.stroke();run=[]}
 const step=Math.max(1,Math.floor(values.length/850))
 values.forEach((v,i)=>{if(v==null){draw();return}if(i%step===0||i===values.length-1)run.push([8+i/Math.max(1,values.length-1)*884,150-v/max*125])});draw()
 ctx.fillStyle='#79988a';ctx.font='20px sans-serif';ctx.fillText(num(max,1)+' km/h Spitze',12,22)
}
