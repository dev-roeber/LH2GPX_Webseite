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
