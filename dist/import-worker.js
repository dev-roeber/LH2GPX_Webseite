'use strict'
importScripts('core.js')
async function unpack(file){
 const tail=new DataView(await file.slice(Math.max(0,file.size-65557)).arrayBuffer())
 let i=tail.byteLength-22
 while(i>=0&&tail.getUint32(i,true)!==0x06054b50)i--
 if(i<0)throw Error('ZIP-Verzeichnis fehlt.')
 const n=tail.getUint16(i+10,true),offset=tail.getUint32(i+16,true),size=tail.getUint32(i+12,true)
 if(size>8e6||offset+size>file.size)throw Error('ZIP zu groß oder ungültig.')
 const c=new DataView(await file.slice(offset,offset+size).arrayBuffer())
 let entries=[],p=0
 for(let k=0;k<n;k++){
  if(c.getUint32(p,true)!==0x02014b50)throw Error('Ungültiges ZIP.')
  const len=c.getUint16(p+28,true),name=new TextDecoder().decode(new Uint8Array(c.buffer,p+46,len))
  if(/\.json$/i.test(name)&&!name.startsWith('__MACOSX'))entries.push({off:c.getUint32(p+42,true),method:c.getUint16(p+10,true),len:c.getUint32(p+20,true),out:c.getUint32(p+24,true),crc:c.getUint32(p+16,true),flags:c.getUint16(p+8,true)})
  p+=46+len+c.getUint16(p+30,true)+c.getUint16(p+32,true)
 }
 if(entries.length!==1)throw Error('Bitte die gewünschte JSON einzeln aus dem ZIP auswählen.')
 const a=entries[0]
 if(a.flags&1||![0,8].includes(a.method)||a.out>536870912)throw Error('ZIP verschlüsselt, zu groß oder unbekannte Kompression.')
 const h=new DataView(await file.slice(a.off,a.off+30).arrayBuffer())
 const start=a.off+30+h.getUint16(26,true)+h.getUint16(28,true)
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
// Extract complete array entries across chunk boundaries, with quoted strings and nesting.
async function scan(stream,size,emit){
 const reader=stream.pipeThrough(new TextDecoderStream('utf-8',{fatal:true})).getReader()
 let depth=0,quote=false,escape=false,key='',target=-1,found=false,token='',read=0,prev='',entry=false,outer='',doneRoot=false
 for(;;){
  const chunk=await reader.read();if(chunk.done)break
  let s=chunk.value;read+=s.length
  for(let i=0;i<s.length;i++){
   let c=s[i]
   if(entry){token+=c;if(token.length>33554432)throw Error('Einzeleintrag größer als 32 MB.')}
   if(quote){
    if(escape)escape=false
    else if(c==='\\')escape=true
    else if(c==='"')quote=false
    else if(!entry&&depth===1&&key.length<100)key+=c
    continue
   }
   if(/\s/.test(c))continue
   if(doneRoot)throw Error('Daten nach JSON-Ende.')
   if(c==='"'){quote=true;key='';continue}
   if(!outer){outer=c;if(c!=='['&&c!=='{')throw Error('Unbekanntes JSON-Format.')}
   if(c==='['||c==='{'){
    if(c==='['&&(depth===0||depth===1&&prev===':'&&['semanticSegments','timelineObjects','locations'].includes(key))){found=true;target=depth+1}
    if(depth===target&&c==='{'){entry=true;token='{'}
    depth++
   }else if(c===']'||c==='}'){
    if(depth===target)target=-1
    depth--
    if(entry&&depth===target){emit(JSON.parse(token));entry=false;token=''}
    if(depth===0)doneRoot=true
   }else if(target===depth&&c!==',')throw Error('Unerwarteter Zeitachseneintrag.')
   prev=c
  }
  postMessage({progress:Math.min(.99,read/size)})
 }
 if(!found||depth||quote||entry||!doneRoot)throw Error('Zeitachse fehlt oder Datei unvollständig.')
}
async function parseFile(file,emit){
 let source=/\.zip$/i.test(file.name)?await unpack(file):{size:file.size,stream:file.stream()}
 let group=[],ignored=0
 function flush(){if(group.length)emit(Core.record(group.length===1?'visit':'track',group,'Standortverlauf','Google'));group=[]}
 await scan(source.stream,source.size,o=>{
  const r=Core.google(o)
  if(Array.isArray(r)){
   const last=group.at(-1)
   if(last&&(Core.day(last[2])!==Core.day(r[2])||r[2]-last[2]>300000||r[2]<last[2]||group.length>=25000))flush()
   group.push(r)
  }else if(r)emit(r);else ignored++
 })
 flush();return ignored
}
onmessage=async({data:file})=>{
 let list=[]
 try{
  const ignored=await parseFile(file,r=>{list.push(r);if(list.length>=500){postMessage({list});list=[]}})
  postMessage({list,complete:true,ignored})
 }catch(e){postMessage({error:e.message})}
}
