'use strict'
/* LH2GPX · Scene3D: die gemeinsame WebGL2-Engine aller 3D-Ansichten (Karten-Reliefs, Wrapped, Login,
   3D-Streckenlabor). Ein schwebender Geländeblock mit Erdschichten, Wasser, Höhenlinien, leuchtender
   Spur, Lichtsäulen an Start und Ziel, Wegpunkten und Schwebeteilchen.
   Gelände: echte Höhenkacheln (opts.heights), sonst stilisiert aus den gemessenen Höhen der Spur.
   Shader meiden undefiniertes GLSL-Verhalten (umgekehrtes smoothstep, pow mit negativer Basis), das
   auf Apple-GPUs schwarze Flächen erzeugt. Fallback: 2D-Canvas.
   mount(canvas, pts, opts) · opts: {path,heights,hn,water,relief,detail,interactive,orbit,light,stops,key}
   Rückgabe: {setProgress,setOrbit,setLight,setContours,setFollow,zoom,reset,geo,kind,dispose,redraw} */
const Scene3D=(()=>{
 const live=new Set(),cache=new Map(),MAX_LIVE=5
 const reduce=()=>Motion.still()
 function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
 function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g)
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
 function fbm(x,y){let s=0,a=.5;for(let o=0;o<5;o++){s+=a*noise(x,y);x=x*2.03+17.1;y=y*2.01+9.2;a*=.5}return s}
 function ridge(x,y){let s=0,a=.55;for(let o=0;o<4;o++){const n=1-Math.abs(noise(x,y)*2-1);s+=a*n*n;x*=2.1;y*=2.1;a*=.5}return s}

 // Spur auf Einheitsquadrat [-1,1] abbilden; Höhen normieren; geo(x,z) bildet zurück auf [lat,lon].
 function prepare(pts){
  pts=(pts||[]).filter(p=>p&&isFinite(p[0])&&isFinite(p[1]))
  if(pts.length<2)return null
  const step=Math.max(1,Math.floor(pts.length/600)),s=[]
  for(let i=0;i<pts.length;i+=step)s.push(pts[i]);if(s.at(-1)!==pts.at(-1))s.push(pts.at(-1))
  let la0=Infinity,la1=-Infinity,lo0=Infinity,lo1=-Infinity,e0=Infinity,e1=-Infinity
  for(const p of s){la0=Math.min(la0,p[0]);la1=Math.max(la1,p[0]);lo0=Math.min(lo0,p[1]);lo1=Math.max(lo1,p[1]);if(p[3]!=null&&isFinite(p[3])){e0=Math.min(e0,p[3]);e1=Math.max(e1,p[3])}}
  const k=Math.cos((la0+la1)/2*Math.PI/180)||1e-6,w=(lo1-lo0)*k||1e-6,h=(la1-la0)||1e-6,span=Math.max(w,h)*1.38,cx=(lo0+lo1)/2,cy=(la0+la1)/2
  const hasEle=e1>e0+3
  const path=s.map(p=>[((p[1]-cx)*k)/span*2,-((p[0]-cy)/span)*2,hasEle&&p[3]!=null?(p[3]-e0)/(e1-e0):null])
  return {path,hasEle,relief:hasEle?Math.min(1,Math.max(.3,(e1-e0)/900)):.5,geo:(x,z)=>[cy-z*span/2,cx+x*span/2/k]}
 }

 function heightField(info,N){
  const H=new Float32Array((N+1)*(N+1)),{path,hasEle,relief}=info,seed=(path.length*7.31)%10
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   const x=i/N*2-1,y=j/N*2-1
   let base=.55*fbm(x*1.6+seed,y*1.6-seed)+.45*ridge(x*1.2-seed,y*1.2+seed)
   if(hasEle){let ws=0,es=0,near=9
    for(let q=0;q<path.length;q+=3){const p=path[q];if(p[2]==null)continue;const d=(p[0]-x)**2+(p[1]-y)**2;near=Math.min(near,d);const w=1/(d*d+1e-4);ws+=w;es+=w*p[2]}
    if(ws){const t=Math.exp(-near*18),e=es/ws;base=base*(1-.75*t)+(e*.9+.1)*.75*t+(e*.55)*(1-t)*.6}
   }
   H[j*(N+1)+i]=base*relief*.5+.02
  }
  return H
 }
 // Vorgegebenes Gitter (hn×hn, Werte 0..1) auf (N+1)² umrechnen.
 function resample(src,hn,N,relief){
  const H=new Float32Array((N+1)*(N+1))
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
   const fx=i/N*(hn-1),fy=j/N*(hn-1),a=Math.min(hn-2,Math.floor(fx)),b=Math.min(hn-2,Math.floor(fy)),u=fx-a,v=fy-b
   const h=src[b*hn+a]*(1-u)*(1-v)+src[b*hn+a+1]*u*(1-v)+src[(b+1)*hn+a]*(1-u)*v+src[(b+1)*hn+a+1]*u*v
   H[j*(N+1)+i]=.015+h*relief*.55
  }
  return H
 }
 function sample(H,N,x,y){const fx=(x+1)/2*N,fy=(y+1)/2*N,i=Math.max(0,Math.min(N-1,Math.floor(fx))),j=Math.max(0,Math.min(N-1,Math.floor(fy))),u=Math.min(1,Math.max(0,fx-i)),v=Math.min(1,Math.max(0,fy-j)),r=N+1
  return H[j*r+i]*(1-u)*(1-v)+H[j*r+i+1]*u*(1-v)+H[(j+1)*r+i]*(1-u)*v+H[(j+1)*r+i+1]*u*v}

 const BASE=-.2
 // Lichtstimmungen: Sonnenrichtung, Sonnenfarbe, Himmelslicht, Nebel
 const LIGHTS=[
  {name:'Tag',L:[-.55,.8,.35],sun:[1,1,.96],sky:[.05,.09,.08],fog:[.07,.16,.12]},
  {name:'Abend',L:[-.85,.32,.25],sun:[1.25,.78,.5],sky:[.09,.05,.07],fog:[.2,.11,.1]},
  {name:'Nacht',L:[.35,.62,-.45],sun:[.42,.52,.82],sky:[.02,.04,.08],fog:[.03,.05,.1]}
 ]
 /* Gelände + Seitenwände. w<0: Oberfläche, w in [0,1]: Wandtiefe. */
 const VS_T=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float w;
 uniform mat4 m;uniform vec3 eye;out vec3 vn;out float vh;out vec2 vxy;out float vw;out float vd;out vec3 vp;
 void main(){vn=n;vh=p.y;vxy=p.xz;vw=w;vd=distance(eye,p);vp=p;gl_Position=m*vec4(p,1.);}`
 const FS_T=`#version 300 es
 precision highp float;in vec3 vn;in float vh;in vec2 vxy;in float vw;in float vd;in vec3 vp;
 uniform float relief;uniform float time;uniform vec3 fogc;uniform float fogd;uniform vec3 L0;uniform vec3 sunc;uniform vec3 skyc;
 uniform float water;uniform float iso;uniform vec3 eye;uniform float fogk;uniform float snowc;uniform float flash;out vec4 o;
 float band(float x,float w){return 1.-smoothstep(0.,w,x);}
 void main(){
  vec3 N=normalize(vn),L=normalize(L0);float d=max(dot(N,L),0.);
  vec3 c;
  if(vw<0.){
   float h=clamp(vh/(.55*relief+.02),0.,1.),slope=1.-N.y;
   c=mix(vec3(.09,.25,.16),vec3(.22,.45,.26),smoothstep(0.,.35,h));
   c=mix(c,vec3(.55,.51,.35),smoothstep(.45,.75,h));c=mix(c,vec3(.48,.45,.40),smoothstep(.25,.55,slope)*.7);
   c=mix(c,vec3(.94,.95,.91),smoothstep(.8,.97,h)*(1.-smoothstep(.35,.6,slope)));
   c=c*(.3+.85*d*sunc)+skyc*(.5+.5*N.y);
   float k=vh*42.,fw=max(fwidth(k),1e-4),f=abs(fract(k-.5)-.5)/fw;c=mix(c,c*1.45+vec3(.05),(1.-min(f,1.))*(.35+.45*iso));
   float r=length(vxy),s=abs(fract(r*.5-time*.07)-.5);c+=vec3(.3,.95,.6)*band(s,.035)*.12;
   vec2 g=abs(fract(vxy*5.+.5)-.5)/max(fwidth(vxy*5.),vec2(1e-4));c+=vec3(.5,.9,.7)*(1.-min(min(g.x,g.y),1.))*.03;
   c=mix(c,vec3(.93,.95,.97)*(.45+.65*d)+skyc,snowc*smoothstep(.55,.9,N.y));
   if(vh<water){
    vec3 V=normalize(eye-vp),R=reflect(-L,vec3(0.,1.,0.));
    float rip=sin(vxy.x*60.+time*1.3)*sin(vxy.y*52.-time*1.1),spec=pow(max(dot(R,V),0.),60.)*1.4;
    float depth=clamp((water-vh)/.03,0.,1.);
    c=mix(vec3(.10,.36,.40),vec3(.04,.18,.26),depth)*(.55+.45*d)+skyc*2.+sunc*spec+vec3(.08,.16,.16)*rip*.25;
    c+=vec3(.6,.9,.9)*band(abs(vh-water+.002),.003)*.5;
   }
  }else{
   float y=vh,st=.5+.5*sin(y*95.+sin(vxy.x*7.+vxy.y*5.)*1.6);
   c=mix(vec3(.20,.14,.10),vec3(.34,.25,.17),st);
   c=mix(c,vec3(.10,.08,.06),smoothstep(.45,1.,vw));
   c=mix(vec3(.18,.40,.23),c,smoothstep(.03,.09,vw));
   c*=(.45+.6*max(dot(N,L),0.)*sunc+.15*N.x);
  }
  c+=vec3(.75,.8,1.)*flash*.5;float fog=smoothstep(fogd-.4,fogd+1.8,vd);c=mix(c,fogc,min(1.,fog*fogk));
  o=vec4(c,1.);}`
 const VS_R=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in float t;layout(location=2) in float s;uniform mat4 m;out float vt;out float vs;
 void main(){vt=t;vs=s;gl_Position=m*vec4(p,1.);}`
 const FS_R=`#version 300 es
 precision highp float;in float vt;in float vs;uniform float prog;uniform float glow;out vec4 o;
 void main(){float lit=step(vt,prog),x=(prog-vt)*26.,head=exp(-x*x),side=1.-abs(vs);
  vec3 base=mix(vec3(.62,.78,.72),vec3(.45,1.,.66),lit);vec3 c=base+vec3(1.,.82,.42)*head*1.3;
  float a=glow>.5?side*side*(.10+.22*lit+.6*head):(.35+.65*lit)*smoothstep(0.,.5,side)+head*side;
  if(glow>1.5){
   c=mix(vec3(.05,.46,.58),vec3(.99,.78,.28),vs);
   a=(.18+.34*lit)*vs+.35*smoothstep(.92,1.,vs);
  }
  o=vec4(c*a,a);}`
 const VS_P=`#version 300 es
 layout(location=0) in vec3 p;uniform mat4 m;uniform float size;void main(){gl_Position=m*vec4(p,1.);gl_PointSize=size;}`
 const FS_P=`#version 300 es
 precision highp float;uniform vec3 col;uniform float ring;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;
  float a=ring>.5?(1.-smoothstep(.55,.75,r))*(.9)+(1.-smoothstep(.2,.3,r))*.0:exp(-r*3.)+.6*(1.-smoothstep(.2,.35,r));
  vec3 c=ring>.5?mix(col,vec3(.07,.2,.15),1.-smoothstep(.25,.38,r)):col;o=vec4(c*a,a);}`
 /* Lichtsäulen und Schatten: Quads mit uv. kind 0 = Säule, 1 = Bodenschatten */
 const VS_Q=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in vec2 uv;uniform mat4 m;out vec2 vuv;void main(){vuv=uv;gl_Position=m*vec4(p,1.);}`
 const FS_Q=`#version 300 es
 precision highp float;in vec2 vuv;uniform vec3 col;uniform float kind;uniform float time;out vec4 o;
 void main(){
  if(kind<.5){float x=1.-abs(vuv.x*2.-1.),y=1.-vuv.y;float a=x*x*y*y*(.55+.15*sin(time*3.+vuv.y*9.));o=vec4(col*a,a);}
  else{vec2 q=vuv*2.-1.;float r=length(q);float a=(1.-smoothstep(.2,1.,r))*.55;o=vec4(0.,0.,0.,a);}
 }`
 /* Schwebeteilchen: Position aus Zufallswert + Zeit im Shader */
 const VS_D=`#version 300 es
 layout(location=0) in vec4 seed;uniform mat4 m;uniform float time;uniform float dpr;out float va;
 void main(){float y=fract(seed.y+time*.018*(.5+seed.w));vec3 p=vec3(seed.x+sin(time*.3+seed.z*6.)*.03,.05+y*.75,seed.z+cos(time*.25+seed.x*5.)*.03);
  va=sin(y*3.14159)*(.35+.65*seed.w);gl_Position=m*vec4(p,1.);gl_PointSize=(1.5+2.5*seed.w)*dpr;}`
 const FS_D=`#version 300 es
 precision highp float;in float va;uniform vec3 tint;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=(1.-r)*va*.7;o=vec4(tint*a,a);}`

 /* Niederschlag: Regenstriche oder Schneeflocken, Wind versetzt */
 const VS_W=`#version 300 es
 layout(location=0) in vec4 seed;uniform mat4 m;uniform float time;uniform float kind;uniform vec2 wind;uniform float dpr;out float va;out float vk;
 void main(){float sp=kind<.5?1.5:.16;float y=fract(seed.y-time*sp*(.7+.6*seed.w));
  vec3 p=vec3(seed.x+wind.x*(1.-y)*.3+(kind>.5?sin(time*1.3+seed.z*9.)*.04:0.),-.05+y*1.15,seed.z+wind.y*(1.-y)*.3);
  va=smoothstep(0.,.12,y)*(1.-smoothstep(.85,1.,y));vk=kind;gl_Position=m*vec4(p,1.);gl_PointSize=(kind<.5?(7.+7.*seed.w):(2.5+3.5*seed.w))*dpr;}`
 const FS_W=`#version 300 es
 precision highp float;in float va;in float vk;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float a;
  if(vk<.5){a=(1.-smoothstep(0.,.13,abs(q.x)))*(1.-abs(q.y))*.5*va;o=vec4(vec3(.72,.82,.92)*a,a);}
  else{float r=dot(q,q);if(r>1.)discard;a=(1.-r)*.85*va;o=vec4(vec3(1.)*a,a);}}`

 function program(gl,vs,fs){const p=gl.createProgram();for(const [t,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const s=gl.createShader(t);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));gl.attachShader(p,s)}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p}
 // Ein Vertex-Array je Objekt: keine fremden, aktivierten Attribute zwischen Zeichenaufrufen.
 function vao(gl,attrs,index){const v=gl.createVertexArray(),bufs=v.bufs=[];gl.bindVertexArray(v)
  for(const [loc,data,size] of attrs){const b=gl.createBuffer();bufs.push(b);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,size,gl.FLOAT,false,0,0)}
  if(index){const b=gl.createBuffer();bufs.push(b);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)}
  gl.bindVertexArray(null);return v}
 const mul=(a,b)=>{const o=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];o[i*4+j]=s}return o}
 function persp(f,a,n,z){const t=1/Math.tan(f/2);return new Float32Array([t/a,0,0,0,0,t,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
 function look(e,c){const z=norm(sub(e,c)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])}
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)}

 function fallback(canvas,info){
  const g=canvas.getContext('2d');let prog=1
  const noop=()=>{}
  if(!g)return {kind:'none',dispose:noop,redraw:noop,setProgress:noop,setOrbit:noop,setLight:noop,setContours:noop,setFollow:noop,setWeather:noop,zoom:noop,reset:noop,geo:info.geo}
  const draw=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d)
   const W=canvas.width,H=canvas.height,s=Math.min(W,H)*.36,cx=W/2,cy=H*.48,iso=([x,y])=>[cx+(x-y)*s*.9,cy+(x+y)*s*.42]
   g.clearRect(0,0,W,H)
   g.fillStyle='#18402a';g.beginPath();[[-1,-1],[1,-1],[1,1],[-1,1]].map(iso).forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));g.closePath();g.fill()
   g.lineJoin='round';g.lineWidth=2.5*d;g.shadowBlur=12*d
   const n=Math.max(1,Math.round(info.path.length*prog))
   g.strokeStyle='#9fbfb1';g.shadowColor='transparent';g.beginPath();info.path.forEach((p,i)=>{const [x,y]=iso(p);g[i?'lineTo':'moveTo'](x,y)});g.stroke()
   g.strokeStyle='#6fd08f';g.shadowColor='#6fd08f';g.beginPath();info.path.slice(0,n).forEach((p,i)=>{const [x,y]=iso(p);g[i?'lineTo':'moveTo'](x,y)});g.stroke()}
  draw();return {kind:'canvas',dispose:noop,redraw:draw,setProgress(f){prog=f;draw()},setOrbit:noop,setLight:noop,setContours:noop,setFollow:noop,setWeather:noop,zoom:noop,reset:noop,geo:info.geo}
 }

 function geometry(info,opts){
  const key=opts.heights||info.key,N=opts.detail||96
  const hit=cache.get(key);if(hit&&hit.N===N)return hit
  const H=opts.heights?resample(opts.heights,opts.hn,N,opts.relief??.75):heightField(info,N),r=N+1,pos=[],nor=[],wv=[],idx=[]
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const k=j*r+i,x=i/N*2-1,z=j/N*2-1;pos.push(x,H[k],z)
   const hx=H[j*r+Math.min(N,i+1)]-H[j*r+Math.max(0,i-1)],hz=H[Math.min(N,j+1)*r+i]-H[Math.max(0,j-1)*r+i];const cx=N/2/(Math.min(N,i+1)-Math.max(0,i-1)),cz=N/2/(Math.min(N,j+1)-Math.max(0,j-1));nor.push(...norm([-hx*cx,1,-hz*cz]));wv.push(-1)}
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){const a=j*r+i,b=a+1,c=a+r,d=c+1;idx.push(a,c,b,b,c,d)}
  const edges=[[i=>[i,0],[0,0,-1]],[i=>[N,i],[1,0,0]],[i=>[N-i,N],[0,0,1]],[i=>[0,N-i],[-1,0,0]]]
  for(const [at,n] of edges){const o=pos.length/3
   for(let k=0;k<=N;k++){const [i,j]=at(k),x=i/N*2-1,z=j/N*2-1,h=H[j*r+i];pos.push(x,h,z,x,BASE,z);nor.push(...n,...n);wv.push(0,1)}
   for(let k=0;k<N;k++){const a=o+k*2,b=a+1,c=a+2,d=a+3;idx.push(a,b,c,c,b,d)}}
  const g={N,H,pos:new Float32Array(pos),nor:new Float32Array(nor),wv:new Float32Array(wv),idx:new Uint32Array(idx)}
  if(cache.size>12)cache.delete(cache.keys().next().value)
  cache.set(key,g);return g
 }

 function gc(){for(const c of [...live])if(!c.canvas.isConnected)c.dispose()}
 function budget(){if(live.size<MAX_LIVE)return;const off=[...live].filter(c=>!c.visible());for(const c of off){if(live.size<MAX_LIVE)break;c.dispose()}}

 function mount(canvas,pts,opts={},self={}){
  gc()
  const info=opts.path?{path:opts.path,hasEle:opts.path.some(p=>p[2]!=null),relief:opts.relief??.6,geo:opts.geo}:prepare(pts);if(!info)return null
  info.key=opts.key||pts||opts.path
  budget()
  const gl=canvas.getContext('webgl2',{antialias:true,premultipliedAlpha:true,alpha:true,powerPreference:opts.interactive?'default':'low-power'})
  if(!gl)return fallback(canvas,info)
  let tp,rp,pp,qp,dp,wp
  try{tp=program(gl,VS_T,FS_T);rp=program(gl,VS_R,FS_R);pp=program(gl,VS_P,FS_P);qp=program(gl,VS_Q,FS_Q);dp=program(gl,VS_D,FS_D);wp=program(gl,VS_W,FS_W)}catch(e){console.warn(e);return fallback(canvas,info)}
  let G,N,H,vT,nT,P,len,total,core,halo,profileBand,y0,y1,vE,at,vStops,bS,bE,reliefU=opts.heights?(opts.relief??.75):info.relief
  const breaks=opts.breaks||new Set(),stops=(opts.stops||[]).slice(1,-1),groundAt=(x,z)=>sample(H,N,x,z)
  function build(o){
   for(const v of [vT,core?.vao,halo?.vao,profileBand?.vao,vE,vStops,bS,bE])if(v){for(const b of v.bufs)gl.deleteBuffer(b);gl.deleteVertexArray(v)}
  G=geometry(info,o);N=G.N;H=G.H
  vT=vao(gl,[[0,G.pos,3],[1,G.nor,3],[2,G.wv,1]],G.idx),nT=G.idx.length
  P=info.path;len=[0];for(let i=1;i<P.length;i++)len.push(len[i-1]+Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]))
  total=len.at(-1)||1
  // Spur als Band (mit Lücken an Segmentgrenzen) und Lichthof über dem Gelände
  function ribbon(W,lift){const v=[],t=[],s=[]
   P.forEach((p,i)=>{const a=P[Math.max(0,i-1)],b=P[Math.min(P.length-1,i+1)],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*W,nz=dx/l*W,y=groundAt(p[0],p[1])+lift
    if(breaks.has(i)&&v.length){const q=v.slice(-3);v.push(...q,p[0]+nx,y,p[1]+nz);t.push(t.at(-1),len[i]/total);s.push(s.at(-1),1)}
    v.push(p[0]+nx,y,p[1]+nz,p[0]-nx,y,p[1]-nz);t.push(len[i]/total,len[i]/total);s.push(1,-1)})
   return {vao:vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(t),1],[2,new Float32Array(s),1]]),n:v.length/3}}
  core=ribbon(opts.interactive?.009:.013,.014),halo=ribbon(opts.interactive?.04:.055,.012)
  // Vertical profile curtain. Only join consecutive, measured heights in one segment.
  profileBand=null
  if(info.hasEle&&opts.interactive){
   const v=[],t=[],s=[]
   function edge(i,top){
    const p=P[i],y=groundAt(p[0],p[1])+.015
    v.push(p[0],y+(top?.045+.22*p[2]:0),p[1])
    t.push(len[i]/total);s.push(top?1:0)
   }
   for(let i=1;i<P.length;i++){
    if(breaks.has(i)||![P[i-1][2],P[i][2]].every(Number.isFinite))continue
    edge(i-1,false);edge(i-1,true);edge(i,true)
    edge(i-1,false);edge(i,true);edge(i,false)
   }
   if(v.length)profileBand={vao:vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(t),1],[2,new Float32Array(s),1]]),n:v.length/3}
  }
  y0=groundAt(P[0][0],P[0][1]),y1=groundAt(P.at(-1)[0],P.at(-1)[1])
  vE=vao(gl,[[0,new Float32Array([P[0][0],y0+.02,P[0][1],P.at(-1)[0],y1+.02,P.at(-1)[1]]),3]])
  at=f=>{let i=len.findIndex(v=>v/total>=f);if(i<0)i=P.length-1;const p=P[i];return [p[0],groundAt(p[0],p[1])+.03,p[1]]}
  vStops=stops.length?vao(gl,[[0,new Float32Array(stops.flatMap(at)),3]]):null
  function beam(x,y,z,hgt,w){const v=[],u=[];for(const [ax,az] of [[w,0],[0,w]]){v.push(x-ax,y,z-az,x+ax,y,z+az,x-ax,y+hgt,z-az,x-ax,y+hgt,z-az,x+ax,y,z+az,x+ax,y+hgt,z+az);u.push(0,0,1,0,0,1,0,1,1,0,1,1)}return vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(u),2]])}
  bS=beam(P[0][0],y0,P[0][1],.42,.035),bE=beam(P.at(-1)[0],y1,P.at(-1)[1],.6,.04)
  }
  build(opts)
  const S=1.75,vS=vao(gl,[[0,new Float32Array([-S,BASE-.06,-S,S,BASE-.06,-S,-S,BASE-.06,S,-S,BASE-.06,S,S,BASE-.06,-S,S,BASE-.06,S]),3],[1,new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]),2]])
  const seeds=new Float32Array(160*4);for(let i=0;i<160;i++)seeds.set([Math.random()*2.2-1.1,Math.random(),Math.random()*2.2-1.1,Math.random()],i*4)
  const vD=vao(gl,[[0,seeds,4]]),vH=gl.createVertexArray(),bH=gl.createBuffer()
  gl.bindVertexArray(vH);gl.bindBuffer(gl.ARRAY_BUFFER,bH);gl.bufferData(gl.ARRAY_BUFFER,12,gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);gl.bindVertexArray(null)
  const wseeds=new Float32Array(900*4);for(let i=0;i<900;i++)wseeds.set([Math.random()*2.3-1.15,Math.random(),Math.random()*2.3-1.15,Math.random()],i*4)
  const vW=vao(gl,[[0,wseeds,4]])
  const U={};for(const [k,p] of Object.entries({tp,rp,pp,qp,dp,wp}))U[k]=n=>gl.getUniformLocation(p,n)
  const head=new Float32Array(3)
  // Zustand
  let raf=0,visible=true,start=performance.now(),px=0,py=0,tx=0,ty=0,yaw=0,pitch=0,zoomF=1,zoomS=1,disposed=false,lost=false,res=Math.min(2,typeof Tier==='object'?[1,1.5,2][Tier.level()]:2),gap=31
  let orbit=opts.orbit!==false,orbitT=0,lastNow=start,light=opts.light|0,iso=0,follow=false,ext=null,introDone=false
  const tgt=[0,-.02,0],ptr=new Map()
  let wx=null
  let water=opts.water!=null?opts.water:-1
  const io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;if(visible&&!raf)loop()});io.observe(canvas)
  const host=canvas.closest('.relief-card,.hero,.recap,.viewport')||canvas.parentElement
  const pinch=()=>{const [a,b]=[...ptr.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
  const move=e=>{const b=canvas.getBoundingClientRect();tx=((e.clientX-b.left)/b.width-.5)*2;ty=((e.clientY-b.top)/b.height-.5)*2
   const q=ptr.get(e.pointerId);if(!q)return
   if(ptr.size===2&&opts.interactive){const d0=pinch();q.x=e.clientX;q.y=e.clientY;const d1=pinch();if(d0>0)zoomF=Math.min(3.5,Math.max(.55,zoomF*d1/d0));return}
   const dx=e.clientX-q.x,dy=e.clientY-q.y;q.x=e.clientX;q.y=e.clientY
   yaw+=dx/b.width*3.2;if(opts.interactive)pitch=Math.min(.75,Math.max(-.5,pitch+dy/b.height*1.6));if(!raf)loop()}
  const down=e=>{if(e.target.closest('button,a,input'))return;ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});if(opts.interactive)canvas.setPointerCapture?.(e.pointerId)}
  const up=e=>{ptr.delete(e.pointerId)}
  const wheel=e=>{e.preventDefault();zoomF=Math.min(3.5,Math.max(.55,zoomF*Math.exp(-e.deltaY*.0015)));if(!raf)loop()}
  const key=e=>{const k={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];if(k){e.preventDefault();yaw+=k[0];pitch=Math.min(.75,Math.max(-.5,pitch+k[1]))}else if(e.key==='+'||e.key==='=')zoomF=Math.min(3.5,zoomF*1.2);else if(e.key==='-')zoomF=Math.max(.55,zoomF/1.2);else return;if(!raf)loop()}
  const evTarget=opts.interactive?canvas:host
  evTarget.addEventListener('pointermove',move,{passive:true});evTarget.addEventListener('pointerdown',down,{passive:true});addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',up,{passive:true})
  if(opts.interactive){canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',key);canvas.style.touchAction='none'}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;cancelAnimationFrame(raf);raf=0;host.classList.add('relief-lost')})
  canvas.addEventListener('webglcontextrestored',()=>{if(disposed)return
   // Gleiche Steuerung weiterverwenden, sonst zeigen Player und Regler nach dem Kontextverlust ins Leere.
   const s={ext,orbit,light,iso,follow,wx};ctl.dispose();host.classList.remove('relief-lost');if(!mount(canvas,pts,opts,ctl))return
   if(s.ext!=null)ctl.setProgress(s.ext);ctl.setOrbit(s.orbit);ctl.setLight(s.light);ctl.setContours(s.iso);ctl.setFollow(s.follow);if(s.wx)ctl.setWeather(s.wx)})
  function frame(now){
   const b=canvas.getBoundingClientRect(),d=Math.min(res,devicePixelRatio||1),w=Math.max(1,Math.round(b.width*d)),h=Math.max(1,Math.round(b.height*d))
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
   const still=reduce(),t=still?0:(now-start)/1000,dt=Math.min(.1,(now-lastNow)/1000);lastNow=now
   if(orbit&&!still&&!ptr.size)orbitT+=dt
   if(!opts.interactive){px+=(tx-px)*.05;py+=(ty-py)*.05}
   zoomS+=(zoomF-zoomS)*.15
   const intro=still||opts.noIntro?1:1-Math.pow(1-Math.min(1,t/1.8),3),aspect=w/h;if(intro>=1)introDone=true
   const prog=ext!=null?ext:still?1:Math.min(1,((t%12)/8))
   headAt(prog)
   const want=follow?[head[0],head[1],head[2]]:[0,-.02,0];for(let i=0;i<3;i++)tgt[i]+=(want[i]-tgt[i])*.08
   const ang=.75+orbitT*.08+px*.3+yaw+(1-intro)*-.9,el=Math.min(1.45,Math.max(.12,.62+py*.08+pitch+(1-intro)*.35)),base=(aspect<1.6?3.5:aspect>2.6?2.55:2.95)*(opts.interactive?.92:1)
   const dist=base*(follow?.55:1)/zoomS*(1+(1-intro)*.45)
   const eye=[tgt[0]+Math.sin(ang)*dist*Math.cos(el),tgt[1]+Math.sin(el)*dist,tgt[2]+Math.cos(ang)*dist*Math.cos(el)]
   const mat=mul(persp(.6,aspect,.05,30),look(eye,tgt))
   const Lp=LIGHTS[light],k=wx?.kind||'clear'
   const sunK={clear:1,cloud:.72,fog:.6,rain:.55,snow:.78,storm:.42}[k],fogK={clear:.55,cloud:.72,fog:1.25,rain:.85,snow:.85,storm:.95}[k]
   const flash=k==='storm'&&!still&&hash(Math.floor(t*2),7)>.9?Math.exp(-(t*2%1)*7):0
   const sunc=Lp.sun.map(v=>v*sunK),fogc=k==='fog'||k==='cloud'||k==='rain'?Lp.fog.map(v=>v*.7+.12):Lp.fog
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.disable(gl.DEPTH_TEST);gl.useProgram(qp);gl.uniformMatrix4fv(U.qp('m'),false,mat);gl.uniform1f(U.qp('kind'),1);gl.bindVertexArray(vS);gl.drawArrays(gl.TRIANGLES,0,6)
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
   gl.useProgram(tp);gl.uniformMatrix4fv(U.tp('m'),false,mat);gl.uniform3fv(U.tp('eye'),eye);gl.uniform1f(U.tp('relief'),reliefU);gl.uniform1f(U.tp('time'),t)
   gl.uniform3fv(U.tp('fogc'),fogc);gl.uniform1f(U.tp('fogd'),k==='fog'?dist*.7:dist);gl.uniform3fv(U.tp('L0'),Lp.L);gl.uniform3fv(U.tp('sunc'),sunc);gl.uniform1f(U.tp('fogk'),fogK);gl.uniform1f(U.tp('snowc'),k==='snow'?.75:0);gl.uniform1f(U.tp('flash'),flash);gl.uniform3fv(U.tp('skyc'),Lp.sky);gl.uniform1f(U.tp('water'),water);gl.uniform1f(U.tp('iso'),iso)
   gl.bindVertexArray(vT);gl.drawElements(gl.TRIANGLES,nT,gl.UNSIGNED_INT,0)
   gl.depthMask(false)
   gl.useProgram(rp);gl.uniformMatrix4fv(U.rp('m'),false,mat);gl.uniform1f(U.rp('prog'),prog)
   if(profileBand){
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(U.rp('glow'),2)
    gl.bindVertexArray(profileBand.vao);gl.drawArrays(gl.TRIANGLES,0,profileBand.n)
   }
   gl.blendFunc(gl.ONE,gl.ONE);gl.uniform1f(U.rp('glow'),1);gl.bindVertexArray(halo.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,halo.n)
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.uniform1f(U.rp('glow'),0);gl.bindVertexArray(core.vao);gl.drawArrays(gl.TRIANGLE_STRIP,0,core.n)
   gl.blendFunc(gl.ONE,gl.ONE)
   gl.useProgram(qp);gl.uniformMatrix4fv(U.qp('m'),false,mat);gl.uniform1f(U.qp('kind'),0);gl.uniform1f(U.qp('time'),t)
   gl.uniform3f(U.qp('col'),.55,1,.7);gl.bindVertexArray(bS);gl.drawArrays(gl.TRIANGLES,0,12)
   gl.uniform3f(U.qp('col'),1,.78,.38);gl.bindVertexArray(bE);gl.drawArrays(gl.TRIANGLES,0,12)
   if(!still){gl.useProgram(dp);gl.uniformMatrix4fv(U.dp('m'),false,mat);gl.uniform1f(U.dp('time'),t);gl.uniform1f(U.dp('dpr'),d);gl.uniform3fv(U.dp('tint'),light===2?[.7,.8,1]:light===1?[1,.85,.7]:[.75,1,.85]);gl.bindVertexArray(vD);gl.drawArrays(gl.POINTS,0,160)}
   if(!still&&(k==='rain'||k==='snow'||k==='storm')){const n=Math.min(900,Math.round((k==='storm'?700:180)+(wx.precip||0)*260)),a=(wx.dir||0)*Math.PI/180,ws=Math.min(1.2,(wx.wind||0)/40)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(wp);gl.uniformMatrix4fv(U.wp('m'),false,mat);gl.uniform1f(U.wp('time'),t);gl.uniform1f(U.wp('dpr'),d);gl.uniform1f(U.wp('kind'),k==='snow'?1:0);gl.uniform2f(U.wp('wind'),-Math.sin(a)*ws,-Math.cos(a)*ws);gl.bindVertexArray(vW);gl.drawArrays(gl.POINTS,0,n)}
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.useProgram(pp);gl.uniformMatrix4fv(U.pp('m'),false,mat);gl.uniform1f(U.pp('ring'),0)
   gl.uniform1f(U.pp('size'),10*d);gl.uniform3f(U.pp('col'),1,1,1);gl.bindVertexArray(vE);gl.drawArrays(gl.POINTS,0,2)
   if(vStops){gl.uniform1f(U.pp('ring'),1);gl.uniform1f(U.pp('size'),11*d);gl.uniform3f(U.pp('col'),1,1,1);gl.bindVertexArray(vStops);gl.drawArrays(gl.POINTS,0,stops.length);gl.uniform1f(U.pp('ring'),0)}
   gl.bindVertexArray(vH);gl.bindBuffer(gl.ARRAY_BUFFER,bH);gl.bufferSubData(gl.ARRAY_BUFFER,0,head);gl.uniform1f(U.pp('size'),(18+4*Math.sin(t*5))*d);gl.uniform3f(U.pp('col'),1,.82,.4);gl.drawArrays(gl.POINTS,0,1)
   gl.bindVertexArray(null);gl.depthMask(true)
   const settled=Math.abs(zoomF-zoomS)<.002&&(!follow||Math.abs(tgt[0]-head[0])+Math.abs(tgt[2]-head[2])<.002)
   return still&&!ptr.size&&settled
  }
  function headAt(f){const p=at(f);head[0]=p[0];head[1]=p[1]+.005;head[2]=p[2]}
  // Pause behind open dialogs (imports need the CPU) and cap preview scenes at ~30 fps.
  let lastDraw=0,parked=0,late=0,prev=0
  // Schwache Geräte: erst Auflösung halbieren, dann Vorschau-Szenen seltener zeichnen, statt die Seite auszubremsen.
  const pace=now=>{const dt=now-prev;prev=now;if(dt>400||dt<=0)return;late=dt>70?late+1:Math.max(0,late-.5);if(late<8)return;late=0;if(res>1)res=1;else if(!opts.interactive)gap=Math.min(250,gap*2)}
  const covered=()=>{const d=document.querySelector('dialog[open]');return !!d&&!d.contains(canvas)}
  function loop(){raf=0;if(disposed||lost)return;if(!canvas.isConnected)return ctl.dispose();if(!visible||document.hidden)return
   if(covered()){if(!parked)parked=setTimeout(()=>{parked=0;kick()},400);return}
   const now=performance.now();if(!opts.interactive&&!ptr.size&&now-lastDraw<gap){raf=requestAnimationFrame(loop);return}
   lastDraw=now;if(gap<60)pace(now);const still=frame(now);if(!still)raf=requestAnimationFrame(loop)}
  const vis=()=>{if(!document.hidden&&!raf)loop()};document.addEventListener('visibilitychange',vis)
  const kick=()=>{if(!raf)loop()}
  const ctl=Object.assign(self,{canvas,kind:'webgl',geo:info.geo,visible:()=>visible&&canvas.isConnected,busy:()=>ptr.size>0,
   setProgress(f){ext=Math.min(1,Math.max(0,f));kick()},
   setOrbit(on){orbit=!!on;kick()},setWeather(w){wx=w||null;host.dataset.weather=wx?.kind||'';kick()},setLight(i){light=((i|0)%3+3)%3;kick()},setContours(on){iso=on?1:0;kick()},setFollow(on){follow=!!on;kick()},
   zoom(f){zoomF=Math.min(3.5,Math.max(.55,zoomF*f));kick()},reset(){zoomF=1;yaw=0;pitch=0;orbitT=0;follow=false;kick()},
   dispose(){if(disposed)return;disposed=true;cancelAnimationFrame(raf);io.disconnect();document.removeEventListener('visibilitychange',vis);evTarget.removeEventListener('pointermove',move);evTarget.removeEventListener('pointerdown',down);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);live.delete(ctl);if(!lost)gl.getExtension('WEBGL_lose_context')?.loseContext()},
   // Echtes Gelände im selben WebGL-Kontext einsetzen (kein zweiter Kontext, wichtig für Safari-Limits)
   setTerrain(d){if(disposed)return;const o={...opts,detail:Math.max(96,d.hn-1),heights:d.heights,hn:d.hn,relief:d.relief,water:d.water};build(o);opts=o;reliefU=d.relief??.75;water=d.water!=null?d.water:-1;kick()},
   redraw:kick})
  live.add(ctl);host.classList.add('relief-on');loop()
  return ctl
 }
 function sweep(){for(const c of [...live])c.redraw()}

 /* Echtes Gelände: zuerst stilisiert zeichnen, dann Höhenkacheln (Mapzen Terrain, AWS) laden und
    nahtlos austauschen. Rückgabe ist ein Stellvertreter, der Einstellungen über den Austausch hinweg behält.
    opts.dem: Funktion oder Boolean, ob Kacheln geladen werden dürfen. */
 const demCache=new Map()
 function demFor(key,geo,size=97){
  const had=demCache.get(key);if(had?.size===size)return had
  const job=DEM.surface(geo,size).then(grid=>{
   let lo=Infinity,hi=-Infinity;for(const h of grid){if(h<lo)lo=h;if(h>hi)hi=h}
   const range=Math.max(1,hi-lo)
   if(!isFinite(lo)||hi-lo<.5)throw Error('Keine Höhenunterschiede.')
   const n=Float32Array.from(grid,h=>(h-lo)/range),relief=Math.min(1,Math.max(.12,range/1400))
   const water=lo<=0?.015+(-lo/range)*relief*.55+.0015:-1
   return {heights:n,hn:size,relief,water,lo,hi,res:grid.res,regional:grid.regional}
  });job.size=size
  job.catch(()=>demCache.delete(key))
  if(demCache.size>24)demCache.delete(demCache.keys().next().value)
  demCache.set(key,job);return job
 }
 function mountReal(canvas,pts,opts={}){
  const state={progress:null,orbit:null,light:null,contours:null,follow:null,weather:null}
  let cur=mount(canvas,pts,opts),swapped=false
  if(!cur)return null
  const proxy={get kind(){return cur.kind},get geo(){return cur.geo},get real(){return swapped},canvas,
   setProgress(f){state.progress=f;cur.setProgress(f)},setOrbit(v){state.orbit=v;cur.setOrbit(v)},setLight(v){state.light=v;cur.setLight(v)},
   setContours(v){state.contours=v;cur.setContours(v)},setFollow(v){state.follow=v;cur.setFollow(v)},setWeather(v){state.weather=v;cur.setWeather(v)},zoom(f){cur.zoom(f)},reset(){cur.reset()},
   redraw(){cur.redraw()},dispose(){cur.dispose()},onReal:null}
  const ok=typeof opts.dem==='function'?opts.dem():opts.dem!==false
  if(!ok||typeof DEM==='undefined'||cur.kind!=='webgl'||!cur.geo)return proxy
  const key=(opts.key||pts||opts.path)
  const size=DEM.meshSize(cur.geo,{interactive:!!opts.interactive,tier:typeof Tier==='object'?Tier.level():2})
  // Kein Netztausch mitten in einer Geste: warten, bis die Finger weg sind.
  const calmDown=()=>new Promise(ok=>{const t=()=>cur.busy?.()?setTimeout(t,120):ok();t()})
  demFor(key,cur.geo,size).then(async d=>{await calmDown()
   if(!live.has(cur)||!cur.canvas.isConnected)return
   cur.setTerrain(d);swapped=true
   cur.canvas.closest('.relief-card,.hero,.recap,.viewport')?.classList.add('relief-real')
   proxy.onReal?.(d)
  }).catch(()=>{})
  return proxy
 }
 return {mount:mountReal,mountStylized:mount,sweep,gc,live,prepare,LIGHTS,demFor}
})()
