const test=require('node:test'),assert=require('node:assert/strict'),C=require('./dist/core.js')
const p=[0,0,1000,3],q=[0,.01,201000,11],r=C.record('track',[p,q],'A & B','Google')
test('Haversine und Aufstieg',()=>{assert.ok(Math.abs(r.m-1111.95)<.1);assert.equal(r.up,8)})
test('Google iOS',()=>assert.deepEqual(C.google({startTime:'2025-01-01T00:00:00Z',timelinePath:[{point:'geo:53,8',durationMinutesOffsetFromStartTime:'2'}]}).pts[0],[53,8,Date.parse('2025-01-01T00:02Z'),null]))
test('Google Android',()=>assert.equal(C.google({visit:{topCandidate:{placeLocation:{latLng:'53.12°, 8.00°'}}}}).pts[0][0],53.12))
test('Records',()=>assert.deepEqual(C.google({latitudeE7:530000000,longitudeE7:80000000,timestampMs:'1000'}),[53,8,1000,null]))
test('Takeout und Quellpriorität',()=>{let a=C.google({activitySegment:{duration:{startTimestampMs:1000,endTimestampMs:201000},startLocation:{latitudeE7:10000000,longitudeE7:10000000},endLocation:{latitudeE7:11000000,longitudeE7:11000000},distance:1550}});assert.equal(C.summary([r,a])[0].m,1550);assert.equal(C.exportXML([a]).count,0)})
test('Extremwerte erkennen',()=>assert.equal(C.summary([{...r,end:1100}])[0].rejected,1))
test('Exakte Deduplizierung',async()=>assert.equal(await C.hash(r),await C.hash(structuredClone(r))))
test('GPX XML und Wegpunkte',()=>{let v=C.record('visit',[p],'Test','GPX'),out=C.exportXML([r,v]);assert.equal(out.count,3);assert.ok(out.xml.includes('A &amp; B'));assert.ok(out.xml.indexOf('<wpt')<out.xml.indexOf('<trk>'))})
test('Privatzone trennt Segmente',()=>{let t=C.record('track',[-2,-1,0,1,2].map(x=>[0,x,1000+x*100,7]),'Privat','GPX'),out=C.exportXML([t],[{lat:0,lon:0,radius:100}]);assert.equal(out.dropped,1);assert.equal(out.xml.match(/<trkseg>/g).length,2);assert.doesNotMatch(out.xml,/<name>|<ele>|<time>|lon="0"/)})
test('Endpunkte und Aufenthalte entfernt',()=>assert.equal(C.exportXML([r,C.record('visit',[p],'Name','GPX')],[],100).count,0))
test('Ungültige Koordinaten',()=>assert.equal(C.point('geo:123,8'),null))
const E=require('./dist/engine.js')
test('Lücken bleiben im GPX und in der Wiedergabe getrennt',()=>{
 let pts=[p,q,[1,1,700000,2],[1,1.1,710000,4]]
 assert.ok(E.timeline(pts).at(.5).hole)
 assert.equal(E.spans(pts).length,2)
 assert.equal(C.exportXML([{...r,pts}]).xml.match(/<trkseg>/g).length,2)
 assert.ok(E.gap(p,[1,1,1000]))
})
test('Datumsgrenze und Zeitinterpolation',()=>{
 const pts=[[0,179,1],[0,-179,101],[0,-178,401]]
 assert.equal(E.spans(pts)[0][1][1],181)
 assert.equal(E.timeline(pts).at(.125).p[1],-180)
})
test('GPS-Qualität und Druck im Speicher',()=>{
 assert.ok(E.quality(p,q,85,201000));assert.equal(E.quality(p,q,5,201000),'')
 assert.ok(E.adapt(8,8,true).points<E.adapt(8,8).points)
})
test('Stream mit Abbruch und Wiederaufnahme',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),limit=Number(process.env.POINTS||32000)
 const profile=E.adapt(4,4),seen=new Set()
 let skip=0,count=0,stopped=false
 const file={name:'Records.json',size:limit*67,stream(){
  let i=0
  return new ReadableStream({pull(c){
   let s=i?'':'{"locations":['
   for(let j=0;j<800&&i<limit;j++,i++)s+=(i?',':'')+'{"latitudeE7":530000000,"longitudeE7":'+(80000000+i)+',"timestampMs":'+(1700000000000+i*10)+'}'
   if(i===limit)s+=']}'
   c.enqueue(new TextEncoder().encode(s));if(i===limit)c.close()
  }})
 }}
 function run(){return new Promise((ok,no)=>{
  const env={Core:C,Engine:E,TextDecoderStream,performance,importScripts(){},onmessage:null,postMessage(d){
   if(d.error)return no(Error(d.error))
   if(d.batch){
    for(let r of d.batch){assert.ok(!seen.has(r.id));seen.add(r.id);count+=r.count-1}
    skip=d.sequence
    if(!stopped){stopped=true;return ok()}
    queueMicrotask(()=>env.onmessage({data:{ack:true,profile}}))
   }
   if(d.complete)ok()
  }}
  vm.runInNewContext(fs.readFileSync(__dirname+'/dist/import-worker.js','utf8'),env)
  env.onmessage({data:{file,profile,skip}})
 })}
 await run();assert.ok(skip>0);await run()
 assert.equal(count+seen.size-Math.floor((limit-1)/4999),limit)
})
test('Records mit activity-Array und Android-Rohsignale',()=>{
 assert.deepEqual(C.google({latitudeE7:530000000,longitudeE7:80000000,timestampMs:'1000',activity:[{}]}),[53,8,1000,null])
 assert.deepEqual(C.google({position:{LatLng:'53°, 8°',timestamp:'1000'}}),[53,8,1000,null])
})
test('Semantischer Pfad und Rohdaten werden nicht doppelt gezählt',()=>{
 const rows=[r,{...r,name:'Standortverlauf'}].map(E.metrics)
 assert.equal(E.summarize(rows).m,rows[0].m)
})
test('Privatzone schneidet eine Linie auch ohne innenliegenden Punkt',()=>{
 const t=C.record('track',[[0,-.002,1000,null],[0,.002,2000,null]],'Test','GPX')
 assert.equal(C.exportXML([t],[{lat:0,lon:0,radius:100}]).count,0)
 assert.equal(C.crossesZone(t.pts[0],t.pts[1],{lat:1,lon:0,radius:100}),false)
 assert.equal(C.crossesZone([0,179.9],[0,-179.9],{lat:0,lon:180,radius:100}),true)
})
test('Zeitintervalle: getrennte Aktivitäten und Tracks bleiben erhalten',()=>{
 const t=E.metrics(C.record('track',[[0,0,1000,null],[0,.001,101000,null]],'Track','Google'))
 const a=C.record('activity',[[0,0,201000,null]],'Fahrt','Google',201000,301000,1000)
 assert.ok(Math.abs(E.summarize([t,a]).m-(t.m+1000))<.01)
 assert.equal(E.uncovered(t,[{start:51000,end:101000},{start:61000,end:101000}]),.5)
})
test('Strikter Streaming-Parser: Fehler und gültige Escape-Sequenzen',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),source=fs.readFileSync(__dirname+'/dist/import-worker.js','utf8')
 const row={latitudeE7:530000000,longitudeE7:80000000,timestampMs:'1000',label:'a"b\\c'}
 async function run(value){return new Promise(ok=>{
  const env={Core:C,Engine:E,TextDecoderStream,performance,importScripts(){},onmessage:null,postMessage(d){
   if(d.batch)queueMicrotask(()=>env.onmessage({data:{ack:true,profile:E.adapt(4,4)}}))
   else if(d.error||d.complete)ok(d)
  }}
  vm.runInNewContext(source,env)
  env.onmessage({data:{file:new File([value],'test.json'),profile:E.adapt(4,4)}})
 })}
 const raw=JSON.stringify(row)
 assert.equal((await run('['+raw+' '+raw+']')).complete,undefined)
 assert.equal((await run('['+raw+',]')).complete,undefined)
 assert.equal((await run('{"locations":['+raw+'],"bad":01}')).complete,undefined)
 assert.equal((await run('{"locations":['+raw+'],"meta":{"str":"x"}}')).complete,true)
 assert.equal((await run('{"metadata":{"locations":["DE"]},"locations":['+raw+']}')).complete,true)
})
test('Tagesgrenzen: UTC und Sommerzeit, Distanz bleibt erhalten',()=>{
 const t=C.record('track',[[53,8,Date.parse('2026-07-01T21:59Z'),null],[53,8.01,Date.parse('2026-07-01T22:01Z'),null]],'Test','GPX')
 t.id='test'
 const days=E.splitTrack(t,'Europe/Berlin')
 assert.deepEqual(days.map(d=>d.day),['2026-07-01','2026-07-02'])
 assert.ok(Math.abs(days.reduce((n,r)=>n+r.m,0)-t.m)<.1)
 assert.equal(E.calendarDay(t.end,'UTC'),'2026-07-01')
})
test('Intervallindex stimmt mit direkter Vereinigungsberechnung überein',()=>{
 const rows=Array.from({length:200},(_,i)=>({start:i*17%221,end:i*17%221+1+i%19}))
 const indexed=E.intervalCoverage(rows)
 for(let start=-5;start<260;start+=3){
  const r={start,end:start+29}
  let covered=0
  for(let t=r.start;t<r.end;t++)if(rows.some(x=>x.start<=t&&t<x.end))covered++
  assert.ok(Math.abs(indexed(r)-(1-covered/29))<1e-10)
 }
})
test('Räumlicher Index filtert auch ungerollte Längengrade exakt',()=>{
 const rows=[[53,8],[53.5,8.5],[53,179],[53,181],[-10,0]]
 const index=E.spatialIndex(rows,r=>r)
 assert.deepEqual(index.query(52,7,54,9),rows.slice(0,2))
 assert.deepEqual(index.query(52,178,54,182),rows.slice(2,4))
 assert.equal(index.query(-90,-360,90,360).length,rows.length)
})

test('Blockquelle liest nur angeforderte Bereiche und erkennt fehlende Blöcke',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),env={importScripts(){},onmessage:null,ArrayBuffer,Uint8Array,ReadableStream,Response}
 vm.runInNewContext(fs.readFileSync(__dirname+'/dist/import-worker.js','utf8'),env)
 const data=new TextEncoder().encode('abcdefghijk'),reads=[]
 const meta={name:'test.zip',size:data.length,blockSize:4},read=async n=>{reads.push(n);return data.slice(n*4,(n+1)*4).buffer}
 const file=env.localSource(meta,read)
 assert.equal(new TextDecoder().decode(await file.slice(3,9).arrayBuffer()),'defghi');assert.deepEqual(reads,[0,1,2]);reads.length=0
 assert.equal(new TextDecoder().decode(await file.slice(4,8).arrayBuffer()),'efgh');assert.deepEqual(reads,[1]);reads.length=0
 assert.equal(new TextDecoder().decode(await file.arrayBuffer()),'abcdefghijk');assert.deepEqual(reads,[0,1,2])
 await assert.rejects(env.localSource(meta,async()=>new ArrayBuffer(0)).arrayBuffer(),/Quelldateiblock/)
})

test('Wissenschaftliche Koordinaten, leeres Offset und Aktivitätspfad-Typ',()=>{
 assert.deepEqual(C.point('1.2e-4, -8.5e0'),[0.00012,-8.5,null,null])
 assert.equal(C.google({startTime:'2025-01-01T00:00:00Z',timelinePath:[{point:'geo:53,8',durationMinutesOffsetFromStartTime:''}]}).pts[0][2],null)
 const act=C.google({startTime:'2026-01-01T10:00:00Z',endTime:'2026-01-01T10:10:00Z',activity:{topCandidate:{type:'CYCLING'},simplifiedRawPath:{points:[{latLng:'53,8',timestamp:'2026-01-01T10:00:00Z'},{latLng:'53.01,8.01',timestamp:'2026-01-01T10:10:00Z'}]}}})
 assert.equal(act.name,'Aktivitätspfad');assert.equal(act.mode,'CYCLING')
})

test('GPX-Stitching erhält Brückenpunkte bei Endpunktschutz und nach Zeitlücken',()=>{
 const a=C.record('track',[[0,0,1000,null],[0,.005,2000,null],[0,.01,3000,null]],'Standortverlauf','Google')
 const b=C.record('track',[[0,.01,3000,null],[0,.015,4000,null],[0,.02,5000,null]],'Standortverlauf','Google')
 const merged=C.stitch([a,b])
 assert.equal(merged.length,1);assert.equal(merged[0].pts.length,5)
 const protectedOut=C.exportXML(merged,[],100)
 assert.equal(protectedOut.count,3)
 assert.equal(protectedOut.xml.match(/<trkseg>/g).length,1)
 const c=C.record('track',[[0,.02,5000,null],[0,.03,400000,null],[0,.035,401000,null]],'Standortverlauf','Google')
 const withGap=C.exportXML(C.stitch([a,b,c]))
 assert.equal(withGap.count,7)
 assert.equal(withGap.xml.match(/<trkseg>/g).length,2)
})

test('Überlappende Aktivitätspfad- und Zeitachsenpfad-Tracks werden nicht doppelt gezählt',()=>{
 const p1=E.metrics(C.record('track',[[53,8,1000,10],[53,8.01,101000,20]],'Aktivitätspfad','Google',1000,101000,0,'WALKING'))
 const p2=E.metrics(C.record('track',[[53,8,1000,10],[53,8.01,101000,20]],'Zeitachsenpfad','Google',1000,101000))
 assert.equal(E.summarize([p1,p2]).m,p1.m)
 assert.equal(E.summarize([p1,p2]).up,p1.up)
})

test('ZIP-Parser lehnt ZIP64 und abgeschnittene Verzeichnisse sauber ab',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),env={Core:C,Engine:E,TextDecoder,Uint8Array,DataView,importScripts(){},onmessage:null}
 vm.runInNewContext(fs.readFileSync(__dirname+'/dist/import-worker.js','utf8'),env)
 const zip64=new Uint8Array(22),dv=new DataView(zip64.buffer)
 dv.setUint32(0,0x06054b50,true);dv.setUint16(10,0xffff,true)
 await assert.rejects(env.unpack(new File([zip64],'huge.zip')),/ZIP64/)
 const trunc=new Uint8Array(32),tdv=new DataView(trunc.buffer)
 tdv.setUint32(0,0x02014b50,true);tdv.setUint32(10,0x06054b50,true);tdv.setUint16(20,1,true);tdv.setUint32(22,10,true);tdv.setUint32(26,0,true)
 await assert.rejects(env.unpack(new File([trunc],'bad.zip')),/Ungültiges ZIP/)
})
test('Design-Tokens zentral und Komponenten nur mit Tokens',()=>{
 const fs=require('node:fs'),t=fs.readFileSync('dist/tokens.css','utf8'),c=fs.readFileSync('dist/components.css','utf8')
 for(const k of['--bg','--accent','--r-card','--s4','--focus','--target','--chrome-action'])assert.ok(t.includes(k+':'),k)
 assert.doesNotMatch(fs.readFileSync('dist/web.css','utf8'),/^:root\{/m)
 assert.equal((c.replace(/#000|#fff/g,'').match(/#[0-9a-f]{3,8}\b/gi)||[]).length,0)
 for(const f of fs.readdirSync('dist').filter(f=>f.endsWith('.html')))if(fs.readFileSync('dist/'+f,'utf8').includes('href="web.css"'))assert.match(fs.readFileSync('dist/'+f,'utf8'),/tokens\.css.*components\.css.*web\.css/,f)
 const K=require('./dist/kit.js');assert.deepEqual(Object.keys(K).sort(),['activity','btn','empty','errText','error','progress','sheet','skeleton','statusText','toast'])
 assert.match(K.errText('invalid_credentials'),/Passwort/)
})

test('Export als KML und GeoJSON',()=>{const t=C.record('track',[[53.1,8.2,Date.UTC(2021,0,1),5],[53.11,8.21,Date.UTC(2021,0,1,0,1),6]],'A & B','GPX'),v=C.record('visit',[[53,8,Date.UTC(2021,0,1),null]],'Café','GPX'),xml=C.exportXML([t,v]).xml
 const g=JSON.parse(C.convertGPX(xml,'geojson'));assert.equal(g.features.length,2);const line=g.features.find(f=>f.geometry.type==='MultiLineString');assert.deepEqual(line.geometry.coordinates[0][0],[8.2,53.1,5]);assert.equal(line.properties.coordTimes[0].length,2)
 const k=C.convertGPX(xml,'kml');assert.match(k,/<gx:Track><when>2021-01-01T00:00:00/);assert.match(k,/<gx:coord>8.21 53.11 6<\/gx:coord>/);assert.match(k,/<name>A &amp; B<\/name>/);assert.match(k,/<name>Café<\/name>/)})

test('Kameraflug hält Abstand zu Gelände, Gebäuden und Datumsgrenze',()=>{
 const guard=require('./dist/camguard.js')
 const view={center:{lat:52,lng:8},pitch:65,bearing:0,zoom:16,cameraToCenterDistance:800,pixelsPerMeter:2}
 assert.deepEqual(guard.correction(view,()=>25,0),{})
 const hill=guard.correction(view,([,lat])=>lat<51.999?200:25,0)
 assert.ok(hill.pitch<65)
 const tower=guard.correction(view,()=>0,220)
 assert.ok(tower.pitch>=38&&tower.pitch<65) // steiler, aber nie in die Draufsicht
 const close=guard.correction({...view,cameraToCenterDistance:300},()=>0,220)
 assert.ok(close.pitch===38&&close.zoom<16&&close.zoom>14) // zu nah: das Auge weicht nach hinten aus
 // Lokales Gebäude nur weit weg beeinflusst Kamera nicht; Gebäude am Kamerapunkt hebt Pitch an
 const farTower=guard.correction(view,()=>0,([,lat])=>lat>52.01?220:0)
 assert.deepEqual(farTower,{})
 const nearTower=guard.correction(view,()=>0,([,lat])=>lat<51.998?180:0)
 assert.ok(nearTower.pitch<65)
 // Gelände-Überhöhung wird im Abstand berücksichtigt
 const exagHill=guard.correction(view,([,lat])=>lat<51.999?110:20,0,{exaggeration:2})
 assert.ok(exagHill.pitch<65)
 // Robuste Gebäudehöhen-Extraktion (OpenFreeMap + LoD2 + OSM-Stockwerke)
 assert.equal(guard.featureHeight({render_height:24}),24)
 assert.equal(guard.featureHeight({measuredHeight:18.5}),18.5)
 assert.equal(guard.featureHeight({'building:levels':'4'}),12.8)
 const x=[]
 guard.correction({...view,center:{lat:0,lng:179.999},bearing:-90},([lng])=>{x.push(lng);return 0},0)
 assert.ok(x.some(v=>v<0)&&x.every(v=>Math.abs(v)<=180))
 assert.deepEqual(guard.correction({...view,pitch:0},()=>500,300),{})
})
test('Region3D liefert regionale DGM1/LoD2/DOP20-Abdeckung und Lizenzen',()=>{
 const reg=require('./dist/region.js')
 const ol=reg.coverage(8.21,53.14)
 assert.equal(ol.aerial?.id,'ni-dop20')
 assert.equal(ol.aerial?.license,'CC BY 4.0')
 assert.equal(ol.terrain?.id,'global-dem')
 assert.equal(ol.buildings?.id,'global-b3d')
 const muc=reg.coverage(11.57,48.13)
 assert.equal(muc.aerial,null)
 assert.equal(muc.terrain?.id,'global-dem')
})
test('DGM-Pilot: Kachelindex, Dateien und ortsgenaue Abdeckung',()=>{
 const reg=require('./dist/region.js'),fs=require('node:fs'),P=reg.pilot
 const files=fs.readdirSync('dist').filter(f=>/^dgm-.*\.webp$/.test(f)),index=[]
 for(const [z,rows] of Object.entries(P.rows))for(const [y,[a,b]] of Object.entries(rows))for(let x=a;x<=b;x++)index.push('dgm-'+z+'-'+x+'-'+y+'.webp')
 assert.deepEqual(files.sort(),index.sort())
 for(const f of files)assert.equal(fs.readFileSync('dist/'+f).subarray(8,12).toString(),'WEBP')
 const lng=(P.bounds[0]+P.bounds[2])/2,lat=(P.bounds[1]+P.bounds[3])/2,here=reg.coverage(lng,lat)
 assert.equal(here.terrain.id,'ni-dgm1');assert.ok(here.regionalDgm)
 assert.equal(reg.coverage(P.bounds[2]+.01,lat).terrain.id,'global-dem')
 assert.equal(reg.coverage().regionalDgm,false)
 assert.match(P.attribution,/LGLN.*CC BY 4\.0/)
 assert.equal(P.vertical,'DHHN2016')
})
test('Karte: keine Kartenquelle mit undefinierter Quellenangabe (MapLibre verwirft sie still)',()=>{
 assert.doesNotMatch(require('node:fs').readFileSync('dist/mapx.js','utf8'),/attribution:undefined/)
})
test('Kameramotor: Datumsgrenze, GPS-Lücke, Stillstand, Winkelweg, Kamerapunkte ohne Überschwingen',()=>{
 const K=require('./dist/camera.js')
 // Datumsgrenze: stetig, keine Weltumrundung
 let c=K.track(Array.from({length:301},(_,i)=>[10,((179.9+i*.001+540)%360)-180]),{fps:30});assert.equal(c.length,301)
 for(let i=1;i<c.length;i++){assert.ok(Math.abs(c[i].lng-c[i-1].lng)<.01);assert.ok(Math.abs(c[i].bearing-90)<1)}
 // Lücke: Kamera wartet und schneidet, sie fliegt nicht hinüber
 const f=Array.from({length:300},(_,i)=>i<100?[50+i*1e-4,8]:i<150?null:[51+i*1e-4,9]);c=K.track(f)
 assert.ok(c[120].gap&&!c[99].gap);assert.equal(c.filter(x=>x.cut).length,1);assert.ok(c[150].cut)
 for(const x of c)assert.ok(x.lat<50.02||x.lat>51,'keine erfundene Lage '+x.lat)
 assert.ok(K.at(c,149.5/299).lat<50.02)
 // Stillstand und ein einzelner Punkt
 c=K.track(Array.from({length:60},()=>[50,8]),{start:33});assert.ok(c.every(x=>x.bearing===33&&Number.isFinite(x.zoom)));assert.equal(K.track([null,null]).length,0)
 // Rechtwinklige Kurve: Blick dreht weich
 c=K.track(Array.from({length:400},(_,i)=>i<200?[50+i*2e-5,8]:[50.004,8+(i-200)*3e-5]));for(let i=1;i<c.length;i++)assert.ok(Math.abs(c[i].bearing-c[i-1].bearing)<3)
 // Kamerapunkte
 const k=(f,zoom,bearing)=>({f,dx:0,dy:0,zoom,pitch:50,bearing}),keys=[k(.8,14,10),k(0,14,350),k(.4,17,5)]
 for(let i=0;i<=100;i++){const s=K.spline(keys,i/100);assert.ok(s.zoom>=14-1e-9&&s.zoom<=17+1e-9);assert.ok(Math.abs(K.wrap(s.bearing))<=10+1e-9)}
 assert.equal(K.spline(keys,.4).zoom,17);assert.equal(K.spline([],0),null)
 const at={lat:51,lng:179.999},p=K.offset(at,{lat:51.001,lng:-179.999,zoom:15,pitch:40,bearing:9});assert.ok(Math.abs(p.dx-140)<2);assert.ok(Math.abs(K.wrap(K.place(at,p).lng+179.999))<1e-9)
})
test('Kameraspieler: Zustände, Abbruch durch die Person, kein verspätetes Bild, Fehlerfall, reduzierte Bewegung',()=>{
 const K=require('./dist/camera.js');let tick=null,dead=false,seen=[],states=[],quiet=false,boom=false
 const loop=fn=>{const me=dt=>{if(me.off)return;if(fn(dt)===false)me.off=true};tick=me;return ()=>{me.off=true}}
 const cam=f=>({lat:50+f,lng:8,zoom:15,pitch:60,bearing:0}),p=K.player({ms:1000,loop,camera:cam,read:()=>({lat:40,lng:8,zoom:5,pitch:0,bearing:350}),still:()=>quiet,apply:c=>{if(boom)throw Error('x');seen.push(c)},onState:s=>states.push(s)})
 const warn=console.warn;console.warn=()=>{}
 try{
  p.play();assert.equal(p.state,'transition');const old=tick;old(450);assert.ok(seen.at(-1).lat>40&&seen.at(-1).lat<50);old(450);assert.equal(p.state,'playing');old(100);assert.ok(Math.abs(p.f-.1)<1e-9)
  p.pause('manual');assert.equal(p.state,'manual');const n=seen.length;old(100);assert.equal(seen.length,n)
  p.seek(.5);assert.equal(p.state,'paused');assert.equal(seen.at(-1).lat,50.5);p.rate=4;p.play();tick(900);tick(100);assert.ok(Math.abs(p.f-.9)<1e-9);tick(100);assert.equal(p.state,'idle');assert.equal(p.f,1)
  p.play();assert.equal(p.f,0);boom=true;tick(900);assert.equal(p.state,'error');boom=false
  quiet=true;p.stop();p.seek(0);p.play();const m=seen.length;for(let i=0;i<14;i++)tick(100);assert.equal(seen.length,m+1);assert.equal(p.f,.125);p.stop();assert.equal(p.state,'idle')
 }finally{console.warn=warn}
})
test('Häuser aus OSM: Dach deckt den Grundriss, zeigt nach oben, Höhe stimmt, Kachelrand ohne Doppelte, Boden am Hang',async()=>{
 const T=require('./dist/town.js'),L=require('./dist/lod2.js')
 const roof=h=>{let s=0;for(let i=0;i<h.roofs.length;i+=3){const [p,q,r]=[0,1,2].map(j=>h.roofs[i+j]*3),v=h.v,a=((v[q]-v[p])*(v[r+1]-v[p+1])-(v[q+1]-v[p+1])*(v[r]-v[p]))/2;assert.ok(a>=-1,'Dachfläche zeigt nach oben');s+=a}return s},top=h=>h.v.reduce((m,z,i)=>i%3===2?Math.max(m,z):m,0)
 const rect=[[0,0],[1200,0],[1200,800],[0,800]],ell=[[0,0],[2000,0],[2000,800],[800,800],[800,2000],[0,2000]],kinds=new Set()
 for(let id=1;id<40;id++){const h=T.house(id,[id%2?rect:rect.slice().reverse()],{height:8});kinds.add(h.roof);assert.ok(Math.abs(roof(h)-96e4)<2e3);assert.equal(top(h),800);for(const i of [...h.roofs,...h.walls])assert.ok(i*3+2<h.v.length)}
 assert.deepEqual([...kinds].sort(),['Satteldach','Walmdach'])
 const m=T.house(3,[ell],{height:9});assert.equal(m.roof,'Mansarddach');assert.ok(Math.abs(roof(m)-T.area2(ell)/2)<3e3);assert.equal(top(m),900)
 // Hof bleibt offen, Türme, Südländer und zerschnittene Häuser haben flache Dächer
 const yard=T.house(3,[[[0,0],[3000,0],[3000,2000],[0,2000]],[[300,300],[300,1700],[1700,1700],[1700,300]],[[2300,300],[2300,1700],[2700,1700],[2700,300]]],{height:30});assert.ok(Math.abs(roof(yard)-348e4)<3e3)
 for(const o of [{height:40},{height:8,lat:25},{height:8,cut:true}])assert.equal(T.house(1,[rect],o).roof,'Flachdach')
 assert.equal(T.house(1,[rect],{height:0}).guess,true);assert.equal(T.house(1,[[[0,0],[10,0],[10,10]]],{height:5}),null)
 const b=T.degrees(T.box(8565,5326)),w=b[2]-b[0],at=(x,y,s=.0001)=>({type:'Polygon',coordinates:[[[x,y],[x+s,y],[x+s,y+s],[x,y+s],[x,y]]]}),f=(id,g)=>({id,geometry:g,properties:{render_height:7}}),mid=(b[1]+b[3])/2
 const t=await T.tile(8565,5326,[f(1,at(b[0]+w/2,mid)),f(1,at(b[0]+w/2,mid)),f(2,at(b[2]+.0001,mid)),f(3,at(b[0]+w/4,mid))],{skip:lng=>lng<b[0]+w/3,ground:async p=>p.map(q=>50+(q[1]-b[0])*2000)})
 assert.equal(t.list.length,1);const h=t.list[0];assert.ok(Math.abs(h.base-(50+(w/2+.00005)*2000))<.01);assert.ok(h.ground[1]>10&&h.deep>300)
 // Fenster: Abstand und Wandlänge passen zur Wand, Traufe liegt über dem Fuß
 const c=L.facades(t),v=L.vertices(t);assert.equal(c.length,t.vertices*4);assert.equal(v.length,t.vertices*5);for(let i=h.roofs.length*4;i<c.length;i+=4){assert.ok(c[i]<=c[i+1]&&c[i+1]>500&&c[i+3]>c[i+2],[...c.slice(i,i+4)].join())}
})
test('Bäume: nur auf Grün, nie auf gesperrten Flächen, feste Plätze, Obergrenze, Tempobremse',()=>{
 const N=require('./dist/nature3d.js'),n=200,f={x:1e6,y:7e6,half:500,scale:1},px=new Uint8ClampedArray(n*n*4)
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const k=(y*n+x)*4;if(x<100)px[k]=250;if(x>=60&&x<80)px[k+2]=255;if(x>=150)px[k+1]=77}
 const a=N.plant(px,n,f,{most:1e5}),col=t=>(t.x-f.x+f.half)/5
 assert.ok(a.length>1500);assert.ok(a.every(t=>!(col(t)>=60&&col(t)<80)&&!(col(t)>=100&&col(t)<150)));assert.ok(a.filter(t=>col(t)<60).length>a.filter(t=>col(t)>=150).length*2)
 const key=t=>t.x.toFixed(2)+','+t.y.toFixed(2),all=new Set(a.map(key)),g={...f,x:f.x+100},b=N.plant(new Uint8ClampedArray(px.length).fill(250).map((v,i)=>i%4===2?0:v),n,g,{most:50});assert.equal(b.length,50)
 // Gekürzt wird überall ein wenig: keine kahle Hälfte, vorn dichter als hinten
 const wide=N.plant(new Uint8ClampedArray(px.length).fill(250).map((v,i)=>i%4===2?0:v),n,f,{most:3000,ey:f.y-900,ez:300,look:0}),row=[0,1,2,3].map(q=>wide.filter(t=>Math.floor((t.y-f.y+f.half)/250)===q).length);assert.ok(row[0]>row[3]&&row[3]>150,row.join());const half=wide.slice(0,1500).filter(t=>t.y>f.y).length;assert.ok(half>300);assert.ok(all.size===a.length)
 for(let k=0;k<4;k++)for(const fine of [true,false]){const m=N.mesh(k,fine);assert.equal(m.length%21,0);assert.ok(m.every(Number.isFinite)&&m.length/21<=260)}
 let t=0;for(let i=0;i<200;i++)N.pace(t+=33.4,true);assert.equal(N.share,1);for(let i=0;i<50;i++)N.pace(t+=60,false);assert.equal(N.share,1);for(let i=0;i<140;i++)N.pace(t+=60,true);assert.equal(N.share,.5)
})
test('LoD2-Pilot: Dächer zeigen nach oben, keine negativen Höhen, Boden passt zum Gelände, eindeutige IDs',()=>{
 const L=require('./dist/lod2.js'),reg=require('./dist/region.js'),raw=JSON.parse(require('node:fs').readFileSync('dist/'+reg.lod2.file)),d=L.decode(raw),f=L.vertices(d),n=new Int8Array(f.buffer)
 assert.ok(d.list.length>500);assert.equal(new Set(d.list.map(b=>b.id)).size,d.list.length)
 let up=0,roofs=0
 for(const b of d.list){assert.ok(b.base>500&&b.base<980&&b.height>0&&b.height<80,b.id)
  for(const i of [...b.roofs,...b.walls])assert.ok(i*3+2<b.v.length)
  for(let z=2;z<b.v.length;z+=3)assert.ok(b.v[z]>=-1)
  for(let i=0;i<b.roofs.length;i+=3){const [p,q,r]=[0,1,2].map(j=>b.roofs[i+j]*3),a=Math.abs((b.v[q]-b.v[p])*(b.v[r+1]-b.v[p+1])-(b.v[q+1]-b.v[p+1])*(b.v[r]-b.v[p]));roofs+=a;if(n[(b.first+i)*20+18]>0)up+=a}}
 const gr=L.grounds(d);assert.equal(gr.length,d.vertices*3);for(let i=0;i<gr.length;i+=3){assert.ok(Math.abs(gr[i])<6000&&Math.hypot(gr[i+1],gr[i+2])<=.602)}
 assert.ok(up/roofs>.995,'Dachnormalen '+up/roofs);assert.equal(f.length,d.vertices*5)
 const c=reg.coverage((reg.pilot.bounds[0]+reg.pilot.bounds[2])/2,(reg.pilot.bounds[1]+reg.pilot.bounds[3])/2);assert.equal(c.buildings.id,'ni-lod2')
 assert.match(reg.lod2.attribution,/LGLN.*CC BY 4\.0/)
})
test('Amtliche Kacheln vom Server: Verzeichnis, Gebiet, Gebäude rund um die Mitte, gemeinsamer Ursprung',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),L=require('./dist/lod2.js'),R=vm.runInNewContext(fs.readFileSync('dist/region.js','utf8')+';Region3D',{URL})
 const at=[8.2163,53.1395],P=R.pilot
 assert.equal(R.fine(...at),'');assert.equal(R.covers(...at),false);assert.equal(R.roofSet(...at),null);assert.equal(R.coverage(...at).terrain.id,'global-dem')
 assert.equal(R.use({version:2}),null);assert.ok(R.near(...at));assert.ok(!R.near(11.57,48.13))
 R.use({version:1,maxzoom:16,terrain:{5326:[8565,8565]},roofZoom:15,roofs:{10652:[17130,17131],10653:[17131,17131,17140,17140]}})
 assert.equal(R.fine(...at),'nw');assert.equal(R.url(16,34262,21305),'geo/t/16/34262/21305.webp');assert.ok(R.has(16,34262,21305));assert.ok(!R.has(16,34264,21305));assert.ok(!R.has(13,4282,2663))
 const c=R.coverage(...at);assert.equal(c.terrain.id,'ni-dgm1');assert.equal(c.buildings.id,'ni-lod2');assert.match(R.groundCredit('nw'),/LGLN.*CC BY 4\.0/)
 const s=R.roofSet(...at);assert.deepEqual([...s.files],['geo/r/17130/10652.gz','geo/r/17131/10652.gz','geo/r/17131/10653.gz']);assert.equal(s.boxes.length,3);for(const b of s.boxes)assert.ok(b[0]<b[2]&&b[1]<b[3]);assert.match(s.attribution,/LGLN.*CC BY 4\.0/)
 // Harz bleibt wie bisher
 const h=[(P.bounds[0]+P.bounds[2])/2,(P.bounds[1]+P.bounds[3])/2];assert.equal(R.fine(...h),'harz');assert.equal(R.roofSet(...h).key,'harz');assert.equal(R.url(14,8674,5430),'dgm-14-8674-5430.webp')
 // Zwei Kacheln, dasselbe Haus doppelt am Rand: einmal übernehmen, Lage bleibt gleich
 const raw=(ox,rows)=>L.decode({origin:[ox,0],roofs:['Satteldach'],buildings:rows}),hut=(id,x)=>[id,3,5,0,[x,0,0,1000,0,0,0,1000,500],[0,1,2],[]]
 const m=L.merge([raw(0,[hut('a',0),hut('b',90000)]),raw(1000,[hut('b',-10000),hut('c',500)])])
 assert.deepEqual(m.list.map(b=>b.id),['a','b','c']);assert.equal(m.vertices,9);assert.deepEqual(m.list.map(b=>b.first),[0,3,6])
 const west=i=>m.origin[0]*100+m.list[i].v[0];assert.deepEqual([west(0),west(1),west(2)],[0,90000,100500]);assert.equal(m.list[2].box[0]+m.origin[0]*100,100500)
})
test('DEM: Kodierung, Vorrang, Übergang ohne Stufe, Ausfall ist nie 0 m, Netzdichte',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),reg=require('./dist/region.js'),P=reg.pilot
 // Höhe = 500 + 1000·(x-Anteil in der Kachelwelt), überall stetig; regional zusätzlich +20 m.
 const calls=[];let broken=()=>false
 const px=src=>{const [z,x]=src.match(/(\d+)[/-](\d+)[/-](\d+)\./).slice(1).map(Number),d=new Uint8ClampedArray(262144),add=src.startsWith('dgm')?20:0
  for(let k=0;k<65536;k++){const v=Math.round((500+(x+(k%256+.5)/256)/2**z*1e5%1000+add+32768)*256);d[4*k]=v>>16;d[4*k+1]=v>>8&255;d[4*k+2]=v&255}return d}
 class Image{set src(v){if(!v)return;this._s=v;calls.push(v);queueMicrotask(()=>broken(v)?this.onerror?.():this.onload?.())}get src(){return this._s}}
 const document={createElement:()=>{let im;return {getContext:()=>({drawImage(i){im=i},getImageData:()=>({data:px(im.src)})})}}}
 const load=Region3D=>{const c=vm.createContext({Image,document,Region3D,Float32Array,Math,Map,Set,Promise,Error,Object,Number,AbortController});vm.runInContext(fs.readFileSync('dist/terrain.js','utf8')+';globalThis.D=DEM',c);return c.D}
 let D=load(reg)
 const truth=lng=>500+(lng+180)/360*1e5%1000,mid=[(P.bounds[1]+P.bounds[3])/2,(P.bounds[0]+P.bounds[2])/2]
 let r=await D.sample([mid]);assert.ok(r.regional);assert.equal(r.z,P.maxzoom);assert.ok(Math.abs(r.heights[0]-truth(mid[1])-20)<.02,'regional '+r.heights[0]);assert.ok(calls.every(c=>c.startsWith('dgm-')))
 r=await D.sample([mid],{regional:false});assert.equal(r.regional,false);assert.ok(Math.abs(r.heights[0]-truth(mid[1]))<.02)
 r=await D.sample([[53.14,8.21]]);assert.equal(r.regional,false);assert.equal(r.z,14);assert.equal(r.res,30);assert.ok(Math.abs(r.heights[0]-truth(8.21))<.02)
 // Überzoom interpoliert: keine Treppen zwischen den vier Teilkacheln
 const a=await D.tile(15,17000,10000),b=await D.tile(15,17001,10000);assert.equal(a.src,'global');assert.equal(a.z,14);assert.ok(Math.abs(b[0]-a[255])<.2)
 // Fehlt eine amtliche Kachel, kommt das weltweite Modell; fällt auch das aus, gibt es einen Fehler statt 0 m
 D=load(reg);broken=v=>v.startsWith('dgm-');r=await D.sample([mid]);assert.equal(r.regional,false);assert.ok(Math.abs(r.heights[0]-truth(mid[1]))<.05)
 D=load(reg);broken=()=>true;await assert.rejects(D.sample([mid]));broken=()=>false
 r=await D.sample([mid]);assert.ok(r.regional,'Fehler wird nicht zwischengespeichert')
 const far=await D.sample(Array.from({length:40},(_,i)=>[50+i*.1,8+i*.1]),{maxTiles:8});assert.ok(far.z<14);assert.ok(far.res>=30)
 const ac=new AbortController();ac.abort();await assert.rejects(D.sample([[40,3]],{signal:ac.signal}),{name:'AbortError'})
 // Weltweite Höhen: erst der eigene Server, bei einer Störung die Quelle; ohne unseren Server wird er nur einmal gefragt
 {const asked=[],shown=[];let status=200
  class Pic{set src(v){if(!v)return;this._s=v;shown.push(v);queueMicrotask(()=>this.onload?.())}get src(){return this._s}}
  const doc={createElement:()=>({getContext:()=>({drawImage(){},getImageData:()=>({data:new Uint8ClampedArray(262144).fill(128)})}),toBlob(ok){ok({})}})}
  const fresh=()=>{const c=vm.createContext({Image:Pic,document:doc,Region3D:reg,location:{protocol:'https:'},URL:{createObjectURL:()=>'blob:x',revokeObjectURL(){}},Date,AbortController,
   fetch:async u=>{asked.push(u);return {ok:status===200,status,headers:{get:()=>'image/png'},blob:async()=>({})}}});vm.runInContext(fs.readFileSync('dist/terrain.js','utf8')+';globalThis.D=DEM',c);return c.D}
  let W=fresh();await W.tile(3,4,2);assert.deepEqual([asked.splice(0),shown.splice(0)],[['/api/v1/map/tiles/3/4/2?ground=dem'],['blob:x']])
  status=502;await W.tile(3,4,3);await W.tile(3,4,4);assert.equal(asked.splice(0).length,2);assert.ok(shown.splice(0).every(s=>s.startsWith('https://s3.')))
  status=404;await W.tile(3,4,5);await W.tile(3,4,6);assert.equal(asked.length,1);assert.equal(shown.length,2)}
 const geo=(lat,lng,km)=>(x,y)=>[lat-y*km/222,lng+x*km/222/Math.cos(lat*Math.PI/180)]
 assert.equal(D.meshSize(geo(53,8,2),{interactive:true}),97)
 assert.equal(D.meshSize(geo(...mid,1),{interactive:true}),257)
 assert.equal(D.meshSize(geo(...mid,1),{interactive:true,tier:1}),97)
 assert.equal(D.meshSize(geo(...mid,1),{tier:0}),65)
})
test('Analytics lädt GA4 (G-DVM9JLWJQ1) ausschließlich nach Opt-in-Einwilligung',()=>{
 const vm=require('node:vm'),fs=require('node:fs')
 const store=new Map(),appended=[],timers=[]
 const ctx={
  window:{},
  location:{href:'https://lh2gpx.devroeber.de/',origin:'https://lh2gpx.devroeber.de',pathname:'/',hash:''},
  navigator:{webdriver:true,doNotTrack:'0'},
  localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v))},
  addEventListener(){},
  setInterval(fn){timers.push(fn);return timers.length},
  clearInterval(){},
  document:{
   documentElement:{lang:'de',classList:{contains:()=>true},dataset:{theme:'system'}},readyState:'complete',
   title:'LH2GPX',referrer:'',visibilityState:'visible',
   addEventListener(){},
   querySelectorAll:()=>[],
   createElement:tag=>({tag,async:false,src:''}),
   head:{append:el=>appended.push(el)},
   body:{append(){}}
  }
 }
 ctx.window=ctx
 const consent=vm.runInNewContext(fs.readFileSync('dist/analytics.js','utf8')+'\nLH2GPXConsent',ctx)
 assert.equal(appended.length,0)
 assert.equal(consent.status(),'')
 assert.equal(consent.track('lh_cta_click',{label:'Demo'}),false)
 consent.grant()
 assert.equal(consent.status(),'granted')
 assert.equal(appended.length,1)
 assert.equal(appended[0].src,'https://www.googletagmanager.com/gtag/js?id=G-DVM9JLWJQ1')
 assert.ok(ctx.dataLayer.some(e=>e&&e[0]==='config'&&e[1]==='G-DVM9JLWJQ1'))
 assert.ok(ctx.dataLayer.some(e=>e&&e[0]==='event'&&e[1]==='lh_page_view'))
 assert.equal(consent.track('lh_cta_click',{label:'Demo'}),false)
 assert.equal(consent.track('lh_funnel_step',{step:'demo_open',label:'Private'}),true)
 assert.ok(ctx.dataLayer.some(e=>e&&e[0]==='event'&&e[1]==='lh_funnel_step'&&e[2].step==='demo_open'&&!e[2].label))
 consent.deny()
 assert.equal(consent.status(),'denied')
 assert.equal(consent.track('lh_cta_click',{label:'Nach Widerruf'}),false)
})
test('Alle teilbaren Seiten haben vollständige OpenGraph- und Twitter-Vorschaudaten',()=>{
 const fs=require('node:fs')
 const ogSize=fs.statSync('dist/og.png').size
 assert.ok(ogSize>10000&&ogSize<300*1024,'og.png muss unter 300 KB (WhatsApp-Limit) bleiben')
 const pages=['index.html','en.html','google-zeitachse-exportieren.html','json-zu-gpx.html','gps-heatmap-3d.html','google-timeline-to-gpx.html','export-google-timeline.html','gps-heatmap-map.html','demo.html','tour.html','datenschutz.html','impressum.html','neuigkeiten.html','whats-new.html','share.html']
 const required=['property="og:title"','property="og:description"','property="og:image"','property="og:image:secure_url"','property="og:image:type"','property="og:image:width"','property="og:image:height"','property="og:image:alt"','name="twitter:card"','name="twitter:title"','name="twitter:description"','name="twitter:image"','name="twitter:image:alt"']
 for(const p of pages){
  const html=fs.readFileSync('dist/'+p,'utf8')
  for(const tag of required)assert.ok(html.includes(tag),p+' fehlt '+tag)
 }
})
test('Ein später Webabruf ersetzt nach einer Zonenänderung keine aktuellen Daten',async()=>{
 const vm=require('node:vm'),fs=require('node:fs')
 let finish,calls=0
 const fetch=async()=>{calls++;return calls===1?new Promise(ok=>{finish=ok}):Response.json([])}
 const cloud=vm.runInNewContext(fs.readFileSync('dist/cloud.js','utf8')+'\nCloud',{fetch,AbortSignal})
 const stale=cloud.records()
 cloud.clear()
 const current=await cloud.records()
 finish(Response.json([[2025,1,1]]))
 await stale
 assert.equal(await cloud.records(),current)
 assert.equal(calls,2)
})

test('Kurze Ausfälle des Webkontos werden überbrückt, ein kaputtes Jahr reißt die anderen nicht mit',async()=>{
 const vm=require('node:vm'),fs=require('node:fs'),code=fs.readFileSync('dist/cloud.js','utf8')+'\nCloud'
 const run=answer=>vm.runInNewContext(code,{fetch:async url=>answer(url.replace('/api/v1/','').split('?')[0]),AbortSignal,setTimeout:f=>setTimeout(f)})
 const seen={}
 let cloud=run(path=>{
  seen[path]=(seen[path]||0)+1
  if(path==='records')return seen[path]<3?new Response('',{status:502}):Response.json([[2026],[2025],[2024]])
  return path.endsWith('2025')?new Response('',{status:422}):Response.json({tracks:[],events:[]})
 })
 await cloud.records()
 await new Promise(ok=>setTimeout(ok,30))
 assert.deepEqual(seen,{records:3,'records/2026':1,'records/2025':1,'records/2024':1})
 assert.equal(cloud.failed(),false)
 let calls=0
 cloud=run(()=>{calls++;return new Response('',{status:503})})
 await assert.rejects(cloud.records(),/503/)
 assert.equal(calls,5)
 assert.equal(cloud.failed(),true)
})

// World/3D views can reach the poles. Expanding the visible area must not
// send latitude outside MapLibre's legal interval (including antimeridian views).
test('latitude-safe padded viewport bounds',()=>{
 assert.deepEqual(E.paddedBounds(-170,-85,170,85,.1),[[-204,-90],[204,90]])
 assert.deepEqual(E.paddedBounds(170,40,190,50,.1),[[168,39],[192,51]])
})


test('MapTools (O06): Jahr-Vergleich, Gebietsauswahl, Ortssuche und Favoriten', () => {
 const MT = require('./dist/compare.js')
 const recs = [
  { id: 't1', kind: 'track', start: Date.UTC(2025, 4, 1), m: 10000, up: 120, pts: [[53.14, 8.21, Date.UTC(2025, 4, 1)], [53.15, 8.22, Date.UTC(2025, 4, 1) + 60000]] },
  { id: 't2', kind: 'track', start: Date.UTC(2026, 4, 1), m: 15000, up: 200, pts: [[53.14, 8.21, Date.UTC(2026, 4, 1)], [53.16, 8.23, Date.UTC(2026, 4, 1) + 60000]] },
  { id: 'v1', kind: 'visit', name: 'Schlossgarten Oldenburg', start: Date.UTC(2026, 4, 2), m: 0, up: 0, pts: [[53.136, 8.214, Date.UTC(2026, 4, 2)]] },
  { id: 'v2', kind: 'visit', name: 'Schlossgarten Oldenburg', start: Date.UTC(2026, 4, 3), m: 0, up: 0, pts: [[53.136, 8.214, Date.UTC(2026, 4, 3)]] },
  { id: 't3', kind: 'track', start: Date.UTC(2026, 5, 1), m: 5000, up: 50, pts: [[48.13, 11.57, Date.UTC(2026, 5, 1)], [48.14, 11.58, Date.UTC(2026, 5, 1) + 60000]] }
 ]
 assert.deepEqual(MT.years(recs), [2026, 2025])
 const cmp = MT.compareYears(recs, 2025, 2026)
 assert.equal(cmp.a.metres, 10000)
 assert.equal(cmp.b.metres, 20000)
 assert.equal(cmp.deltaMetres, 10000)
 assert.equal(cmp.deltaPct, 100)
 const area = MT.filterByBounds(recs, { south: 53.1, north: 53.2, west: 8.1, east: 8.3 })
 assert.equal(area.tracks, 2)
 assert.equal(area.visits, 2)
 assert.equal(area.metres, 25000)
 const places = MT.searchPlaces(recs, 'schloss')
 assert.equal(places.length, 1)
 assert.equal(places[0].count, 2)
 const view = MT.buildView('Oldenburg 3D', { lng: 8.21, lat: 53.14, zoom: 14.2, pitch: 55, bearing: 10 }, { range: '2026', style: 'modern', heat: false })
 assert.equal(view.name, 'Oldenburg 3D')
 assert.equal(view.range, '2026')
 assert.equal(MT.buildView('   ', { lng: 8.21, lat: 53.14, zoom: 14 }), null)
})

test('Jahresbericht: Gebirge, Vergleich mit dem Vorjahr und Wahl des Jahres',()=>{
 const Y=require('./dist/yearly.js'),d=(day,m,up=0)=>({day,m,up}),ds=[d('2025-01-01',5),d('2025-06-30',100),d('2025-12-31',50),d('2026-01-01',10),d('2026-07-04',200,40),d('2024-02-29',7),d('ohne',9)]
 // 2026 beginnt an einem Donnerstag: drei leere Tage davor, volle Wochen, letzter Tag an der richtigen Stelle
 const r=Y.ridge(ds,'2026','2027-01-01');assert.equal(new Date(r.from).getUTCDay(),1);assert.deepEqual(r.v.slice(0,4),[null,null,null,10]);assert.equal(r.v.length%7,0);assert.equal(r.v[3+184],200);assert.equal(r.today,null);assert.equal(r.n,2);assert.equal(r.sum,210)
 assert.equal(Y.ridge(ds,'2026','2026-01-02').today,4);assert.equal(Y.ridge(ds,'2026','2027-01-01','up').sum,40)
 const c=Y.compare(ds,'2026','2027-01-01');assert.deepEqual([c.live,c.sum,c.before,c.place,c.years],[false,210,155,1,3]);assert.equal(c.months[6],200);assert.equal(c.old[5],100)
 assert.equal(Y.compare(ds,'2026','2026-07-04').before,105) // laufendes Jahr: Vorjahr nur bis zum selben Tag
 assert.equal(Y.pickYear(['2025','2026','2027'],'2027-01-01'),'2026');assert.equal(Y.pickYear(['2025','2026'],'2026-12-03'),'2026');assert.equal(Y.pickYear(['2026'],'2026-05-01'),'2026');assert.equal(Y.pickYear([],'2026-05-01'),undefined)
})
test('Kamera gleitet an Hochhäusern vorbei, ohne zu springen',()=>{
 const guard=require('./dist/camguard.js'),real=[globalThis.setTimeout,globalThis.performance],on={};let now=0,timers=[],update,eased=null
 // Straßenschlucht: alle 120 m ein 200 m hoher Block, 40 m breit
 const box=i=>({geometry:{coordinates:[[[139.7+i*.0012,35.68],[139.7004+i*.0012,35.6812]]]},properties:{render_height:200}})
 const map={setTransformCameraUpdate:f=>{update=f},on:(e,f)=>{(on[e]||=[]).push(f)},getZoom:()=>16,getPitch:()=>65,isMoving:()=>false,getLayer:id=>id==='b3d'?{source:'ofm','source-layer':'building'}:null,getLayoutProperty:()=>'visible',querySourceFeatures:()=>Array.from({length:30},(_,i)=>box(i)),getTerrain:()=>null,easeTo:(o,d)=>{eased=[o,d]}}
 try{
  globalThis.setTimeout=f=>{timers.push(f);return timers.length};globalThis.performance={now:()=>now}
  guard.install(map);on.sourcedata[0]({tile:{}});timers.shift()()
  const view=i=>({center:{lng:139.702+i*.00001,lat:35.6806},pitch:65,bearing:90,zoom:16.5,cameraToCenterDistance:900,pixelsPerMeter:5,elevation:0})
  let before=65,step=0,least=90
  for(let i=0;i<600;i++){now+=16;const p=update(view(i)).pitch??65;if(i)step=Math.max(step,Math.abs(p-before));before=p;least=Math.min(least,p);if(i%3===0)on.moveend[0]()}
  assert.ok(least<55,'weicht aus: '+least);assert.ok(least>=37.9,'keine Draufsicht: '+least);assert.ok(step<3,'größter Schritt je Bild: '+step)
  // Sprung mitten in ein Haus: Den Rest gleitet die Karte nach, sobald sie steht.
  let k=0;while(guard.correction(view(k),()=>0,guard.grid(Array.from({length:30},(_,i)=>[139.7+i*.0012,35.68,139.7004+i*.0012,35.6812,200]))).pitch===undefined)k++
  timers=[];guard.install(map);on.sourcedata[1]({tile:{}});timers.shift()();timers=[];update(view(k));on.moveend[1]();assert.ok(timers.length);timers.at(-1)();assert.ok(eased[0].pitch<65&&eased[1].refit)
 }finally{[globalThis.setTimeout,globalThis.performance]=real}
})
test('O07 Welle 3: Steigungsberechnung, Korridor-Gewichtung, CamGuard-Überhöhung und Tier-Standard', () => {
 // 1. Geglättete Steigungsberechnung (flach, Anstieg ~10 %, Abfahrt ~-10 %, Lücke, Ausreißer-Kappung)
 const climb = [
  [53.0000, 8.0, 1000, 100],
  [53.0005, 8.0, 2000, 105.5],
  [53.0010, 8.0, 3000, 111.1],
  [53.0015, 8.0, 4000, 116.7]
 ]
 const cg = E.grades(climb)
 assert.equal(cg.length, 4)
 assert.ok(cg.every(v => v != null && v > 8 && v < 12), 'Anstieg ~10 % erwartet: ' + JSON.stringify(cg))

 const flat = [[53.0, 8.0, 1000, 50], [53.001, 8.0, 2000, 50], [53.002, 8.0, 3000, 50]]
 assert.deepEqual(E.grades(flat), [0, 0, 0])

 const spike = [[53.0, 8.0, 1000, 0], [53.0002, 8.0, 2000, 500]]
 assert.equal(E.grades(spike)[1], 30)

 const noEle = [[53.0, 8.0, 1000, null], [53.001, 8.0, 2000, null]]
 assert.deepEqual(E.grades(noEle), [null, null])

 // 2. Korridor-Gewichtung: oft genutzter Korridor erhält höheres Gewicht als seltene Strecke
 const tracks = [
  { id: 'a', pts: [[53.14, 8.21], [53.145, 8.215]] },
  { id: 'b', pts: [[53.14, 8.21], [53.145, 8.215]] },
  { id: 'c', pts: [[53.14, 8.21], [53.145, 8.215]] },
  { id: 'd', pts: [[48.13, 11.57], [48.135, 11.575]] }
 ]
 const cw = E.corridorWeights(tracks)
 assert.equal(cw.length, 4)
 assert.ok(cw[0] > cw[3] && cw[3] === 1 && cw[0] <= 2.6, 'Korridor-Gewichte: ' + JSON.stringify(cw))

 // 3. CamGuard bei hoher Geländeüberhöhung (2.5x und 3.0x) an Steilhang + Gebäude
 const guard = require('./dist/camguard.js')
 const view = { center: { lat: 47.4, lng: 11.1 }, pitch: 72, bearing: 0, zoom: 16, cameraToCenterDistance: 700, pixelsPerMeter: 2 }
 const exag25 = guard.correction(view, ([, lat]) => lat < 47.399 ? 140 : 40, 20, { exaggeration: 2.5 })
 const exag30 = guard.correction(view, ([, lat]) => lat < 47.399 ? 140 : 40, 20, { exaggeration: 3.0 })
 assert.ok(exag25.pitch < 72 && exag30.pitch <= exag25.pitch)

 // 4. Tier-Standard: immer Stufe 2 (Alle Effekte), adaptiv optional umschaltbar
 const vm = require('node:vm'), fs = require('node:fs'), ls = new Map()
 const tCtx = {
  navigator: { webdriver: true, hardwareConcurrency: 2, deviceMemory: 2 },
  localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
  sessionStorage: { getItem: () => null, setItem() {} },
  document: { visibilityState: 'visible', createElement: () => ({ getContext: () => null }) },
  devicePixelRatio: 2,
  requestAnimationFrame: () => 0,
  dispatchEvent() {},
  CustomEvent: class { constructor(t, o) { this.type = t; this.detail = o?.detail } }
 }
 const tier = vm.runInNewContext(fs.readFileSync('dist/tier.js', 'utf8') + '\nTier', tCtx)
 assert.equal(tier.pref(), '2')
 assert.equal(tier.level(), 2)
 tier.set('auto')
 assert.equal(tier.pref(), 'auto')
 tier.set('2')
 assert.equal(tier.level(), 2)
})

test('Track-Sichtbarkeit: Kontrast-Rahmen, Fokus-Modus, Hover/Hitbox und valide MVT-Layer-IDs', () => {
 const fs = require('node:fs')
 const geo = fs.readFileSync('dist/geo.js', 'utf8')
 const cmp = fs.readFileSync('dist/compare.js', 'utf8')
 const mx = fs.readFileSync('dist/mapx.js', 'utf8')
 // Regression: keine veralteten Layer-IDs 'tracks-line'/'tracks-sel' mehr
 assert.ok(!geo.includes("'tracks-line'"), 'geo.js darf nicht auf nicht-existentes tracks-line referenzieren')
 assert.ok(!cmp.includes("'tracks-line'"), 'compare.js darf nicht auf nicht-existentes tracks-line referenzieren')
 assert.ok(geo.includes('account-vectors-casing'), 'MVT-Vektoren erhalten Kontrast-Rahmen')
 for (const id of ['trk-focus', 'trk-casing', 'trk-hover', 'trk-hit', 'live-halo']) {
  assert.ok(mx.includes("id:'" + id + "'"), 'mapx.js fehlt Layer ' + id)
 }
 assert.ok(mx.includes("allColorMode:'vivid'") && mx.includes('trackCasing:true') && mx.includes("trackFocus:'low'"))
})

test('Atlas A10: Qualitätsregler senkt nur bei anhaltender Last, pendelt nicht und fällt nie auf Flach', () => {
 const vm = require('node:vm'), fs = require('node:fs')
 const tier = vm.runInNewContext(fs.readFileSync('dist/tier.js', 'utf8') + '\nTier', {
  navigator: { webdriver: true }, localStorage: { getItem: () => 'auto', setItem() {} }, sessionStorage: { getItem: () => null, setItem() {} },
  document: { visibilityState: 'visible' }, devicePixelRatio: 2, requestAnimationFrame: () => 0, dispatchEvent() {}, CustomEvent: class {}
 })
 const run = (g, dt, ms) => { const out = []; for (let t = 0; t < ms; t += dt) { const v = g.feed(dt); if (v != null) out.push(v) } return out }
 const g = tier.governor(2)
 assert.deepEqual(run(g, 16, 60000), [])
 assert.deepEqual(run(g, 50, 1500), [])
 assert.deepEqual(run(g, 50, 60000), [1])
 assert.deepEqual(run(g, 16, 55000), [])
 assert.deepEqual(run(g, 16, 12000), [2])
 assert.equal(g.feed(5000), null)
})

test('Atlas A07: fehlende Wetterwerte werden gemeldet statt als Null gezeigt, Herkunft nach Zeit getrennt', () => {
 const W = require('./dist/weather3d.js'), t = [0, 1, 2].map(i => Date.UTC(2026, 5, 1, i))
 const h = { t, weather_code: [61, null, null], wind_speed_10m: [null, null, null], precipitation: [1, null, 3], cloud_cover: [0, 0, 0], wind_direction_10m: [350, 10, 10] }
 const a = W.pick(h, t[0]), b = W.pick(h, t[2])
 assert.deepEqual(a.miss, ['wind']); assert.equal(a.kind, 'rain')
 assert.deepEqual(b.miss, ['code', 'wind']); assert.equal(b.label, 'Wetterlage unbekannt')
 // Echte Null (0 % Wolken) ist kein fehlender Wert.
 assert.ok(!a.miss.includes('cloud'))
 // Wind über Nord auf dem kurzen Weg: 350° → 10° ergibt mittig 0°, nicht 180°.
 assert.ok(Math.abs(((W.pick(h, t[0] + 18e5).dir + 180) % 360) - 180) < .01)
 assert.ok(!W.chip({ ...a, wind: 40 }).includes('km/h'))
 const now = Date.UTC(2026, 5, 20)
 assert.deepEqual([W.origin(now + 36e5, now), W.origin(now - 36e5, now), W.origin(now - 30 * 864e5, now)], ['forecast', 'recent', 'archive'])
})

test('Atlas A07: räumliches Wetter bleibt am Ort und blendet Größenstufen ohne Sprung', () => {
 const S = require('./dist/wxsky.js')
 // Kamera 100 m nach Osten: Das Teilchen wandert relativ zur Bildmitte 100 m nach Westen.
 assert.ok(Math.abs(S.wrap(.5, 0, 0, 4096) - S.wrap(.5, 100, 0, 4096) - 100) < 1e-6)
 for (const w of [-3e7, 0, 2e7]) { const v = S.wrap(.3, w, 5, 4096); assert.ok(v >= -2048 && v < 2048) }
 for (const D of [900, 1023.9, 1024.1, 5000]) assert.ok(Math.abs(S.levels(D).reduce((s, l) => s + l.w, 0) - 1) < 1e-9)
 const a = S.levels(1023.99), b = S.levels(1024.01)
 assert.equal(a[1].n, b[0].n); assert.ok(a[1].w > .99 && b[0].w > .99)
})

test('Plastische Wolken: Kamera aus der Matrix, Sternenhimmel an echten Orten, Größenstufen ohne Sprung', () => {
 const V = require('./dist/wxvol.js'), rad = Math.PI / 180, near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, a + ' ≠ ' + b)
 // Kamera 1000 m südlich und 500 m hoch, Blick nach Norden: Auge und Mittelstrahl kommen aus der Matrix zurück.
 const F = [0, .8, -.6], U = [0, .6, .8], E = [0, -1000, 500], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], rows = [[1, 0, 0], U, [0, 0, 0], F], R = []
 for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) R[k * 4 + i] = k < 3 ? rows[i][k] : -dot(rows[i], E)
 const r = V.rays(R); r.eye.forEach((v, i) => near(v, E[i])); r.c.forEach((v, i) => near(v, F[i])); near(r.a[0], 1)
 assert.equal(V.rays(new Array(16).fill(0)), null)
 // Polarstern steht überall in Höhe der geografischen Breite im Norden.
 const p = V.into(V.celestial(Date.UTC(2026, 11, 30, 20), 53.14, 8.21), V.eq(37.95, 89.26)); near(Math.asin(p[2]) / rad, 53.14, .8); assert.ok(p[1] > .5 && Math.abs(p[0]) < .02)
 // Sirius (RA 101,29°, De −16,72°) im Süden: Höhe 90° − Breite + Deklination, wenn die Sternzeit seiner Rektaszension entspricht.
 let top = -9; for (let m = 0; m < 1440; m += 2) top = Math.max(top, V.into(V.celestial(Date.UTC(2026, 11, 30, 0, m), 53.14, 8.21), V.eq(101.287, -16.716))[2])
 near(Math.asin(top) / rad, 90 - 53.14 - 16.716, .05)
 for (const D of [900, 1023.9, 1024.1, 5000]) { const s = V.scales(D); assert.ok(s.w >= 0 && s.w <= 1 && s.b === s.a * 2) }
 assert.ok(V.scales(1023.99).w > .99 && V.scales(1024.01).w < .01 && V.scales(1023.99).b === V.scales(1024.01).a)
 assert.deepEqual(V.valley([NaN, 5, 1, 9]), { lo: 1, hi: 9 }); assert.equal(V.valley([NaN]), null)
})

test('Wetter-Vorschau: Tage lückenlos verbinden, Fehlendes bleibt leer, Tagesausblick nennt die prägende Lage', async () => {
 const C = require('./dist/wxcast.js'), W = require('./dist/weather3d.js'), t0 = new Date(2026, 5, 1).getTime(), H = 36e5
 const day = (n, code, extra = {}) => ({ t: Array.from({ length: 24 }, (_, i) => t0 + (n * 24 + i) * H), fetched: 5, temperature_2m: Array.from({ length: 24 }, (_, i) => n * 10 + i / 4), weather_code: Array(24).fill(code), precipitation: Array(24).fill(code > 50 ? .5 : 0), ...extra })
 const j = C.join([day(1, 63), day(0, 1, { visibility: Array(24).fill(9000) })])
 assert.equal(j.t.length, 48); assert.ok(j.t.every((t, i) => !i || t - j.t[i - 1] === H)); assert.equal(j.visibility[23], 9000); assert.equal(j.visibility[24], null)
 const o = C.outlook(W, j, t0); assert.deepEqual(o.map(x => [x.kind, x.min, x.max, +x.mm.toFixed(1)]), [['clear', 0, 5.75, 0], ['rain', 10, 15.75, 12]])
 // Ein Gewitter am Nachmittag prägt den Tag, ein einzelner Schauer in der Nacht nicht.
 const mix = day(0, 2); mix.weather_code[15] = 95; assert.equal(C.outlook(W, C.join([mix]), t0)[0].kind, 'storm')
 const wet = day(0, 0); wet.weather_code[2] = 61; assert.equal(C.outlook(W, C.join([wet]), t0)[0].kind, 'clear')
 // Fällt ein Tag aus, endet die Reihe davor. Fällt der erste aus, ist es ein Fehler.
 const wx = bad => ({ day: async (a, b, t) => { const n = Math.floor((t - t0) / 24 / H); if (n >= bad) throw Error('aus'); return day(n, 0) } })
 assert.equal((await C.load(wx(2), [53, 8], t0)).t.length, 48); await assert.rejects(C.load(wx(0), [53, 8], t0), /aus/)
})

test('Verlaufstext wird ohne Weichzeichner und 3D-Drehung eingeblendet (stürzt sonst in WebKit ab)', () => {
 const css = require('node:fs').readFileSync('dist/web.css', 'utf8'), k = css.match(/@keyframes storyIn\{.*\}/)[0]
 assert.doesNotMatch(k, /filter|rotate/)
})

test('Atlas A06: Verlauf trennt Null von fehlend, summiert exakt und kennt Woche, Schaltjahr und Vorjahr', () => {
 const L = require('./dist/statlab.js'), U = (y, m, d) => Date.UTC(y, m - 1, d)
 const days = [{ day: '2024-02-29', m: 5000, up: 10, visits: 0, items: [{ top: 12 }] }, { day: '2023-12-31', m: 1000, up: 0, visits: 1, items: [] },
  { day: '2024-01-01', m: 0, up: 50, ele: false, visits: 2, items: [] }, { day: 'Undatiert', m: 9e9, up: 0, visits: 0, items: [] }]
 const d = L.bins(days, 'm', 'day', U(2023, 12, 30), U(2024, 1, 2))
 assert.deepEqual(d.map(b => b.v), [null, 1000, 0, null])
 // Woche ab Montag: 31.12.2023 ist Sonntag, 1.1.2024 Montag.
 assert.deepEqual(L.bins(days, 'm', 'week', U(2023, 12, 25), U(2024, 1, 7)).map(b => b.v), [1000, 0])
 assert.deepEqual(L.bins(days, 'm', 'month', U(2023, 12, 1), U(2024, 3, 31)).map(b => b.v), [1000, 0, 5000, null])
 assert.equal(L.bins(days, 'up', 'day', U(2024, 1, 1), U(2024, 1, 1))[0].v, null, 'ohne Höhendaten kein Nullwert')
 assert.equal(L.bins(days, 'top', 'year', U(2024, 1, 1), U(2024, 12, 31))[0].v, 12)
 assert.equal(L.back(U(2024, 2, 29), 'day'), null)
 assert.equal(new Date(L.back(U(2024, 6, 3), 'week')).getUTCDay(), 1)
 const cmp = L.bins(days, 'm', 'month', U(2024, 12, 1), U(2025, 2, 28))
 assert.deepEqual(L.compare(days, 'm', 'month', cmp), [1000, 0, null], 'Vorjahr nur bis zum 28. Februar, der 29. bleibt draußen')
 for (const v of [.4, 3, 9.9, 87, 1234]) { const t = L.ticks(v); assert.ok(t.at(-1) >= v && t.length <= 6 && t[0] === 0, v + ': ' + t) }
 // Zufallsreihe über zwölf Jahre: jede Schrittweite ergibt dieselbe Summe wie die Rohdaten.
 const many = Array.from({ length: 4000 }, (_, i) => ({ day: new Date(U(2012, 1, 1) + i * 864e5).toISOString().slice(0, 10), m: (i * 7919) % 30011, items: [], up: 0, visits: 0 }))
 const sum = many.reduce((a, x) => a + x.m, 0)
 for (const s of ['day', 'week', 'month', 'year']) assert.equal(L.bins(many, 'm', s, U(2012, 1, 1), U(2022, 12, 31)).reduce((a, b) => a + (b.v || 0), 0), sum)
})

test('Wiedergabe: Aufenthalte raffen, Tempo nur aus Messwerten, keine Linie über GPS-Lücken, fester Bildplan', () => {
 const E = require('./dist/engine.js'), P = require('./dist/playback.js'), T = Date.UTC(2026, 5, 1), M = 60000
 const pts = []
 for (let i = 0; i <= 60; i++) pts.push([50 + i * .001, 10, T + i * M, 100 + i])
 for (let i = 1; i <= 60; i++) pts.push([50.06 + (i % 2) * .0001, 10, T + (60 + i) * M, 160]) // eine Stunde Rast mit GPS-Zittern
 for (let i = 1; i <= 60; i++) pts.push([50.06 + i * .001, 10, T + (120 + i) * M, 160])
 const s = E.timeline(pts), w = P.pace(s, pts)
 assert.equal(w.stops.length, 1); assert.equal((w.stops[0].to - w.stops[0].from) / M, 60)
 let last = -1; for (let i = 0; i <= 500; i++) { const f = w.f(i / 500); assert.ok(f >= last && f <= 1); last = f; assert.ok(Math.abs(w.f(w.u(f)) - f) < 1e-9) }
 assert.equal(w.f(0), 0); assert.equal(w.f(1), 1)
 assert.ok(w.u(120 / 180) - w.u(60 / 180) < .02, 'eine Stunde Rast braucht weniger als 2 % der Filmzeit')
 assert.ok(w.at(.5) && !w.at(.1)); assert.equal(P.pace(s, pts, false).f(.3), .3)
 // Angezeigte Pause: echter Punkt aus der Mitte, kurze Halte und Lücken zählen nicht
 const rest = P.pauses(s, pts); assert.equal(rest.length, 1); assert.equal(rest[0].ms, 60 * M); assert.ok(pts.includes(rest[0].p) && Math.abs(rest[0].p[2] - T - 90 * M) < 2 * M)
 assert.equal(P.pauses(s, pts, 61 * M).length, 0)
 const v = P.speeds(s, pts); assert.ok(Math.abs(v[30] - 6.67) < .05); assert.ok(v[90] < 1)
 // Unregelmäßige Abstände: 1 s und 60 s gemischt, gleiches echtes Tempo
 const mix = [0, 1, 2, 62, 63, 123].map(x => [50 + x * .0001, 10, T + x * 1000, null]); for (const x of P.speeds(E.timeline(mix), mix)) assert.ok(Math.abs(x - 40) < .5, String(x))
 // Ohne Zeit kein Tempo und nichts zu raffen
 const bare = pts.map(p => [p[0], p[1], null, p[3]]), sb = E.timeline(bare); assert.ok(P.speeds(sb, bare).every(x => x === null)); assert.equal(P.pace(sb, bare).stops.length, 0)
 // Lücke: 200 km Sprung nach zwei Stunden
 const hole = [...pts.slice(0, 20), ...pts.slice(0, 20).map(p => [p[0] + 2, p[1], p[2] + 140 * M, p[3]])], cuts = P.cuts(hole)
 assert.deepEqual(cuts, [20]); assert.equal(P.pace(E.timeline(hole), hole).stops.filter(x => x.gap).length, 1)
 assert.equal(P.speeds(E.timeline(hole), hole).every(x => x === null || x < 10), true, 'über die Lücke entsteht kein Tempo')
 const c = [0, 1, 2, 3, 4], idx = [0, 10, 20, 30, 40]
 assert.deepEqual(P.lines(c, idx, [15, 35], 0, 3, 9, 32), [[0, 1], [2, 3, 9]])
 assert.deepEqual(P.lines(c, idx, [15, 35], 0, 3, 9, 36), [[0, 1], [2, 3]], 'der Läufer hinter der Lücke wird nicht angebunden')
 // Bildplan: feste Länge, Anflug steigt bis 1, Rückblick endet bei 0
 for (const fps of [30, 60]) { const p = P.plan({ fps, secs: 10 }); assert.equal(p.n, 15.5 * fps); assert.equal(p.secs, 15.5); assert.equal(p.frame(0).part, 'intro'); assert.equal(p.frame(p.n - 1).k, 0); const r = Array.from({ length: p.n }, (_, i) => p.frame(i)).filter(x => x.part === 'ride'); assert.equal(r[0].u, 0); assert.equal(r.at(-1).u, 1) }
 assert.deepEqual(P.size('wide', 1080), { w: 1920, h: 1080 }); assert.deepEqual(P.size('tall', 720), { w: 720, h: 1280 })
 for (const k of ['wide', 'tall', 'square']) { const b = P.crop(390, 700, k); assert.ok(b.x >= 0 && b.y >= 0 && b.w <= 390.01 && b.h <= 700.01) }
 // Großer Weg bleibt schnell
 const big = Array.from({ length: 120000 }, (_, i) => [50 + i * 1e-5, 10, T + i * 1000, 100]), t0 = performance.now(), sg = E.timeline(big); P.pace(sg, big); P.speeds(sg, big); assert.ok(performance.now() - t0 < 1500)
})

test('Film: Fotos nach Zeit und Ort zuordnen, Einblendungen ohne Überlappung', () => {
 const E = require('./dist/engine.js'), P = require('./dist/playback.js'), T = Date.UTC(2026, 5, 1), iso = m => new Date(T + m * 6e4).toISOString()
 const pts = Array.from({ length: 61 }, (_, i) => [50 + i * .001, 10, T + i * 6e4, 100]), s = E.timeline(pts)
 const m = P.match([{ id: 'zeit', taken: iso(30), lat: 50.03, lon: 10 }, { id: 'anderer Tag', taken: iso(3000), lat: 50.03, lon: 10 }, { id: 'weit weg', taken: iso(10), lat: 51, lon: 10 }, { id: 'ohne Zeit', lat: 50.0151, lon: 10.0005 }, { id: 'Uhr falsch', taken: iso(5), lat: 50.05, lon: 10 }], pts, s)
 assert.deepEqual(m.map(x => x.id), ['ohne Zeit', 'zeit', 'Uhr falsch']); assert.equal(m[1].f, .5); assert.ok(Math.abs(m[2].f - 50 / 60) < 1e-9)
 for (const us of [[.5], [0, 0, 0], [1, 1], Array.from({ length: 40 }, (_, i) => i / 39), []]) {
  const l = P.shots(us, 30); assert.ok(l.length <= 3 && l.length === Math.min(3, us.length))
  l.forEach((x, i) => { assert.ok(x.at >= -1e-9 && x.to <= 30 + 1e-9); if (i) assert.ok(x.at >= l[i - 1].to - 1e-9) })
 }
})

test('Ladereihenfolge: Bausteine der 3D-Karte stehen vor mapx.js', () => {
 const h = require('fs').readFileSync('dist/index.html', 'utf8'), at = f => h.indexOf(`src="${f}.js"`)
 for (const f of ['region', 'terrain', 'lod2', 'shade', 'playback', 'radar', 'warn']) assert.ok(at(f) > 0 && at(f) < at('mapx'), f)
})

test('Schlagschatten: Länge passt zu Sonnenhöhe und Himmelsrichtung, ferne Berge wirken über den Rand', () => {
 const S = require('./dist/shade.js'), n = 101, flat = () => new Float32Array(n * n)
 for (const [az, dx, dy] of [[180, 0, -1], [90, -1, 0], [270, 1, 0], [0, 0, 1], [135, -Math.SQRT1_2, -Math.SQRT1_2], [215, Math.sin(35 * Math.PI / 180), -Math.cos(35 * Math.PI / 180)]]) {
  const H = flat(); S.polygon(H, n, [[[47, 47], [53, 47], [53, 53], [47, 53]]], 20)
  assert.equal(H[50 * n + 50], 20)
  const C = S.ceiling(H, n, 1, az, 45), at = d => C[Math.round(50 + dy * d) * n + Math.round(50 + dx * d)]
  assert.ok(at(14) > 0, 'Schatten fehlt bei ' + az); assert.ok(at(29) <= .5, 'Schatten zu lang bei ' + az); assert.ok(C[Math.round(50 - dy * 10) * n + Math.round(50 - dx * 10)] <= 0, 'Schatten auf der Sonnenseite bei ' + az)
 }
 const none = S.ceiling(flat(), n, 1, 180, 30); assert.ok(none.every(v => v <= 0))
 const far = S.ceiling(flat(), n, 10, 180, 10, () => 100); assert.ok(far[(n - 1) * n + 50] > 90 && far[50 * n + 50] > 0 && far[10 * n + 50] < 0)
 const R = flat(); S.triangle(R, n, [[10, 10, 0], [30, 10, 0], [10, 30, 40]]); assert.ok(Math.abs(R[20 * n + 12] - 20) < 1e-3)
 const f = S.frame(10.6, 51.75, 15, 844); assert.ok(f.half > 400 && f.half < 25000 * f.scale)
})

test('Anflug vom Globus endet genau auf der Zielkamera und ist jederzeit abbrechbar', () => {
 const C = require('./dist/camera.js'), to = { lat: 51.7, lng: 10.6, zoom: 15, pitch: 60, bearing: 300 }
 const a = C.descent(to, 0), z = C.descent(to, 1); assert.ok(a.zoom < 2 && a.pitch === 0 && Math.abs(C.wrap(a.bearing)) < 1e-9)
 for (const k of ['lat', 'lng', 'zoom', 'pitch', 'bearing']) assert.ok(Math.abs(z[k] - to[k]) < 1e-9, k)
 let last = 0; for (let i = 0; i <= 50; i++) { const c = C.descent(to, i / 50); assert.ok(c.zoom >= last - 1e-9 && c.pitch <= 60 && c.pitch >= 0); last = c.zoom }
 let step; const seen = [], states = [], p = C.player({ ms: 1000, approach: { ms: 100, camera: t => ({ ...C.descent(to, t), fall: t < 1 }) }, camera: f => ({ ...to, f }), apply: c => seen.push(c), read: () => to, onState: s => states.push(s), loop: fn => { step = fn; return () => { } } })
 p.play('globe'); step(50); assert.equal(p.state, 'transition'); assert.ok(seen.at(-1).fall && p.f === 0); step(50); assert.equal(p.state, 'playing'); step(100); assert.ok(Math.abs(p.f - .1) < 1e-9)
 p.stop(); p.seek(0); p.play('globe'); step(20); p.pause('manual'); assert.equal(p.state, 'manual'); p.play(); assert.equal(p.state, 'transition'); step(900); assert.equal(p.state, 'playing')
})

test('Wege vergleichen: Werte über der Strecke, Lücken bleiben Lücken, Stelle im Player passt', () => {
 const T = require('./dist/tripcmp.js'), t0 = Date.UTC(2026, 5, 1)
 const pts = Array.from({ length: 21 }, (_, i) => [50 + i * .001, 10, t0 + i * 6e4, i === 10 ? null : 100 + i * 10]), c = T.curve({ pts, m: 0 })
 assert.ok(Math.abs(c.total - 2224) < 5)
 const s = T.samples(c, 'ele', c.total * 2, 40); assert.equal(s[0], 100); assert.ok(Math.abs(s[5] - 150) < .5); assert.equal(s[10], null); assert.ok(s.slice(21).every(v => v === null), 'nach dem Ziel gibt es keine Werte')
 assert.ok(Math.abs(T.value(c, 't', c.total / 4) - 5) < .01); assert.ok(Math.abs(T.place(c, c.total / 2) - .5) < .001); assert.equal(T.place(c, 0), 0); assert.equal(T.place(c, c.total), 1)
 const hole = pts.map((p, i) => i > 10 ? [p[0] + 1, p[1], p[2] + 36e5 * 5, p[3]] : p), h = T.curve({ pts: hole, m: 0 }); assert.equal(h.cut.size, 1)
 const free = T.curve({ pts: pts.map(p => [p[0], p[1], null, null]), m: 0 }); assert.equal(T.value(free, 't', 100), null); assert.equal(T.value(free, 'v', 100), null); assert.equal(T.facts(free).up, null)
})

test('Reisen vergleichen: Nächte auswärts werden zur Reise, fehlende Tage bleiben leer', () => {
 const J = require('./dist/journey.js'), D = 864e5, t0 = Date.UTC(2026, 5, 1), iso = i => new Date(t0 + i * D).toISOString().slice(0, 10)
 const day = (i, lat, x = {}) => ({ day: iso(i), m: 1000 * (i + 1), up: 10, moving: 600, ele: true, modes: { 'm:Zu Fuß': { m: 1000 * (i + 1), n: 1, seconds: 600 } }, items: [{ kind: 'track', id: 't' + i, start: t0 + i * D, end: t0 + i * D + 36e5, pts: [[lat, 8, t0 + i * D, 5], [lat + .01, 8, t0 + i * D + 6e4, 6]] }], ...x })
 const away = new Set([5, 6, 8, 14]), ds = Array.from({ length: 20 }, (_, i) => i === 7 ? null : day(i, away.has(i) ? 48 : 53)).filter(Boolean).reverse()
 assert.deepEqual(J.find(ds), [{ from: iso(14), to: iso(15) }, { from: iso(5), to: iso(9) }], 'mit Rückreisetag, über einen Tag ohne Daten hinweg')
 assert.deepEqual(J.find(ds.filter(d => !away.has((Date.parse(d.day) - t0) / D))), []); assert.deepEqual(J.find([]), [])
 const t = J.trip(ds, iso(5), iso(9)); assert.equal(t.n, 5); assert.deepEqual(J.series(t, 'm'), [6000, 7000, null, 9000, 10000]); assert.deepEqual(J.total(J.series(t, 'm')), [6000, 13000, 13000, 22000, 32000])
 const f = J.facts(t); assert.equal(f.days, 5); assert.equal(f.has, 4); assert.equal(f.m, 32000); assert.equal(f.mean, 8000); assert.equal(f.best.day, iso(9)); assert.ok(Math.abs(f.far - 557e3) < 3e3); assert.equal(f.mode, 'Zu Fuß')
 const flat = J.trip([day(0, 53, { ele: false, up: 0 }), day(1, 53, { ele: false, up: 0 })], iso(0), iso(1)); assert.equal(J.facts(flat).up, null, 'ohne Höhen kein Aufstieg von 0'); assert.deepEqual(J.series(flat, 'up'), [null, null])
 const s = J.sketch(t); assert.equal(s.lines.length, 4); assert.equal(s.nights.length, 3); assert.ok(s.h > 5e5 && s.w < 1); const v = J.sketch(t, J.homes(ds)(t.from)); assert.equal(v.lines.length, 3); assert.ok(v.h < 2e3, 'der Heimweg am Ziel verkleinert die Karte nicht'); assert.equal(J.sketch(J.trip([], iso(0), iso(3))), null)
 const l = J.find(ds); assert.equal(J.twin(l, l[0]), l[1])
 // Zeitumstellung ändert die Zahl der Tage nicht.
 assert.equal(J.trip([], '2026-10-24', '2026-10-27').n, 4)
})

test('GPS-Höhe: Geoidraster ist vorhanden und alle Bildschleifen der Karte laufen über Motion.loop', () => {
 const fs = require('node:fs'), png = fs.readFileSync('dist/geoid.png'); assert.equal(png.readUInt32BE(16), 361); assert.equal(png.readUInt32BE(20), 181)
 for (const f of ['mapx.js', 'year3d.js', 'tour.js']) assert.doesNotMatch(fs.readFileSync('dist/' + f, 'utf8').replace(/requestAnimationFrame\(\(\)=>/g, ''), /requestAnimationFrame\(/, f)
})

test('Rhythm: Serien, Jahreskurve, Jahresziel, Rekorde und Wochenuhr',()=>{
 const R=require('./dist/rhythm.js'),E=require('./dist/engine.js'),C=require('./dist/core.js')
 const at=(d,h)=>Date.parse(d+'T00:00Z')+h*36e5,day=(d,h,m)=>{const pts=[[52,8,at(d,h),10],[52+m/111320,8,at(d,h+.0667),40]];const r=E.metrics(C.record('track',pts,'Track','GPX',pts[0][2],pts[1][2]));return {day:d,items:[r],m:r.m,up:r.up,down:0,moving:r.moving,visits:0,ele:true}}
 const ds=[day('2026-01-01',8,1000),day('2026-01-02',8,1000),day('2026-01-05',22,1000)]
 const s=R.streaks(ds,'2026-01-06');assert.equal(s.best.n,2);assert.deepEqual([s.pause.n,s.pause.from,s.current],[2,'2026-01-03',1])
 const c=R.curve(ds,'2026','2026-01-10');assert.equal(c.length,10);assert.ok(Math.abs(c.at(-1)-3000)<20)
 const g=R.goal(ds,'2026',6000,'2026-01-10');assert.ok(Math.abs(g.part-.5)<.01);assert.equal(g.left,355);assert.ok(g.forecast>1e5);assert.equal(g.hit,-1)
 const w=R.week(ds,'UTC');assert.deepEqual([w.rows.length,w.rows[0].length],[7,24]);assert.ok(w.rows[3][8]>900&&w.rows[0][22]>900);assert.ok(w.share>.99)
 const r=R.records(ds,'UTC','2026-01-10');assert.equal(Math.round(r.early.v),480);assert.equal(r.late.day,'2026-01-05');assert.equal(r.streak.v,2)
 assert.equal(R.streaks([], '2026-01-10').best,null);assert.equal(R.rank(ds[0],ds),null)
})
test('Übersicht: Woche und Jahresgebirge',()=>{
 const H=require('./dist/home.js'),ds=[['2026-12-30',5000],['2026-12-24',1000],['2026-12-23',4000],['2025-01-01',9000]].map(([day,m])=>({day,m,items:[]}))
 const w=H.week(ds,'2026-12-30');assert.equal(w.sum,6000);assert.equal(w.old,4000);assert.equal(w.days[0].day,'2026-12-24');assert.equal(w.days[1].m,null)
 const r=H.relief(ds,'2026-12-30');assert.equal(r.v.length,371);assert.equal(new Date(r.from).getUTCDay(),1);assert.equal(r.v[r.today],5000);assert.equal(r.n,3);assert.equal(r.today,366)
 assert.deepEqual([H.greeting(4),H.greeting(9),H.greeting(14),H.greeting(21)],['Gute Nacht','Guten Morgen','Guten Tag','Guten Abend'])
})
test('Monatsbericht: Vergleich, neue Orte und Ortsnamen',()=>{
 const M=require('./dist/monthly.js'),day=(d,m,...pts)=>({day:d,m,items:pts.map(p=>({kind:'visit',pts:[p]}))})
 assert.deepEqual([M.shift('2026-01',-1),M.shift('2026-12',1),M.length('2024-02'),M.length('2026-12')],['2025-12','2027-01',29,31])
 const ds=[day('2025-12-05',500,[53.14,8.21]),day('2026-11-05',1000,[53.14,8.21]),day('2026-11-25',9000,[53.14,8.21]),day('2026-12-03',2000,[53.141,8.212],[53.57,7.90]),day('2026-12-04',1000,[53.571,7.901])]
 const c=M.compare(ds,'2026-12','2026-12-10');assert.deepEqual([c.live,c.sum,c.before,c.year,c.place,c.months],[true,3000,1000,500,2,3])
 assert.equal(M.compare(ds,'2026-12','2027-01-02').before,10000)
 const f=M.fresh(ds,'2026-12');assert.deepEqual(f.map(x=>x.day),['2026-12-03']);assert.deepEqual(M.fresh(ds,'2025-12'),[])
 assert.deepEqual(M.towns(f,['Jever|DE|Niedersachsen|53.574|7.901|s|','Berg|DE||53.57|7.90|b|','Oldenburg|DE|Niedersachsen|53.14|8.21|s|']),[{name:'Jever',land:'DE',day:'2026-12-03'}])
})
test('Rückblick: gleiches Datum, sonst höchstens drei Tage daneben',()=>{
 const R=require('./dist/rhythm.js'),day=(d,m=5000,pts=2)=>({day:d,m,items:[{kind:'track',pts:Array(pts)}]}),pick=(ds,now,seen)=>R.memories(ds,now,seen).map(x=>[x.d.day,x.ago,x.near])
 const ds=[day('2026-12-28'),day('2025-12-27'),day('2025-12-28'),day('2023-12-28'),day('2024-12-28',100),{day:'Undatiert',m:9999,items:[]}]
 assert.deepEqual(pick(ds,'2026-12-28'),[['2025-12-28',1,false],['2023-12-28',3,false]])
 assert.deepEqual(pick(ds,'2026-12-29'),[['2025-12-28',1,true]]);assert.deepEqual(pick(ds,'2026-12-29',['2025-12-28']),[['2025-12-27',1,true]])
 assert.deepEqual(pick(ds,'2026-06-01'),[]);assert.deepEqual(pick([],'2026-06-01'),[]);assert.deepEqual(pick([day('2025-12-28',5000,1)],'2026-12-28'),[])
 assert.deepEqual(pick([day('2025-12-30')],'2027-01-01'),[['2025-12-30',1,true]],'über den Jahreswechsel')
 assert.deepEqual(pick([day('2027-02-28')],'2028-02-29'),[['2027-02-28',1,true]],'29. Februar');assert.deepEqual(pick([day('2024-02-29')],'2028-02-29'),[['2024-02-29',4,false]])
})
test('Jede Skriptdatei ist im Fehlerprotokoll und offline bekannt',()=>{
 const fs=require('node:fs'),js=fs.readdirSync('dist').filter(f=>f.endsWith('.js')&&f!=='sw.js'),page=fs.readFileSync('dist/index.html','utf8'),sw=fs.readFileSync('dist/sw.js','utf8')
 for(const file of ['dist/report.js','backend/app/errors.py']){const known=new Set(fs.readFileSync(file,'utf8').match(/[\w.-]+\.js\b/g));assert.deepEqual(js.filter(f=>!known.has(f)),[],file)}
 const used=[...page.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))"/g)].map(m=>m[1]);assert.deepEqual(used.filter(f=>!sw.includes("'"+f+"'")),[],'sw.js')
})

test('Fehlerprotokoll nennt den Grund, nie den Text',()=>{
 const on={},sent=[],context={navigator:{},Event:class{},location:{protocol:'https:',href:'https://x.test/',origin:'https://x.test'},URL,addEventListener:(k,f)=>{on[k]=f},fetch:(u,o)=>{sent.push(JSON.parse(o.body));return Promise.resolve()}}
 require('node:vm').runInNewContext(require('node:fs').readFileSync('dist/report.js','utf8'),context)
 const err=(name,message='geheim 53.1')=>Object.assign(Error(message),{name})
 on['lh2gpx-error']({detail:err('GPUInitializationError')});on.unhandledrejection({reason:err('TypeError','Failed to fetch')});on.unhandledrejection({reason:err('Geheim')})
 on.unhandledrejection({reason:new context.Event});on.unhandledrejection({reason:404});on.error({message:'Script error.',error:null,filename:'',lineno:0,colno:0})
 assert.deepEqual(sent.splice(3).map(s=>[s.message,s.place]),[['LoadFailed','unknown'],['PlainRejection','unknown']],'höchstens fünf je Seite')
 const fresh=()=>require('node:vm').runInNewContext(require('node:fs').readFileSync('dist/report.js','utf8'),context),codes=new Set(['LoadFailed','PlainRejection'])
 fresh();on.error({message:'Script error.',error:null,filename:'',lineno:0,colno:0});on.error({message:'ResizeObserver loop completed with undelivered notifications.',filename:'https://x.test/',lineno:0,colno:0})
 on.error({message:'x',error:err('SyntaxError',"Identifier 'device' has already been declared"),filename:'https://x.test/storage.js',lineno:1,colno:1})
 context.navigator.webdriver=true;on.unhandledrejection({reason:err('RangeError')});context.navigator.webdriver=false
 assert.deepEqual(sent.splice(3).map(s=>(codes.add(s.message),[s.message,s.place])),[['ForeignScript','unknown'],['NameClash','storage.js:1:1']])
 on.error({message:'x',error:err('QuotaExceededError'),filename:'https://x.test/web.js?t=1',lineno:3,colno:4})
 assert.deepEqual(sent.map(s=>[s.message,s.place]),[['NoWebGL','unknown'],['NetworkError','unknown'],['UnknownError','unknown'],['QuotaExceededError','web.js:3:4']])
 assert.ok(!JSON.stringify(sent).includes('geheim'))
 const api=require('node:fs').readFileSync('backend/app/errors.py','utf8');for(const s of sent)codes.add(s.message);for(const c of codes)if(c!=='UnknownError')assert.ok(api.includes('"'+c+'"'),c)
})
test('Bibliotheksprüfung kennt Backend, Werkzeuge und mitgelieferte Dateien',()=>{
 const list=require('./scripts/audit-libraries.cjs').libraries();for(const n of ['fastapi','pillow','playwright','maplibre-gl','mediabunny'])assert.match(list.find(l=>l.name===n)?.version||'',/^\d+\.\d+/,n)
})

test('Weicher Seitenwechsel nur zu Seiten, die ihn erlauben',()=>{
 const fs=require('node:fs'),hard=new RegExp(/HARD=\/(.+)\/$/m.exec(fs.readFileSync('dist/motion.js','utf8'))[1])
 for(const f of fs.readdirSync('dist').filter(f=>f.endsWith('.html')))assert.equal(hard.test('/'+f),!fs.readFileSync('dist/'+f,'utf8').includes('showcase.css'),f)
 assert.ok(hard.test('/'))
})

test('Ortssuche: Rangfolge, Schreibweisen, Koordinaten, Zusammenführen',()=>{
 const P=require('./dist/places.js'),data=JSON.parse(require('node:fs').readFileSync('dist/places.json','utf8')),x=P.parse(data),top=q=>P.find(x,q)[0]
 assert.ok(x.rows.length>75000&&x.rows.every(r=>{const c=r.split('|');return c.length===7&&c[0]&&Math.abs(c[3])<=90&&Math.abs(c[4])<=180&&/^[sbpiwnfo]$/.test(c[5])}))
 for(const [q,name] of [['paris','Paris'],['Milano','Mailand'],['münch','München'],['munchen','München'],['stilfser joch','Passo dello Stelvio'],['Eiffelturm','Eiffelturm'],['oldenburg','Oldenburg'],['tokio','Tokio'],['sagrada familia','Sagrada Família']])assert.equal(top(q)?.name,name,q)
 assert.match(P.find(x,'paris usa').concat(P.find(x,'paris vereinigte staaten'))[0].detail,/Vereinigte Staaten/)
 assert.equal(P.find(x,'x').length,0);assert.equal(P.find(x,'qqqxyz').length,0)
 for(const q of ['53.14, 8.21','53,14 8,21','53.14,8.21','53.14° N 8.21° O']){const c=P.coords(q);assert.deepEqual([c?.lat,c?.lon],[53.14,8.21],q)}
 assert.equal(P.coords('33.9 S 18.4 E').lat,-33.9);assert.equal(P.coords('Markt 1'),null);assert.equal(P.coords('95.1, 8.2'),null)
 const street={name:'Lange Straße',detail:'26122 Oldenburg',lat:53.14,lon:8.21}
 assert.ok(P.covered('Lange Str Oldenburg',[street]));assert.ok(!P.covered('Rue de Rivoli Paris',[street]))
 assert.equal(P.merge([[street],[{...street,lat:53.141}],[{...street,lat:48}]]).length,2)
})


test('SEO: Sitemap-Kanonicals stimmen und Sprachvarianten sind gegenseitig verknüpft',()=>{
 const fs=require('node:fs'),base='https://lh2gpx.devroeber.de/'
 const urls=fs.readFileSync('dist/sitemap.txt','utf8').trim().split(/\s+/)
 const data=new Map(urls.map(url=>[url,fs.readFileSync('dist/'+(url.slice(base.length)||'index.html'),'utf8')]))
 assert.equal(new Set(urls).size,urls.length)
 for(const [url,html] of data){
  assert.ok(html.includes('<link rel="canonical" href="'+url+'">'),url)
  assert.doesNotMatch(html,/<meta[^>]+name="(?:robots|googlebot)"[^>]+content="[^"]*noindex/i,url)
  for(const [,lang,target] of html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)){
   assert.ok(data.has(target),target)
   if(lang!=='x-default')assert.ok([...data.get(target).matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].some(m=>m[2]===url),url+' → '+target+' fehlt Rückverweis')
  }
  assert.equal([...html.matchAll(/<h1[ >]/g)].length,1,url+': genau eine h1')
  assert.ok(html.includes('href="impressum.html"')||url.endsWith('impressum.html'),url+': Impressum verlinkt')
  for(const [,json] of html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs))assert.equal(JSON.parse(json)['@context'],'https://schema.org',url)
 }
 const meta=re=>[...data.values()].map(html=>html.match(re)?.[1])
 for(const list of [meta(/<title>(.*?)<\/title>/),meta(/<meta name="description" content="([^"]+)"/)]){assert.ok(list.every(Boolean));assert.equal(new Set(list).size,list.length)}
 // Gesperrte Seiten kann Google nicht lesen, ihr noindex bliebe also wirkungslos.
 const blocked=[...fs.readFileSync('dist/robots.txt','utf8').matchAll(/^Disallow: \/(.+\.html)$/gm)].map(m=>m[1])
 for(const file of blocked)assert.doesNotMatch(fs.readFileSync('dist/'+file,'utf8'),/content="[^"]*noindex/,file)
})
test('Geteilte Strecke: Lücken zählen nicht als Weg, Kamera schneidet, Tempo und Höhe bleiben ehrlich',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),ctx={module:{},ShowMap:{metres:require('./dist/camera.js').metres,tier:()=>2},Wx:require('./dist/weather3d.js')}
 vm.runInNewContext(fs.readFileSync('dist/sharefly.js','utf8'),ctx);const F=ctx.module.exports
 const seg=(lat,t,h)=>Array.from({length:11},(_,i)=>[lat+i*.001,8,t+i*60,h==null?null:h+i])
 const w=F.measure([seg(53,0,5),seg(54,7200,50)])
 assert.ok(Math.abs(w.total-2224)<5);assert.equal(w.jump.size,1);assert.ok(w.known&&w.lo===5&&w.hi===60)
 assert.ok(Math.abs(w.speed(5)-6.7)<.2);assert.equal(F.frames(w,100).filter(x=>!x).length,1)
 assert.equal(w.at(0).ele,5);assert.equal(w.at(1).p[0],54.01);assert.ok(w.at(.25).p[0]<53.01)
 const flat=F.measure([seg(53,0,null)]);assert.equal(flat.known,false);assert.equal(flat.at(.5).ele,null)
 assert.equal(F.weather(null),null)
 const x=F.weather({at:[0,3600],light:['day','night'],weather_code:[3,63],temperature_2m:[9,4],cloud_cover:[90,90]})
 assert.equal(x.at(0).light,'day');assert.equal(x.at(3500).light,'night');assert.equal(x.at(3500).kind,'rain');assert.equal(x.range().join(),'4,9')
})

test('Reisebuch: PDF ist gültig aufgebaut, bettet die Schrift ein und setzt Fotos ungeschnitten', async () => {
 const fs = require('node:fs'), P = require('./dist/pdf.js'), B = require('./dist/book.js'), load = f => P.font(fs.readFileSync('dist/' + f))
 const fonts = { regular: await load('DMSans_400Regular.woff'), bold: await load('DMSans_700Bold.woff') }; assert.ok(fonts.regular.map.get(65) > 0 && fonts.regular.map.has(0xe4)); assert.equal(fonts.regular.map.has(0x65e5), false)
 const d = P.create({ title: 'Größe (1)', fonts }); d.page(210, 297); const w = d.text(10, 20, 'Grüße', { size: 12 }); assert.ok(w > 8 && w < 16); assert.ok(d.width('Grüße', 12, true) > w)
 const lines = d.wrap('eins zwei drei vier fünf sechs', 12, false, 25, 2); assert.equal(lines.length, 2); assert.match(lines[1], /…$/); assert.ok(lines.every(l => d.width(l, 12) <= 25))
 d.page(210, 210); d.rect(0, 0, 5, 5, '#ff0000'); d.image(d.jpeg(new Uint8Array([255, 216, 255, 217]), 1, 1), 0, 0, 10, 10); d.text(1, 1, '日', {})
 const s = Buffer.from(await d.blob().arrayBuffer()).toString('latin1'), xref = +/startxref\n(\d+)/.exec(s)[1]; assert.equal(s.slice(xref, xref + 4), 'xref')
 const rows = [...s.slice(xref).matchAll(/^(\d{10}) 00000 n/gm)]; assert.ok(rows.length > 12); rows.forEach((r, i) => assert.ok(s.startsWith((i + 1) + ' 0 obj\n', +r[1]), 'Objekt ' + (i + 1)))
 for (const m of s.matchAll(/\/Length (\d+)>>\nstream\n/g)) assert.equal(s.substr(m.index + m[0].length + +m[1], 10), '\nendstream')
 assert.equal(s.match(/\/Type\/Page\//g).length, 2); assert.match(s, /\/Title<feff004700720/)
 assert.deepEqual(B.spread([1, 2, 3, 4, 5], 3), [1, 3, 5]); assert.deepEqual(B.spread([1, 2], 3), [1, 2]); assert.equal(B.spread([1, 2, 3], 1).length, 1); assert.deepEqual(B.spread([1], 0), [])
 for (const { r, h } of B.rows([{ w: 4, h: 3 }, { w: 3, h: 4 }, { w: 16, h: 9 }], 178, 100, 2)) assert.ok(h <= 100 && r.reduce((a, p) => a + p.w / p.h * h, 4 * (r.length - 1)) <= 178.01)
})

test('Lebensfilm: jedes Jahr kommt vor, Reisen nach Entfernung, Zahlen und Zeiten stimmen',()=>{
 const L=require('./dist/lifefilm.js'),D=864e5,day=(d,lat,lon=8,gap=false)=>{const t=Date.parse(d+'T08:00Z'),pts=Array.from({length:21},(_,i)=>[lat+i*.001,lon,t+i*6e4+(gap&&i>10?36e5:0),null]);return {day:d,items:[{kind:'track',id:d,m:2224,start:t,pts}]}}
 const ds=[];for(let y=2019;y<=2026;y++)for(let i=0;i<40;i++)ds.push(day(new Date(Date.UTC(y,0,3)+i*8*D).toISOString().slice(0,10),53))
 const trip=(from,lat,lon)=>{const t=Date.parse(from),out=[0,1,2].map(i=>day(new Date(t+i*D).toISOString().slice(0,10),lat,lon));ds.push(...out);return {from,to:out[2].day}}
 const trips=[trip('2021-07-02',36,140),trip('2023-07-02',51,9),trip('2024-07-02',-34,179.99)],home=()=>[53,8]
 const ways=L.ways(ds);assert.equal(ways.length,329);assert.ok(ways.every((w,i)=>!i||w.day>=ways[i-1].day))
 for(const secs of [35,60,100]){
  const p=L.plan({ways,trips,home,secs});assert.ok(Math.abs(p.secs-secs)<1e-6);assert.deepEqual(new Set(p.shots.map(s=>s.year)).size,8,'jedes Jahr hat eine Einstellung')
  assert.ok(p.shots.every((s,i)=>s.to>s.from&&(!i||Math.abs(s.from-p.shots[i-1].to)<1e-9)));assert.ok(p.ways.every((w,i)=>w.t1>w.t0&&w.t1<=p.ride[1]&&(!i||w.t0>=p.ways[i-1].t0)))
  assert.ok(Math.abs(p.m-329*2224)<1);assert.equal(p.days.length,329)
  const cam=L.director(p,390,844);for(let t=0;t<=p.secs;t+=1/30){const c=cam(t);assert.ok([c.lat,c.lng,c.zoom,c.pitch,c.bearing].every(Number.isFinite)&&Math.abs(c.lat)<86&&c.zoom>-3&&c.zoom<14&&c.pitch>=0&&c.pitch<=75,'Kamera bei '+t+' '+JSON.stringify(c))}
  // Kein Sprung: Zoom und Lage ändern sich je Bild nur wenig, gemessen am sichtbaren Ausschnitt.
  let q=cam(0);for(let t=1/30;t<=p.secs;t+=1/30){const c=cam(t);assert.ok(Math.abs(c.zoom-q.zoom)<1.2,'Zoomsprung bei '+t);const x=((c.lng-q.lng+540)%360+360)%360-180;assert.ok(Math.abs(x)/360*512*2**Math.min(c.zoom,q.zoom)<400,'Lagesprung bei '+t);q=c}
  let m=0;for(let t=0;t<=p.secs;t+=.1){const s=L.state(p,t);assert.ok(s.m>=m-1e-6);m=s.m}assert.ok(Math.abs(m-p.m)<1)
 }
 assert.deepEqual(L.plan({ways,trips,home,secs:35}).shots.filter(s=>s.trip).map(s=>s.trip.from),trips.map(t=>t.from),'auch der kurze Film zeigt alle drei')
 assert.equal(L.ways([day('2026-01-01',53,8,true)])[0].lines.length,2,'keine Linie über GPS-Lücken')
 const zone=L.ways([day('2026-01-01',53)],{hidden:p=>p[0]>53.005&&p[0]<53.01})[0];assert.equal(zone.lines.length,2);assert.ok(zone.lines.flat().every(p=>p[0]<=53.005||p[0]>=53.01))
 assert.ok(L.ways(ds,{budget:400}).reduce((s,w)=>s+w.lines.reduce((a,l)=>a+l.length-1,0),0)<=400);assert.equal(L.plan({ways:[]}),null);assert.ok(L.plan({ways:ways.slice(0,1)}).secs>0)
})

test('Lebensfilm: Fernreisen fehlen nie, auch bei vielen Jahren, lückenhaften Punkten oder nur Aufenthalten',()=>{
 const L=require('./dist/lifefilm.js'),J=require('./dist/journey.js'),D=864e5,iso=t=>new Date(t).toISOString().slice(0,10)
 const day=(d,lat,lon,kind='track',step=1)=>{const t=Date.parse(d+'T09:00Z'),pts=Array.from({length:21},(_,i)=>[lat+i*.003,lon+i*.002,t+i*6e4*step,null]),r={id:d,m:7000,start:t,end:pts.at(-1)[2]};return {day:d,m:7000,items:[kind==='visit'?{...r,kind,m:0,pts:[pts[0]]}:kind==='activity'?{...r,kind,pts:[pts[0],pts.at(-1)]}:{...r,kind,pts}]}}
 for(const [kind,step] of [['track',1],['track',9],['activity',1],['visit',1]]){
  const m=new Map(),put=(from,n,...a)=>{for(let i=0;i<n;i++){const d=iso(Date.parse(from)+i*D);m.set(d,day(d,...a))}}
  for(let y=2013;y<=2026;y++){for(let i=0;i<100;i++){const d=iso(Date.UTC(y,0,1)+i*3*D);m.set(d,day(d,53,8))}put(y+'-03-10',4,48,11.5);put(y+'-10-10',5,39.6,2.9)}
  put('2017-08-01',14,37,-120,kind,step);put('2019-05-01',12,40,-75,kind,step);put('2026-07-01',10,56,9,kind,step)
  const ds=[...m.values()].sort((a,b)=>a.day.localeCompare(b.day)),ways=L.ways(ds),args={ways,trips:J.find(ds),home:J.homes(ds)}
  for(const [secs,most] of [[60,110],[100,180]]){const p=L.plan({...args,secs,most}),on=p.shots.filter(s=>s.trip)
   for(const d of ['2017-08-01','2019-05-01','2026-07-01'])assert.ok(on.some(s=>s.trip.from===d),kind+step+' '+d);assert.equal(new Set(p.ways.map(w=>w.year)).size,14);assert.ok(p.secs<=most+1e-6,'Länge '+p.secs)
   const usa=on.find(s=>s.trip.from==='2017-08-01');assert.ok(usa.box.w>-121&&usa.box.e<-119,'Ausschnitt liegt in den USA, nicht auf dem Atlantik');assert.ok(p.ways.slice(usa.a,usa.b)[0].path.some(q=>q.m>8e6),'Flug als Bogen')}
  const own=L.plan({...args,secs:60,most:110,pick:['2026-07-01']});assert.deepEqual(own.shots.filter(s=>s.trip).map(s=>s.trip.from),['2026-07-01'],'eigene Auswahl')
 }
 // Unmögliches Tempo ist ein Messfehler, kein Flug. In der Privatzone entsteht kein Punkt.
 const t=Date.parse('2026-01-01T08:00Z'),v=(lat,lon,h)=>({kind:'visit',id:h,m:0,start:t+h*36e5,end:t+h*36e5+6e5,pts:[[lat,lon,t+h*36e5,null]]}),w=L.ways([{day:'2026-01-01',items:[v(53,8,0),v(40,-75,1),v(53,8,2),v(53.2,8,3)]}],{hidden:p=>p[0]===53.2})[0]
 assert.equal(w.path.filter(q=>q.hop).length,0);assert.equal(w.dots.length,2)
})

test('Lebensfilm: ein Jahr ganz ohne Wege bricht das Zeichnen nicht ab',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),ctx={module:{exports:{}},require:n=>require('./dist/'+n),cfg:{unit:'km'},num:n=>String(Math.round(n)),date:d=>d};vm.runInNewContext(fs.readFileSync('dist/lifefilm.js','utf8'),ctx);const L=ctx.module.exports
 const day=d=>{const t=Date.parse(d+'T08:00Z');return {day:d,items:[{kind:'track',m:2224,start:t,pts:Array.from({length:21},(_,i)=>[53+i*.001,8,t+i*6e4,null])}]}}
 const p=L.plan({ways:L.ways([day('2018-05-01'),day('2021-05-01'),day('2024-02-01')]),home:()=>[53,8],secs:35}),fills=new Set()
 const g=new Proxy({},{get:(o,k)=>k==='measureText'?t=>({width:String(t).length*8}):/^create.*Gradient/.test(k)?()=>({addColorStop(){}}):()=>{},set:(o,k,v)=>{if(k==='fillStyle')fills.add(v);return true}}),paint=L.painter(p,{})
 for(let t=0;t<=p.secs;t+=.5)paint(g,390,844,t,14)
 assert.ok(![...fills].some(f=>/NaN|undefined/.test(f)))
})

test('Relief: Wasser nur als große Fläche, kleine Senken unter 0 m bleiben Land',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),ctx={window:{},document:{addEventListener(){}},addEventListener(){},matchMedia:()=>({matches:false,addEventListener(){}}),console};vm.runInNewContext(fs.readFileSync('dist/scene3d.js','utf8')+'\n;globalThis.out=Scene3D',ctx);const {sea}=ctx.out,N=50
 const land=new Float32Array(N*N).fill(4);for(const k of [60,61,777,1500])land[k]=-3;assert.equal(sea(land,N),null,'Senken an Land')
 const coast=land.slice();for(let y=0;y<N;y++)for(let x=40;x<N;x++)coast[y*N+x]=0;const wet=sea(coast,N);assert.equal(wet.reduce((a,b)=>a+b,0),500);assert.equal(wet[61],0);assert.equal(wet[45],1)
})

test('Regenradar: Farben werden zu Stufen, Grau und Rand zählen als unbekannt', () => {
 const R = require('./dist/radar.js')
 assert.equal(R.level(0x33, 0xff, 0xff, 255), 1); assert.equal(R.level(0x01, 0x99, 0x35, 255), 3); assert.equal(R.level(0x66, 0, 0xcb, 255), 14)
 assert.equal(R.level(255, 255, 255, 0), 0); assert.equal(R.level(126, 126, 126, 77), R.NONE); assert.equal(R.level(251, 0, 255, 234), R.NONE)
 const { v, wet } = R.decode(Uint8ClampedArray.from([255, 255, 255, 0, 0xff, 0xff, 1, 255, 126, 126, 126, 77]))
 assert.deepEqual([...v], [0, 112, 255]); assert.equal(wet, 1)
 assert.deepEqual(R.strikes([0, 0, 0, 0, 0xdf, 0xfc, 0x26, 255, 125, 125, 125, 255, 0, 0, 0, 255], 2), [[1, 0]])
})
test('Regenradar: Zugrichtung und Tempo stimmen, Zwischenbild liegt auf halbem Weg', () => {
 const R = require('./dist/radar.js'), w = 120, h = 100, blob = (cx, cy) => { const v = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (Math.hypot(x - cx, (y - cy) * 1.4) < 12) v[y * w + x] = 96; return v }
 const A = blob(50, 50), B = blob(58, 46)
 assert.deepEqual(R.flow(A, B, w, h, 16), [8, -4]); assert.equal(R.flow(new Uint8Array(w * h), B, w, h, 16), null)
 const m = R.motion([8, 0], 6e5, 53, 1600); assert.equal(m.to, 'Osten'); assert.equal(m.kmh, 45); assert.equal(R.motion([0, 5], 6e5, 53, 1600).to, 'Süden')
 const out = new Uint32Array(w * h); R.paint(out, w, A, B, .5, [8, -4], w, h, 1)
 assert.ok(out[48 * w + 54] >>> 24 > 150); assert.equal(out[48 * w + 54 - 14], 0); assert.equal(out[48 * w + 54 + 14], 0)
})
test('Regenradar: Klartext für Beginn, Ende, trocken und außer Reichweite', () => {
 const R = require('./dist/radar.js'), now = Date.UTC(2026, 11, 28, 18, 33), t0 = Date.UTC(2026, 11, 28, 18, 30), list = l => l.map((l, i) => ({ t: t0 + i * 6e5, l }))
 assert.equal(R.outlook(list([0, 0, 0, 3, 4, 0]), now), 'Leichter Regen in etwa 25 Min')
 assert.equal(R.outlook(list([3, 3, 0, 0]), now), 'Leichter Regen, endet in etwa 15 Min')
 assert.equal(R.outlook(list(Array(13).fill(0)), now), 'Trocken für die nächsten 2 Std')
 assert.match(R.outlook(list(Array(13).fill(8)), now), /^Mäßiger Regen, noch über 1 Std 55 Min$/)
 assert.equal(R.outlook(list([-1, -1]), now), 'Hier misst das Radar nicht')
})
test('Regenradar: ein Bild je Zeitpunkt, Umgebung bleibt beim Schwenken gleich', () => {
 const R = require('./dist/radar.js'), a = R.frame(8, 53, 11, 900), u = new URL(R.url('Niederschlagsradar', a, Date.UTC(2026, 11, 28, 18, 30)))
 assert.equal(R.frame(8.05, 53.02, 13, 900).key, a.key); assert.equal(R.frame(10, 51, 6, 900).key, 'de')
 assert.equal(u.host, 'maps.dwd.de'); assert.equal(u.searchParams.get('time'), '2026-12-28T18:30:00.000Z')
 const [x0, y0, x1, y1] = u.searchParams.get('bbox').split(',').map(Number); assert.equal((x1 - x0) / 1600, 320); assert.equal((y1 - y0) / 1600, 320)
 for (const [lon, lat] of [[8, 53], [6.1, 50.8], [14.9, 51.2], [11, 47.5]]) { const f = R.frame(lon, lat, 10, 900), x = lon * Math.PI / 180 * 6378137, y = 6378137 * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)); assert.ok(x - f.x > 19e4 && f.x + 512e3 - x > 19e4 && f.y - y > 19e4 && y - f.y + 512e3 > 19e4) }
})

test('Regenradar weltweit: Ausschnitt, Bilder und Arten', () => {
 const R = require('./dist/radar.js'), src = (...a) => R.frame(...a).src
 assert.equal(src(8, 53, 11, 900, true, true), 'de'); assert.equal(src(2.35, 48.85, 10, 900, true, true), 'eu'); assert.equal(src(151, -34, 10, 900, true, true), 'world'); assert.equal(src(2.35, 48.85, 10, 900, false, true), 'world')
 assert.equal(R.frame(-122, 47, 10, 900, true, true).w, 576, 'USA mit feinerem Radar'); assert.equal(R.frame(0, 20, 1, 900, true, true).key, 'ww'); assert.equal(src(8, 53, 11, 900, true, true, true), 'past')
 // Fidschi: Der Ausschnitt reicht über die Datumsgrenze, die Mitte liegt darin.
 const f = R.frame(179.9, -17, 10, 900, true, true), X = 179.9 * Math.PI / 180 * 6378137; assert.ok(X > f.x + f.w * f.px / 4 && X < f.x + f.w * f.px * .75)
 const b = { x: 0, y: 40, w: 4, h: 4, px: 10 }, v = new Uint8Array(16).fill(R.NONE), k = new Uint8Array(16), px = (...l) => l.flatMap(q => [q, q, q, 255])
 assert.equal(R.stamp(b, v, k, px(5 | 3 << 4 | 128, 0, 15, 2), 2, 2, 0, 40, 10), 2)
 assert.deepEqual([...v.slice(0, 6)], [80, 0, R.NONE, R.NONE, R.NONE, 32]); assert.equal(k[0], 3 | R.SAT); assert.equal(k[5], 0)
 R.stamp(b, v, k, px(7), 1, 1, 0, 40, 40, true); assert.equal(v[0], 80, 'Messung bleibt'); assert.equal(v[2], 112, 'Lücke gefüllt')
})
test('Regenradar: Vorhersage mischt Stunden, verschiebt Regen und behält die Art', () => {
 const R = require('./dist/radar.js'), A = { v: new Uint8Array(16), k: new Uint8Array(16) }, B = { v: new Uint8Array(16), k: new Uint8Array(16) }
 A.v[5] = 96; A.k[5] = 3; B.v[5] = 32; B.v[6] = 64
 const m = R.mix(A, B, .5); assert.equal(m.v[5], 64); assert.equal(m.k[5], 3); assert.equal(m.v[6], 32); assert.equal(m.k[6], 0)
 const s = R.shift(A, 4, 4, 1, 1); assert.equal(s.v[10], 96); assert.equal(s.k[10], 3); assert.equal(s.v[5], 0)
 assert.equal(R.spread(A.v, A.k, 4, 4)[10], 3, 'weicher Rand übernimmt die Art')
 const b = R.frame(151, -34, 10, 900, true, true), g = R.cells(b), n = R.needs(g), t = new Map(n.map(i => [i, Uint8Array.from({ length: 362 * 181 * 4 }, (_, q) => q < 181 * 181 * 4 ? 80 : 3)])), f = R.model(b, g, t)
 assert.ok(n.every(i => i >= 0 && i < 32)); assert.ok(f.v.every(x => x === 80) && f.k.every(x => x === 3))
 assert.equal(R.amount(3, 3), 'leichter Schneefall'); assert.equal(R.amount(8, 0), 'mäßiger Regen'); assert.equal(R.amount(6, 5), 'Hagel')
 const now = Date.UTC(2026, 11, 28, 18, 33); assert.equal(R.outlook([{ t: now, l: 0 }, { t: now + 15e5, l: 5, k: 3 }, { t: now + 2e6, l: 5, k: 3 }], now), 'Mäßiger Schneefall in etwa 25 Min')
})
test('Regenradar: eigene Bilder werden ohne Zeichenfläche gelesen, einzelne Artpunkte beruhigt', async () => {
 const R = require('./dist/radar.js'), { deflateSync, crc32 } = require('node:zlib'), part = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length); b.write(t, 4, 'latin1'); d.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + d.length)), 8 + d.length); return b }
 const file = (type, rows) => { const head = Buffer.alloc(13); head.writeUInt32BE(3); head.writeUInt32BE(2, 4); head[8] = 8; head[9] = type; const b = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', head), part('IDAT', deflateSync(Buffer.from(rows))), part('IEND', Buffer.alloc(0))]); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }
 const q = await R.gray(file(0, [0, 1, 2, 183, 0, 15, 0, 255])); assert.deepEqual([q.w, q.h], [3, 2]); assert.deepEqual([...q.d].filter((_, i) => i % 4 === 0), [1, 2, 183, 15, 0, 255])
 assert.equal(await R.gray(file(0, [1, 1, 2, 3, 0, 1, 1, 1])), null, 'gefilterte Zeilen'); assert.equal(await R.gray(file(2, [0, 1, 2, 3, 0, 1, 1, 1])), null, 'Farbbild')
 const v = new Uint8Array(49).fill(64), k = new Uint8Array(49); k[24] = 1; k[10] = 5; const c = R.calm(v, k, 7, 7); assert.equal(c[24], 0, 'einzelner Punkt'); assert.equal(c[10], 5, 'Hagel bleibt')
 for (let y = 0; y < 7; y++) for (let x = 4; x < 7; x++) k[y * 7 + x] = 3; assert.equal(R.calm(v, k, 7, 7)[25], 3, 'Fläche bleibt')
 const W = 40, vv = new Uint8Array(W * W).fill(80), kw = new Uint8Array(W * W); for (let i = 0; i < W * W; i++) if (i % W >= 20) kw[i] = 3
 const two = new Uint32Array(W * W * 4); R.paint(two, W * 2, vv, vv, 0, [0, 0], W, W, 2, kw); const row = x => { const p = two[40 * W * 2 + x]; return [p & 255, p >>> 8 & 255, p >>> 16 & 255] }, L = row(36), M = row(39), N = row(44)
 assert.ok(M[2] > Math.min(L[2], N[2]) && M[2] < Math.max(L[2], N[2]), 'weicher Übergang ' + [L, M, N])
})
test('Wetterwarnungen: lesen, Ort, Reihenfolge, Höhenlage und Klartext', () => {
 const W = require('./dist/warn.js'), now = new Date(2026, 11, 28, 19).getTime(), iso = h => new Date(now + h * 36e5).toISOString()
 const box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d], [a, b]], f = (EVENT, SEVERITY, a, b, o = {}, polys = [[box(8, 52, 9, 53), box(8.4, 52.4, 8.6, 52.6)]]) => ({ properties: { IDENTIFIER: EVENT + a, EVENT, SEVERITY, STATUS: 'Actual', MSGTYPE: 'Alert', ONSET: iso(a), EXPIRES: b == null ? null : iso(b), ALTITUDE: 0, CEILING: 9842.5197, ...o }, geometry: { type: 'MultiPolygon', coordinates: polys } })
 const l = W.read({ features: [f('WINDBÖEN', 'Minor', -1, 3), f('WINDBÖEN', 'Minor', -1, 3), f('SCHWERE STURMBÖEN', 'Severe', -1, 3, { ALTITUDE: 1968.50394 }), f('SCHWERES GEWITTER mit ORKANBÖEN und HEFTIGEM STARKREGEN', 'Severe', 4, 9), f('FROST', 'Minor', -5, -1), f('TEST', 'Extreme', -1, 3, { STATUS: 'Test' }), f('GLÄTTE', 'Extreme', -1, 3, { MSGTYPE: 'Cancel' }), f('BÖEN', 'Minor', -1, null, {}, [[box(2, 54, 3, 55)]])] })
 assert.equal(l.length, 6)
 const h = W.at(l, 8.2, 52.2, now)
 assert.deepEqual(h.map(w => w.event), ['Schweres Gewitter mit Orkanböen und heftigem Starkregen', 'Windböen', 'Schwere Sturmböen'])
 assert.deepEqual(h.map(w => w.level), [3, 1, 3]); assert.equal(h[2].low, 600); assert.equal(W.height(h[2]), 'nur über 600 m'); assert.equal(W.height(h[1]), '')
 assert.equal(W.at(l, 8.5, 52.5, now).length, 0, 'Loch in der Fläche'); assert.equal(W.at(l, 10, 52.5, now).length, 0)
 assert.equal(W.span(h[1], now), 'bis 22 Uhr'); assert.equal(W.span(h[0], now), 'ab 23 Uhr bis morgen 4 Uhr'); assert.equal(W.span(l[5], now), 'bis auf Weiteres')
 assert.equal(W.clock(now + 5 * 36e5, now, true), '24 Uhr'); assert.equal(W.clock(now + 5 * 36e5, now), 'morgen 0 Uhr')
 assert.equal(W.touches(l[0], [8.45, 52.45, 8.55, 52.55]), false); assert.equal(W.touches(l[0], [8.1, 52.1, 8.2, 52.2]), true); assert.equal(W.touches(l[0], [7, 51, 10, 54]), true)
 assert.deepEqual(W.shapes(l, now).features.map(q => q.properties.a), [1, 1, .5, .5, 1])
 const v = W.read({ features: [f('VORABINFORMATION SCHWERES GEWITTER', 'Severe', 1, 5)] })[0]; assert.equal(v.early, true); assert.equal(v.event, 'Schweres Gewitter')
 assert.throws(() => W.read({}))
})

test('Gewässer: Flächen aus Vektorkacheln lesen, Tunnel, Linien und andere Ebenen bleiben draußen',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),ctx={TextDecoder};vm.runInNewContext(fs.readFileSync('dist/terrain.js','utf8')+'\n;globalThis.out=DEM',ctx);const {shapes}=ctx.out
 const int=v=>{const o=[];do{o.push(v%128+(v>127?128:0));v=Math.floor(v/128)}while(v);return o},len=(n,b)=>[...int(n*8+2),...int(b.length),...b],num=(n,v)=>[...int(n*8),...int(v)],str=(n,s)=>len(n,[...Buffer.from(s)]),zig=v=>int(v<0?-v*2-1:v*2)
 // Quadrat mit Loch: (0,0) (10,0) (10,10) (0,10), innen ab (2,2)
 const geo=[...int(9),...zig(0),...zig(0),...int(26),...zig(10),...zig(0),...zig(0),...zig(10),...zig(-10),...zig(0),...int(15),...int(9),...zig(2),...zig(-8),...int(18),...zig(3),...zig(0),...zig(0),...zig(3),...int(15)]
 const feature=(type,tags=[])=>len(2,[...len(2,tags),...num(3,type),...len(4,geo)]),layer=(name,...f)=>len(3,[...str(1,name),...f.flat(),...str(3,'brunnel'),...len(4,str(1,'tunnel')),...num(5,512)])
 const r=shapes(Uint8Array.from([...layer('landcover',feature(3)),...layer('water',feature(3),feature(3,[0,0]),feature(2))]).buffer)
 assert.equal(r.extent,512);assert.equal(r.shapes.length,1);assert.deepEqual(JSON.parse(JSON.stringify(r.shapes[0])),[[0,0,10,0,10,10,0,10],[2,2,5,2,5,5]])
 assert.equal(shapes(new ArrayBuffer(0)).shapes.length,0)
 // Eigenschaften und Punkte: ein Ort mit Rang (Zahl), dazu die Auswahl der Namen
 const spot=len(2,[...len(2,[0,0,1,1]),...num(3,1),...len(4,[...int(9),...zig(7),...zig(3)])]),place=len(3,[...str(1,'place'),...spot,...str(3,'name'),...str(3,'rank'),...len(4,str(1,'Oker')),...len(4,num(5,9))])
 const l=JSON.parse(JSON.stringify(ctx.out.layers(Uint8Array.from(place).buffer,['place'])));assert.deepEqual(l.place.list,[{type:1,tags:{name:'Oker',rank:9},parts:[[7,3]]}])
 const N=ctx.out.names([{text:'Oker',c:'lake',rank:.8},{text:'Oker',c:'lake',rank:.9},{text:'Goslar',c:'town',rank:2},...Array.from({length:30},(_,i)=>({text:'Dorf '+i,c:'town',rank:1}))])
 assert.equal(N[0].text,'Goslar');assert.equal(N.length,23);assert.equal(N.filter(f=>f.text==='Oker').length,1)
})

test('Konverter: GPX, KML und GeoJSON sind vollständig, ohne Luftlinien und nach Zeitraum gefiltert',async()=>{
 const V=require('./dist/convert.js'),fs=require('node:fs'),t0=Date.UTC(2026,4,4,8),line=(n,t,lat=53)=>Array.from({length:n},(_,i)=>[lat+i*.001,8,t+i*6e4,null])
 const gap=[...line(5,t0),...line(5,t0+36e5,54)],rows=[C.record('track',gap,'A & B','Google'),C.record('visit',[[53.1,8.1,t0,null]],'Café','Google'),C.record('activity',[[53,8,t0],[54,9,t0+1e6]],'Auto','Google',t0,t0+1e6)]
 for(let i=1;i<=450;i++)rows.push(C.record('track',line(3,t0+i*864e5),'T'+i,'Google'))
 const text=async(f,l=rows)=>{const r=await V.write(l,f);return {n:r.count,s:r.parts.join('')}}
 const g=await text('gpx');assert.equal(g.n,10+1+1350);assert.equal([...g.s.matchAll(/<trkpt /g)].length,1360);assert.equal([...g.s.matchAll(/<gpx /g)].length,1);assert.ok(g.s.endsWith('</trk></gpx>'))
 assert.ok(g.s.indexOf('<wpt ')<g.s.indexOf('<trk>'));assert.match(g.s,/<name>A &amp; B<\/name><trkseg>/);assert.equal([...g.s.split('</trk>')[0].matchAll(/<trkseg>/g)].length,2)
 const j=JSON.parse((await text('geojson')).s);assert.equal(j.features.length,452);assert.equal(j.features[0].geometry.type,'Point')
 const k=(await text('kml')).s;assert.equal([...k.matchAll(/<Placemark>/g)].length,452);assert.equal([...k.matchAll(/<Document>/g)].length,1);assert.ok(k.endsWith('</Document></kml>'))
 const day=V.pick(rows,'2026-05-05','2026-05-06');assert.equal(day.length,2);assert.equal(V.facts(rows).skipped,1);assert.equal(V.facts(day).days,2)
 for(const f of ['gpx','kml','geojson'])assert.equal((await V.write([],f)).count,0);assert.deepEqual(JSON.parse((await text('geojson',[])).s).features,[])
 assert.match((await V.write([C.record('visit',[[53.1,8.1,t0,null]],'Aufenthalt','Google')],'gpx',undefined,{Aufenthalt:'Stay'})).parts.join(''),/<name>Stay</)
 assert.ok(JSON.parse(fs.readFileSync('dist/beispiel-zeitachse.json','utf8')).semanticSegments.length>=7)
})
test('Ratgeber: gleiche Kopf- und Fußzeile, Bilder mit Maßen und Bildtext, eigenes Vorschaubild unter 300 KB',()=>{
 const fs=require('node:fs'),read=f=>fs.readFileSync('dist/'+f,'utf8'),pairs=[['google-zeitachse-exportieren.html','export-google-timeline.html'],['json-zu-gpx.html','google-timeline-to-gpx.html'],['gps-heatmap-3d.html','gps-heatmap-map.html']],guides=pairs.flat()
 // Der Sprachlink führt auf die passende Seite, sonst ist alles gleich.
 const norm=(h,t)=>h.match(new RegExp('<'+t+'[ >].*?</'+t+'>','s'))[0].replaceAll(' aria-current="page"','').replace(/<a href="[^"]+"( hreflang="\w+" lang=)/,'<a$1')
 for(const set of [[...pairs.map(p=>p[0]),'datenschutz.html','impressum.html','neuigkeiten.html'],[...pairs.map(p=>p[1]),'en.html','whats-new.html']])for(const t of ['header','footer'])assert.equal(new Set(set.map(f=>norm(read(f),t))).size,1,set[0]+' '+t)
 // hreflang gilt nur, wenn beide Seiten aufeinander zeigen.
 const url='https://lh2gpx.devroeber.de/',alts=h=>[...h.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map(m=>m[1]+' '+m[2]).sort()
 for(const [de,en] of pairs){for(const f of [de,en])assert.deepEqual(alts(read(f)),['de '+url+de,'en '+url+en,'x-default '+url+en].sort(),f);assert.ok(read(de).includes('<a href="'+en+'" hreflang="en"'));assert.ok(read(en).includes('<a href="'+de+'" hreflang="de"'));assert.match(read(en),/<html lang="en" data-lang-page="en"/)}
 for(const f of guides)for(const [tag] of read(f).matchAll(/<img [^>]+>/g)){assert.match(tag,/alt="[^"]{20,}"/);assert.match(tag,/width="\d+" height="\d+"/);assert.ok(fs.existsSync('dist/'+tag.match(/src="([^"]+)"/)[1]),tag)}
 const og=[...guides,'demo.html','tour.html','en.html'].map(f=>read(f).match(/property="og:image" content="https:\/\/lh2gpx\.devroeber\.de\/([^"]+)"/)[1]);assert.equal(new Set(og).size,og.length)
 for(const f of og){const b=fs.readFileSync('dist/'+f);assert.ok(b.length<300*1024,f);assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20)],[1200,630],f)}
})
test('GitHub führt jede Browserprüfung aus',()=>{
 const fs=require('node:fs'),ci=fs.readFileSync('.github/workflows/ci.yml','utf8'),scripts=require('./package.json').scripts
 const run=b=>[...ci.matchAll(/browser: (\w+), tests: ([\w ]+)\}/g)].filter(m=>m[1]===b).flatMap(m=>m[2].split(' ')).sort()
 const all=[...(scripts['test:browser']+scripts['test:layout']).matchAll(/tests\/(\w+)\.cjs/g)].map(m=>m[1]).sort()
 assert.deepEqual(run('chromium'),all)
 assert.deepEqual(run('webkit'),all.filter(t=>fs.readFileSync('tests/'+t+'.cjs','utf8').includes('LH2GPX_BROWSER')))
})
test('Englisch: jeder sichtbare Text steht im Wörterbuch', () => {
 const missing=[...require('./scripts/texts.cjs').collect()].filter(([t])=>!(t in require('./dist/lang-en.js')))
 assert.deepEqual(missing,[],'Englischen Text in dist/lang-en.js ergänzen (0 = bleibt gleich)')
 for(const [de,en] of Object.entries(require('./dist/lang-en.js')))if(en){const n=s=>s.split('{}').length;assert.ok(n(en)<=n(de),'Mehr Platzhalter als im Deutschen: '+de)}
})
test('Englisch: Übersetzung setzt Werte ein und lässt fremde Namen in Ruhe', () => {
 const vm=require('node:vm'),load=(search,saved,extra={})=>{const store=new Map(Object.entries(saved)),handlers={},c={URLSearchParams,URL,WeakMap,LANG_EN:require('./dist/lang-en.js'),MutationObserver:class{observe(){}},
  location:{search,href:'https://x.test/'+search},navigator:{language:'en-US'},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},
  document:{documentElement:{dataset:{},lang:'de'},querySelector:()=>null,readyState:'complete',...extra},addEventListener:(k,f)=>handlers[k]=f}
  c.window=c;vm.createContext(c);vm.runInContext(require('node:fs').readFileSync('dist/lang.js','utf8')+';this.out=Lang;this.n=(1234.5).toLocaleString("de-DE")',c);return c}
 const robot=load('',{}),de=load('',{'lh2gpx-lang':'de','lh2gpx-acct':'1'}),en=load('?lang=en',{})
 assert.equal(robot.out.lang,'de','Suchmaschinen mit englischem Browser sehen die deutsche Seite deutsch');assert.equal(robot.n,'1.234,5');assert.equal(robot.out.t('Karte'),'Karte')
 assert.equal(de.out.lang,'de');assert.equal(load('',{'lh2gpx-acct':'1'}).out.lang,'en');assert.equal(load('',{},{querySelector:()=>({})}).out.lang,'en','Seiten außerhalb der Suche folgen dem Browser')
 assert.equal(en.out.lang,'en');assert.equal(en.n,'1,234.5')
 for(const [a,b] of [['Karte','Map'],['  Karte ','  Map '],['Seite 2 von 9','Page 2 of 9'],['1.3 km auf 2 Wegen, 3 min in Bewegung, 1 Aufenthalt. Aufgezeichnet von 08:00 bis 09:03 Uhr.','1.3 km on 2 tracks, 3 min moving, 1 stay. Recorded from 08:00 to 09:03.'],
  ['Zu Fuß · 14:06','Walking · 14:06'],['Sylt, Nordsee, Juli 2025','Sylt, North Sea, July 2025'],['Heute vor fünf Jahren','Five years ago today'],['Haus und Garten','Haus und Garten'],['Tour ab Hamburg','Tour ab Hamburg'],['Wanderung im Harz','Wanderung im Harz']])assert.equal(en.out.t(a),b)
})
test('Kartenwerkzeuge: Farbreihen für Farbsehschwäche, Steilheit und Freiflug rechnen richtig', () => {
 const vm = require('node:vm'), fs = require('node:fs'), R = require('./dist/radar.js')
 // Rot-Grün-Schwäche nachgestellt (Viénot 1999): Benachbarte Regenstufen bleiben unterscheidbar, Regen und Starkregen deutlich.
 const lin = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
 const lab = c => {const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(c.slice(i, i + 2), 16))), m = .29275 * r + .70725 * g, k = -.02234 * r + .02234 * g + b
  const f = t => t > .008856 ? Math.cbrt(Math.max(0, t)) : 7.787 * t + 16 / 116, X = f((.4124 + .3576) * m / .95047 + .1805 * k / .95047), Y = f(.9278 * m + .0722 * k), Z = f(.1385 * m / 1.08883 + .9505 * k / 1.08883)
  return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]}
 const far = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]))
 assert.equal(R.SAFE.length, R.MM.length)
 for (let i = 1; i < 14; i++) assert.ok(far(R.SAFE[i - 1], R.SAFE[i]) > 5, 'Regenstufen ' + i + ': ' + far(R.SAFE[i - 1], R.SAFE[i]))
 assert.ok(far(R.SAFE[4], R.SAFE[9]) > 60)
 const dem = vm.runInNewContext(fs.readFileSync('dist/terrain.js', 'utf8') + ';DEM', {}), n = 8, h = new Float32Array(64)
 for (let i = 0; i < 64; i++) h[i] = (i % 8) * 10
 assert.ok([...dem.slopes(h, 10, 1, n)].every(v => Math.abs(v - 45) < .01), '10 m Anstieg auf 10 m sind 45°, auch am Rand')
 assert.ok([...dem.slopes(h.fill(7), 10, 2, n)].every(v => v === 0))
 for (let i = 1; i < 4; i++) assert.ok(lab(dem.STEEP[i - 1][1])[0] - lab(dem.STEEP[i][1])[0] > 12, 'Steilheit wird stufenweise dunkler')
 const ctx = {Lang: {lang: 'de', t: x => x}, eox: '', credits: '', addEventListener() {}}, X = vm.runInNewContext(fs.readFileSync('dist/maptools.js', 'utf8') + ';MapExtra', ctx)
 let cam = {lat: 53, lng: 8, zoom: 14, pitch: 60, bearing: 90}; const v = {}
 for (let i = 0; i < 60; i++) cam = X.step(cam, v, {go: 1}, 1 / 60, 800, false)
 assert.ok(cam.lng > 8.005 && Math.abs(cam.lat - 53) < 1e-6 && cam.zoom === 14, 'Blick nach Osten: vorwärts heißt nach Osten ' + JSON.stringify(cam))
 for (let i = 0; i < 200; i++) cam = X.step(cam, v, {}, 1 / 60, 800, false)
 assert.ok(Object.values(v).every(x => x === 0), 'läuft aus und steht dann')
 for (let i = 0; i < 900; i++) cam = X.step(cam, v, {up: -1, tilt: 1}, 1 / 60, 800, false)
 assert.equal(cam.zoom, 18); assert.equal(cam.pitch, 80)
 const w = X.read({query: {pages: [{title: 'Neustadt', extract: 'x', pageprops: {disambiguation: ''}}, {title: 'Rastede', extract: ' Ort. ', coordinates: [{lat: 53.24, lon: 8.2}]}, {title: 'Leer', missing: true}]}}, {lat: 53.25, lon: 8.2})
 assert.equal(w.length, 1); assert.equal(w[0].text, 'Ort.'); assert.ok(w[0].far > 1000 && w[0].far < 1200)
})
test('Schnellsuche: Datum, Zeitraum und Rang',()=>{
 const Q=require('./dist/quick.js'),now=new Date(2026,11,29)
 assert.deepEqual(Q.when('gestern',now),{from:'2026-12-28',to:'2026-12-28'})
 assert.deepEqual(Q.when('23.12.'),{md:'12-23'});assert.deepEqual(Q.when('3.1.25'),{from:'2025-01-03',to:'2025-01-03'});assert.deepEqual(Q.when('5. März 2024'),{from:'2024-03-05',to:'2024-03-05'})
 assert.deepEqual(Q.when('Juli 2025'),{from:'2025-07-01',to:'2025-07-31'});assert.deepEqual(Q.when('july'),{month:'07'});assert.deepEqual(Q.when('2025'),{from:'2025-01-01',to:'2025-12-31'})
 for(const s of ['31.02.2025','31.2.','13/2025','messen','','9999'])assert.equal(Q.when(s),null,s)
 assert.ok(Q.hits({md:'12-23'},'2024-12-23')&&!Q.hits({month:'07'},'2024-08-01'))
 assert.equal(Q.rank('mess','Messen'),4);assert.equal(Q.rank('hohe','Messen','Höhenprofil'),0);assert.equal(Q.rank('hoehe','Messen','Höhenprofil'),1);assert.equal(Q.rank('foto xyz','Kartenbild','foto'),0)
})

test('Karte: Start und Ziel an allen Wegen, nahe Enden werden ein Zeichen',()=>{
 const vm=require('node:vm'),fs=require('node:fs'),ctx={document:{documentElement:{dataset:{}}},matchMedia:()=>({matches:false}),navigator:{}};vm.runInNewContext(fs.readFileSync('dist/showmap.js','utf8')+'\n;globalThis.out=ShowMap',ctx)
 const f=ctx.out.marks([[[10,50],[10.0001,50]],[[11,51],[12,52]]]);const k=(f.features||f).map(x=>(x.properties||x).k).sort().join('')
 assert.equal(k,'bsz')
})

test('Sonnenstand: Mittag und Mitternacht, Mittsommer und Tag-Nacht-Gleiche',()=>{
 const C=require('./dist/core.js'),near=(a,b,d,t)=>assert.ok(Math.abs(a-b)<d,t+': '+a+' statt '+b)
 // Oldenburg (53,14° N, 8,21° O), 21.06.2026: Sonnenhöchststand gegen 11:29 UTC bei etwa 60,3°, nachts knapp unter dem Horizont im Norden
 const noon=C.sun(Date.UTC(2026,5,21,11,29),53.14,8.21),night=C.sun(Date.UTC(2026,5,21,23,29),53.14,8.21)
 near(noon.alt,60.3,.5,'Höhe mittags');near(noon.az,180,2,'Richtung mittags');near(night.alt,-13.4,.6,'Höhe nachts');assert.ok(Math.min(night.az,360-night.az)<3,'nachts im Norden')
 near(C.sun(Date.UTC(2026,5,21,5),53.14,8.21).az,75,12,'morgens im Osten')
 const [lat,lon]=C.overhead(Date.UTC(2026,2,20,12));near(lat,0,.5,'Tag-Nacht-Gleiche');near(lon,2,3,'mittags über Greenwich');near(C.overhead(Date.UTC(2026,5,21,0))[0],23.4,.2,'Mittsommer')
 for(const h of [0,5,11,18]){const t=Date.UTC(2026,8,3,h),p=C.overhead(t);assert.ok(Math.abs(p[1])<=180);near(C.sun(t,p[0],p[1]).alt,90,.2,'senkrecht')}
})
test('Landingpage zeigt alle Seiten der App, jede Kachel und jedes Kapitel führt zu einer echten Funktion',()=>{
 // Schlägt das hier fehl, kam eine Seite oder Funktion dazu: Landingpage nachziehen (Anleitung oben in dist/landing-app.js).
 const fs=require('node:fs'),read=f=>fs.readFileSync('dist/'+f,'utf8'),html=read('index.html'),app=read('landing-app.js')
 const pages=[...read('web.js').match(/const TITLES=\{([^}]+)\}/)[1].matchAll(/(\w+):/g)].map(m=>m[1]).filter(p=>p!=='mehr'),tabs=[...html.matchAll(/role="tab"[^>]*data-tab="(\w+)"/g)].map(m=>m[1])
 for(const p of pages){assert.ok(tabs.includes(p),'Reiter fehlt in index.html: '+p);assert.match(app,new RegExp('PAGES=\\[[^\\]]*\''+p+'\''),'Seite fehlt in landing-app.js: '+p)}
 const go=[...html.matchAll(/data-lp-app="(\w+):([^"]*)"/g)];assert.ok(go.length>=16)
 for(const [,tab,name] of go){assert.ok(tabs.includes(tab),tab);assert.ok(app.includes("'"+name+"'"),'Funktion fehlt: '+name)}
 const shots=[...html.matchAll(/src="(lp-app-\w+\.webp)"/g)].map(m=>m[1]);assert.ok(shots.length>=8);assert.deepEqual([...read('en.html').matchAll(/src="(lp-app-\w+\.webp)"/g)].map(m=>m[1]),shots,'Deutsche und englische Startseite zeigen dieselben Kacheln')
 for(const f of shots){assert.ok(fs.statSync('dist/'+f).size<200*1024,f);assert.ok(fs.readFileSync('scripts/landing-shots.cjs','utf8').includes("['"+f.slice(7,-5)+"'"),f)}
})
test('Landingpage: Titel, Beschreibung und Überschriften für Suchmaschinen bleiben fest',()=>{
 const html=require('node:fs').readFileSync('dist/index.html','utf8'),land=html.slice(html.indexOf('<div id="landing">'),html.indexOf('</footer>')),text=s=>s.replace(/<[^>]+>/g,'').trim()
 assert.equal(html.match(/<title>(.*?)<\/title>/)[1],'LH2GPX · Google-Zeitachse retten, Wege in 3D erleben')
 assert.deepEqual([...land.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map(m=>text(m[1])),['Deine Wege. Für immer auf deiner Karte.'])
 assert.deepEqual([...land.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)].map(m=>text(m[1])).sort(),['Deine Zeitachse, gerettet','Jeder Tag als Film','Wo du wirklich lebst','Jeder Kilometer zählt','Deine Stadt in echtem 3D','Gestochen scharf von oben','Der Harz aus amtlicher Vermessung','Einmal um die Welt, bei jedem Wetter','Dein Jahr auf dem Globus','Das ist die echte App','Teste deine eigene Datei',"So geht's in 3 Schritten",'LH2GPX für iPhone','Deine Daten bleiben deine','Bereit für deine Karte?','Fragen und Antworten'].sort())
})
test('Silvesterfeuerwerk: nur am 31.12. und 1.1., richtiges Jahr, um Mitternacht am meisten',()=>{
 const F=require('./dist/fireworks.js'),d=(...a)=>new Date(...a)
 assert.deepEqual([d(2026,11,30,23,59),d(2026,11,31),d(2027,0,1,23,59),d(2027,0,2)].map(F.isDay),[false,true,true,false])
 assert.equal(F.year(d(2026,11,31,12)),2027);assert.equal(F.year(d(2027,0,1)),2027)
 assert.equal(F.power(d(2027,0,1,0,5)),1);assert.ok(F.power(d(2026,11,31,12))<F.power(d(2026,11,31,20)))
})

test('GPS-Zittern im Stillstand ist keine Strecke, langsames Gehen schon',()=>{
 const E=require('./dist/engine.js'),t0=Date.UTC(2024,5,2,10),at=(x,y,s)=>[53+y/111195,8+x/66919,t0+s*1000,null]
 const sofa=Array.from({length:67},(_,i)=>at(8*Math.sin(i*2.1),8*Math.cos(i*1.3),i*10)),walk=Array.from({length:30},(_,i)=>at((i+1)*10+20,0,(67+i)*10))
 const rec=pts=>({kind:'track',pts}),m=pts=>E.metrics(rec(pts)).m
 assert.equal(m(sofa),0);assert.equal(E.metrics(rec(sofa)).moving,0)
 const both=m([...sofa,...walk]);assert.ok(both>300&&both<335,'danach zählt der Weg ab dort: '+both)
 assert.equal(Math.round(E.timeline([...sofa,...walk]).d.at(-1)),Math.round(both))
 const stroll=m(Array.from({length:121},(_,i)=>at(i*2.8,0,i*10)));assert.ok(stroll>330&&stroll<342,'1 km/h: '+stroll)
 const light=m(Array.from({length:13},(_,i)=>at(i%2*5,0,i*10)));assert.ok(light>59&&light<61,'zwei Minuten: '+light)
 // Ohne Uhrzeit gibt es keinen Stillstand
 assert.ok(m(sofa.map(p=>[p[0],p[1],null,null]))>500)
})
test('Live-Modus: Strecke, Tempo, Richtung, Stillstand und Verlauf',()=>{
 const L=require('./dist/livetrack.js'),at=(x,y,s,h=null)=>[53+y/111195,8+x/111195/Math.cos(53*Math.PI/180),1e12+s*1e3,h]
 const legs=[];assert.equal(L.add(legs,[at(0,0,0,5),at(50,0,10,8),at(50,0,10,8),at(40,0,5)]),2) // doppelte und ältere Punkte zählen nicht
 L.add(legs,[at(100,0,20,7),at(150,0,30,9)]);let s=L.series(legs)
 assert.ok(Math.abs(s.metres-150)<1&&Math.abs(s.v.at(-1)-5)<.05,'5 m/s');assert.equal(s.v[0],null);assert.equal(s.up,5);assert.equal(s.secs,30);assert.ok(Math.abs(L.heading(s)-90)<.5)
 // Nach mehr als fünf Minuten ohne Punkt: neuer Abschnitt, die Lücke zählt nicht
 L.add(legs,[at(150,2000,700),at(150,1900,720)]);s=L.series(legs);assert.equal(legs.length,2);assert.ok(Math.abs(s.metres-250)<1);assert.ok(Math.abs(L.heading(s)-180)<.5);assert.equal(L.standing(s),null)
 assert.ok(Math.abs(L.place(s,1e12+15e3).p[1]-at(75,0,0)[1])<1e-6);assert.equal(L.place(s,1e12+200e3).i,3);assert.deepEqual(L.place(s,1e12+200e3).p,legs[0].at(-1))
 // Vier Minuten Zittern am selben Ort: Tempo 0, steht seit dem Ankommen
 L.add(legs,Array.from({length:25},(_,i)=>at(150+i%2*6,1900,730+i*10)));s=L.series(legs);assert.equal(s.v.at(-1),0);assert.ok(Math.abs(s.metres-250)<1);assert.equal(L.standing(s),1e12+720e3)
 const ring=L.circle(53,8,100);assert.deepEqual(ring[0].map(v=>v.toFixed(9)),ring.at(-1).map(v=>v.toFixed(9)));assert.ok(Math.abs((ring[0][1]-53)*111195-100)<.1)
 assert.ok(Math.abs(L.bearing([0,179.9],[0,-179.9])-90)<.1)
})
test('Version: eine Quelle, alle Stellen und beide Seiten stimmen, Protokoll ist lückenlos',()=>{
 const fs=require('node:fs'),V=require('./scripts/version.cjs'),list=V.validate(require('./releases.json')),log=fs.readFileSync('CHANGELOG.md','utf8')
 for(const [f,s] of V.outputs(list))assert.ok(fs.readFileSync(f,'utf8')===s,f+': node scripts/version.cjs ausführen')
 const numbered=[...log.matchAll(/^## (\d+\.\d+\.\d+) · (\d\d)\.(\d\d)\.(\d{4}) · /gm)].map(m=>[m[1],m[4]+'-'+m[3]+'-'+m[2]])
 assert.deepEqual(numbered,list.filter(r=>!r.version.includes('-')).map(r=>[r.version,r.datum]))
 const first=log.match(/^## .*$/m)[0];assert.ok(first.startsWith('## '+list[0].version+' · '),'oberster Abschnitt ist die aktuelle Version')
 assert.ok(V.compare('2.10.0','2.9.9')>0&&V.compare('1.0.0','1.0.0-beta.2')>0&&V.compare('1.0.0','1.0.0')===0)
 const r={version:'1.0.0',datum:'2027-01-01',de:'a',en:'b',punkte:[{art:'neu',de:'a',en:'b'}]}
 assert.throws(()=>V.validate([r,r]),/neuer sein/);assert.throws(()=>V.validate([{...r,en:''}]),/Englisch/);assert.throws(()=>V.validate([{...r,punkte:[{art:'x',de:'a',en:'b'}]}]),/art/)
})
test('Karte ohne WebGL: Ausschnitt, Kacheln und Antippen stimmen',()=>{
 const F=require('./dist/flatmap.js'),p=(a,b)=>[F.x(b),F.y(a)]
 assert.ok(Math.abs(F.x(0)-.5)<1e-12&&Math.abs(F.y(0)-.5)<1e-12&&Math.abs(F.y(85.0511))<1e-4)
 const pts=[p(53,8),p(53.2,8.4)],v=F.fit(pts,400,600),k=256*2**v.z,at=q=>[(q[0]-v.x)*k+200,(q[1]-v.y)*k+300]
 for(const q of pts){const [x,y]=at(q);assert.ok(x>=39.9&&x<=360.1&&y>=39.9&&y<=560.1)}
 assert.equal(F.fit([pts[0]],400,600).z,16);assert.equal(F.fit([],400,600).z,5)
 const t=F.tiles(v,400,600);assert.ok(Math.min(...t.map(a=>a[3]))<=0&&Math.max(...t.map(a=>a[3]+a[5]))>=400&&Math.max(...t.map(a=>a[4]+a[5]))>=600);assert.ok(t.length<20)
 assert.ok(F.tiles({x:.001,y:.5,z:3},600,400).every(a=>a[1]>=0&&a[1]<8),'Datumsgrenze')
 const w={pts};assert.equal(F.hit([w],200,300,at),w);assert.equal(F.hit([w],60,60,at),null)
})
