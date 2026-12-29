'use strict'
/* LH2GPX · kleiner PDF-Schreiber für das Reisebuch, ohne Bibliothek. Maße in Millimetern ab der oberen linken Ecke, Schrift in Punkt.
   Text bleibt echter Text (suchbar, scharf im Druck), die Schrift der App wird eingebettet. Zeichen, die sie nicht kennt
   (etwa Griechisch oder Japanisch in Ortsnamen), kommen als Bild dazu, denn Weglassen würde den Namen verfälschen. */
const Pdf=(()=>{
 const K=72/25.4,enc=new TextEncoder(),n=v=>String(+v.toFixed(3)),hex4=v=>v.toString(16).padStart(4,'0')
 const rgb=c=>[1,3,5].map(i=>n(parseInt(c.slice(i,i+2),16)/255)).join(' ')
 const utf16=s=>Array.from({length:s.length},(_,i)=>hex4(s.charCodeAt(i))).join('')
 const tl=s=>typeof Lang==='object'?Lang.t(s):s // Texte im Buch stehen nicht auf der Seite
 const inflate=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())

 /* WOFF auspacken und als TrueType mit genau den Tabellen neu schreiben, die ein PDF braucht. */
 async function font(buffer){
  const u=new Uint8Array(buffer),v=new DataView(u.buffer,u.byteOffset,u.byteLength);if(v.getUint32(0)!==0x774f4646)throw Error('Schrift ist keine WOFF-Datei')
  const T={};for(let i=0;i<v.getUint16(12);i++){const o=44+i*20,tag=String.fromCharCode(...u.subarray(o,o+4)),at=v.getUint32(o+4),c=v.getUint32(o+8),l=v.getUint32(o+12),raw=u.slice(at,at+c);T[tag]={b:c<l?await inflate(raw):raw,sum:v.getUint32(o+16)}}
  const tags=['cvt ','fpgm','glyf','head','hhea','hmtx','loca','maxp','prep'].filter(t=>T[t]),pad=l=>l+3&~3,head=12+tags.length*16,out=new Uint8Array(tags.reduce((s,t)=>s+pad(T[t].b.length),head)),w=new DataView(out.buffer)
  const p=Math.floor(Math.log2(tags.length));w.setUint32(0,0x10000);w.setUint16(4,tags.length);w.setUint16(6,16<<p);w.setUint16(8,p);w.setUint16(10,(tags.length<<4)-(16<<p))
  let at=head;tags.forEach((t,i)=>{const o=12+i*16,q=T[t];for(let j=0;j<4;j++)out[o+j]=t.charCodeAt(j);w.setUint32(o+4,q.sum);w.setUint32(o+8,at);w.setUint32(o+12,q.b.length);out.set(q.b,at);at+=pad(q.b.length)})
  const view=t=>new DataView(T[t].b.buffer,T[t].b.byteOffset,T[t].b.byteLength),H=view('head'),A=view('hhea'),M=view('hmtx'),C=view('cmap'),em=H.getUint16(18),many=A.getUint16(34),glyphs=view('maxp').getUint16(4)
  const widths=Array.from({length:glyphs},(_,g)=>M.getUint16(Math.min(g,many-1)*4)*1000/em),map=new Map()
  for(let i=0;i<C.getUint16(2);i++){const s=C.getUint32(8+i*8);if(C.getUint16(s)!==4)continue
   const seg=C.getUint16(s+6)/2,end=s+14,start=end+seg*2+2,delta=start+seg*2,range=delta+seg*2
   for(let j=0;j<seg;j++){const a=C.getUint16(start+j*2),b=C.getUint16(end+j*2),d=C.getUint16(delta+j*2),r=C.getUint16(range+j*2)
    for(let c=a;c<=b&&c<65535;c++){let g=r?C.getUint16(range+j*2+r+(c-a)*2):c;if(g||!r)g=g+d&65535;if(g)map.set(c,g)}}}
  return {file:out,widths,map,asc:A.getInt16(4)*1000/em,desc:A.getInt16(6)*1000/em,box:[36,38,40,42].map(o=>Math.round(H.getInt16(o)*1000/em)),used:new Map()}
 }
 // Unbekannte Zeichen als Graustufenmaske mit einer Schrift des Geräts zeichnen.
 function paint(s,bold){
  if(typeof document!=='object')return null;const c=document.createElement('canvas'),px=64,f=(bold?'700 ':'400 ')+px+'px system-ui,sans-serif';let g=c.getContext('2d');g.font=f;const w=Math.max(1,Math.ceil(g.measureText(s).width)),h=Math.round(px*1.4)
  c.width=w;c.height=h;g=c.getContext('2d',{willReadFrequently:true});g.font=f;g.textBaseline='alphabetic';g.fillText(s,0,px);const d=g.getImageData(0,0,w,h).data,a=new Uint8Array(w*h);for(let i=0;i<a.length;i++)a[i]=d[i*4+3];return {w,h,a,em:px}
 }

 /* fonts: {regular, bold} aus font(). */
 function create({title='',fonts}){
  const F={regular:fonts.regular,bold:fonts.bold},pages=[],images=[],masks=new Map();let cur=null
  const put=s=>cur.ops.push(s),X=x=>n(x*K),Y=y=>n((cur.h-y)*K)
  const known=(f,s)=>[...s].every(c=>f.map.has(c.codePointAt(0)))
  // In Stücke teilen: bekannte Zeichen als Text, der Rest als Bild.
  function runs(s,bold){const f=F[bold?'bold':'regular'],out=[];for(const c of [...String(s).normalize('NFC')]){const ok=known(f,c),l=out.at(-1);l&&(l.ok===ok||!ok&&c===' ')?l.s+=c:out.push({ok,s:c})}return out}
  function mask(s,bold){const k=(bold?'b':'r')+s;if(!masks.has(k))masks.set(k,paint(s,bold));return masks.get(k)}
  const wide=(r,size,bold)=>{const f=F[bold?'bold':'regular'];if(r.ok)return [...r.s].reduce((w,c)=>w+f.widths[f.map.get(c.codePointAt(0))],0)*size/1000/K;const m=mask(r.s,bold);return m?m.w/m.em*size/K:0}
  const width=(s,size=10,bold=false)=>runs(s,bold).reduce((w,r)=>w+wide(r,size,bold),0)
  // Kürzen mit „…“, falls max (mm) nicht reicht.
  function cut(s,size,bold,max){s=String(s);if(!max||width(s,size,bold)<=max)return s;const c=[...s];while(c.length&&width(c.join('').trimEnd()+'…',size,bold)>max)c.pop();return c.join('').trimEnd()+'…'}
  function wrap(s,size,bold,max,lines=99){
   const out=[];let l='';const words=tl(String(s)).split(/\s+/).filter(Boolean)
   for(let i=0;i<words.length;i++){const t=l?l+' '+words[i]:words[i];if(!l||width(t,size,bold)<=max){l=t;continue}
    if(out.length===lines-1){l=[l,...words.slice(i)].join(' ');break}out.push(l);l=words[i]}
   if(l)out.push(l);return out.map(t=>cut(t,size,bold,max))}
  const image=(data,w,h,mk)=>{images.push({data,w,h,mk});return images.length-1}
  const api={
   page(w,h){cur={w,h,ops:[],im:new Set()};pages.push(cur)},get pages(){return pages.length},width,wrap,
   // y ist die Grundlinie.
   text(x,y,s,{size=10,bold=false,color='#14211b',align='left',max}={}){
    s=cut(tl(s),size,bold,max);const w=width(s,size,bold);x-=align==='center'?w/2:align==='right'?w:0;const f=F[bold?'bold':'regular']
    for(const r of runs(s,bold)){
     if(r.ok){const g=[...r.s].map(c=>{const u=c.codePointAt(0),i=f.map.get(u);f.used.set(i,u);return hex4(i)}).join('');put('BT '+rgb(color)+' rg /'+(bold?'B':'R')+' '+n(size)+' Tf '+X(x)+' '+Y(y)+' Td <'+g+'> Tj ET')}
     else{const m=mask(r.s,bold);if(m){const px=Uint8Array.from([1,3,5],i=>parseInt(color.slice(i,i+2),16)),k=size/m.em,i=image(px,1,1,m);cur.im.add(i);put('q '+n(m.w*k)+' 0 0 '+n(m.h*k)+' '+X(x)+' '+n((cur.h-y)*K-(m.h-m.em)*k)+' cm /I'+i+' Do Q')}}
     x+=wide(r,size,bold)}
    return w},
   rect(x,y,w,h,color){put(rgb(color)+' rg '+[X(x),Y(y+h),n(w*K),n(h*K)].join(' ')+' re f')},
   circle(x,y,r,color,ring){const c=r*.5523,p=(a,b)=>X(x+a)+' '+Y(y+b);put(rgb(color)+' rg '+(ring?rgb(ring)+' RG '+n(.5*K)+' w ':'')+p(r,0)+' m '+[[r,c,c,r,0,r],[-c,r,-r,c,-r,0],[-r,-c,-c,-r,0,-r],[c,-r,r,-c,r,0]].map(q=>p(q[0],q[1])+' '+p(q[2],q[3])+' '+p(q[4],q[5])+' c').join(' ')+(ring?' b':' f'))},
   // Linienzug aus [x,y]; fill schließt und füllt die Fläche.
   line(pts,{color='#14211b',w=.3,fill}={}){if(pts.length<2)return;put('q 1 J 1 j '+(fill?rgb(fill)+' rg ':rgb(color)+' RG '+n(w*K)+' w ')+pts.map((p,i)=>X(p[0])+' '+Y(p[1])+(i?' l':' m')).join(' ')+(fill?' h f':' S')+' Q')},
   // JPEG-Bytes, von pw × ph Pixeln.
   jpeg(bytes,pw,ph){return image(bytes,pw,ph)},
   image(i,x,y,w,h){cur.im.add(i);put('q '+n(w*K)+' 0 0 '+n(h*K)+' '+X(x)+' '+Y(y+h)+' cm /I'+i+' Do Q')},
   blob(){
    const parts=[],at=[0];let size=0,no=0;const add=b=>{b=typeof b==='string'?enc.encode(b):b;parts.push(b);size+=b.length}
    const obj=(id,dict,stream)=>{at[id]=size;add(id+' 0 obj\n');if(stream){stream=typeof stream==='string'?enc.encode(stream):stream;add('<<'+dict+'/Length '+stream.length+'>>\nstream\n');add(stream);add('\nendstream')}else add(dict);add('\nendobj\n')}
    const id=()=>++no,root=id(),tree=id(),info=id(),fid={R:id(),B:id()},iid=images.map(()=>id())
    add('%PDF-1.5\n%');add(Uint8Array.of(226,227,207,211,10))
    const kids=pages.map(p=>{const c=id(),q=id();obj(c,'',p.ops.join('\n'));obj(q,'<</Type/Page/Parent '+tree+' 0 R/MediaBox[0 0 '+n(p.w*K)+' '+n(p.h*K)+']/Contents '+c+' 0 R/Resources<</Font<</R '+fid.R+' 0 R/B '+fid.B+' 0 R>>/XObject<<'+[...p.im].map(i=>'/I'+i+' '+iid[i]+' 0 R').join('')+'>>>>>>');return q})
    images.forEach((m,i)=>{const base='/Type/XObject/Subtype/Image/BitsPerComponent 8';if(!m.mk)return obj(iid[i],base+'/Width '+m.w+'/Height '+m.h+'/ColorSpace/DeviceRGB/Filter/DCTDecode',m.data)
     const s=id();obj(s,base+'/Width '+m.mk.w+'/Height '+m.mk.h+'/ColorSpace/DeviceGray',m.mk.a);obj(iid[i],base+'/Width 1/Height 1/ColorSpace/DeviceRGB/SMask '+s+' 0 R',m.data)})
    for(const [k,f,name] of [['R',F.regular,'DMSans-Regular'],['B',F.bold,'DMSans-Bold']]){
     const file=id(),desc=id(),sub=id(),uni=id(),u=[...f.used].sort((a,b)=>a[0]-b[0]),tag='LHGPX'+k+'+'+name,blocks=[];for(let i=0;i<u.length;i+=100)blocks.push(u.slice(i,i+100))
     obj(file,'/Length1 '+f.file.length,f.file)
     obj(desc,'<</Type/FontDescriptor/FontName/'+tag+'/Flags 32/FontBBox['+f.box.join(' ')+']/ItalicAngle 0/Ascent '+Math.round(f.asc)+'/Descent '+Math.round(f.desc)+'/CapHeight 700/StemV '+(k==='B'?140:80)+'/FontFile2 '+file+' 0 R>>')
     obj(sub,'<</Type/Font/Subtype/CIDFontType2/BaseFont/'+tag+'/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/CIDToGIDMap/Identity/FontDescriptor '+desc+' 0 R/W['+u.map(([g])=>g+'['+n(f.widths[g])+']').join('')+']>>')
     obj(uni,'','/CIDInit/ProcSet findresource begin 12 dict begin begincmap/CIDSystemInfo<</Registry(Adobe)/Ordering(UCS)/Supplement 0>>def/CMapName/Adobe-Identity-UCS def/CMapType 2 def\n1 begincodespacerange<0000><ffff>endcodespacerange\n'+blocks.map(b=>b.length+' beginbfchar\n'+b.map(([g,c])=>'<'+hex4(g)+'><'+hex4(c)+'>').join('\n')+'\nendbfchar\n').join('')+'endcmap CMapName currentdict/CMap defineresource pop end end')
     obj(fid[k],'<</Type/Font/Subtype/Type0/BaseFont/'+tag+'/Encoding/Identity-H/DescendantFonts['+sub+' 0 R]/ToUnicode '+uni+' 0 R>>')}
    obj(tree,'<</Type/Pages/Count '+kids.length+'/Kids['+kids.map(k=>k+' 0 R').join(' ')+']>>')
    obj(info,'<</Title<feff'+utf16(title)+'>/Creator(LH2GPX)/Producer(LH2GPX)>>')
    obj(root,'<</Type/Catalog/Pages '+tree+' 0 R/Lang(de)/ViewerPreferences<</DisplayDocTitle true>>>>')
    const xref=size;add('xref\n0 '+(no+1)+'\n0000000000 65535 f \n'+Array.from({length:no},(_,i)=>String(at[i+1]).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<</Size '+(no+1)+'/Root '+root+' 0 R/Info '+info+' 0 R>>\nstartxref\n'+xref+'\n%%EOF\n')
    return new Blob(parts,{type:'application/pdf'})
   }}
  return api
 }
 return {font,create}
})()
if(typeof module==='object')module.exports=Pdf
