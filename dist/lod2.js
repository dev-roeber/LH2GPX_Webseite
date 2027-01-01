'use strict'
/* LH2GPX · Amtliche Gebäude (Atlas 2.0, A02): echte Dachformen aus LoD2 (LGLN, CC BY 4.0). Welche Dateien
   zu einem Ort gehören, sagt Region3D.roofSet(): im Harz eine, sonst Kacheln rund um die Kartenmitte.
   Geometrie und Höhen stammen unverändert aus der Quelle. Farben sind illustrativ, denn LoD2 enthält keine.
   Boden = amtliche Höhe × Überhöhung der Karte, der Baukörper selbst wird nie überhöht.
   Dieselbe Zeichnung übernimmt weltweit die Häuser aus OpenStreetMap (OsmHouses, Form aus town.js).
   Fenster, Traufschatten und Putz entstehen erst auf der Grafikkarte und sind frei gewählt. */
const Buildings=(ID,osm)=>{
 const W=20037508.342789244,ROOF=[[150,82,62],[126,70,56],[84,88,94],[104,92,84]],WALL=[[233,224,210],[221,208,189],[239,233,223],[205,196,182],[158,96,76],[172,112,88],[226,214,192],[146,92,78]],FLAT=[[172,170,165],[150,149,147],[188,184,176],[134,136,138]]
 const R=()=>typeof Region3D==='object'?Region3D:null,RANGE=13.5
 let data=null,set=null,loading='',map=null,want=false,look={},gl=null,prog=null,vao=null,buf=null,U={},count=0,sel=-1,matrix=null,popup=null,stale=false,paint=false,ready=()=>{}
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
 function vertices(d,f=new Float32Array(d.vertices*5),from=0,to=d.list.length){
  const n=new Int8Array(f.buffer)
  for(let h=from;h<to;h++){const b=d.list[h],v=b.v,deep=-(b.deep||300);let k=b.first
   for(let s=0;s<2;s++){const idx=s?b.walls:b.roofs,roof=s?0:1
    for(let i=0;i<idx.length;i+=3){const p=idx[i]*3,q=idx[i+1]*3,r=idx[i+2]*3
     const ux=v[q]-v[p],uy=v[q+1]-v[p+1],uz=v[q+2]-v[p+2],wx=v[r]-v[p],wy=v[r+1]-v[p+1],wz=v[r+2]-v[p+2],nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx,l=127/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1)
     for(let j=0;j<3;j++,k++){const t=idx[i+j]*3,o=k*5,z=v[t+2];f[o]=v[t];f[o+1]=v[t+1];f[o+2]=!roof&&z<=1?deep:z;f[o+3]=b.base;const c=k*20+16;n[c]=Math.round(nx*l);n[c+1]=Math.round(ny*l);n[c+2]=Math.round(nz*l);n[c+3]=roof}}}}
  return f
 }
 /* Je Ecke: Abstand vom linken Rand der Wand, Wandlänge, Wandfuß und Traufe in echten cm. Danach setzt der Shader die Fenster.
    Wanddreiecke derselben Ebene gehören zusammen, so sitzen Fenster mittig und werden nie von Ecken zerschnitten. */
 function facades(d,cos=1,f=new Uint16Array(d.vertices*4),from=0,to=d.list.length){
  const lim=v=>v<0?0:v>65535?65535:v
  for(let h=from;h<to;h++){const b=d.list[h],W=b.walls,v=b.v,m=W.length/3,at=new Int32Array(m),us=new Float64Array(m*3),faces=[],keys=new Map()
   for(let i=0;i<m;i++){const p=W[i*3]*3,q=W[i*3+1]*3,r=W[i*3+2]*3
    const ax=v[q]-v[p],ay=v[q+1]-v[p+1],az=v[q+2]-v[p+2],bx=v[r]-v[p],by=v[r+1]-v[p+1],bz=v[r+2]-v[p+2];let nx=ay*bz-az*by,ny=az*bx-ax*bz;const l=Math.hypot(nx,ny);if(!l){at[i]=-1;continue}nx/=l;ny/=l
    const key=Math.round(Math.atan2(ny,nx)*20)*1e6+Math.round((v[p]*nx+v[p+1]*ny)/25);let n=keys.get(key);if(n===undefined){n=faces.length;keys.set(key,n);faces.push({nx,ny,a:1/0,b:-1/0,lo:1/0,hi:-1/0,e:1/0})}
    const F=faces[n];at[i]=n;for(let j=0;j<3;j++){const k=W[i*3+j]*3,u=(v[k+1]*F.nx-v[k]*F.ny)*cos,z=v[k+2];us[i*3+j]=u;if(u<F.a)F.a=u;if(u>F.b)F.b=u;if(z<F.lo)F.lo=z;if(z>F.hi)F.hi=z}}
   for(let i=0;i<m*3;i++){const F=faces[at[i/3|0]];if(F){const z=v[W[i]*3+2];if(z>F.lo+100&&z<F.e)F.e=z}}
   for(let i=0,k=(b.first+b.roofs.length)*4;i<m*3;i++,k+=4){const F=faces[at[i/3|0]];if(!F)continue;f[k]=lim(us[i]-F.a);f[k+1]=lim(F.b-F.a);f[k+2]=lim(F.lo);f[k+3]=lim(F.e===1/0?F.hi:F.e)}}
  return f
 }
 /* Gelände rund ums Haus als Ebene (aus der Quelle): Höhe über dem Hausboden an dieser Ecke in cm und Gefälle. */
 function grounds(d,f=new Float32Array(d.vertices*3),from=0,to=d.list.length){
  for(let n=from;n<to;n++){const b=d.list[n],[h,gx,gy]=b.ground,mx=(b.box[0]+b.box[2])/2,my=(b.box[1]+b.box[3])/2;let k=b.first*3
   for(const idx of [b.roofs,b.walls])for(const i of idx){f[k++]=h+gx/1000*(b.v[i*3]-mx)+gy/1000*(b.v[i*3+1]-my);f[k++]=gx/1000;f[k++]=gy/1000}}
  return f
 }
 /* Alles für die Grafikkarte vorab rechnen, in Häppchen von höchstens 6 ms: Die Karte läuft dabei weiter. */
 const scale=d=>1/Math.cosh(d.origin[1]/W*Math.PI)
 async function prepare(d){
  if(!d||d.gpu)return d
  const v=new Float32Array(d.vertices*5),g=new Float32Array(d.vertices*3),f=new Uint16Array(d.vertices*4),cos=scale(d);let t=performance.now()
  for(let i=0;i<d.list.length;i+=40){const to=Math.min(d.list.length,i+40);vertices(d,v,i,to);grounds(d,g,i,to);facades(d,cos,f,i,to)
   if(performance.now()-t>6){await new Promise(ok=>setTimeout(ok));t=performance.now()}}
  d.gpu={v,g,f};return d
 }
 function colours(){
  const c=new Uint8Array(data.vertices*4),s=look.style||'natur',ramp=h=>{const t=Math.min(1,h/25),a=[244,215,161],b=[233,138,79],e=[139,63,168];return t<.5?a.map((v,i)=>v+(b[i]-v)*t*2):b.map((v,i)=>v+(e[i]-v)*(t*2-1))}
  for(const b of data.list){const h=hash(b.osm?b.id.split('-')[0]:b.id),roof=look.snow?[238,243,247]:s==='glas'?[143,211,255]:s==='hoehe'?ramp(b.height):s==='hell'?[250,248,244]:b.roof==='Flachdach'?FLAT[h%4]:ROOF[h%4],wall=s==='glas'?[47,79,111]:s==='hoehe'?ramp(b.height).map(v=>v*.86):s==='hell'?[236,231,222]:b.tint||(b.height>26?FLAT:WALL)[(h>>>3)%(b.height>26?4:8)]
   for(let i=0;i<b.n;i++){const q=(b.first+i)*4,p=i<b.roofs.length?roof:wall;c[q]=p[0];c[q+1]=p[1];c[q+2]=p[2];c[q+3]=h>>>8&255}}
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
 const layer={id:ID,type:'custom',renderingMode:'3d',
  onAdd(m,g){try{this.setup(g)}catch(e){broken=true;prog=null;console.warn(e);setTimeout(()=>ready())}},
  setup(g){
   gl=g;const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));return o}
   const vs=sh(g.VERTEX_SHADER,`#version 300 es
in vec3 p;in float base;in vec4 n;in vec4 c;in vec3 g;in vec4 f;uniform mat4 m;uniform float ex,fall,k,w0;uniform vec3 sun,eye;out vec3 N;out vec4 C;out float z;out vec3 W;out float far;out vec3 V;flat out vec3 F;out float u;
void main(){N=n.xyz;C=c;z=p.z;W=vec3(p.xy,base+p.z*.01);u=f.x;F=f.yzw;float b=base*100.*ex;vec3 q=p;
if(fall>.5){// Schatten: Ecke entlang der Sonnenstrahlen auf die Geländeebene am Haus schieben
float t=max(0.,p.z-ex*g.x)/max(.12,sun.z-ex*k*dot(g.yz,sun.xy));q.xy-=sun.xy*k*t;q.z=ex*(g.x-k*t*dot(g.yz,sun.xy));W=vec3(q.xy,base+q.z*.01/max(ex,.01));
gl_Position=m*vec4(q.xy,b+q.z+20.,1.);far=gl_Position.w/w0;vec4 up=m*vec4(q.xy,b+q.z+500.,1.);gl_Position.z=up.z/up.w*gl_Position.w;return;}
V=eye-vec3(q.xy,b+q.z);gl_Position=m*vec4(q.xy,b+q.z,1.);far=gl_Position.w/w0;}`)
   const fs=sh(g.FRAGMENT_SHADER,`#version 300 es
precision highp float;in vec3 N;in vec4 C;in float z;in vec3 W;in float far;in vec3 V;flat in vec3 F;in float u;uniform sampler2D ceil_;uniform vec4 at;uniform vec3 sun,tint,sky,fog;uniform float amb,dir,alpha,on,fall,lamp,haze,fine;out vec4 o;
// Schattendecke an dieser Stelle (r = Berge und OSM-Häuser, g = zusätzlich amtliche Häuser), 1 = volle Sonne.
vec2 lit(){vec2 u=(W.xy-at.xy)*vec2(at.z,-at.z);if(at.z<=0.||u.x<0.||u.y<0.||u.x>1.||u.y>1.)return vec2(1.);return 1.-smoothstep(.5,2.,texture(ceil_,u).rg+at.w-W.z);}
float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
float box(vec2 q,vec2 h,float px){vec2 d=h-abs(q);return clamp(d.x/px+.5,0.,1.)*clamp(d.y/px+.5,0.,1.);}
void main(){vec2 L=lit();float mist=haze*(1.-exp(-max(0.,far-1.25)*.42));
if(fall>.5){if(L.r<.5)discard;float a=alpha*(1.-mist);o=vec4(vec3(.05,.08,.16)*a,a);return;}
vec3 n=normalize(N),B=C.rgb;float d=max(dot(n,sun),0.),up=.5+.5*n.z,seed=C.a,wall=1.-step(.35,abs(n.z)),glass=0.,glow=0.;vec3 pane=vec3(0.);
float px=max(fwidth(u)+fwidth(z)*.35,.5);
if(fine>.5){
if(wall>.5){float H=F.z-F.y,w=F.x;
 if(H>200.&&w>170.){bool office=H>2500.&&seed>.35;float fl=max(1.,floor(H/300.+.3)),fh=H/fl,ax=max(1.,floor((w-70.)/(office?170.:250.+seed*120.))),aw=w/ax;
  vec2 g=vec2(u/aw,(z-F.y)/fh),id=floor(g),q=(fract(g)-.5)*vec2(aw,fh)-vec2(0.,12.);vec2 h=office?vec2(aw*.45,fh*.36):vec2(min(aw*.32,48.+seed*26.),62.);
  float in_=step(0.,id.y)*step(id.y,fl-.5),r=hash(id+floor(seed*255.)*7.+floor(W.xy/4000.)),soft=smoothstep(45.,150.,px),part=4.*h.x*h.y/(aw*fh);
  float frame=box(q,h+9.,px)*in_;glass=mix(box(q,h,px)*(1.-(office?0.:(1.-smoothstep(3.,3.+px,abs(q.x)))*.8)),part,soft)*in_;
  B=mix(B,office?B*.86:mix(B,vec3(.96),.75),mix(frame,part*1.25,soft)*in_);B*=1.-.3*(1.-soft)*box(q+vec2(0.,-h.y+4.),vec2(h.x,9.),px)*in_;
  vec3 e=normalize(V);float graz=pow(1.-clamp(abs(dot(e,n)),0.,1.),3.);
  pane=mix(vec3(.13,.17,.21),sky,clamp((office?.42:.24)+.34*mix(r,.5,soft)+.45*graz,0.,.92));
  glow=lamp*mix(step(1.-(office?.36:.52),fract(r*7.3)),.62,soft);}
 // Traufe wirft einen schmalen Schatten, Sockel ist dunkler.
 B*=mix(.74,1.,smoothstep(-5.,75.,F.z-z));B*=mix(.86,1.,smoothstep(20.,60.,z-F.y+px*.2));
}else{float s=abs(n.z)<.985?1.:0.,row=z/max(.25,length(n.xy))/34.,k=1.-smoothstep(9.,26.,px+fwidth(z)*2.);
 B*=1.-.16*s*k*smoothstep(.62,1.,fract(row));}
 vec2 g=W.xy/260.;vec2 i=floor(g),t=smoothstep(0.,1.,fract(g));float v=mix(mix(hash(i),hash(i+vec2(1.,0.)),t.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),t.x),t.y);B*=.93+.14*v;}
vec3 light=amb*(.72+.28*up)*mix(vec3(1.),sky*1.25+.12,.22)+dir*d*L.g*tint;
vec3 c=B*light;c=mix(c,pane*(amb+dir*.45),glass);c=mix(c,mix(vec3(1.,.66,.3),vec3(1.,.86,.62),fract(seed*9.)),glass*glow*.95);c+=vec3(1.,.62,.28)*lamp*wall*.07*(1.-smoothstep(200.,900.,z-F.y));
c*=mix(.8,1.,clamp(z/250.,0.,1.));c=mix(c,vec3(1.,.69,.23),on*.6);c=mix(c,fog,mist);o=vec4(min(c,vec3(1.))*alpha,alpha);}`)
   prog=g.createProgram();g.attachShader(prog,vs);g.attachShader(prog,fs);g.linkProgram(prog);g.deleteShader(vs);g.deleteShader(fs)
   if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog))
   for(const k of ['ceil_','at','fall','k','m','ex','sun','tint','amb','dir','alpha','on','w0','eye','sky','fog','lamp','haze','fine'])U[k]=g.getUniformLocation(prog,k)
   vao=g.createVertexArray();buf=[0,1,2,3].map(()=>g.createBuffer());stale=paint=false;layer.fill(g)
  },
  /* Neue Häuser in dieselben Puffer: Der Shader bleibt stehen, ihn neu zu übersetzen ruckelt auf Handys am stärksten. */
  fill(g){
   const ready=data.gpu||{v:vertices(data),g:grounds(data),f:facades(data,scale(data))};data.gpu=null
   g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,buf[0]);g.bufferData(g.ARRAY_BUFFER,ready.v,g.STATIC_DRAW)
   const at=(name,size,type,norm,stride,off)=>{const l=g.getAttribLocation(prog,name);g.enableVertexAttribArray(l);g.vertexAttribPointer(l,size,type,norm,stride,off)}
   at('p',3,g.FLOAT,false,20,0);at('base',1,g.FLOAT,false,20,12);at('n',4,g.BYTE,true,20,16)
   g.bindBuffer(g.ARRAY_BUFFER,buf[1]);g.bufferData(g.ARRAY_BUFFER,colours(),g.STATIC_DRAW);at('c',4,g.UNSIGNED_BYTE,true,4,0)
   g.bindBuffer(g.ARRAY_BUFFER,buf[2]);g.bufferData(g.ARRAY_BUFFER,ready.g,g.STATIC_DRAW);at('g',3,g.FLOAT,false,12,0)
   g.bindBuffer(g.ARRAY_BUFFER,buf[3]);g.bufferData(g.ARRAY_BUFFER,ready.f,g.STATIC_DRAW);at('f',4,g.UNSIGNED_SHORT,false,8,0)
   g.bindVertexArray(null);g.bindBuffer(g.ARRAY_BUFFER,null);count=data.vertices
  },
  onRemove(m,g){g.deleteTexture(tex);tex=null;for(const b of buf||[])g.deleteBuffer(b);g.deleteVertexArray(vao);g.deleteProgram(prog);vao=prog=buf=gl=null;sent=null},
  render(g,a){
   const M=a.defaultProjectionData?.mainMatrix||a.modelViewProjectionMatrix;if(!M||!prog)return
   // Nur hier, nie zwischendurch: MapLibre merkt sich, welcher Puffer gebunden ist.
   if(stale){stale=paint=false;layer.fill(g)}else if(paint){paint=false;g.bindBuffer(g.ARRAY_BUFFER,buf[1]);g.bufferData(g.ARRAY_BUFFER,colours(),g.STATIC_DRAW);g.bindBuffer(g.ARRAY_BUFFER,null)}
   // Verschiebung und Maßstab in doppelter Genauigkeit einrechnen, sonst zittern die Ecken beim Heranzoomen.
   const [ox,oy]=data.origin,X=(ox+W)/(2*W),Y=(W-oy)/(2*W),s=.01/(2*W),lat=Math.atan(Math.sinh(oy/W*Math.PI)),zs=s/Math.cos(lat),R=new Float32Array(16)
   for(let i=0;i<4;i++){R[i]=M[i]*s;R[4+i]=-M[4+i]*s;R[8+i]=M[8+i]*zs;R[12+i]=M[i]*X+M[4+i]*Y+M[12+i]}
   matrix=R;const T=map.getTerrain?.(),ex=T?+T.exaggeration||0:0;layer.ex=ex
   // Solange das Gelände noch lädt, liegt die Karte auf 0 m. Dann würden die Häuser hoch in der Luft stehen. Im Flachland fällt das nicht auf.
   if(ex>0&&data.list[0].base>25&&Math.abs(map.queryTerrainElevation(map.getCenter())||0)<1){matrix=null;return}
   const L=light(),az=L.az*Math.PI/180,al=Math.max(9,L.alt)*Math.PI/180,shade=ex>0?shadow():0
   const V=Buildings.view(map,R,data.origin,ex)
   g.useProgram(prog);g.bindVertexArray(vao);g.uniform1f(U.w0,V.w0);g.uniform3fv(U.eye,V.eye);g.uniform3fv(U.sky,look.sky||[.55,.72,.9]);g.uniform3fv(U.fog,look.fog||[.92,.94,.92]);g.uniform1f(U.lamp,look.lamp??(L.night?1:0));g.uniform1f(U.haze,look.haze??.8);g.uniform1f(U.fine,look.windows===false||typeof Nature3D==='object'&&Nature3D.share<.4?0:1);g.uniformMatrix4fv(U.m,false,R);g.uniform1f(U.ex,ex)
   g.uniform3f(U.sun,Math.sin(az)*Math.cos(al),Math.cos(az)*Math.cos(al),Math.sin(al));g.uniform3fv(U.tint,L.night?[.62,.7,1]:L.alt<12?[1,.82,.62]:[1,.98,.94])
   g.uniform1f(U.amb,L.night?(look.bright?.6:.58):.62);g.uniform1f(U.dir,(L.night?.16:.5)*(L.dull??1));const al2=Math.max(.05,Math.min(1,L.opacity??1))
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
  if(!matrix||!data||!map.getLayer(ID))return -1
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
  t.textContent=b.roof&&!b.osm?'Gebäude mit '+b.roof:'Gebäude';s.textContent=(b.guess?'Höhe unbekannt':num(b.height,1)+' m hoch')+' · Boden '+num(b.base,0)+' m ü. NHN';q.textContent=b.osm?'Umriss und Höhe: OpenStreetMap. Dachform, Fenster und Farbe frei gewählt.':'Amtliches LoD2-Modell, LGLN. Fenster und Farbe frei gewählt.';el.append(t,s,q)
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
  if(!want||broken)return;if(osm)return osm.load({map,has:()=>set?.key||'',swap,wanted:()=>want&&!broken})
  if(map.getZoom()<RANGE||!R()?.roofSet||typeof DecompressionStream!=='function')return
  const c=map.getCenter().wrap();await R().load(c.lng,c.lat)
  const next=R().roofSet(c.lng,c.lat),key=next?.key||'';if(!want||key===loading||key===(set?.key||'')&&!loading)return
  if((failed.get(key)||0)>2)return
  loading=key
  if(!next)return swap(null,null)
  const got=await Promise.allSettled(next.files.map(file));if(loading!==key)return
  const ok=got.flatMap((g,i)=>g.status==='fulfilled'?[i]:[])
  if(ok.length<got.length){failed.set(key,(failed.get(key)||0)+1);console.warn(got.find(g=>g.reason)?.reason)}
  if(!ok.length){loading='';return}
  const full=await prepare(merge(ok.map(i=>got[i].value)));if(loading!==key)return
  swap(full,{...next,boxes:ok.map(i=>next.boxes[i])})
 }
 // Neue Gebäude ersetzen die alten in einem Zug. Schatten und Auswahl verfallen, die Ebene bleibt, solange es Häuser gibt.
 function swap(d,s){
  loading='';const on=map.getLayer(ID);if(on)select(-1);if(on&&!(d?.list.length&&prog))map.removeLayer(ID);credit(false)
  data=d?.list.length?d:null;set=data?s:s&&{...s,boxes:[]};boxes=null;cast=null;matrix=null;stale=!!(data&&prog);if(want)ready()
 }
 // Eigene 3D-Ebenen haben keine Quellenangabe. Eine unsichtbare Umrisslinie bringt sie in die Karte.
 function credit(on){const id=ID+'-credit';if(on){if(!map.getSource(id))map.addSource(id,{type:'geojson',data:area(),attribution:set.attribution||''});if(!map.getLayer(id))map.addLayer({id,type:'line',source:id,paint:{'line-opacity':0}})}
  else{if(map.getLayer(id))map.removeLayer(id);if(map.getSource(id))map.removeSource(id)}}
 // Einzige Schaltstelle für die Karte. Rückgabe: true, wenn die amtlichen Gebäude sichtbar sind.
 function sync(m,on,opts,before,done){
  if(!map){map=m;map.on('moveend',load);if(osm)osm.watch(map,load)
   map.on('click',e=>{if(!map.getLayer(ID)||osm?.other?.(e.point))return select(-1);const ids=['trk','trk-dash','trk-hit','selseg'].filter(i=>map.getLayer(i));if(ids.length&&map.queryRenderedFeatures(e.point,{layers:ids}).length)return select(-1);select(at(e.point.x,e.point.y))})}
  const old=JSON.stringify([look.style,look.snow]);{const was=gl&&data?light():null;look={...opts};if(was&&!opts.fast&&!Motion.still()&&(Math.abs(turn(0,(look.az??200)-was.az,1))>1||Math.abs((look.alt??45)-was.alt)>1)){from=was;t0=performance.now()}else if(opts.fast||!was)from=null}
  want=!!on;ready=done;load()
  if(!want||!data||broken){if(map.getLayer(ID)){select(-1);map.removeLayer(ID)}credit(false);return false}
  credit(true)
  if(!map.getLayer(ID)){try{map.addLayer(layer,before)}catch(e){console.warn(e);return false}}
  else{map.moveLayer(ID,before);if(old!==JSON.stringify([look.style,look.snow])&&gl)paint=true}
  map.triggerRepaint();return true
 }
 // Fläche, in der amtliche Gebäude die OSM-Blöcke ersetzen
 const area=()=>({type:'MultiPolygon',coordinates:(set?.boxes||[]).map(([a,b,c,d])=>[[[a,b],[c,b],[c,d],[a,d],[a,b]]])})
 const covers=(lng,lat)=>!!data&&!!set&&set.boxes.some(b=>lng>b[0]&&lng<b[2]&&lat>b[1]&&lat<b[3])
 // Hindernisse für den Kameraschutz: [West, Süd, Ost, Nord, Höhe]
 let boxes=null
 const obstacles=()=>!data||!map?.getLayer(ID)?[]:boxes||=data.list.map(b=>[...lngLat(b.box[0],b.box[1]),...lngLat(b.box[2],b.box[3]),b.height])
 return {sync,reload:load,shade,roofs,covers,area,merge,prepare,obstacles,decode,vertices,grounds,facades,at,select,get boxes(){return set?.boxes||[]},fade(v){look.opacity=v;map?.triggerRepaint()},get data(){return data},get key(){return set?.key||''}}
}
/* Lage der Kamera im Koordinatensystem eines Datensatzes (cm ab origin) und w der Kartenmitte: für Dunst und Spiegelung. */
Buildings.view=(map,M,origin,ex)=>{
 const H=20037508.342789244,c=map.getCenter(),x=(c.lng/180*H-origin[0])*100,y=(Math.asinh(Math.tan(c.lat*Math.PI/180))/Math.PI*H-origin[1])*100,z=(ex>0?map.queryTerrainElevation(c)||0:0)*100
 const A=[0,1,3].map(i=>[M[i],M[4+i],M[8+i],-M[12+i]]),det=(a,b,c)=>a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]),D=det(...A)||1,col=k=>det(...A.map(r=>r.slice(0,3).map((v,i)=>i===k?r[3]:v)))/D
 return {w0:Math.max(1e-6,M[3]*x+M[7]*y+M[11]*z+M[15]),eye:[col(0),col(1),col(2)]}
}
const Lod2=Buildings('lod2')
/* Weltweit: OSM-Häuser der geladenen Kartenkacheln rund um die Mitte. Wo amtliche Gebäude stehen, bleiben sie weg. */
const OsmHouses=(()=>{
 const HALF=20037508.342789244,bank=new Map();let job=0,busy=false,again=false,t=0,opts=()=>({})
 const phone=()=>typeof matchMedia==='function'&&matchMedia('(pointer:coarse)').matches
 const api=Buildings('town3d',{
  other:p=>Lod2.at(p.x,p.y)>=0,
  watch(map,load){map.on('sourcedata',e=>{if(e.sourceId==='ofm'&&!t)t=setTimeout(()=>{t=0;load()},700)})},
  async load({map,has,swap,wanted}){
   if(busy){again=true;return}
   if(map.getZoom()<14.2||!map.getSource('ofm')||typeof Town!=='object')return
   busy=true;const me=++job
   try{
    const c=map.getCenter().wrap(),n=2**14,X=(c.lng+180)/360*n,Y=(1-Math.asinh(Math.tan(c.lat*Math.PI/180))/Math.PI)/2*n,tiles=new Map(),boxes=JSON.stringify(Lod2.data?Lod2.boxes:[])
    for(const f of map.querySourceFeatures('ofm',{sourceLayer:'building'})){if(f._z!==14)continue;const k=f._x+','+f._y;let a=tiles.get(k);if(!a){const d=Math.hypot(Math.max(0,f._x-X,X-f._x-1),Math.max(0,f._y-Y,Y-f._y-1));tiles.set(k,a={x:f._x,y:f._y,d,list:[]})}a.list.push(f)}
    let room=phone()?6000:13000;const pick=[...tiles.values()].filter(a=>a.d<1.1).sort((a,b)=>a.d-b.d).filter((a,i)=>(room-=a.list.length)>=0||!i)
    const key=pick.map(a=>a.x+','+a.y+':'+a.list.length).sort().join(' ')+(pick.length?boxes:'')
    if(key===has())return
    const {ground,rgb}=opts(),parts=[]
    for(const a of pick){const k=a.x+','+a.y+':'+a.list.length+boxes;let p=bank.get(k)
     if(!p){p=await Town.tile(a.x,a.y,a.list,{skip:Lod2.covers,ground,rgb,pause:()=>new Promise(ok=>setTimeout(ok))});bank.set(k,p);while(bank.size>12)bank.delete(bank.keys().next().value)}
     if(!wanted())return
     parts.push(p)}
    if(me!==job)return
    const full=parts.filter(p=>p.list.length),next=full.length?await api.prepare(api.merge(full)):null;if(me!==job||!wanted())return
    swap(next,{key,boxes:pick.map(a=>Town.degrees(Town.box(a.x,a.y)))})
   }catch(e){console.warn('Häuser aus OpenStreetMap nicht möglich',e)}
   finally{busy=false;if(again){again=false;setTimeout(()=>{if(wanted())api.reload()},60)}}
  }})
 api.setup=f=>{opts=f}
 return api
})()
if(typeof module!=='undefined')module.exports=Object.assign(Lod2,{Buildings,OsmHouses})
