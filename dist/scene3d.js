'use strict'
/* LH2GPX · Scene3D: WebGL2-Diorama für eine Strecke.
   Ein schwebender Geländeblock mit Erdschichten, Höhenlinien, leuchtender Spur, Lichtsäulen an Start
   und Ziel und Schwebeteilchen. Gelände ist stilisiert: gemessene Höhen der Spur prägen das Relief,
   der Rest ist Rauschen. Keine externen Daten, keine Netzanfragen. Fallback: 2D-Canvas.
   Shader meiden undefiniertes GLSL-Verhalten (umgekehrtes smoothstep, pow mit negativer Basis),
   das auf Apple-GPUs schwarze Flächen erzeugt. */
const Scene3D=(()=>{
 const live=new Set(),cache=new WeakMap(),MAX_LIVE=4
 const reduce=()=>matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.classList.contains('still')
 function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
 function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g)
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
 function fbm(x,y){let s=0,a=.5;for(let o=0;o<5;o++){s+=a*noise(x,y);x=x*2.03+17.1;y=y*2.01+9.2;a*=.5}return s}
 function ridge(x,y){let s=0,a=.55;for(let o=0;o<4;o++){const n=1-Math.abs(noise(x,y)*2-1);s+=a*n*n;x*=2.1;y*=2.1;a*=.5}return s}

 // Spur auf Einheitsquadrat [-1,1] abbilden; Höhen normieren.
 function prepare(pts){
  pts=(pts||[]).filter(p=>p&&isFinite(p[0])&&isFinite(p[1]))
  if(pts.length<2)return null
  const step=Math.max(1,Math.floor(pts.length/420)),s=[]
  for(let i=0;i<pts.length;i+=step)s.push(pts[i]);if(s.at(-1)!==pts.at(-1))s.push(pts.at(-1))
  let la0=Infinity,la1=-Infinity,lo0=Infinity,lo1=-Infinity,e0=Infinity,e1=-Infinity
  for(const p of s){la0=Math.min(la0,p[0]);la1=Math.max(la1,p[0]);lo0=Math.min(lo0,p[1]);lo1=Math.max(lo1,p[1]);if(p[3]!=null&&isFinite(p[3])){e0=Math.min(e0,p[3]);e1=Math.max(e1,p[3])}}
  const k=Math.cos((la0+la1)/2*Math.PI/180),w=(lo1-lo0)*k||1e-6,h=(la1-la0)||1e-6,span=Math.max(w,h)*1.38,cx=(lo0+lo1)/2,cy=(la0+la1)/2
  const hasEle=e1>e0+3
  const path=s.map(p=>[((p[1]-cx)*k)/span*2,-((p[0]-cy)/span)*2,hasEle&&p[3]!=null?(p[3]-e0)/(e1-e0):null])
  return {path,hasEle,relief:hasEle?Math.min(1,Math.max(.3,(e1-e0)/900)):.5}
 }

 function heightField(info,N){
  const H=new Float32Array((N+1)*(N+1)),{path,hasEle,relief}=info,seed=(path.length*7.31)%10
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   const x=i/N*2-1,y=j/N*2-1
   let base=.55*fbm(x*1.6+seed,y*1.6-seed)+.45*ridge(x*1.2-seed,y*1.2+seed)
   if(hasEle){let ws=0,es=0,near=9
    for(let q=0;q<path.length;q+=2){const p=path[q];if(p[2]==null)continue;const d=(p[0]-x)**2+(p[1]-y)**2;near=Math.min(near,d);const w=1/(d*d+1e-4);ws+=w;es+=w*p[2]}
    if(ws){const t=Math.exp(-near*18),e=es/ws;base=base*(1-.75*t)+(e*.9+.1)*.75*t+(e*.55)*(1-t)*.6}
   }
   H[j*(N+1)+i]=base*relief*.5+.02
  }
  return H
 }
 function sample(H,N,x,y){const fx=(x+1)/2*N,fy=(y+1)/2*N,i=Math.max(0,Math.min(N-1,Math.floor(fx))),j=Math.max(0,Math.min(N-1,Math.floor(fy))),u=Math.min(1,Math.max(0,fx-i)),v=Math.min(1,Math.max(0,fy-j)),r=N+1
  return H[j*r+i]*(1-u)*(1-v)+H[j*r+i+1]*u*(1-v)+H[(j+1)*r+i]*(1-u)*v+H[(j+1)*r+i+1]*u*v}

 const BASE=-.2
 /* Gelände + Seitenwände. w<0: Oberfläche, w in [0,1]: Wandtiefe. */
 const VS_T=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float w;
 uniform mat4 m;uniform vec3 eye;out vec3 vn;out float vh;out vec2 vxy;out float vw;out float vd;
 void main(){vn=n;vh=p.y;vxy=p.xz;vw=w;vd=distance(eye,p);gl_Position=m*vec4(p,1.);}`
 const FS_T=`#version 300 es
 precision highp float;in vec3 vn;in float vh;in vec2 vxy;in float vw;in float vd;
 uniform float relief;uniform float time;uniform vec3 fogc;uniform float fogd;out vec4 o;
 float band(float x,float w){return 1.-smoothstep(0.,w,x);}
 void main(){
  vec3 N=normalize(vn),L=normalize(vec3(-.55,.8,.35));float d=max(dot(N,L),0.);
  vec3 c;
  if(vw<0.){
   float h=clamp(vh/(.5*relief+.02),0.,1.);
   c=mix(vec3(.09,.25,.16),vec3(.22,.45,.26),smoothstep(0.,.35,h));
   c=mix(c,vec3(.55,.51,.35),smoothstep(.45,.75,h));c=mix(c,vec3(.94,.95,.91),smoothstep(.82,.98,h));
   c*=.36+.8*d;c+=vec3(.05,.09,.08)*(.5+.5*N.y);
   float k=vh*42.,fw=max(fwidth(k),1e-4),f=abs(fract(k-.5)-.5)/fw;c=mix(c,c*1.4+vec3(.05),(1.-min(f,1.))*.5);
   float r=length(vxy),s=abs(fract(r*.5-time*.07)-.5);c+=vec3(.3,.95,.6)*band(s,.035)*.14;
   vec2 g=abs(fract(vxy*5.+.5)-.5)/max(fwidth(vxy*5.),vec2(1e-4));c+=vec3(.5,.9,.7)*(1.-min(min(g.x,g.y),1.))*.035;
  }else{
   float y=vh,st=.5+.5*sin(y*95.+sin(vxy.x*7.+vxy.y*5.)*1.6);
   c=mix(vec3(.20,.14,.10),vec3(.34,.25,.17),st);
   c=mix(c,vec3(.10,.08,.06),smoothstep(.45,1.,vw));
   c=mix(vec3(.18,.40,.23),c,smoothstep(.03,.09,vw));
   c*=.45+.6*max(dot(N,L),0.)+.15*N.x;
  }
  float fog=smoothstep(fogd-.4,fogd+1.8,vd);c=mix(c,fogc,fog*.55);
  o=vec4(c,1.);}`
 const VS_R=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in float t;layout(location=2) in float s;uniform mat4 m;out float vt;out float vs;
 void main(){vt=t;vs=s;gl_Position=m*vec4(p,1.);}`
 const FS_R=`#version 300 es
 precision highp float;in float vt;in float vs;uniform float prog;uniform float glow;out vec4 o;
 void main(){float lit=step(vt,prog),x=(prog-vt)*26.,head=exp(-x*x),side=1.-abs(vs);
  vec3 base=mix(vec3(.55,.75,.68),vec3(.45,1.,.66),lit);vec3 c=base+vec3(1.,.82,.42)*head*1.3;
  float a=glow>.5?side*side*(.10+.22*lit+.6*head):(.3+.7*lit)*smoothstep(0.,.5,side)+head*side;
  o=vec4(c*a,a);}`
 const VS_P=`#version 300 es
 layout(location=0) in vec3 p;uniform mat4 m;uniform float size;void main(){gl_Position=m*vec4(p,1.);gl_PointSize=size;}`
 const FS_P=`#version 300 es
 precision highp float;uniform vec3 col;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=exp(-r*3.)+.6*(1.-smoothstep(.2,.35,r));o=vec4(col*a,a);}`
 /* Lichtsäulen und Schatten: Quads mit uv. kind 0 = Säule, 1 = Bodenschatten */
 const VS_Q=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in vec2 uv;uniform mat4 m;out vec2 vuv;void main(){vuv=uv;gl_Position=m*vec4(p,1.);}`
 const FS_Q=`#version 300 es
 precision highp float;in vec2 vuv;uniform vec3 col;uniform float kind;uniform float time;out vec4 o;
 void main(){
  if(kind<.5){float x=1.-abs(vuv.x*2.-1.),y=1.-vuv.y;float a=x*x*y*y*(.55+.15*sin(time*3.+vuv.y*9.));o=vec4(col*a,a);}
  else{vec2 q=vuv*2.-1.;float r=length(q*vec2(1.,1.));float a=(1.-smoothstep(.2,1.,r))*.55;o=vec4(0.,0.,0.,a);}
 }`
 /* Schwebeteilchen: Position aus Zufallswert + Zeit im Shader */
 const VS_D=`#version 300 es
 layout(location=0) in vec4 seed;uniform mat4 m;uniform float time;uniform float dpr;out float va;
 void main(){float y=fract(seed.y+time*.018*(.5+seed.w));vec3 p=vec3(seed.x+sin(time*.3+seed.z*6.)*.03,.05+y*.75,seed.z+cos(time*.25+seed.x*5.)*.03);
  va=sin(y*3.14159)*(.35+.65*seed.w);gl_Position=m*vec4(p,1.);gl_PointSize=(1.5+2.5*seed.w)*dpr;}`
 const FS_D=`#version 300 es
 precision highp float;in float va;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=(1.-r)*va*.7;o=vec4(vec3(.75,1.,.85)*a,a);}`

 function program(gl,vs,fs){const p=gl.createProgram();for(const [t,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 // Ein Vertex-Array je Objekt: keine fremden, aktivierten Attribute zwischen Zeichenaufrufen.
 function vao(gl,attrs,index){const v=gl.createVertexArray();gl.bindVertexArray(v)
  for(const [loc,data,size] of attrs){const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0)}
  if(index){const b=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)}
  gl.bindVertexArray(null);return v}
 const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}
 function persp(f,a,n,z){const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
 function look(e,c){const z=norm(sub(e,c)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])}
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)}

 function fallback(canvas,info){
  const g=canvas.getContext('2d');if(!g)return {dispose(){},redraw(){}}
  const draw=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d)
   const W=canvas.width,H=canvas.height,s=Math.min(W,H)*.36,cx=W/2,cy=H*.48,iso=([x,y])=>[cx+(x-y)*s*.9,cy+(x+y)*s*.42]
   g.clearRect(0,0,W,H)
   g.fillStyle='#18402a';g.beginPath();[[-1,-1],[1,-1],[1,1],[-1,1]].map(iso).forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));g.closePath();g.fill()
   g.strokeStyle='#6fd08f';g.lineWidth=2.5*d;g.lineJoin='round';g.shadowColor='#6fd08f';g.shadowBlur=12*d;g.beginPath()
   info.path.forEach((p,i)=>{const [x,y]=iso(p);g[i?'lineTo':'moveTo'](x,y)});g.stroke()}
  draw();return {dispose(){},redraw:draw}
 }

 function geometry(info){
  if(cache.has(info.key))return cache.get(info.key)
  const N=96,H=heightField(info,N),r=N+1,pos=[],nor=[],wv=[],idx=[]
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*r+i,x=i/N*2-1,z=j/N*2-1;pos.push(x,H[k],z)
   const hx=H[j*r+Math.min(N,i+1)]-H[j*r+Math.max(0,i-1)],hz=H[Math.min(N,j+1)*r+i]-H[Math.max(0,j-1)*r+i];nor.push(...norm([-hx*N/4,1,-hz*N/4]));wv.push(-1)}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*r+i,b=a+1,c=a+r,d=c+1;idx.push(a,c,b,b,c,d)}
  // Seitenwände: vier Kanten, je Spalte ein oberer und ein unterer Punkt
  const edges=[[i=>[i,0],[0,0,-1]],[i=>[N,i],[1,0,0]],[i=>[N-i,N],[0,0,1]],[i=>[0,N-i],[-1,0,0]]]
  for(const [at,n] of edges){const o=pos.length/3
   for(let k=0;k<=N;k++){const [i,j]=at(k),x=i/N*2-1,z=j/N*2-1,h=H[j*r+i];pos.push(x,h,z,x,BASE,z);nor.push(...n,...n);wv.push(0,1)}
   for(let k=0;k<N;k++){const a=o+k*2,b=a+1,c=a+2,d=a+3;idx.push(a,b,c,c,b,d)}}
  const g={N,H,pos:new Float32Array(pos),nor:new Float32Array(nor),wv:new Float32Array(wv),idx:new Uint32Array(idx)}
  cache.set(info.key,g);return g
 }

 function gc(){for(const c of [...live])if(!c.canvas.isConnected)c.dispose()}
 function budget(){if(live.size<MAX_LIVE)return;const off=[...live].filter(c=>!c.visible());for(const c of off){if(live.size<MAX_LIVE)break;c.dispose()}}

 function mount(canvas,pts){
  gc()
  const info=prepare(pts);if(!info)return null
  info.key=pts
  budget()
  const gl=canvas.getContext('webgl2',{antialias:true,premultipliedAlpha:true,alpha:true,powerPreference:'low-power'})
  if(!gl)return fallback(canvas,info)
  let tp,rp,pp,qp,dp
  try{tp=program(gl,VS_T,FS_T);rp=program(gl,VS_R,FS_R);pp=program(gl,VS_P,FS_P);qp=program(gl,VS_Q,FS_Q);dp=program(gl,VS_D,FS_D)}catch(e){console.warn(e);return fallback(canvas,info)}
  const G=geometry(info),{N,H}=G
  const vT=vao(gl,[[0,G.pos,3],[1,G.nor,3],[2,G.wv,1]],G.idx),nT=G.idx.length
  // Spur als Band und Lichthof über dem Gelände
  const P=info.path,len=[0];for(let i=1;i<P.length;i++)len.push(len[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]))
  const total=len.at(-1)||1
  function ribbon(W,lift){const v=[],t=[],s=[]
   P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*W,nz=dx/l*W,y=sample(H,N,p[0],p[1])+lift
    v.push(p[0]+nx,y,p[1]+nz,p[0]-nx,y,p[1]-nz);t.push(len[i]/total,len[i]/total);s.push(1,-1)})
   return {vao:vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(t),1],[2,new Float32Array(s),1]]),n:v.length/3}}
  const core=ribbon(.013,.014),halo=ribbon(.055,.012)
  const y0=sample(H,N,P[0][0],P[0][1]),y1=sample(H,N,P.at(-1)[0],P.at(-1)[1])
  const vE=vao(gl,[[0,new Float32Array([P[0][0],y0+.02,P[0][1],P.at(-1)[0],y1+.02,P.at(-1)[1]]),3]])
  // Lichtsäulen: zwei gekreuzte Quads je Endpunkt
  function beam(x,y,z,hgt,w){const v=[],u=[];for(const [ax,az] of [[w,0],[0,w]]){v.push(x-ax,y,z-az,x+ax,y,z+az,x-ax,y+hgt,z-az,x-ax,y+hgt,z-az,x+ax,y,z+az,x+ax,y+hgt,z+az);u.push(0,0,1,0,0,1,0,1,1,0,1,1)}return vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(u),2]])}
  const bS=beam(P[0][0],y0,P[0][1],.42,.035),bE=beam(P.at(-1)[0],y1,P.at(-1)[1],.6,.04)
  const S=1.75,vS=vao(gl,[[0,new Float32Array([-S,BASE-.06,-S,S,BASE-.06,-S,-S,BASE-.06,S,-S,BASE-.06,S,S,BASE-.06,-S,S,BASE-.06,S]),3],[1,new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]),2]])
  const seeds=new Float32Array(140*4);for(let i=0;i<140;i++)seeds.set([Math.random()*2.2-1.1,Math.random(),Math.random()*2.2-1.1,Math.random()],i*4)
  const vD=vao(gl,[[0,seeds,4]]),vH=gl.createVertexArray(),bH=gl.createBuffer()
  gl.bindVertexArray(vH);gl.bindBuffer(gl.ARRAY_BUFFER,bH);gl.bufferData(gl.ARRAY_BUFFER,12,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.bindVertexArray(null)
  const U={};for(const [k,p] of Object.entries({tp,rp,pp,qp,dp}))U[k]=n=>gl.getUniformLocation(p,n)
  const head=new Float32Array(3)
  let raf=0,visible=true,start=performance.now(),px=0,py=0,tx=0,ty=0,yaw=0,drag=null,disposed=false,lost=false
  const io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible&&!raf)loop()});io.observe(canvas)
  const host=canvas.closest('.relief-card,.hero,.recap')||canvas.parentElement
  const move=e=>{const b=canvas.getBoundingClientRect();tx=((e.clientX-b.left)/b.width-.5)*2;ty=((e.clientY-b.top)/b.height-.5)*2
   if(drag!=null){yaw=drag.yaw+(e.clientX-drag.x)/b.width*3.2;if(!raf)loop()}}
  const down=e=>{if(e.target.closest('button,a'))return;drag={x:e.clientX,yaw}}
  const up=()=>{drag=null}
  host.addEventListener('pointermove',move,{passive:true});host.addEventListener('pointerdown',down,{passive:true});addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',up,{passive:true})
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;cancelAnimationFrame(raf);raf=0;host.classList.add('relief-lost')})
  canvas.addEventListener('webglcontextrestored',()=>{if(disposed)return;ctl.dispose();const c=canvas.cloneNode();canvas.replaceWith(c);host.classList.remove('relief-lost');mount(c,pts)})
  function headAt(f){let i=len.findIndex(v=>v/total>=f);if(i<0)i=P.length-1;const p=P[i];head[0]=p[0];head[2]=p[1];head[1]=sample(H,N,p[0],p[1])+.035}
  function frame(now){
   const b=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1),w=Math.max(1,Math.round(b.width*d)),h=Math.max(1,Math.round(b.height*d))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   const still=reduce(),t=still?0:(now-start)/1000
   px+=(tx-px)*.05;py+=(ty-py)*.05
   const intro=still?1:1-Math.pow(1-Math.min(1,t/1.8),3),aspect=w/h
   const ang=.75+t*.08+px*.3+yaw+(1-intro)*-.9,el=.62+py*.08+(1-intro)*.35,dist=(aspect<1.6?3.5:aspect>2.6?2.55:2.95)*(1+(1-intro)*.45)
   const eye=[Math.sin(ang)*dist*Math.cos(el),Math.sin(el)*dist,Math.cos(ang)*dist*Math.cos(el)]
   const mat=mul(persp(.6,aspect,.1,20),look(eye,[0,-.02,0]))
   const prog=still?1:Math.min(1,((t%12)/8))
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   // Bodenschatten
   gl.disable(gl.DEPTH_TEST);gl.useProgram(qp);gl.uniformMatrix4fv(U.qp('m'),false,mat);gl.uniform1f(U.qp('kind'),1);gl.bindVertexArray(vS);gl.drawArrays(gl.TRIANGLES,0,6)
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
   gl.useProgram(tp);gl.uniformMatrix4fv(U.tp('m'),false,mat);gl.uniform3fv(U.tp('eye'),eye);gl.uniform1f(U.tp('relief'),info.relief);gl.uniform1f(U.tp('time'),t);gl.uniform3f(U.tp('fogc'),.07,.16,.12);gl.uniform1f(U.tp('fogd'),dist)
   gl.bindVertexArray(vT);gl.drawElements(gl.TRIANGLES,nT,gl.UNSIGNED_INT,0)
   gl.depthMask(false)
   gl.useProgram(rp);gl.uniformMatrix4fv(U.rp('m'),false,mat);gl.uniform1f(U.rp('prog'),prog)
   gl.blendFunc(gl.ONE,gl.ONE);gl.uniform1f(U.rp('glow'),1);gl.bindVertexArray(halo.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,halo.n)
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(U.rp('glow'),0);gl.bindVertexArray(core.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,core.n)
   gl.blendFunc(gl.ONE,gl.ONE)
   gl.useProgram(qp);gl.uniformMatrix4fv(U.qp('m'),false,mat);gl.uniform1f(U.qp('kind'),0);gl.uniform1f(U.qp('time'),t)
   gl.uniform3f(U.qp('col'),.55,1,.7);gl.bindVertexArray(bS);gl.drawArrays(gl.TRIANGLES,0,12)
   gl.uniform3f(U.qp('col'),1,.78,.38);gl.bindVertexArray(bE);gl.drawArrays(gl.TRIANGLES,0,12)
   if(!still){gl.useProgram(dp);gl.uniformMatrix4fv(U.dp('m'),false,mat);gl.uniform1f(U.dp('time'),t);gl.uniform1f(U.dp('dpr'),d);gl.bindVertexArray(vD);gl.drawArrays(gl.POINTS,0,140)}
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.useProgram(pp);gl.uniformMatrix4fv(U.pp('m'),false,mat)
   gl.uniform1f(U.pp('size'),10*d);gl.uniform3f(U.pp('col'),1,1,1);gl.bindVertexArray(vE);gl.drawArrays(gl.POINTS,0,2)
   headAt(prog);gl.bindVertexArray(vH);gl.bindBuffer(gl.ARRAY_BUFFER,bH);gl.bufferSubData(gl.ARRAY_BUFFER,0,head);gl.uniform1f(U.pp('size'),(18+4*Math.sin(t*5))*d);gl.uniform3f(U.pp('col'),1,.82,.4);gl.drawArrays(gl.POINTS,0,1)
   gl.bindVertexArray(null);gl.depthMask(true)
   return still&&drag==null
  }
  function loop(){raf=0;if(disposed||lost)return;if(!canvas.isConnected)return ctl.dispose();if(!visible||document.hidden)return;const still=frame(performance.now());if(!still)raf=requestAnimationFrame(loop)}
  const vis=()=>{if(!document.hidden&&!raf)loop()};document.addEventListener('visibilitychange',vis)
  const ctl={canvas,visible:()=>visible&&canvas.isConnected,dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);io.disconnect();document.removeEventListener('visibilitychange',vis);host.removeEventListener('pointermove',move);host.removeEventListener('pointerdown',down);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);live.delete(ctl);if(!lost)gl.getExtension('WEBGL_lose_context')?.loseContext()},redraw(){if(!raf)loop()}}
  live.add(ctl);host.classList.add('relief-on');loop()
  return ctl
 }
 function sweep(){for(const c of [...live])c.redraw()}
 return {mount,sweep,gc,live}
})()
