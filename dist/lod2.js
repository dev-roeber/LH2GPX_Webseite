'use strict'
/* LH2GPX · Amtliche Gebäude (Atlas 2.0, A02): echte Dachformen aus LoD2 (LGLN, CC BY 4.0). Welche Dateien
   zu einem Ort gehören, sagt Region3D.roofSet(): im Harz eine, sonst Kacheln rund um die Kartenmitte.
   Geometrie und Höhen stammen unverändert aus der Quelle. Farben sind illustrativ, denn LoD2 enthält keine.
   Boden = amtliche Höhe × Überhöhung der Karte, der Baukörper selbst wird nie überhöht. */
const Lod2=(()=>{
 const W=20037508.342789244,ROOF=[[150,82,62],[126,70,56],[84,88,94],[104,92,84]],WALL=[[233,224,210],[221,208,189],[239,233,223],[205,196,182]]
 const R=()=>typeof Region3D==='object'?Region3D:null,RANGE=13.5
 let data=null,set=null,loading='',map=null,want=false,look={},gl=null,prog=null,vao=null,buf=null,U={},count=0,sel=-1,matrix=null,popup=null,ready=()=>{}
 const lngLat=(x,y)=>[(data.origin[0]+x/100)/W*180,Math.atan(Math.sinh((data.origin[1]+y/100)/W*Math.PI))*180/Math.PI]
 const hash=s=>{let h=0;for(let i=0;i<s.length;i++)h=h*31+s.charCodeAt(i)|0;return h>>>0}
 // Liest das kompakte JSON: Punkte als Differenzen in cm, Dach- und Wanddreiecke als Indizes.
 function decode(raw){
  let first=0
  const list=raw.buildings.map(([id,base,height,roof,flat,roofs,walls,ground])=>{
   const v=new Float32Array(flat.length);let x=0,y=0,z=0,a=Infinity,b=Infinity,c=-Infinity,d=-Infinity
   for(let i=0;i<flat.length;i+=3){v[i]=x+=flat[i];v[i+1]=y+=flat[i+1];v[i+2]=z+=flat[i+2];if(x<a)a=x;if(x>c)c=x;if(y<b)b=y;if(y>d)d=y}
   const o={id,base,height,roof:raw.roofs[roof]||'',v,roofs,walls,ground:ground||[0,0,0],box:[a,b,c,d],first,n:roofs.length+walls.length};first+=o.n;return o})
  return {origin:raw.origin,list,vertices:first}
 }
 // Kacheln zu einem Datensatz mit gemeinsamem Ursprung. Verschoben wird in cm, die Form bleibt gleich.
 function merge(parts){
  if(parts.length===1)return parts[0]
  const origin=parts[parts.length>>1].origin,list=[],seen=new Set();let first=0
  for(const p of parts){const dx=(p.origin[0]-origin[0])*100,dy=(p.origin[1]-origin[1])*100
   for(const b of p.list){if(seen.has(b.id))continue;seen.add(b.id)
    const v=dx||dy?b.v.slice():b.v;if(v!==b.v)for(let i=0;i<v.length;i+=3){v[i]+=dx;v[i+1]+=dy}
    list.push({...b,v,box:[b.box[0]+dx,b.box[1]+dy,b.box[2]+dx,b.box[3]+dy],first});first+=b.n}}
  return {origin,list,vertices:first}
 }
 // Je Ecke 20 Byte: Lage (3×f32), Boden (f32), Normale (3×i8, 1 = Dach). Wände reichen 3 m in den Boden, damit am Hang kein Spalt bleibt.
 function vertices(d){
  const f=new Float32Array(d.vertices*5),n=new Int8Array(f.buffer);let k=0
  for(const b of d.list)for(const [idx,roof] of [[b.roofs,1],[b.walls,0]])for(let i=0;i<idx.length;i+=3){
   const [p,q,r]=[0,1,2].map(j=>b.v.subarray(idx[i+j]*3,idx[i+j]*3+3)),u=[q[0]-p[0],q[1]-p[1],q[2]-p[2]],w=[r[0]-p[0],r[1]-p[1],r[2]-p[2]]
   const N=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...N)||1
   for(const t of [p,q,r]){f[k*5]=t[0];f[k*5+1]=t[1];f[k*5+2]=!roof&&t[2]<=1?-300:t[2];f[k*5+3]=b.base;for(let j=0;j<3;j++)n[k*20+16+j]=Math.round(N[j]/l*127);n[k*20+19]=roof;k++}}
  return f
 }
 /* Gelände rund ums Haus als Ebene (aus der Quelle): Höhe über dem Hausboden an dieser Ecke in cm und Gefälle. */
 function grounds(d){
  const f=new Float32Array(d.vertices*3);let k=0
  for(const b of d.list){const [h,gx,gy]=b.ground,mx=(b.box[0]+b.box[2])/2,my=(b.box[1]+b.box[3])/2
   for(const idx of [b.roofs,b.walls])for(const i of idx){f[k++]=h+gx/1000*(b.v[i*3]-mx)+gy/1000*(b.v[i*3+1]-my);f[k++]=gx/1000;f[k++]=gy/1000}}
  return f
 }
 function colours(){
  const c=new Uint8Array(data.vertices*4),s=look.style||'natur',ramp=h=>{const t=Math.min(1,h/25),a=[244,215,161],b=[233,138,79],e=[139,63,168];return t<.5?a.map((v,i)=>v+(b[i]-v)*t*2):b.map((v,i)=>v+(e[i]-v)*(t*2-1))}
  for(const b of data.list){const h=hash(b.id),roof=look.snow?[238,243,247]:s==='glas'?[143,211,255]:s==='hoehe'?ramp(b.height):s==='hell'?[250,248,244]:ROOF[h%4],wall=s==='glas'?[47,79,111]:s==='hoehe'?ramp(b.height).map(v=>v*.86):s==='hell'?[236,231,222]:WALL[(h>>>3)%4]
   for(let i=0;i<b.n;i++){const q=(b.first+i)*4,p=i<b.roofs.length?roof:wall;c[q]=p[0];c[q+1]=p[1];c[q+2]=p[2];c[q+3]=255}}
  return c
 }
 /* Licht wechselt weich zum neuen Sonnenstand (0,7 s, kürzester Winkelweg). Danach wird nichts mehr neu gezeichnet. */
 let from=null,t0=0,broken=false
 const turn=(a,b,e)=>a+(((b-a)%360+540)%360-180)*e
 function light(){const to={az:look.az??200,alt:look.alt??45,night:!!look.night,dull:look.dull??1}
  if(!from)return to;const e=Math.min(1,(performance.now()-t0)/700),s=e*e*(3-2*e);if(e<1)map.triggerRepaint();else from=null
  return from?{...to,az:turn(from.az,to.az,s),alt:from.alt+(to.alt-from.alt)*s}:to}
 // Näherung: harte Schatten auf der Geländeebene am Haus. Keine Schatten bei Nacht, tiefer Sonne oder dichten Wolken.
 function shadow(){const L=light(),k={off:0,low:.16,mid:.3,high:.45}[look.shadow??'mid']??.3;return L.night||L.dull<.7?0:k*Math.max(0,Math.min(1,(L.alt-1)/8))}
 // Schattendecke aus shade.js als Textur (halbe Genauigkeit, deshalb relativ zu einer Bezugshöhe).
 let cast=null,sent=null,tex=null
 function upload(g){const n=cast.n,d=new Float32Array(n*n*2),ref=cast.ref=data.list[0]?.base||0;for(let i=0;i<n*n;i++){d[i*2]=Math.max(-900,cast.ground[i]-ref);d[i*2+1]=Math.max(-900,cast.all[i]-ref)}
  tex||=g.createTexture();g.bindTexture(g.TEXTURE_2D,tex);g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL,false);g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);g.texImage2D(g.TEXTURE_2D,0,g.RG16F,n,n,0,g.RG,g.FLOAT,d)
  for(const [k,v] of [[g.TEXTURE_MIN_FILTER,g.LINEAR],[g.TEXTURE_MAG_FILTER,g.LINEAR],[g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE],[g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE]])g.texParameteri(g.TEXTURE_2D,k,v);sent=cast}
 const shade=c=>{cast=c;map?.triggerRepaint()}
 // Dachdreiecke mit Höhe über NHN; to rechnet Mercator-Meter in Rasterkoordinaten um.
 function* roofs(to){if(data)for(const b of data.list)for(let i=0;i<b.roofs.length;i+=3)yield [0,1,2].map(j=>{const k=b.roofs[i+j]*3;return [...to(data.origin[0]+b.v[k]/100,data.origin[1]+b.v[k+1]/100),b.base+b.v[k+2]/100]})}
 const layer={id:'lod2',type:'custom',renderingMode:'3d',
  onAdd(m,g){try{this.setup(g)}catch(e){broken=true;prog=null;console.warn(e);setTimeout(()=>ready())}},
  setup(g){
   gl=g;const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));return o}
   const vs=sh(g.VERTEX_SHADER,`#version 300 es
in vec3 p;in float base;in vec4 n;in vec4 c;in vec3 g;uniform mat4 m;uniform float ex,fall,k;uniform vec3 sun;out vec3 N;out vec3 C;out float z;out vec3 W;
void main(){N=n.xyz;C=c.rgb;z=p.z;W=vec3(p.xy,base+p.z*.01);float b=base*100.*ex;vec3 q=p;
if(fall>.5){// Schatten: Ecke entlang der Sonnenstrahlen auf die Geländeebene am Haus schieben
float t=max(0.,p.z-ex*g.x)/max(.12,sun.z-ex*k*dot(g.yz,sun.xy));q.xy-=sun.xy*k*t;q.z=ex*(g.x-k*t*dot(g.yz,sun.xy));W=vec3(q.xy,base+q.z*.01/max(ex,.01));
gl_Position=m*vec4(q.xy,b+q.z+20.,1.);vec4 up=m*vec4(q.xy,b+q.z+500.,1.);gl_Position.z=up.z/up.w*gl_Position.w;return;}
gl_Position=m*vec4(q.xy,b+q.z,1.);}`)
   const fs=sh(g.FRAGMENT_SHADER,`#version 300 es
precision highp float;in vec3 N;in vec3 C;in float z;in vec3 W;uniform sampler2D ceil_;uniform vec4 at;uniform vec3 sun;uniform vec3 tint;uniform float amb,dir,alpha,on,fall;out vec4 o;
// Schattendecke an dieser Stelle (r = Berge und OSM-Häuser, g = zusätzlich amtliche Häuser), 1 = volle Sonne.
vec2 lit(){vec2 u=(W.xy-at.xy)*vec2(at.z,-at.z);if(at.z<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec2(1.);return 1.-smoothstep(.5,2.,texture(ceil_,u).rg+at.w-W.z);}
void main(){vec2 L=lit();if(fall>.5){if(L.r<.5)discard;o=vec4(vec3(.05,.08,.16)*alpha,alpha);return;}vec3 n=normalize(N);float d=max(dot(n,sun),0.),sky=.5+.5*n.z;
vec3 c=C*(amb*(.72+.28*sky)+dir*d*L.g*tint);c*=mix(.8,1.,clamp(z/250.,0.,1.));c=mix(c,vec3(1.,.69,.23),on*.6);o=vec4(min(c,vec3(1.))*alpha,alpha);}`)
   prog=g.createProgram();g.attachShader(prog,vs);g.attachShader(prog,fs);g.linkProgram(prog);g.deleteShader(vs);g.deleteShader(fs)
   if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog))
   for(const k of ['ceil_','at','fall','k','m','ex','sun','tint','amb','dir','alpha','on'])U[k]=g.getUniformLocation(prog,k)
   vao=g.createVertexArray();buf=[g.createBuffer(),g.createBuffer(),g.createBuffer()];g.bindVertexArray(vao)
   g.bindBuffer(g.ARRAY_BUFFER,buf[0]);g.bufferData(g.ARRAY_BUFFER,vertices(data),g.STATIC_DRAW)
   const at=(name,size,type,norm,stride,off)=>{const l=g.getAttribLocation(prog,name);g.enableVertexAttribArray(l);g.vertexAttribPointer(l,size,type,norm,stride,off)}
   at('p',3,g.FLOAT,false,20,0);at('base',1,g.FLOAT,false,20,12);at('n',4,g.BYTE,true,20,16)
   g.bindBuffer(g.ARRAY_BUFFER,buf[1]);g.bufferData(g.ARRAY_BUFFER,colours(),g.STATIC_DRAW);at('c',4,g.UNSIGNED_BYTE,true,4,0)
   g.bindBuffer(g.ARRAY_BUFFER,buf[2]);g.bufferData(g.ARRAY_BUFFER,grounds(data),g.STATIC_DRAW);at('g',3,g.FLOAT,false,12,0)
   g.bindVertexArray(null);g.bindBuffer(g.ARRAY_BUFFER,null);count=data.vertices
  },
  onRemove(m,g){g.deleteTexture(tex);tex=null;for(const b of buf||[])g.deleteBuffer(b);g.deleteVertexArray(vao);g.deleteProgram(prog);vao=prog=buf=gl=null;sent=null},
  render(g,a){
   const M=a.defaultProjectionData?.mainMatrix||a.modelViewProjectionMatrix;if(!M||!prog)return
   // Verschiebung und Maßstab in doppelter Genauigkeit einrechnen, sonst zittern die Ecken beim Heranzoomen.
   const [ox,oy]=data.origin,X=(ox+W)/(2*W),Y=(W-oy)/(2*W),s=.01/(2*W),lat=Math.atan(Math.sinh(oy/W*Math.PI)),zs=s/Math.cos(lat),R=new Float32Array(16)
   for(let i=0;i<4;i++){R[i]=M[i]*s;R[4+i]=-M[4+i]*s;R[8+i]=M[8+i]*zs;R[12+i]=M[i]*X+M[4+i]*Y+M[12+i]}
   matrix=R;const T=map.getTerrain?.(),ex=T?+T.exaggeration||0:0;layer.ex=ex
   // Solange das Gelände noch lädt, liegt die Karte auf 0 m. Dann würden die Häuser hoch in der Luft stehen. Im Flachland fällt das nicht auf.
   if(ex>0&&data.list[0].base>25&&Math.abs(map.queryTerrainElevation(map.getCenter())||0)<1){matrix=null;return}
   const L=light(),az=L.az*Math.PI/180,al=Math.max(9,L.alt)*Math.PI/180,shade=ex>0?shadow():0
   g.useProgram(prog);g.bindVertexArray(vao);g.uniformMatrix4fv(U.m,false,R);g.uniform1f(U.ex,ex)
   g.uniform3f(U.sun,Math.sin(az)*Math.cos(al),Math.cos(az)*Math.cos(al),Math.sin(al));g.uniform3fv(U.tint,L.night?[.62,.7,1]:L.alt<12?[1,.82,.62]:[1,.98,.94])
   g.uniform1f(U.amb,L.night?(look.bright?.52:.34):.62);g.uniform1f(U.dir,(L.night?.16:.5)*(L.dull??1));const al2=Math.max(.05,Math.min(1,L.opacity??1))
   if(cast&&cast!==sent)upload(g);if(tex){g.activeTexture(g.TEXTURE0);g.bindTexture(g.TEXTURE_2D,tex)}
   g.uniform1i(U.ceil_,0);g.uniform4f(U.at,...(cast&&tex&&shadow()>0?[(cast.x-ox)*100,(cast.y-oy)*100,.01/cast.size,cast.ref]:[0,0,0,0]))
   g.uniform1f(U.k,1/Math.cos(lat));g.uniform1f(U.on,0);g.uniform1f(U.fall,0);g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.depthMask(true);g.disable(g.CULL_FACE);g.disable(g.STENCIL_TEST);g.enable(g.BLEND);g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
   if(shade>.01){// Jeder Bildpunkt wird höchstens einmal abgedunkelt (Stencil), auch wenn sich Schatten überlagern.
    g.uniform1f(U.fall,1);g.uniform1f(U.alpha,shade);g.enable(g.STENCIL_TEST);g.stencilMask(255);g.clearStencil(0);g.clear(g.STENCIL_BUFFER_BIT);g.stencilFunc(g.EQUAL,0,255);g.stencilOp(g.KEEP,g.KEEP,g.INCR);g.depthMask(false)
    g.drawArrays(g.TRIANGLES,0,count);g.clear(g.STENCIL_BUFFER_BIT);g.disable(g.STENCIL_TEST);g.depthMask(true);g.uniform1f(U.fall,0)}
   g.uniform1f(U.alpha,al2);g.drawArrays(g.TRIANGLES,0,count)
   const b=data.list[sel];if(b){g.uniform1f(U.on,1);g.drawArrays(g.TRIANGLES,b.first,b.n)}
   g.bindVertexArray(null)
  }}
 // Gebäude unter einem Bildpunkt: vorderstes getroffenes Dreieck.
 function at(px,py){
  if(!matrix||!data||!map.getLayer('lod2'))return -1
  const c=map.getCanvas(),w=c.clientWidth,h=c.clientHeight,ex=layer.ex,M=matrix;let best=-1,near=Infinity
  data.list.forEach((b,i)=>{const n=b.v.length/3,S=new Float64Array(n*3);let a=1/0,d=1/0,e=-1/0,f=-1/0
   for(let k=0;k<n;k++){const x=b.v[k*3],y=b.v[k*3+1],z=b.base*100*ex+b.v[k*3+2],q=M[3]*x+M[7]*y+M[11]*z+M[15];if(q<=0)return
    const X=((M[0]*x+M[4]*y+M[8]*z+M[12])/q+1)*w/2,Y=(1-(M[1]*x+M[5]*y+M[9]*z+M[13])/q)*h/2;S[k*3]=X;S[k*3+1]=Y;S[k*3+2]=q;if(X<a)a=X;if(X>e)e=X;if(Y<d)d=Y;if(Y>f)f=Y}
   if(px<a||px>e||py<d||py>f)return
   for(const idx of [b.roofs,b.walls])for(let k=0;k<idx.length;k+=3){const [A,B,C]=[idx[k]*3,idx[k+1]*3,idx[k+2]*3],D=(S[B+1]-S[C+1])*(S[A]-S[C])+(S[C]-S[B])*(S[A+1]-S[C+1]);if(!D)continue
    const u=((S[B+1]-S[C+1])*(px-S[C])+(S[C]-S[B])*(py-S[C+1]))/D,v=((S[C+1]-S[A+1])*(px-S[C])+(S[A]-S[C])*(py-S[C+1]))/D
    if(u<0||v<0||u+v>1)continue;const q=u*S[A+2]+v*S[B+2]+(1-u-v)*S[C+2];if(q<near){near=q;best=i}}})
  return best
 }
 function select(i){if(sel===i)return;sel=i;popup?.remove();popup=null;const b=data?.list[i];map.triggerRepaint();if(!b)return
  const el=document.createElement('div');el.className='lod2-pop';const t=document.createElement('b'),s=document.createElement('span'),q=document.createElement('small')
  t.textContent=b.roof?'Gebäude mit '+b.roof:'Gebäude';s.textContent=num(b.height,1)+' m hoch · Boden '+num(b.base,0)+' m ü. NHN';q.textContent='Amtliches LoD2-Modell, LGLN. Farbe frei gewählt.';el.append(t,s,q)
  const [x0,y0,x1,y1]=b.box,p=popup=new maplibregl.Popup({closeButton:true,maxWidth:'260px',offset:14}).setLngLat(lngLat((x0+x1)/2,(y0+y1)/2)).setDOMContent(el).addTo(map)
  p.on('close',()=>{if(popup===p){popup=null;sel=-1;map.triggerRepaint()}})}
 // Entpackte Kacheln bleiben im Speicher, damit Zurückschieben der Karte nichts neu lädt.
 const bank=new Map()
 function file(name){
  let job=bank.get(name);bank.delete(name)
  job||=fetch(name).then(async r=>{if(!r.ok)throw Error('LoD2 '+r.status)
   return decode(name.endsWith('.gz')?await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json():await r.json())}).catch(e=>{bank.delete(name);throw e})
  bank.set(name,job);while(bank.size>27)bank.delete(bank.keys().next().value)
  return job
 }
 /* Passende Gebäude zur Kartenmitte holen. Bis sie da sind, bleiben die alten stehen. Fehlt eine Kachel, gilt dort weiter OSM. */
 const failed=new Map()
 async function load(){
  if(!want||broken||map.getZoom()<RANGE||!R()?.roofSet||typeof DecompressionStream!=='function')return
  const c=map.getCenter().wrap();await R().load(c.lng,c.lat)
  const next=R().roofSet(c.lng,c.lat),key=next?.key||'';if(!want||key===loading||key===(set?.key||'')&&!loading)return
  if((failed.get(key)||0)>2)return
  loading=key
  if(!next)return swap(null,null)
  const got=await Promise.allSettled(next.files.map(file));if(loading!==key)return
  const ok=got.flatMap((g,i)=>g.status==='fulfilled'?[i]:[])
  if(ok.length<got.length){failed.set(key,(failed.get(key)||0)+1);console.warn(got.find(g=>g.reason)?.reason)}
  if(!ok.length){loading='';return}
  swap(merge(ok.map(i=>got[i].value)),{...next,boxes:ok.map(i=>next.boxes[i])})
 }
 // Neue Gebäude ersetzen die alten in einem Zug: Ebene neu anlegen, Schatten und Auswahl verwerfen.
 function swap(d,s){
  loading='';if(map.getLayer('lod2')){select(-1);map.removeLayer('lod2')}credit(false)
  data=d?.list.length?d:null;set=data?s:s&&{...s,boxes:[]};boxes=null;cast=null;if(want)ready()
 }
 // Eigene 3D-Ebenen haben keine Quellenangabe. Eine unsichtbare Umrisslinie bringt sie in die Karte.
 function credit(on){const id='lod2-credit';if(on){if(!map.getSource(id))map.addSource(id,{type:'geojson',data:area(),attribution:set.attribution});if(!map.getLayer(id))map.addLayer({id,type:'line',source:id,paint:{'line-opacity':0}})}
  else{if(map.getLayer(id))map.removeLayer(id);if(map.getSource(id))map.removeSource(id)}}
 // Einzige Schaltstelle für die Karte. Rückgabe: true, wenn die amtlichen Gebäude sichtbar sind.
 function sync(m,on,opts,before,done){
  if(!map){map=m;map.on('moveend',load)
   map.on('click',e=>{if(!map.getLayer('lod2'))return;const ids=['trk','trk-dash','trk-hit','selseg'].filter(i=>map.getLayer(i));if(ids.length&&map.queryRenderedFeatures(e.point,{layers:ids}).length)return select(-1);select(at(e.point.x,e.point.y))})}
  const old=JSON.stringify([look.style,look.snow]);{const was=gl&&data?light():null;look={...opts};if(was&&!opts.fast&&!Motion.still()&&(Math.abs(turn(0,(look.az??200)-was.az,1))>1||Math.abs((look.alt??45)-was.alt)>1)){from=was;t0=performance.now()}else if(opts.fast||!was)from=null}
  want=!!on;ready=done;load()
  if(!want||!data||broken){if(map.getLayer('lod2')){select(-1);map.removeLayer('lod2')}credit(false);return false}
  credit(true)
  if(!map.getLayer('lod2')){try{map.addLayer(layer,before)}catch(e){console.warn(e);return false}}
  else{map.moveLayer('lod2',before);if(old!==JSON.stringify([look.style,look.snow])&&gl){gl.bindBuffer(gl.ARRAY_BUFFER,buf[1]);gl.bufferData(gl.ARRAY_BUFFER,colours(),gl.STATIC_DRAW);gl.bindBuffer(gl.ARRAY_BUFFER,null)}}
  map.triggerRepaint();return true
 }
 // Fläche, in der amtliche Gebäude die OSM-Blöcke ersetzen
 const area=()=>({type:'MultiPolygon',coordinates:(set?.boxes||[]).map(([a,b,c,d])=>[[[a,b],[c,b],[c,d],[a,d],[a,b]]])})
 const covers=(lng,lat)=>!!set&&set.boxes.some(b=>lng>b[0]&&lng<b[2]&&lat>b[1]&&lat<b[3])
 // Hindernisse für den Kameraschutz: [West, Süd, Ost, Nord, Höhe]
 let boxes=null
 const obstacles=()=>!data||!map?.getLayer('lod2')?[]:boxes||=data.list.map(b=>[...lngLat(b.box[0],b.box[1]),...lngLat(b.box[2],b.box[3]),b.height])
 return {sync,shade,roofs,covers,area,merge,obstacles,decode,vertices,grounds,at,select,fade(v){look.opacity=v;map?.triggerRepaint()},get data(){return data},get key(){return set?.key||''}}
})()
if(typeof module!=='undefined')module.exports=Lod2
