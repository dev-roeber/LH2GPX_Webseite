'use strict'
importScripts('core.js','engine.js')
// Read only the blocks needed for the current byte range, including ZIP slices.
function localSource(meta,read){
 const {name,size,blockSize}=meta
 function part(start,end){return {name,size:end-start,slice(a=0,b=end-start){return part(start+Math.min(end-start,Math.max(0,a)),start+Math.min(end-start,Math.max(a,b)))},stream(){let offset=start;return new ReadableStream({async pull(controller){if(offset>=end){controller.close();return}const index=Math.floor(offset/blockSize),base=index*blockSize,block=await read(index);if(!(block instanceof ArrayBuffer)||block.byteLength!==Math.min(blockSize,size-base))throw Error('Quelldateiblock fehlt oder ist unvollständig.');const last=Math.min(end,base+block.byteLength);controller.enqueue(new Uint8Array(block,offset-base,last-offset));offset=last}})},async arrayBuffer(){return new Response(this.stream()).arrayBuffer()}}}
 return part(0,size)
}
async function openSource(meta){
 const db=await new Promise((ok,no)=>{const req=indexedDB.open('lh2gpx-web-v1');req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error);req.onupgradeneeded=()=>{req.transaction.abort();no(Error('Lokaler Importspeicher fehlt.'))}})
 db.onversionchange=()=>db.close()
 return {file:localSource(meta,n=>new Promise((ok,no)=>{const tx=db.transaction('journal'),r=tx.objectStore('journal').get('source/'+meta.job+'/'+meta.index+'/'+n);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);tx.onabort=()=>no(tx.error||Error('Quelldateiblock nicht lesbar.'))})),close:()=>db.close()}
}
async function unpack(file,which){
 const tail=new DataView(await file.slice(Math.max(0,file.size-65557)).arrayBuffer())
 let i=tail.byteLength-22
 while(i>=0&&tail.getUint32(i,true)!==0x06054b50)i--
 if(i<0)throw Error('ZIP-Verzeichnis fehlt.')
 const n=tail.getUint16(i+10,true),offset=tail.getUint32(i+16,true),size=tail.getUint32(i+12,true)
 if(n===0xffff||offset===0xffffffff||size===0xffffffff)throw Error('ZIP64 wird nicht unterstützt.')
 if(size>8e6||offset+size>file.size)throw Error('ZIP zu groß oder ungültig.')
 const c=new DataView(await file.slice(offset,offset+size).arrayBuffer())
 let entries=[],p=0
 for(let k=0;k<n;k++){
  if(p+46>c.byteLength||c.getUint32(p,true)!==0x02014b50)throw Error('Ungültiges ZIP.')
  const len=c.getUint16(p+28,true),extra=c.getUint16(p+30,true),comment=c.getUint16(p+32,true)
  if(p+46+len+extra+comment>c.byteLength)throw Error('Ungültiges ZIP.')
  const name=new TextDecoder().decode(new Uint8Array(c.buffer,p+46,len))
  if(/\.json$/i.test(name)&&!name.startsWith('__MACOSX'))entries.push({name,off:c.getUint32(p+42,true),method:c.getUint16(p+10,true),len:c.getUint32(p+20,true),out:c.getUint32(p+24,true),crc:c.getUint32(p+16,true),flags:c.getUint16(p+8,true)})
  p+=46+len+extra+comment
 }
 const selected=entries.filter(a=>/records|timeline|location history|standortverlauf|semanticsegments|20[0-9][0-9]_[a-z]+/i.test(a.name))
 const choices=selected.length?selected:entries
 if(!choices.length)throw Error('Keine JSON-Datei im ZIP.')
 if(which===undefined)return choices.map(a=>a.name)
 const a=choices[which]
 if(a.flags&1||![0,8].includes(a.method)||a.out>536870912)throw Error('ZIP verschlüsselt, zu groß oder unbekannte Kompression.')
 if(a.off+30>file.size)throw Error('Ungültiges ZIP.')
 const h=new DataView(await file.slice(a.off,a.off+30).arrayBuffer())
 if(h.getUint32(0,true)!==0x04034b50)throw Error('Ungültiges ZIP.')
 const start=a.off+30+h.getUint16(26,true)+h.getUint16(28,true)
 if(start+a.len>file.size)throw Error('Ungültiges ZIP.')
 let stream=file.slice(start,start+a.len).stream()
 if(a.method)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
 const table=Uint32Array.from({length:256},(_,v)=>{for(let j=0;j<8;j++)v=v&1?(v>>>1)^0xedb88320:v>>>1;return v})
 let sum=0,crc=-1
 return {size:a.out,stream:stream.pipeThrough(new TransformStream({transform(chunk,ctrl){
  sum+=chunk.length;if(sum>a.out)throw Error('ZIP-Größe ungültig.')
  for(const b of chunk)crc=(crc>>>8)^table[(crc^b)&255]
  ctrl.enqueue(chunk)
 },flush(){if(sum!==a.out||((crc^-1)>>>0)!==a.crc)throw Error('ZIP-Prüfsumme falsch.')}}))}
}
// Validate the full JSON grammar incrementally, not just extracted objects.
// Keep only one recognized array object in memory; no whole-file JSON.parse.
async function scan(stream,size,emit,checkpoint){
 const reader=stream.pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
 const known=new Set(['semanticSegments','timelineObjects','locations','locationHistory','timelinePaths','rawSignals','visits','activities'])
 const stack=[];let root=0,found=false,cap=null,capDepth=0,capSize=0,read=0,lex='',buf='',escaped=false
 const error=()=>{throw Error('Ungültige JSON-Struktur oder unvollständige Datei.')}
 function token(t,kind){
  const parent=stack.at(-1)
  if(kind==='{'&&parent?.type==='array'&&parent.target&&!cap){cap=[];capDepth=stack.length+1;capSize=0}
  if(cap){capSize+=t.length;if(capSize>33554432)throw Error('Einzeleintrag größer als 32 MB.');cap.push(t)}
  if(kind==='}'||kind===']'){
   if(!parent||parent.type!==(kind==='}'?'object':'array')||!['first','end'].includes(parent.state))error()
   const depth=stack.length;stack.pop()
   if(cap&&depth===capDepth){emit(JSON.parse(cap.join('')));cap=null}
   return
  }
  if(kind===','){if(!parent||parent.state!=='end')error();parent.state=parent.type==='object'?'key':'value';return}
  if(kind===':'){if(parent?.type!=='object'||parent.state!=='colon')error();parent.state='value';return}
  if(parent?.type==='object'&&['first','key'].includes(parent.state)){
   if(kind!=='string')error();parent.key=JSON.parse(t);parent.state='colon';return
  }
  if(parent){if(parent.state!=='value'&&!(parent.type==='array'&&parent.state==='first'))error();if(parent.target&&kind!=='{')error();parent.state='end'}
  else{if(root||!['{','['].includes(kind))error();root=1}
  if(kind==='{'||kind==='['){
   const target=kind==='['&&!cap&&(!parent||stack.length===1&&parent.type==='object'&&known.has(parent.key))
   if(target)found=true
   if(stack.length>=256)throw Error('JSON-Verschachtelung zu tief.')
   stack.push({type:kind==='{'?'object':'array',state:'first',target,key:''})
  }else if(kind==='primitive'){JSON.parse(t)}
  else if(kind!=='string')error()
 }
 function flush(){if(lex==='primitive'){token(buf,'primitive');buf='';lex=''}}
 try{
  for(;;){
   const chunk=await reader.read();if(chunk.done)break
   read+=chunk.value.length
   for(const c of chunk.value){
    if(lex==='string'){
     buf+=c
     if(buf.length>33554432)throw Error('JSON-String zu groß.')
     if(escaped)escaped=false
     else if(c==='\\')escaped=true
     else if(c==='"'){JSON.parse(buf);token(buf,'string');buf='';lex=''}
     continue
    }
    if(lex==='primitive'){
     if(!/[\s,}\]:\[{"]/.test(c)){buf+=c;if(buf.length>1024)error();continue}
     flush()
    }
    if(/[\x20\t\r\n]/.test(c))continue
    if('{}[],:'.includes(c)){token(c,c);continue}
    if(c==='"'){lex='string';buf=c;continue}
    if(/[-0-9tfn]/.test(c)){lex='primitive';buf=c;continue}
    error()
   }
   await checkpoint(Math.min(.99,read/size))
  }
  flush();if(lex||stack.length||!root||cap)error()
  return found
 }finally{reader.releaseLock()}
}

let ack
onmessage=async({data})=>{
 if(data.ack){ack?.(data.profile);return}
 let {file,skip=0}=data,source=null
 let profile=data.profile,sequence=0,group=[],bridgePoint=false,batch=[],points=0,ignored=0,meta=0,raw=0,last=0,unsupported={},entries=0
 function enqueue(r){
  if(!r||++sequence<=skip)return
  batch.push(Engine.metrics(r));points+=r.pts.length
 }
 function finishGroup(){
  if(!group.length)return
  const row=Core.record(group.length===1?'visit':'track',group,'Standortverlauf','Google')
  row.bridgePoint=bridgePoint;bridgePoint=false;enqueue(row)
  group=[]
 }
 function receive(o){
  raw++
  if(!o||typeof o!=='object'){ignored++;return}
  let r=Core.google(o)
  if(Array.isArray(r)){
   const a=group.at(-1)
   if(a&&(Core.day(a[2])!==Core.day(r[2])||Engine.gap(a,r)))finishGroup()
   if(group.length>=5000){let bridge=group.at(-1);finishGroup();group=[bridge];bridgePoint=true}
   group.push(r)
  }else if(r){finishGroup();enqueue(r)}
  else if(o.timelineMemory||o.metadata)meta++
  else{ignored++;const key=Object.keys(o).slice(0,3).join(',').slice(0,90);if(Object.keys(unsupported).length<8)unsupported[key]=(unsupported[key]||0)+1}
 }
 async function checkpoint(progress,force=false){
  if(batch.length&&(force||points>=profile.points||batch.length>=profile.entries)){
   for(let i=0;i<batch.length;i+=40)await Promise.all(batch.slice(i,i+40).map(async r=>{r.id=await Core.hash(r)}))
   const wait=new Promise(resolve=>ack=resolve)
   postMessage({batch,sequence,progress,ignored,raw,meta,unsupported})
   profile=await wait;batch=[];points=0
  }else if(performance.now()-last>160){postMessage({progress,raw});last=performance.now()}
 }
 try{
  if(file?.kind==='chunk-source-v1'){source=await openSource(file);file=source.file}
  const zip=/\.zip$/i.test(file.name)
  const names=zip?await unpack(file):[file.name]
  entries=names.length
  for(let i=0;i<entries;i++){
   let source=zip?await unpack(file,i):{size:file.size,stream:file.stream()}
   const found=await scan(source.stream,source.size,receive,p=>checkpoint((i+p)/entries))
   if(!found){ignored++;unsupported['Unbekannte JSON-Struktur']=1}
   finishGroup()
  }
  await checkpoint(1,true)
  if(!sequence)throw Error('Keine verwertbaren Zeitachseneinträge gefunden.')
  postMessage({complete:true,sequence,raw,meta,ignored,unsupported,entries})
 }catch(e){postMessage({error:e.message,raw,ignored,unsupported})}finally{source?.close()}
}
