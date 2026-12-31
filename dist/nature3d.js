'use strict'
/* LH2GPX · Bäume in 3D: Wälder, Parks, Gärten und Gebüsch der Karte bekommen echte Baumkörper. Die Flächen stammen aus
   OpenStreetMap, der einzelne Baum (Stelle, Größe, Art) ist frei gewählt. Auf Häusern, Straßen, Wasser und entlang der
   eigenen Wege steht nie einer. Ein Baum besteht aus wenigen Dreiecken, das Laub entsteht auf der Grafikkarte. */
const Nature3D=(()=>{
 const HALF=20037508.342789244,rad=Math.PI/180,ID='trees3d',N=1024,CELL=8
 const mx=lng=>lng/180*HALF,my=lat=>Math.asinh(Math.tan(lat*rad))/Math.PI*HALF
 const lngLat=(x,y)=>[x/HALF*180,Math.atan(Math.sinh(y/HALF*Math.PI))/rad]
 const hash=(x,y,k=0)=>{let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(k,2147483647)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
 /* Wo wächst was: Rot = Wald, Grün = lockerer Bewuchs, Blau = frei halten. Eine Zelle wird zu höchstens einem Baum. */
 const WOOD=250,LOOSE={park:.3,garden:.34,cemetery:.34,allotments:.3,scrub:.5,shrubbery:.6,golf_course:.12,village_green:.3,recreation_ground:.16,residential:.2,neighbourhood:0,suburb:0,quarter:0,school:.1,hospital:.14,university:.14,college:.12,kindergarten:.2,zoo:.35,playground:.2,meadow:.015,grassland:.03,grass:.05,wetland:.06,plant_nursery:.3}
 // Standorte aus der gemalten Karte. px: RGBA, n: Kantenlänge, f: Ausschnitt. Feste Plätze je Weltzelle, damit beim Verschieben nichts springt.
 function plant(px,n,f,{most=9000,conifers=.3,ex=f.x,ey=f.y,ez=0,look=null}={}){
  const step=CELL*f.scale,i0=Math.floor((f.x-f.half)/step),i1=Math.ceil((f.x+f.half)/step),j0=Math.floor((f.y-f.half)/step),j1=Math.ceil((f.y+f.half)/step),out=[],r=n/(2*f.half)
  for(let j=j0;j<j1;j++)for(let i=i0;i<i1;i++){
   const x=(i+.12+.76*hash(i,j,1))*step,y=(j+.12+.76*hash(i,j,2))*step,u=(x-f.x+f.half)*r|0,v=(f.y+f.half-y)*r|0;if(u<0||v<0||u>=n||v>=n)continue
   const k=(v*n+u)*4;if(px[k+2]>90)continue
   const wood=px[k]>120,p=wood?.62:px[k+1]/255;if(!p||hash(i,j,3)>=p)continue
   const s=hash(i,j,4),dx=x-ex,dy=y-ey,d=Math.hypot(dx/f.scale,dy/f.scale,ez)
   /* Reihenfolge nach Bildwirkung: nah dicht, fern lockerer, außerhalb des Blicks zuletzt. Wird gekürzt, dünnt die ganze
      Ansicht gleichmäßig aus. Eine Kante oder ein Loch im Wald entsteht so nie. */
   const side=look!==null&&dx*Math.sin(look)+dy*Math.cos(look)<Math.hypot(dx,dy)*.5,rank=(.04+hash(i,j,5))*d*d*(side?9:1)
   // Baumarten stehen in Gruppen beisammen.
   const patch=hash(Math.floor(i/9),Math.floor(j/9),6)*.6+hash(i,j,7)*.4,type=!wood&&p>.45?2:wood?(patch<conifers?1:0):(hash(i,j,8)<conifers*.35?1:hash(i,j,8)>.86?2:0)
   const h=(type===2?2+2*s:wood?12+11*s:6+8*s)
   out.push({x,y,h,r:h*(type===1?.2:type===2?.62:(wood?.39:.34)+.08*hash(i,j,9)),type,seed:hash(i,j,10),d,rank})}
  out.sort((a,b)=>a.rank-b.rank);if(out.length>most){out.length=most
   // Wo Bäume fehlen, werden die übrigen breiter und etwas höher.
   const top=out[most-1].rank;for(const t of out){const part=Math.min(1,top/(t.d*t.d)),g=Math.min(1.55,1/Math.sqrt(Math.max(.05,part)));t.r*=g;t.h*=1+(g-1)*.35}}
  return out
 }
 // Kugel aus 80 Dreiecken, dazu ein Stamm und für Nadelbäume Kegel. part: 0 Stamm, 1 Laub, 2 Nadeln.
 function sphere(sub){
  const t=(1+Math.sqrt(5))/2;let v=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(p=>{const l=Math.hypot(...p);return p.map(c=>c/l)}),f=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]].map(t=>t.map(i=>v[i]))
  const mid=(a,b)=>{const m=a.map((c,i)=>c+b[i]),l=Math.hypot(...m);return m.map(c=>c/l)}
  for(;sub--;)f=f.flatMap(([a,b,c])=>{const x=mid(a,b),y=mid(b,c),z=mid(c,a);return [[a,x,z],[x,b,y],[z,y,c],[x,y,z]]})
  return f}
 /* Je Ecke: Lage (Einheitsbaum: Höhe 1, Kronenradius 1), Normale, Teil. */
 function mesh(kind,fine,few){
  const o=[],put=(p,n,part)=>o.push(...p,...n,part)
  const ball=(cx,cy,cz,rx,rz,sub)=>{for(const t of sphere(sub))for(const p of t)put([cx+p[0]*rx,cy+p[1]*rx,cz+p[2]*rz],p,1)}
  const cone=(z0,z1,r0,r1,seg,part)=>{for(let i=0;i<seg;i++){const a=i/seg*2*Math.PI,b=(i+1)/seg*2*Math.PI,A=[Math.cos(a),Math.sin(a)],B=[Math.cos(b),Math.sin(b)],P=[[A[0]*r0,A[1]*r0,z0],[B[0]*r0,B[1]*r0,z0],[B[0]*r1,B[1]*r1,z1],[A[0]*r1,A[1]*r1,z1]],n=q=>[q[0]*.88,q[1]*.88,part?.47:0]
   put(P[0],n(A),part);put(P[1],n(B),part);put(P[2],n(B),part);if(r1>0){put(P[0],n(A),part);put(P[2],n(B),part);put(P[3],n(A),part)}}}
  // Kahler Laubbaum: Stamm, der sich dreimal verzweigt. Jeder Ast sind zwei gekreuzte, spitz zulaufende Flächen.
  if(kind===3){let q=7;const R=()=>(q=q*16807%2147483647)/2147483647
   const limb=(p,v,l,w,deep)=>{const n=Math.hypot(...v),d=v.map(c=>c/n),e=p.map((c,i)=>c+d[i]*l*(i<2?2.6:1)),a=Math.hypot(d[0],d[1])>.05?[-d[1],d[0],0]:[1,0,0],al=Math.hypot(...a),u=a.map(c=>c/al),b=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],w2=w*.55
    for(const s of deep>1?[u,b]:[u]){const z=(c,k,i)=>c+s[i]*k*(i<2?1:.38),A=p.map((c,i)=>z(c,w,i)),B=p.map((c,i)=>z(c,-w,i)),C=e.map((c,i)=>z(c,-w2,i)),D=e.map((c,i)=>z(c,w2,i)),m=[d[0]*.3+.2,d[1]*.3+.1,.75];put(A,m,3);put(B,m,3);put(C,m,3);put(A,m,3);put(C,m,3);put(D,m,3)}
    if(!deep)return;const k=fine?deep===3?5:4:deep===3?5:3,t=R()*6.28;for(let i=0;i<k;i++){const g=t+i/k*6.283+R()*.7,o=.45+.5*R()+(deep<3?.1:0);limb(p.map((c,j)=>c+(e[j]-c)*(.62+.38*i/(k-1))),[d[0]+Math.cos(g)*o,d[1]+Math.sin(g)*o,d[2]*.8+.12],l*(.6+.14*R()),w*(fine?.52:.6),deep-1)}}
   limb([0,0,0],[.02,.03,1],.34,fine?.085:.1,fine?3:2);return Float32Array.from(o)}
  if(kind===1){if(fine)cone(0,.2,.13,.11,5,0);const L=fine?4:2;for(let i=0;i<L;i++)cone(.1+.72*i/L,Math.min(1,.1+.72*i/L+(fine?.42:.62)),1-.68*i/L,0,fine?9:6,2)}
  else if(kind===2)ball(0,0,.45,1,.55,fine?1:0)
  else{if(fine){cone(0,.45,.13,.08,5,0);ball(0,0,.63,.86,.36,1);ball(.38,.2,.5,.58,.24,1);ball(-.36,-.24,.54,.56,.23,1)}else ball(0,0,.6,.95,.39,few?0:1)}
  return Float32Array.from(o)}
 const VS=`#version 300 es
in vec3 p;in vec3 n;in float part;in vec4 t;in vec4 s;uniform mat4 m;uniform float ex,w0,k;uniform vec3 eye;out vec3 N;out vec3 O;out vec3 V;out float far;out float H;flat out vec3 S;flat out float P;
void main(){float a=s.y*6.2832,c=cos(a),d=sin(a);mat2 r=mat2(c,d,-d,c);vec3 q=p;
if(part==1.)q+=n*vec3(.16,.16,.05)*sin(p.x*5.+s.y*40.)*cos(p.y*4.6+p.z*9.+s.y*17.);
O=vec3(q.xy*s.x,q.z*t.w);H=q.z;vec3 w=vec3(t.xy+r*q.xy*s.x*100.*k,t.z*100.*ex+q.z*t.w*100.);N=vec3(r*n.xy,n.z);S=vec3(s.y,s.z,s.w);P=part;V=eye-w;gl_Position=m*vec4(w,1.);far=gl_Position.w/w0;}`
 const FS=`#version 300 es
precision highp float;in vec3 N;in vec3 O;in vec3 V;in float far;in float H;flat in vec3 S;flat in float P;uniform vec3 sun,tint,sky,fog,leafA,leafB;uniform float amb,dir,haze,bare,snow;out vec4 o;
float h3(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float noise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 e=vec2(0.,1.);return mix(mix(mix(h3(i),h3(i+e.yxx),f.x),mix(h3(i+e.xyx),h3(i+e.yyx),f.x),f.y),mix(mix(h3(i+e.xxy),h3(i+e.yxy),f.x),mix(h3(i+e.xyy),h3(i+e.yyy),f.x),f.y),f.z);}
void main(){vec3 n=normalize(N),e=normalize(V);if(dot(n,e)<0.)n=-n;vec3 c;float px=length(fwidth(O)),edge=abs(dot(n,e)),leaf=.5,mist=haze*(1.-exp(-max(0.,far-1.25)*.42));
if(P<.5||P>2.5){c=mix(vec3(.31,.26,.21),vec3(.46,.41,.35),P>2.5?H*.8+S.x*.2:S.x);}
else{vec3 q=O+S.x*57.;leaf=mix(noise(q*vec3(1.6,1.6,P>1.5?3.4:1.6))*.6+noise(q*3.7)*.4,.5,smoothstep(.35,1.3,px));
 bool naked=P<1.5&&bare>.5;if(naked)leaf=mix(noise(vec3(q.xy*4.2,q.z*1.7))*.55+noise(q*7.5)*.45,.5,smoothstep(.2,.9,px));float hole=naked?.4:.17;if(leaf<hole+(1.-smoothstep(.0,.55,edge))*.3)discard;
 c=P>1.5?mix(vec3(.12,.25,.17),vec3(.2,.34,.2),S.x):naked?mix(vec3(.42,.36,.31),vec3(.54,.48,.41),S.x):mix(leafA,leafB,S.x);
 c*=.62+.72*leaf;n=normalize(n+(leaf-.5)*vec3(.9,-.7,.8));}
float up=.5+.5*n.z,d=max(0.,dot(n,sun)*.8+.2),back=pow(max(0.,dot(-e,sun)),4.)*(P>.5&&P<2.5?.35:0.);
c=mix(c,vec3(.93,.96,.99),snow*smoothstep(.25,.75,n.z+(leaf-.5)*.8)*(P>2.5?.5:.85));
c*=amb*(.55+.5*up)*mix(vec3(1.),sky*1.25+.12,.25)+dir*(d+back)*tint*1.15;c*=mix(.62,1.05,smoothstep(.05,.8,H));
o=vec4(min(mix(c,fog,mist),vec3(1.)),1.);}`
 let map=null,on=false,look={},trees=[],data=null,frame=null,cv=null,ac=null,wait=0,busy=false,again=false,rev=0,stamp='',info=null,gl=null,prog=null,U={},sets=[],inst=null,dirty=false,broken=false
 const phone=()=>matchMedia('(pointer:coarse)').matches
 /* Tempobremse: Ruckelt die Karte beim Bewegen, zeichnet sie zuerst weniger ferne Bäume, zuletzt glatte Hauswände.
    Das gilt bis zum Neuladen, damit nichts hin und her springt. */
 let share=1,last=0,sum=0,n=0
 function pace(now,moving){const dt=now-last;last=now;if(!moving||!(dt>0)||dt>250){return share}
  // iPhones im Stromsparmodus zeichnen höchstens 30 Bilder je Sekunde (33 ms). Das ist kein Ruckeln.
  sum+=dt;n++;if(n>=60){if(sum/n>45)share=share>.8?.7:share>.6?.5:.3;sum=n=0}return share}
 // Instanzen: x, y (cm ab Ursprung), Boden (m), Höhe (m) | Radius (m), Zufall, Art, frei. Je Art zuerst die nahen Bäume.
 function pack(f){
  let near=phone()?400:1500;const reach=Math.min(700,(trees.reduce((m,t)=>Math.min(m,t.d),1/0)||0)*1.7),groups=[0,1,2].flatMap(k=>[true,false].map(fine=>({k,fine,list:[]})))
  for(const t of trees)groups[t.type*2+(t.d<reach&&near-->0?0:1)].list.push(t)
  const a=new Float32Array(trees.length*8);let i=0
  for(const g of groups){g.first=i;for(const t of g.list){a.set([(t.x-f.x)*100,(t.y-f.y)*100,t.base,t.h,t.r,t.seed,t.type,0],i*8);i++}g.count=g.list.length;delete g.list}
  return {array:a,groups,origin:[f.x,f.y],scale:f.scale}}
 const layer={id:ID,type:'custom',renderingMode:'3d',
  onAdd(m,g){try{this.setup(g)}catch(e){broken=true;prog=null;console.warn(e)}},
  setup(g){gl=g;const sh=(t,s)=>{const o=g.createShader(t);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));return o}
   prog=g.createProgram();for(const [t,s] of [[g.VERTEX_SHADER,VS],[g.FRAGMENT_SHADER,FS]]){const o=sh(t,s);g.attachShader(prog,o);g.deleteShader(o)}
   g.linkProgram(prog);if(!g.getProgramParameter(prog,g.LINK_STATUS))throw Error(g.getProgramInfoLog(prog))
   for(const k of ['m','ex','w0','k','eye','sun','tint','sky','fog','leafA','leafB','amb','dir','haze','bare','snow'])U[k]=g.getUniformLocation(prog,k)
   inst=g.createBuffer();sets=[0,1,2,3].flatMap(k=>[true,false].map(fine=>{const v=mesh(k,fine,phone()),vao=g.createVertexArray(),b=g.createBuffer(),L=n=>g.getAttribLocation(prog,n)
    g.bindVertexArray(vao);g.bindBuffer(g.ARRAY_BUFFER,b);g.bufferData(g.ARRAY_BUFFER,v,g.STATIC_DRAW)
    for(const [n,size,off] of [['p',3,0],['n',3,12],['part',1,24]]){g.enableVertexAttribArray(L(n));g.vertexAttribPointer(L(n),size,g.FLOAT,false,28,off)}
    g.enableVertexAttribArray(L('t'));g.vertexAttribDivisor(L('t'),1);g.enableVertexAttribArray(L('s'));g.vertexAttribDivisor(L('s'),1)
    return {vao,b,n:v.length/7,t:L('t'),s:L('s')}}))
   g.bindVertexArray(null);g.bindBuffer(g.ARRAY_BUFFER,null);dirty=true},
  onRemove(m,g){for(const s of sets){g.deleteBuffer(s.b);g.deleteVertexArray(s.vao)}g.deleteBuffer(inst);g.deleteProgram(prog);prog=inst=gl=null;sets=[]},
  render(g,a){
   const M=a.defaultProjectionData?.mainMatrix||a.modelViewProjectionMatrix;if(!M||!prog||!data||!data.array.length)return
   const T=map.getTerrain?.(),ex=T?+T.exaggeration||0:0,[ox,oy]=data.origin
   if(ex>0&&data.array[2]>25&&Math.abs(map.queryTerrainElevation(map.getCenter())||0)<1)return
   const X=(ox+HALF)/(2*HALF),Y=(HALF-oy)/(2*HALF),s=.01/(2*HALF),zs=s*data.scale,R=new Float32Array(16)
   for(let i=0;i<4;i++){R[i]=M[i]*s;R[4+i]=-M[4+i]*s;R[8+i]=M[8+i]*zs;R[12+i]=M[i]*X+M[4+i]*Y+M[12+i]}
   const V=Buildings.view(map,R,data.origin,ex),az=(look.az??200)*rad,al=Math.max(9,look.alt??45)*rad
   g.useProgram(prog);g.uniformMatrix4fv(U.m,false,R);g.uniform1f(U.ex,ex);g.uniform1f(U.k,data.scale);g.uniform1f(U.w0,V.w0);g.uniform3fv(U.eye,V.eye)
   g.uniform3f(U.sun,Math.sin(az)*Math.cos(al),Math.cos(az)*Math.cos(al),Math.sin(al));g.uniform3fv(U.tint,look.night?[.62,.7,1]:look.alt<12?[1,.82,.62]:[1,.98,.94])
   g.uniform3fv(U.sky,look.sky||[.55,.72,.9]);g.uniform3fv(U.fog,look.fog||[.92,.94,.92]);g.uniform1f(U.haze,look.haze??.8)
   g.uniform1f(U.amb,look.night?.68:.66);g.uniform1f(U.dir,(look.night?.26:.62)*(look.dull??1));g.uniform1f(U.bare,look.season==='winter'?1:0);g.uniform1f(U.snow,look.snow?1:0)
   const L={spring:[[.36,.55,.24],[.55,.7,.34]],summer:[[.2,.38,.17],[.38,.52,.24]],autumn:[[.62,.32,.12],[.78,.6,.2]],winter:[[.4,.35,.3],[.5,.45,.38]]}[look.season]||[[.2,.38,.17],[.38,.52,.24]];g.uniform3fv(U.leafA,L[0]);g.uniform3fv(U.leafB,L[1])
   g.enable(g.DEPTH_TEST);g.depthFunc(g.LEQUAL);g.depthMask(true);g.disable(g.CULL_FACE);g.disable(g.STENCIL_TEST);g.disable(g.BLEND)
   g.bindBuffer(g.ARRAY_BUFFER,inst);if(dirty){g.bufferData(g.ARRAY_BUFFER,data.array,g.STATIC_DRAW);dirty=false}
   data.groups.forEach((q,i)=>{const count=Math.ceil(q.count*share);if(!count)return;const e=sets[look.season==='winter'&&i<2?i+6:i];g.bindVertexArray(e.vao);g.vertexAttribPointer(e.t,4,g.FLOAT,false,32,q.first*32);g.vertexAttribPointer(e.s,4,g.FLOAT,false,32,q.first*32+16);g.drawArraysInstanced(g.TRIANGLES,0,e.n,count)})
   g.bindVertexArray(null);g.bindBuffer(g.ARRAY_BUFFER,null);g.enable(g.BLEND)}}
 // Standort der Kamera über dem Boden (Öffnungswinkel der Karte 36,87°: Abstand = 1,5 Bildhöhen).
 function eye(c,z,scale,b){const p=map.getPitch()*rad,far=1.5*map.getContainer().clientHeight*78271.517/scale/2**z,back=far*Math.sin(p)*scale;return {ex:mx(c.lng)-Math.sin(b)*back,ey:my(c.lat)-Math.cos(b)*back,ez:far*Math.cos(p),look:p>.5?b:null}}
 // Ausschnitt: beim schrägen Blick liegt er vor der Kamera.
 function want(){const c=map.getCenter().wrap(),z=map.getZoom(),scale=1/Math.cos(c.lat*rad),half=Math.max(650,Math.min(phone()?1700:2200,1100*2**(15.6-z)))*scale,p=Math.sin(map.getPitch()*rad)*half*.4,b=map.getBearing()*rad;return {x:mx(c.lng)+Math.sin(b)*p,y:my(c.lat)+Math.cos(b)*p,half,scale,...eye(c,z,scale,b)}}
 function mask(f){
  cv||=Object.assign(document.createElement('canvas'),{width:N,height:N});const g=cv.getContext('2d',{willReadFrequently:true}),r=N/(2*f.half),m=f.scale*r
  g.globalCompositeOperation='source-over';g.fillStyle='#000';g.fillRect(0,0,N,N);g.lineJoin='round'
  const path=c=>{for(const l of c){let first=true;for(const p of l){const x=(mx(p[0])-f.x+f.half)*r,y=(f.y+f.half-my(p[1]))*r;first?g.moveTo(x,y):g.lineTo(x,y);first=false}}}
  const rings=q=>q.type==='Polygon'?q.coordinates:q.type==='MultiPolygon'?q.coordinates.flat():q.type==='LineString'?[q.coordinates]:q.type==='MultiLineString'?q.coordinates:[]
  const each=(l,fn)=>{for(const x of map.querySourceFeatures('ofm',{sourceLayer:l}))if(x._z===undefined||x._z>=13)fn(x)}
  const fill=(x,c)=>{g.fillStyle=c;g.beginPath();path(rings(x.geometry));g.fill('evenodd')},line=(x,c,w)=>{g.strokeStyle=c;g.lineWidth=w*m;g.beginPath();path(rings(x.geometry));g.stroke()}
  const late=[];let green=0
  each('landuse',x=>{const p=LOOSE[x.properties.class];if(p)fill(x,'rgb(0,'+Math.round(p*255)+',0)'),green++})
  each('landcover',x=>{const q=x.properties;if(q.class==='wood')late.push(x);else{const p=LOOSE[q.subclass]??0;fill(x,'rgb(0,'+Math.round(p*255)+',0)');if(p)green++}})
  for(const x of late)fill(x,'rgb('+WOOD+',0,0)');green+=late.length
  each('landuse',x=>{if(/^(pitch|track|railway|stadium|quarry)$/.test(x.properties.class))fill(x,'#00f')})
  each('water',x=>{if(x.properties.brunnel!=='tunnel'){fill(x,'#00f');line(x,'#00f',5)}})
  each('waterway',x=>line(x,'#00f',5))
  each('building',x=>{fill(x,'#00f');line(x,'#00f',6)})
  each('transportation',x=>{const q=x.properties;if(q.brunnel==='tunnel')return;line(x,'#00f',{motorway:34,trunk:26,primary:19,secondary:16,tertiary:14,minor:11,rail:14,transit:10,service:8,track:7,path:5}[q.class]||8)})
  // Eigene Wege bleiben frei, damit sie im Wald nicht verschwinden.
  for(const id of ['tracks','live'])if(map.getSource(id))for(const x of map.querySourceFeatures(id))line(x,'#00f',16)
  return {px:g.getImageData(0,0,N,N).data,green}}
 async function build(){
  if(!on||broken||map.getZoom()<14||!map.getSource('ofm')){return}
  if(busy){again=true;return}
  busy=true
  try{
   const f=want(),t=performance.now(),m=mask(f);let sum=0;for(let i=0;i<m.px.length;i+=404)sum=Math.imul(sum,31)+m.px[i]+m.px[i+1]*3+m.px[i+2]*7|0
   const key=[f.x|0,f.y|0,f.half|0,f.ex|0,f.ey|0,sum].join();if(key===stamp)return
   ac?.abort();const me=ac=new AbortController(),G=65,pts=[]
   for(let j=0;j<G;j++)for(let i=0;i<G;i++){const [lng,lat]=lngLat(f.x-f.half+2*f.half*i/(G-1),f.y+f.half-2*f.half*j/(G-1));pts.push([lat,lng])}
   const t1=performance.now(),h=(await DEM.sample(pts,{maxTiles:16,signal:me.signal,regional:!!look.fine})).heights,t2=performance.now();if(!on||me!==ac)return
   const mid=h[(G*G)>>1]||0,lat=Math.abs(lngLat(f.x,f.y)[1]),list=plant(m.px,N,f,{most:phone()?12000:26000,ex:f.ex,ey:f.ey,ez:f.ez,look:f.look,conifers:lat<30?.05:Math.max(lat>58?.7:.3,Math.min(.9,(mid-300)/500))})
   trees=list.filter(q=>{q.base=Shade.bilinear(h,G,(q.x-f.x+f.half)/(2*f.half)*(G-1),(f.y+f.half-q.y)/(2*f.half)*(G-1));return Number.isFinite(q.base)&&q.base<(lat<50?2300:lat<60?1500:700)+(q.seed-.5)*200})
   stamp=key;frame=f;data=pack(f);dirty=true;rev++;info={trees:trees.length,ms:Math.round(t1-t+performance.now()-t2)};Shade.touch();map.triggerRepaint()
  }catch(e){if(e.name!=='AbortError')console.warn('Bäume nicht möglich',e)}
  finally{busy=false;if(again){again=false;soon(200)}}}
 const soon=ms=>{if(on&&!wait)wait=setTimeout(()=>{wait=0;build()},ms)}
 const moved=()=>{if(!frame||!on)return soon(250);const f=want();if(Math.hypot(f.x-frame.x,f.y-frame.y)>frame.half*.22||f.half/frame.half>1.25||frame.half/f.half>1.5||f.look!==null&&(frame.look===null||Math.cos(f.look-frame.look)<.9)||Math.hypot(f.ex-frame.ex,f.ey-frame.ey)>frame.half*.4)soon(250)}
 function sync(m,yes,opts,before){
  if(!map){map=m;map.on('moveend',moved);if(!navigator.webdriver)map.on('render',()=>pace(performance.now(),on&&map.isMoving()));map.on('sourcedata',e=>{if((e.sourceId==='ofm'||e.sourceId==='tracks')&&e.isSourceLoaded)soon(900)})}
  look=opts||look;const was=on;on=!!yes&&!broken
  if(!on){if(was){ac?.abort();trees=[];data=frame=null;stamp='';rev++}if(map.getLayer(ID))map.removeLayer(ID);return}
  if(!map.getLayer(ID)){try{map.addLayer(layer,before)}catch(e){console.warn(e);return}}else map.moveLayer(ID,before)
  if(!was)soon(150);map.triggerRepaint()}
 return {sync,plant,mesh,pace,get share(){return share},get trees(){return look.season==='winter'?trees.filter(t=>t.type):trees},get rev(){return rev},get info(){return info}}
})()
if(typeof module!=='undefined')module.exports=Nature3D
