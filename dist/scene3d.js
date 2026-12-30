'use strict'
/* LH2GPX · Scene3D: die gemeinsame WebGL2-Engine aller 3D-Ansichten (Karten-Reliefs, Wrapped, Login,
   3D-Streckenlabor). Ein schwebender Geländeblock mit Erdschichten, Wasser, Höhenlinien, leuchtender
   Spur, Lichtsäulen an Start und Ziel, Wegpunkten und Schwebeteilchen.
   Gelände: echte Höhenkacheln (opts.heights), sonst stilisiert aus den gemessenen Höhen der Spur.
   Shader meiden undefiniertes GLSL-Verhalten (umgekehrtes smoothstep, pow mit negativer Basis), das
   auf Apple-GPUs schwarze Flächen erzeugt. Fallback: 2D-Canvas.
   Oberflächen: Natur, Luftbild (setDrape), Höhenstufen, Hangneigung, Papier. Berge werfen Schatten, Täler sind
   dunkler (je Gitterpunkt vorberechnet, nur bei neuem Licht oder Gelände). Die Spur kann Tempo, Höhe oder Steigung zeigen.
   mount(canvas, pts, opts) · opts: {path,heights,hn,water,relief,detail,interactive,orbit,light,stops,key,cuts,embed}
   embed: Teil einer scrollenden Seite (Mausrad zoomt nur mit Strg, senkrechtes Wischen scrollt).
   cuts: Set der Punktindizes, an denen ein neues Stück beginnt (keine Linie über GPS-Lücken).
   Licht 3 = echte Uhrzeit: Sonne nach Aufnahmezeit und Ort, sie wandert mit der Stelle auf der Strecke (nur in bedienbaren Ansichten).
   setWays(linien): weitere eigene Wege als warmes Leuchten auf dem Gelände, je öfter, desto heller.
   Rückgabe: {setProgress,setOrbit,setLight,setContours,setFollow,setLook,setColor,setScale,setDrape,setInk (Flüsse und Grenzen),zoom,reset,
   project,nearest,fraction,snapshot,onframe,info,geo,kind,dispose,redraw} */
const Scene3D=(()=>{
 const live=new Set(),cache=new Map(),MAX_LIVE=5
 const reduce=()=>Motion.still()
 function hash(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s)}
 function noise(x,y){const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g)
  const a=hash(i,j),b=hash(i+1,j),c=hash(i,j+1),d=hash(i+1,j+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v}
 function fbm(x,y){let s=0,a=.5;for(let o=0;o<5;o++){s+=a*noise(x,y);x=x*2.03+17.1;y=y*2.01+9.2;a*=.5}return s}
 function ridge(x,y){let s=0,a=.55;for(let o=0;o<4;o++){const n=1-Math.abs(noise(x,y)*2-1);s+=a*n*n;x*=2.1;y*=2.1;a*=.5}return s}

 // Spur auf Einheitsquadrat [-1,1] abbilden; Höhen normieren; geo(x,z) bildet zurück auf [lat,lon].
 function prepare(raw,cuts){
  const src=[],breaks=new Set(),s=[],all=raw||[],n=all.length,step=Math.max(1,Math.floor(n/(cuts?.size?900:600)));let cut=false
  for(let i=0;i<n;i++){const p=all[i];if(cuts?.has(i))cut=true;if(!p||!isFinite(p[0])||!isFinite(p[1]))continue
   if(i%step&&i!==n-1&&!cut&&!cuts?.has(i+1))continue
   if(cut&&s.length)breaks.add(s.length);cut=false;s.push(p);src.push(i)}
  if(s.length<2)return null
  let la0=Infinity,la1=-Infinity,lo0=Infinity,lo1=-Infinity,e0=Infinity,e1=-Infinity
  for(const p of s){la0=Math.min(la0,p[0]);la1=Math.max(la1,p[0]);lo0=Math.min(lo0,p[1]);lo1=Math.max(lo1,p[1]);if(p[3]!=null&&isFinite(p[3])){e0=Math.min(e0,p[3]);e1=Math.max(e1,p[3])}}
  const k=Math.cos((la0+la1)/2*Math.PI/180)||1e-6,w=(lo1-lo0)*k||1e-6,h=(la1-la0)||1e-6,span=Math.max(w,h)*1.38,cx=(lo0+lo1)/2,cy=(la0+la1)/2
  const hasEle=e1>e0+3
  const path=s.map(p=>[((p[1]-cx)*k)/span*2,-((p[0]-cy)/span)*2,hasEle&&p[3]!=null?(p[3]-e0)/(e1-e0):null])
  return {path,hasEle,breaks,src,vals:measure(s,breaks),span:span*111320,e0:hasEle?e0:null,e1:hasEle?e1:null,relief:hasEle?Math.min(1,Math.max(.3,(e1-e0)/900)):.5,geo:(x,z)=>[cy-z*span/2,cx+x*span/2/k],place:(lat,lon)=>[(lon-cx)*k/span*2,-(lat-cy)/span*2]}
 }

 /* Messwerte je Spurpunkt, null = unbekannt. Tempo km/h (über mindestens 60 m geglättet), Höhe m, Steigung %. */
 function measure(s,breaks){
  const R=Math.PI/180,n=s.length,d=[0],part=[0],speed=Array(n).fill(null),grade=Array(n).fill(null)
  for(let i=1;i<n;i++){const a=s[i-1],b=s[i],k=breaks.has(i);part.push(part[i-1]+(k?1:0));d.push(d[i-1]+(k?0:111320*Math.hypot(b[0]-a[0],(((b[1]-a[1]+540)%360)-180)*Math.cos(a[0]*R))))}
  for(let i=0;i<n;i++){let a=i,b=i;while(d[b]-d[a]<60){const l=a>0&&part[a-1]===part[i],r=b<n-1&&part[b+1]===part[i];if(!l&&!r)break;if(l)a--;if(r)b++}
   const m=d[b]-d[a],t=s[a][2]!=null&&s[b][2]!=null?(s[b][2]-s[a][2])/1000:0
   if(m>1&&t>0&&m/t<334)speed[i]=m/t*3.6
   if(m>=25&&s[a][3]!=null&&s[b][3]!=null)grade[i]=Math.max(-40,Math.min(40,(s[b][3]-s[a][3])/m*100))}
  return {d,speed,ele:s.map(p=>p[3]!=null&&isFinite(p[3])?p[3]:null),grade}
 }
 const RAMP={speed:'blau = langsam, rot = schnell',ele:'blau = tief, rot = hoch',grade:'blau = bergab, rot = bergauf'}
 // Wertebereich für die Farben: Ausreißer (oberste und unterste 3 %) strecken die Skala nicht.
 function scaleOf(info,key){
  const v=(info.vals?.[key]||[]).filter(x=>x!=null).sort((a,b)=>a-b);if(v.length<2)return null
  let lo=v[Math.floor(v.length*.03)],hi=v[Math.ceil(v.length*.97)-1];if(key==='grade'){hi=Math.max(4,Math.abs(lo),Math.abs(hi));lo=-hi}
  return hi-lo<(key==='speed'?.5:1)?null:{lo,hi,text:RAMP[key]}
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
  {name:'Nacht',L:[.35,.62,-.45],sun:[.42,.52,.82],sky:[.02,.04,.08],fog:[.03,.05,.1]},
  {name:'Echte Uhrzeit'}
 ]
 // Stimmungen nach Sonnenhöhe in Grad, dazwischen wird gemischt. x = Osten, z = Süden. Unter dem Horizont scheint blasses Licht von oben.
 const SKY=[[-9,[.40,.50,.80],[.02,.04,.09],[.03,.05,.1]],[-3,[.62,.52,.72],[.06,.05,.10],[.12,.09,.16]],[1,[1.25,.66,.42],[.10,.05,.06],[.24,.12,.09]],[9,[1.25,.94,.68],[.07,.07,.06],[.13,.14,.11]],[24,[1.02,1,.94],[.05,.09,.08],[.07,.16,.12]]]
 function sunLight({alt,az}){
  let i=1;while(i<SKY.length-1&&alt>SKY[i][0])i++;const a=SKY[i-1],b=SKY[i],f=Math.min(1,Math.max(0,(alt-a[0])/(b[0]-a[0]))),m=k=>a[k].map((v,q)=>v+(b[k][q]-v)*f)
  const h=(alt<-2?Math.min(48,8+(-2-alt)*5):Math.max(8,alt))*Math.PI/180,r=az*Math.PI/180
  return {name:'Echte Uhrzeit',alt,az,L:[Math.sin(r)*Math.cos(h),Math.sin(h),-Math.cos(r)*Math.cos(h)],sun:m(1),sky:m(2),fog:m(3)}
 }
 /* Gelände + Seitenwände. w<0: Oberfläche, w in [0,1]: Wandtiefe. */
 const VS_T=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in float w;layout(location=3) in vec3 sh;
 uniform mat4 m;uniform vec3 eye;out vec3 vs;out vec3 vn;out float vh;out vec2 vxy;out float vw;out float vd;out vec3 vp;
 void main(){vn=n;vs=sh;vh=p.y;vxy=p.xz;vw=w;vd=distance(eye,p);vp=p;gl_Position=m*vec4(p,1.);}`
 const FS_T=`#version 300 es
 precision highp float;in vec3 vn;in float vh;in vec2 vxy;in float vw;in float vd;in vec3 vp;in vec3 vs;
 uniform int look;uniform float ex;uniform float tru;uniform float shmix;uniform sampler2D drape;uniform float drapeA;uniform sampler2D wmask;uniform float wmode;uniform sampler2D ink;uniform float inkA;uniform sampler2D ways;uniform float waysA;
 uniform float relief;uniform float time;uniform vec3 fogc;uniform float fogd;uniform vec3 L0;uniform vec3 sunc;uniform vec3 skyc;
 uniform float water;uniform float iso;uniform vec3 eye;uniform float fogk;uniform float snowc;uniform vec2 alt;uniform float flash;out vec4 o;
 float band(float x,float w){return 1.-smoothstep(0.,w,x);}
 float hs(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1.,0.)),f.x),mix(hs(i+vec2(0.,1.)),hs(i+vec2(1.,1.)),f.x),f.y);}
 vec2 dn(vec2 p){float e=.35;return vec2(ns(p+vec2(e,0.))-ns(p-vec2(e,0.)),ns(p+vec2(0.,e))-ns(p-vec2(0.,e)));}
 vec3 steps(float h){vec3 c=mix(vec3(.16,.42,.38),vec3(.38,.62,.36),smoothstep(0.,.2,h));c=mix(c,vec3(.88,.80,.46),smoothstep(.2,.45,h));c=mix(c,vec3(.80,.46,.26),smoothstep(.45,.7,h));c=mix(c,vec3(.52,.30,.30),smoothstep(.7,.88,h));return mix(c,vec3(.96,.95,.95),smoothstep(.88,1.,h));}
 vec3 incl(float a){vec3 c=mix(vec3(.30,.55,.42),vec3(.62,.74,.38),smoothstep(4.,12.,a));c=mix(c,vec3(.96,.80,.30),smoothstep(12.,24.,a));c=mix(c,vec3(.93,.45,.20),smoothstep(24.,33.,a));return mix(c,vec3(.72,.15,.28),smoothstep(33.,45.,a));}
 void main(){
  vec3 N=normalize(vec3(vn.x*ex,vn.y,vn.z*ex)),L=normalize(L0);
  float st0=1.-N.y,near=1.-smoothstep(1.6,4.6,vd);
  if(vw<0.&&look!=3){vec2 b=dn(vxy*34.)*.6+dn(vxy*88.)*.5*near;N=normalize(N+vec3(-b.x,0.,-b.y)*(.16+.75*smoothstep(.08,.4,st0))*(look==4?.35:1.));}
  float sun=mix(vs.y,vs.z,shmix),d=max(dot(N,L),0.)*mix(.12,1.,sun);
  vec3 c;
  if(vw<0.){
   float h0=clamp(vh/(.55*relief+.02),0.,1.),h=look==0||look==4?h0*alt.x:h0,slope=1.-N.y;
   c=mix(vec3(.09,.25,.16),vec3(.22,.45,.26),smoothstep(0.,.35,h));
   c=mix(c,vec3(.55,.51,.35),smoothstep(.45,.75,h));c=mix(c,vec3(.48,.45,.40),smoothstep(.25,.55,slope)*.7);
   c=mix(c,vec3(.94,.95,.91),smoothstep(.62,.9,h0)*alt.y*(1.-smoothstep(.35,.6,slope)));
   float grain=ns(vxy*46.)*.6+ns(vxy*113.)*.4;c*=.86+.28*grain;
   // Wald: dunkle Flecken in tiefen, sanften Lagen, mit einzelnen Kronen aus der Nähe
   float wood=smoothstep(.46,.60,ns(vxy*6.5+3.)*.65+ns(vxy*17.)*.35)*(1.-smoothstep(.42,.62,h))*(1.-smoothstep(.2,.42,slope))*(1.-snowc);
   c=mix(c,vec3(.045,.17,.105)*(.75+.7*mix(.5,ns(vxy*150.),near)),wood*.5);
   c=mix(c,vec3(.42,.39,.35)*(.8+.4*ns(vec2(vxy.x*30.,vh*140.))),smoothstep(.26,.5,slope)*.55);
   float k=vh*42.,fw=max(fwidth(k),1e-4),f=abs(fract(k-.5)-.5)/fw,k5=k/5.,f5=abs(fract(k5-.5)-.5)/max(fwidth(k5),1e-4),line=1.-min(f,1.),big=1.-min(f5/1.5,1.),ao=mix(.42,1.,vs.x);
   if(look==1)c=steps(h);
   else if(look==2)c=incl(degrees(atan(length(vn.xz)/max(vn.y,1e-3)*tru)));
   else if(look==3)c=mix(vec3(.93,.90,.82),vec3(.99,.98,.95),h);
   else if(look==4)c=mix(c,texture(drape,vxy*.5+.5).rgb*1.12,drapeA);
   if(look==3){c=c*(.52+.5*d*sunc)*mix(.72,1.,vs.x)+skyc*.6;c=mix(c,vec3(.60,.38,.22),max(line*(.45+.3*iso),big*.85));}
   else{c=c*(.3*ao+.06+.85*d*sunc)+skyc*(.5+.5*N.y)*ao;
    float a=look==4?.16+.6*iso:.3+.45*iso;c=mix(c,c*1.45+vec3(.05),line*a);c=mix(c,c*1.7+vec3(.08),big*a*.7);}
   float r=length(vxy),s=abs(fract(r*.5-time*.07)-.5);if(look==0)c+=vec3(.3,.95,.6)*band(s,.035)*.12;
   if(look==0){vec2 g=abs(fract(vxy*5.+.5)-.5)/max(fwidth(vxy*5.),vec2(1e-4));c+=vec3(.5,.9,.7)*(1.-min(min(g.x,g.y),1.))*.03;}
   c=mix(c,vec3(.93,.95,.97)*(.45+.65*d)+skyc,snowc*smoothstep(.55,.9,N.y));
   // Flüsse und Grenzen aus OpenStreetMap: zarte Linien, die dem Licht folgen.
   vec3 pen=inkA>0.?texture(ink,vxy*.5+.5).rgb*inkA:vec3(0.);
   c=mix(c,look==3?vec3(.36,.58,.72):vec3(.13,.45,.56)*(.55+.55*d)+skyc,pen.r*(look==4?.35:.85));
   // Wasser: Fläche aus OpenStreetMap (wmode), sonst alles unter dem Wasserspiegel.
   float wa=wmode>.5?smoothstep(.35,.65,texture(wmask,vxy*.5+.5).a):step(vh,water),soft=texture(wmask,vxy*.5+.5,3.).a;
   if(wa>0.&&!(look==4&&drapeA>.5)){
    vec3 V=normalize(eye-vp),R=reflect(-L,vec3(0.,1.,0.));
    float rip=sin(vxy.x*60.+time*1.3)*sin(vxy.y*52.-time*1.1),spec=pow(max(dot(R,V),0.),60.)*1.4;
    float depth=clamp((water-vh)/.03,0.,1.);if(wmode>.5)depth=max(depth,.45);
    vec3 q=mix(vec3(.10,.36,.40),vec3(.04,.18,.26),depth)*(.55+.45*d)+skyc*2.+sunc*spec+vec3(.08,.16,.16)*rip*.25;
    q+=vec3(.6,.9,.9)*(wmode>.5?(1.-smoothstep(.5,.95,soft))*.22:band(abs(vh-water+.002),.003)*.5);c=mix(c,q,wa);
   }
   if(waysA>0.){float q=texture(ways,vxy*.5+.5).a*waysA;c=mix(c,look==3?vec3(.80,.36,.10):mix(vec3(.95,.50,.16),vec3(1.,.90,.62),q),min(.72,q*1.25));}
   vec3 rim=look==3?vec3(.45,.25,.5):vec3(.95,.88,1.)*(.55+.45*clamp(sunc.r,0.,1.));c=mix(c,rim,min(.8,pen.g*.42+pen.b*.72));
  }else{
   float y=vh,st=.5+.5*sin(y*95.+sin(vxy.x*7.+vxy.y*5.)*1.6);
   c=mix(vec3(.20,.14,.10),vec3(.34,.25,.17),st);
   c=mix(c,vec3(.10,.08,.06),smoothstep(.45,1.,vw));
   c=mix(vec3(.18,.40,.23),c,smoothstep(.03,.09,vw));
   c*=(.45+.6*max(dot(N,L),0.)*sunc+.15*N.x);
  }
  c+=vec3(.75,.8,1.)*flash*.5;float fog=smoothstep(fogd-.4,fogd+1.8,vd);c=mix(c,fogc,min(1.,fog*fogk));
  // Streiflicht am Horizont und sanfte Tonwerte statt harter Lichter
  if(vw<0.){vec3 V=normalize(eye-vp);c+=sunc*vec3(.16,.24,.22)*pow(1.-max(dot(N,V),0.),4.)*(.25+.75*sun);}
  c=mix(c,c*c*(3.-2.*c),.32*step(max(c.r,max(c.g,c.b)),1.));o=vec4(c,1.);}`
 const VS_R=`#version 300 es
 layout(location=0) in vec3 p;layout(location=1) in float t;layout(location=2) in float s;layout(location=3) in float q;uniform mat4 m;out float vt;out float vs;out float vq;
 void main(){vt=t;vs=s;vq=q;gl_Position=m*vec4(p,1.);}`
 const FS_R=`#version 300 es
 precision highp float;in float vt;in float vs;in float vq;uniform float prog;uniform float glow;uniform float tone;uniform float time;out vec4 o;
 vec3 ramp(float x){vec3 c=mix(vec3(.24,.52,1.),vec3(.22,.88,.86),smoothstep(0.,.3,x));c=mix(c,vec3(.98,.86,.30),smoothstep(.3,.62,x));return mix(c,vec3(1.,.27,.22),smoothstep(.62,1.,x));}
 void main(){float lit=step(vt,prog),x=(prog-vt)*26.,head=exp(-x*x),side=1.-abs(vs);
  vec3 base=mix(vec3(.62,.78,.72),vec3(.45,1.,.66),lit);if(tone>.5)base=vq<-.5?vec3(.72,.75,.78):ramp(vq)*mix(.62,1.,lit);vec3 c=base+vec3(1.,.82,.42)*head*1.3;
  float puls=time>0.?pow(.5+.5*sin((vt*7.-time*.45)*6.2832),26.)*lit:0.;if(glow<.5){float r=sqrt(max(0.,1.-vs*vs));c*=.62+.5*r;c+=vec3(.55,.6,.5)*pow(r,9.)*lit*.5;}c+=vec3(.8,1.,.85)*puls*.9;
  float a=glow>.5?side*side*(.10+.22*lit+.6*head+.5*puls):(tone>.5?.8+.2*lit:.35+.65*lit)*smoothstep(0.,.5,side)+head*side;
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
  else{vec2 q=vuv*2.-1.;float r=length(q),b=length(max(abs(q)-.57,0.));float a=(1.-smoothstep(.2,1.,r))*.55,e=exp(-b*b*70.)*(1.-smoothstep(.75,1.,r))*(.30+.05*sin(time*.9));o=vec4(col*e,max(a,e*.4));}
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
 function lookAt(e,c){const z=norm(sub(e,c)),x=norm(cross([0,1,0],z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1])}
 const soft=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
 const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)}

 function fallback(canvas,info){
  const g=canvas.getContext('2d');let prog=1
  const noop=()=>{}
  if(!g)return {kind:'none',dispose:noop,redraw:noop,setProgress:noop,setOrbit:noop,setLight:noop,setContours:noop,setFollow:noop,setWeather:noop,setLook:noop,setInk:noop,setColor:noop,setScale:noop,setDrape:noop,setWays:noop,project:()=>null,nearest:()=>null,fraction:()=>0,snapshot:()=>null,at:()=>[0,0,0],scaleOf:()=>null,info,zoom:noop,reset:noop,geo:info.geo}
  const draw=()=>{const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);canvas.width=Math.max(1,r.width*d);canvas.height=Math.max(1,r.height*d)
   const W=canvas.width,H=canvas.height,s=Math.min(W,H)*.36,cx=W/2,cy=H*.48,iso=([x,y])=>[cx+(x-y)*s*.9,cy+(x+y)*s*.42]
   g.clearRect(0,0,W,H)
   g.fillStyle='#18402a';g.beginPath();[[-1,-1],[1,-1],[1,1],[-1,1]].map(iso).forEach(([x,y],i)=>g[i?'lineTo':'moveTo'](x,y));g.closePath();g.fill()
   g.lineJoin='round';g.lineWidth=2.5*d;g.shadowBlur=12*d
   const n=Math.max(1,Math.round(info.path.length*prog))
   g.strokeStyle='#9fbfb1';g.shadowColor='transparent';g.beginPath();info.path.forEach((p,i)=>{const [x,y]=iso(p);g[i&&!info.breaks?.has(i)?'lineTo':'moveTo'](x,y)});g.stroke()
   g.strokeStyle='#6fd08f';g.shadowColor='#6fd08f';g.beginPath();info.path.slice(0,n).forEach((p,i)=>{const [x,y]=iso(p);g[i&&!info.breaks?.has(i)?'lineTo':'moveTo'](x,y)});g.stroke()}
  draw();return {kind:'canvas',dispose:noop,redraw:draw,setProgress(f){prog=f;draw()},setOrbit:noop,setLight:noop,setContours:noop,setFollow:noop,setWeather:noop,setLook:noop,setInk:noop,setColor:noop,setScale:noop,setDrape:noop,setWays:noop,project:()=>null,nearest:()=>null,fraction:()=>0,snapshot:()=>null,at:()=>[0,0,0],scaleOf:()=>null,info,zoom:noop,reset:noop,geo:info.geo}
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

 /* Umgebungslicht (Täler dunkler) und Schlagschatten je Gitterpunkt. Marsch durch das Höhenfeld, Kanten weich. */
 function shade(G,L,scale=1){
  const {N,H}=G,r=N+1,n=G.pos.length/3,ao=G.ao||(G.ao=new Float32Array(n).fill(1)),sun=new Float32Array(n).fill(1),st=Math.max(1,Math.round(N/96)),cell=2/N
  if(!G.aoDone){G.aoDone=true;const dirs=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]
   for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const h=H[j*r+i];let o=0
    for(const [dx,dy] of dirs){let top=0;for(const q of [2,5,10]){const x=i+dx*q*st,y=j+dy*q*st;if(x<0||y<0||x>N||y>N)break;const t=(H[y*r+x]-h)/(q*st*cell*(dx&&dy?1.414:1));if(t>top)top=t}o+=top/Math.sqrt(1+top*top)}
    ao[j*r+i]=Math.max(0,1-o/8*1.5)}}
  const l=Math.hypot(L[0],L[2])||1,ux=L[0]/l,uz=L[2]/l,tan=L[1]/l/scale
  let hi=0;for(const h of H)if(h>hi)hi=h
  for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){const h=H[j*r+i]+.002;let lit=1
   for(let q=1.5*st;;q+=q<12*st?st:2*st){const x=i+ux*q,y=j+uz*q,ray=h+q*cell*tan;if(x<0||y<0||x>N||y>N||ray>hi)break
    const a=x|0,b=y|0,u=x-a,v=y-b,a1=Math.min(N,a+1),b1=Math.min(N,b+1),g=(H[b*r+a]*(1-u)+H[b*r+a1]*u)*(1-v)+(H[b1*r+a]*(1-u)+H[b1*r+a1]*u)*v
    const k=1-(g-ray)/(.004+q*cell*.05);if(k<lit){lit=k;if(lit<=0){lit=0;break}}}
   sun[j*r+i]=lit}
  return {ao,sun}
 }

 function gc(){for(const c of [...live])if(!c.canvas.isConnected)c.dispose()}
 function budget(){if(live.size<MAX_LIVE)return;const off=[...live].filter(c=>!c.visible());for(const c of off){if(live.size<MAX_LIVE)break;c.dispose()}}

 function mount(canvas,pts,opts={},self={}){
  gc()
  const info=opts.path?{path:opts.path,hasEle:opts.path.some(p=>p[2]!=null),breaks:opts.breaks||new Set(),relief:opts.relief??.6,geo:opts.geo}:prepare(pts,opts.cuts);if(!info)return null
  info.key=opts.key||pts||opts.path
  budget()
  const gl=canvas.getContext('webgl2',{antialias:true,premultipliedAlpha:true,alpha:true,powerPreference:opts.interactive?'default':'low-power'})
  if(!gl)return fallback(canvas,info)
  let tp,rp,pp,qp,dp,wp
  try{tp=program(gl,VS_T,FS_T);rp=program(gl,VS_R,FS_R);pp=program(gl,VS_P,FS_P);qp=program(gl,VS_Q,FS_Q);dp=program(gl,VS_D,FS_D);wp=program(gl,VS_W,FS_W)}catch(e){console.warn(e);return fallback(canvas,info)}
  let tone='',look=0,ex=1,exS=opts.noIntro||reduce()||navigator.webdriver?1:.06,rise=exS<1,drape=null,drapeA=0,shBuf,shMix=1,shOld=null,L3=null,shScale=1,cam=null
  // Schatten zum Licht berechnen; beim Lichtwechsel blendet der alte Schatten in den neuen über.
  function lightUp(fresh){
   if(fresh)shOld=null;const {ao,sun}=shade(G,mood().L,shScale),old=shOld||sun
   if(shOld&&shNow&&shMix<1)for(let i=0;i<old.length;i++)old[i]=shNow[i]+(old[i]-shNow[i])*shMix // mitten im Übergang vom sichtbaren Stand aus weiter
   for(let i=0;i<ao.length;i++){shBuf[i*3]=ao[i];shBuf[i*3+1]=old[i];shBuf[i*3+2]=sun[i]}
   shNow=Float32Array.from(old);shOld=sun;shMix=fresh||reduce()?1:0;gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,vT.bufs[3]);gl.bufferSubData(gl.ARRAY_BUFFER,0,shBuf)
  }
  function tint(){
   const sc=tone&&scaleOf(info,tone),v=info.vals?.[tone]
   for(const b of [core,halo]){const c=new Float32Array(b.at.length);if(sc)b.at.forEach((i,k)=>{const x=v[i<0?b.at[k<b.at.length-2?k+2:k]:i];c[k]=x==null?-1:Math.min(1,Math.max(0,(x-sc.lo)/(sc.hi-sc.lo)))})
    gl.bindVertexArray(null);gl.bindBuffer(gl.ARRAY_BUFFER,b.vao.bufs[3]);gl.bufferSubData(gl.ARRAY_BUFFER,0,c)}
  }
  let light=opts.light|0,shNow=null,sunL=null,sunAt=0,ways=null,waysA=0,wayList=null,spot=1,solo=false
  // Aufnahmezeit an der Stelle f. Ohne Uhrzeit oder über mehr als anderthalb Tage gibt es keinen sinnvollen Sonnenstand.
  const times=info.src&&pts?info.src.map(i=>pts[i][2]):[],first=times.find(t=>t!=null),final=times.findLast?.(t=>t!=null),timed=typeof Core==='object'&&!!Core.sun&&first!=null&&final-first<1296e5&&times.filter(t=>t!=null).length>times.length*.8
  function moment(f){if(!len)return first;const T=Math.min(1,Math.max(0,f))*total;let a=0,b=len.length-1;while(b-a>1){const m=(a+b)>>1;len[m]<=T?a=m:b=m}const u=(T-len[a])/((len[b]-len[a])||1),x=times[a]??times[b]??first,y=times[b]??x;return breaks.has(b)?(u<1?x:y):x+(y-x)*Math.min(1,Math.max(0,u))}
  const place0=timed&&info.geo(0,0)
  function sunNow(){const f=opts.interactive?spot:.5;return sunLight(Core.sun(moment(f),place0[0],place0[1]))}
  function mood(){if(light!==3)return LIGHTS[light];if(!timed)return LIGHTS[0];return sunL||=sunNow()}
  // Beim Abspielen: Farbe sofort, Schatten neu, sobald die Sonne sichtbar weitergezogen ist.
  function sunStep(now){if(light!==3||!timed||!opts.interactive||!reduce()&&now-sunAt<260)return;const n=sunNow(),o=sunL||n,d=n.L[0]*o.L[0]+n.L[1]*o.L[1]+n.L[2]*o.L[2];if(sunL&&d>.9997)return;sunAt=now;sunL=n;lightUp()}
  let mask=null,ink=null,inkOn=0,inkA=0
  let G,N,H,vT,nT,P,len,total,core,halo,profileBand,y0,y1,vE,at,vStops,bS,bE,reliefU=opts.heights?(opts.relief??.75):info.relief
  const breaks=info.breaks,stops=(opts.stops||[]).slice(1,-1),groundAt=(x,z)=>sample(H,N,x,z)
  function build(o){
   if(mask){gl.deleteTexture(mask);mask=null}
   if(o.mask){mask=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mask);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,o.mask);gl.generateMipmap(gl.TEXTURE_2D)
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.activeTexture(gl.TEXTURE0)}
   if(ink){gl.deleteTexture(ink);ink=null}
   if(o.ink){ink=gl.createTexture();gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,ink);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,o.ink);gl.generateMipmap(gl.TEXTURE_2D)
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.activeTexture(gl.TEXTURE0)}
   for(const v of [vT,core?.vao,halo?.vao,profileBand?.vao,vE,vStops,bS,bE])if(v){for(const b of v.bufs)gl.deleteBuffer(b);gl.deleteVertexArray(v)}
  G=geometry(info,o);N=G.N;H=G.H
  const nV=G.pos.length/3;shBuf=new Float32Array(nV*3).fill(1);vT=vao(gl,[[0,G.pos,3],[1,G.nor,3],[2,G.wv,1],[3,shBuf,3]],G.idx),nT=G.idx.length;lightUp(true)
  P=info.path;len=[0];for(let i=1;i<P.length;i++)len.push(len[i-1]+(breaks.has(i)?0:1)*Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]))
  total=len.at(-1)||1
  // Spur als Band (mit Lücken an Segmentgrenzen) und Lichthof über dem Gelände
  function ribbon(W,lift){const v=[],t=[],s=[],c=[]
   P.forEach((p,i)=>{const a=P[i&&!breaks.has(i)?i-1:i],b=P[i<P.length-1&&!breaks.has(i+1)?i+1:i],dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz)||1,nx=-dz/l*W,nz=dx/l*W,y=groundAt(p[0],p[1])+lift
    if(breaks.has(i)&&v.length){const q=v.slice(-3);v.push(...q,p[0]+nx,y,p[1]+nz);t.push(t.at(-1),len[i]/total);s.push(s.at(-1),1);c.push(-1,-1)}
    v.push(p[0]+nx,y,p[1]+nz,p[0]-nx,y,p[1]-nz);t.push(len[i]/total,len[i]/total);s.push(1,-1);c.push(i,i)})
   return {vao:vao(gl,[[0,new Float32Array(v),3],[1,new Float32Array(t),1],[2,new Float32Array(s),1],[3,new Float32Array(c.length),1]]),n:v.length/3,at:c}}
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
  at=f=>{const T=Math.min(1,Math.max(0,f))*total;let a=0,b=P.length-1;while(b-a>1){const m=(a+b)>>1;len[m]<=T?a=m:b=m}
   const u=breaks.has(b)?(T>=len[b]?1:0):Math.min(1,Math.max(0,(T-len[a])/((len[b]-len[a])||1))),x=P[a][0]+(P[b][0]-P[a][0])*u,z=P[a][1]+(P[b][1]-P[a][1])*u;return [x,groundAt(x,z)+.03,z]}
  tint()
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
  /* Große Ansichten: Der Weg soll aus jeder Richtung ganz im Bild sein. Liefert [Höhe der Bildmitte, Faktor für den Abstand]. */
  let fitKey='',fitTo=[-.02,1],fitS=null
  function fit(aspect,base,el,side=0){
   const key=[side.toFixed(2),aspect.toFixed(2),el.toFixed(1),ex.toFixed(2),total.toFixed(3),y0.toFixed(3)].join();if(key===fitKey)return fitTo
   fitKey=key;const q=Array.from({length:41},(_,i)=>at(i/40)),hi=Math.max(...q.map(p=>p[1]))*ex,mid=Math.max(-.02,Math.min(.35,hi*.45)),t=1/Math.tan(.3);let k=1
   for(let n=0;n<3;n++){let over=0
    for(let a=0;a<12;a++){const g=a*Math.PI/6,D=base*k,c=[0,mid,0],e=[Math.sin(g)*D*Math.cos(el),mid+Math.sin(el)*D,Math.cos(g)*D*Math.cos(el)],m=lookAt(e,c)
     for(const p of q){const x=p[0],y=p[1]*ex+.06,z=p[2],w=-(m[2]*x+m[6]*y+m[10]*z+m[14]);if(w<=.05)continue
      over=Math.max(over,Math.abs(m[0]*x+m[4]*y+m[8]*z+m[12])*t/aspect/w/(.92-side),Math.abs(m[1]*x+m[5]*y+m[9]*z+m[13])*t/w/.8)}}
    k=Math.min(2,Math.max(1,k*over))}
   return fitTo=[mid,k]
  }
  // Zustand
  let raf=0,visible=true,start=performance.now(),px=0,py=0,tx=0,ty=0,yaw=0,pitch=0,zoomF=1,zoomS=1,disposed=false,lost=false,res=Math.min(2,typeof Tier==='object'?[1,1.5,2][Tier.level()]:2),gap=31
  let orbit=opts.orbit!==false,orbitT=0,lastNow=start,iso=0,follow=false,ext=null,introDone=false
  const tgt=[0,-.02,0],ptr=new Map()
  let shTimer=0
  let wx=null,drapeSrc=null
  // Punkt der Szene in CSS-Pixel des Canvas; hidden = ein Berg liegt davor.
  function project(x,y,z,test=true){if(!cam)return null;const m=cam.mat,q=m[3]*x+m[7]*y+m[11]*z+m[15];if(q<=0)return null
   let hidden=false;if(test){const e=cam.eye,D=Math.hypot(e[0]-x,e[1]-y,e[2]-z)||1;for(let s=.05;s<2.4;s+=.04){const f=s/D;if(f>1)break;const a=x+(e[0]-x)*f,c=z+(e[2]-z)*f;if(Math.abs(a)>1||Math.abs(c)>1)break;if(groundAt(a,c)>y+(e[1]-y)*f+.012){hidden=true;break}}}
   return {x:((m[0]*x+m[4]*y+m[8]*z+m[12])/q*.5+.5)*cam.w,y:(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/q*.5)*cam.h,hidden}}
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
  const wheel=e=>{if(opts.embed&&!e.ctrlKey&&!e.metaKey)return;e.preventDefault();zoomF=Math.min(3.5,Math.max(.55,zoomF*Math.exp(-e.deltaY*.0015)));if(!raf)loop()}
  const key=e=>{const k={ArrowLeft:[.12,0],ArrowRight:[-.12,0],ArrowUp:[0,.08],ArrowDown:[0,-.08]}[e.key];if(k){e.preventDefault();yaw+=k[0];pitch=Math.min(.75,Math.max(-.5,pitch+k[1]))}else if(e.key==='+'||e.key==='=')zoomF=Math.min(3.5,zoomF*1.2);else if(e.key==='-')zoomF=Math.max(.55,zoomF/1.2);else return;if(!raf)loop()}
  const evTarget=opts.interactive?canvas:host
  evTarget.addEventListener('pointermove',move,{passive:true});evTarget.addEventListener('pointerdown',down,{passive:true});addEventListener('pointerup',up,{passive:true});addEventListener('pointercancel',up,{passive:true})
  if(opts.interactive){canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',key);canvas.style.touchAction=opts.embed?'pan-y':'none'}
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();if(disposed)return;lost=true;cancelAnimationFrame(raf);raf=0;host.classList.add('relief-lost')})
  canvas.addEventListener('webglcontextrestored',()=>{if(disposed)return
   // Gleiche Steuerung weiterverwenden, sonst zeigen Player und Regler nach dem Kontextverlust ins Leere.
   const s={ext,orbit,ink:inkOn,light,iso,follow,wx,look,tone,ex,img:drapeSrc,ways:wayList};ctl.dispose();host.classList.remove('relief-lost');if(!mount(canvas,pts,opts,ctl))return
   if(s.ext!=null)ctl.setProgress(s.ext);ctl.setOrbit(s.orbit);ctl.setLight(s.light);ctl.setContours(s.iso);ctl.setFollow(s.follow);ctl.setLook(s.look);ctl.setInk(s.ink);ctl.setColor(s.tone);ctl.setScale(s.ex);ctl.setDrape(s.img);ctl.setWays(s.ways);if(s.wx)ctl.setWeather(s.wx)})
  /* Farben nach echter Höhe: Flaches Land bleibt grün, Schnee liegt nur im Hochgebirge (zum Pol hin tiefer). Ohne Höhen bleibt das Bild stilisiert. */
  function altitude(){const lo=info.lo??info.e0,hi=info.hi??info.e1;if(lo==null||hi==null)return [1,.4]
   const lat=Math.abs(info.geo?.(0,0)?.[0]??47),line=Math.max(300,3000-Math.max(0,lat-42)*95);return [.5+.5*soft(60,700,hi-lo),soft(line-350,line+250,hi)]}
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
   const ang=.75+orbitT*.08+px*.3+yaw+(1-intro)*-.9,el=Math.min(1.45,Math.max(.12,.62+py*.08+pitch+(1-intro)*.35)),base=(aspect<1.6?3.5:aspect>2.6?2.55:2.95)*(opts.interactive?.92:1)
   if(opts.interactive){const f=fit(aspect,base,el,(opts.side?.()||0)/b.width);if(!fitS||still)fitS=[...f];else for(let i=0;i<2;i++)fitS[i]+=(f[i]-fitS[i])*.08}
   const want=follow?[head[0],head[1]*exS,head[2]]:[0,fitS?fitS[0]:-.02,0];for(let i=0;i<3;i++)tgt[i]+=(want[i]-tgt[i])*(still?1:.08)
   const dist=base*(follow?.55:fitS?fitS[1]:1)/zoomS*(1+(1-intro)*.45)
   const eye=[tgt[0]+Math.sin(ang)*dist*Math.cos(el),tgt[1]+Math.sin(el)*dist,tgt[2]+Math.cos(ang)*dist*Math.cos(el)]
   exS+=(ex-exS)*(still?1:rise?1-Math.exp(-dt*3.4):.16);if(Math.abs(ex-exS)<.002){exS=ex;rise=false}
 const mat=mul(persp(.6,aspect,.05,30),lookAt(eye,tgt)),side=follow?0:(opts.side?.()||0)/b.width;if(side)for(let i=0;i<16;i+=4)mat[i]-=side*mat[i+3];for(let i=4;i<8;i++)mat[i]*=exS
   const eyeM=[eye[0],eye[1]/exS,eye[2]];cam={mat,eye:eyeM,w:b.width,h:b.height,ang}
   // Licht gleitet zur neuen Stimmung
   sunStep(now);const La=mood(),tone3=La.alt==null?light:La.alt<-3?2:La.alt<7?1:0,mixTo=still?1:Math.min(1,dt*3.2);if(!L3)L3={L:[...La.L],sun:[...La.sun],sky:[...La.sky],fog:[...La.fog]};else for(const q of ['L','sun','sky','fog'])for(let i=0;i<3;i++)L3[q][i]+=(La[q][i]-L3[q][i])*mixTo
   if(host.dataset.sky!==String(tone3))host.dataset.sky=tone3
   shMix=still?1:Math.min(1,shMix+dt/.7);drapeA=still?+!!drape:Math.min(1,Math.max(0,drapeA+(drape?dt:-dt)/.8))
   const Lp=L3,k=wx?.kind||'clear'
   const sunK={clear:1,cloud:.72,fog:.6,rain:.55,snow:.78,storm:.42}[k],fogK={clear:.55,cloud:.72,fog:1.25,rain:.85,snow:.85,storm:.95}[k]
   const flash=k==='storm'&&!still&&hash(Math.floor(t*2),7)>.9?Math.exp(-(t*2%1)*7):0
   const sunc=Lp.sun.map(v=>v*sunK),fogc=k==='fog'||k==='cloud'||k==='rain'?Lp.fog.map(v=>v*.7+.12):Lp.fog
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.disable(gl.DEPTH_TEST);gl.useProgram(qp);gl.uniformMatrix4fv(U.qp('m'),false,mat);gl.uniform1f(U.qp('kind'),1);gl.uniform1f(U.qp('time'),t);gl.uniform3fv(U.qp('col'),tone3===2?[.16,.28,.6]:tone3===1?[.6,.34,.18]:[.10,.52,.44]);gl.bindVertexArray(vS);gl.drawArrays(gl.TRIANGLES,0,6)
   gl.enable(gl.DEPTH_TEST);gl.depthMask(true)
   gl.useProgram(tp);gl.uniformMatrix4fv(U.tp('m'),false,mat);gl.uniform3fv(U.tp('eye'),eyeM);gl.uniform1i(U.tp('look'),look);gl.uniform1f(U.tp('ex'),exS);gl.uniform1f(U.tp('tru'),info.tru||0);gl.uniform1f(U.tp('shmix'),shMix);gl.uniform1f(U.tp('drapeA'),drape?drapeA:0);gl.uniform1i(U.tp('drape'),0);gl.uniform1i(U.tp('wmask'),1);gl.uniform1i(U.tp('ink'),2);inkA=still?inkOn:inkA+Math.sign(inkOn-inkA)*Math.min(dt/.7,Math.abs(inkOn-inkA));gl.uniform1f(U.tp('inkA'),ink?inkA:0);waysA=ways?still?1:Math.min(1,waysA+dt/1.2):0;gl.uniform1i(U.tp('ways'),3);gl.uniform1f(U.tp('waysA'),solo?0:waysA);gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,ways);gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,ink);gl.uniform1f(U.tp('wmode'),mask?1:0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,mask);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,drape);gl.uniform1f(U.tp('relief'),reliefU);gl.uniform2fv(U.tp('alt'),altitude());gl.uniform1f(U.tp('time'),t)
   gl.uniform3fv(U.tp('fogc'),fogc);gl.uniform1f(U.tp('fogd'),k==='fog'?dist*.7:dist);gl.uniform3fv(U.tp('L0'),Lp.L);gl.uniform3fv(U.tp('sunc'),sunc);gl.uniform1f(U.tp('fogk'),fogK);gl.uniform1f(U.tp('snowc'),k==='snow'?.75:0);gl.uniform1f(U.tp('flash'),flash);gl.uniform3fv(U.tp('skyc'),Lp.sky);gl.uniform1f(U.tp('water'),water);gl.uniform1f(U.tp('iso'),iso)
   gl.bindVertexArray(vT);gl.drawElements(gl.TRIANGLES,nT,gl.UNSIGNED_INT,0)
   gl.depthMask(false)
   gl.useProgram(rp);gl.uniformMatrix4fv(U.rp('m'),false,mat);gl.uniform1f(U.rp('prog'),prog);gl.uniform1f(U.rp('tone'),tone?1:0);gl.uniform1f(U.rp('time'),t)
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
   if(!still){gl.useProgram(dp);gl.uniformMatrix4fv(U.dp('m'),false,mat);gl.uniform1f(U.dp('time'),t);gl.uniform1f(U.dp('dpr'),d);gl.uniform3fv(U.dp('tint'),tone3===2?[.7,.8,1]:tone3===1?[1,.85,.7]:[.75,1,.85]);gl.bindVertexArray(vD);gl.drawArrays(gl.POINTS,0,160)}
   if(!still&&(k==='rain'||k==='snow'||k==='storm')){const n=Math.min(900,Math.round((k==='storm'?700:180)+(wx.precip||0)*260)),a=(wx.dir||0)*Math.PI/180,ws=Math.min(1.2,(wx.wind||0)/40)
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(wp);gl.uniformMatrix4fv(U.wp('m'),false,mat);gl.uniform1f(U.wp('time'),t);gl.uniform1f(U.wp('dpr'),d);gl.uniform1f(U.wp('kind'),k==='snow'?1:0);gl.uniform2f(U.wp('wind'),-Math.sin(a)*ws,-Math.cos(a)*ws);gl.bindVertexArray(vW);gl.drawArrays(gl.POINTS,0,n)}
   gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
   gl.useProgram(pp);gl.uniformMatrix4fv(U.pp('m'),false,mat);gl.uniform1f(U.pp('ring'),0)
   gl.uniform1f(U.pp('size'),10*d);gl.uniform3f(U.pp('col'),1,1,1);gl.bindVertexArray(vE);gl.drawArrays(gl.POINTS,0,2)
   if(vStops){gl.uniform1f(U.pp('ring'),1);gl.uniform1f(U.pp('size'),11*d);gl.uniform3f(U.pp('col'),1,1,1);gl.bindVertexArray(vStops);gl.drawArrays(gl.POINTS,0,stops.length);gl.uniform1f(U.pp('ring'),0)}
   gl.bindVertexArray(vH);gl.bindBuffer(gl.ARRAY_BUFFER,bH);gl.bufferSubData(gl.ARRAY_BUFFER,0,head);gl.uniform1f(U.pp('size'),(18+4*Math.sin(t*5))*d);gl.uniform3f(U.pp('col'),1,.82,.4);gl.drawArrays(gl.POINTS,0,1)
   gl.bindVertexArray(null);gl.depthMask(true);ctl.onframe?.(prog)
   const settled=exS===ex&&Math.abs(zoomF-zoomS)<.002&&(!follow||Math.abs(tgt[0]-head[0])+Math.abs(tgt[2]-head[2])<.002)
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
   setProgress(f){ext=spot=Math.min(1,Math.max(0,f));kick()},
   setOrbit(on){orbit=!!on;kick()},setWeather(w){wx=w||null;host.dataset.weather=wx?.kind||'';kick()},setLight(i){i=((i|0)%4+4)%4;if(i!==light){light=i;sunL=null;lightUp()}kick()},setInk(on){inkOn=on?1:0;kick()},setLook(i){look=i|0;kick()},setColor(k){tone=scaleOf(info,k)?k:'';tint();kick()},
   setScale(v){ex=Math.min(4,Math.max(.05,+v||1));clearTimeout(shTimer);if(Math.abs(ex-shScale)>.01)shTimer=setTimeout(()=>{if(disposed)return;shScale=ex;lightUp();kick()},180);kick()},
   // Weitere Wege in eine Textur malen: Jeder Durchgang macht die Stelle heller.
   setWays(list){wayList=list||null;if(ways){gl.deleteTexture(ways);ways=null}waysA=0;if(!list?.length||!info.place){kick();return}
    const s=typeof Tier==='object'&&Tier.level()<1?512:1024,c=document.createElement('canvas');c.width=c.height=s;const g=c.getContext('2d');g.lineJoin=g.lineCap='round';g.strokeStyle='#fff'
    // Viele Wege auf engem Raum: jeden schwächer zeichnen, damit das Gelände und die Unterschiede sichtbar bleiben.
    let sum=0;for(const l of list)for(let i=1;i<l.length;i++)if(l[i]&&l[i-1]){const a=info.place(...l[i-1]),b=info.place(...l[i]);sum+=Math.hypot(a[0]-b[0],a[1]-b[1])*s/2}
    const top=Math.max(.012,Math.min(.4,.1/(sum*s/420/(s*s)+.01)));for(const [w,a] of [[s/170,top*.3],[s/420,top]]){g.lineWidth=w;g.globalAlpha=a;for(const l of list){g.beginPath();let on=false;for(const p of l){if(!p){on=false;continue}const [x,z]=info.place(p[0],p[1]);g[on?'lineTo':'moveTo']((x+1)/2*s,(z+1)/2*s);on=true}g.stroke()}}
    ways=gl.createTexture();gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,ways);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);gl.generateMipmap(gl.TEXTURE_2D)
    for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);gl.activeTexture(gl.TEXTURE0);kick()},
   setDrape(img){drapeSrc=img||null;if(drape){gl.deleteTexture(drape);drape=null}if(!img){kick();return}
    drape=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,drape);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);gl.generateMipmap(gl.TEXTURE_2D)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);drapeA=0;kick()},
   project,at:f=>at(f),ground:(x,z)=>groundAt(x,z),info,total:()=>total,scaleOf:k=>scaleOf(info,k),onframe:self.onframe||null,
   // Quellpunkt-Index → Anteil der Strecke, und zurück vom Bildschirmpunkt
   fraction(i){const s=info.src;if(!s)return 0;let a=0,b=s.length-1;while(b-a>1){const m=(a+b)>>1;s[m]<=i?a=m:b=m}const u=(i-s[a])/((s[b]-s[a])||1);return (len[a]+(len[b]-len[a])*Math.min(1,Math.max(0,u)))/total},
   nearest(cx,cy,reach=30){const b=canvas.getBoundingClientRect();let best=null,near=reach;P.forEach((p,i)=>{const q=project(p[0],groundAt(p[0],p[1])+.02,p[1],false);if(!q)return;const d=Math.hypot(q.x-(cx-b.left),q.y-(cy-b.top));if(d<near&&!project(p[0],groundAt(p[0],p[1])+.02,p[1]).hidden){near=d;best={f:len[i]/total,i}}});return best},
   // Bild im selben Zug zeichnen und kopieren, sonst ist der Zeichenpuffer schon leer
   // Fremde Betrachter sollen auf gespeicherten Bildern nur diesen Weg sehen, nicht die übrigen eigenen.
   snapshot(){exS=ex;rise=false;solo=true;frame(performance.now());solo=false;const c=document.createElement('canvas');c.width=canvas.width;c.height=canvas.height;c.getContext('2d').drawImage(canvas,0,0);return c},setContours(on){iso=on?1:0;kick()},setFollow(on){follow=!!on;kick()},
   zoom(f){zoomF=Math.min(3.5,Math.max(.55,zoomF*f));kick()},reset(){zoomF=1;yaw=0;pitch=0;orbitT=0;follow=false;kick()},
   get gone(){return disposed},dispose(){if(disposed)return;disposed=true;clearTimeout(shTimer);cancelAnimationFrame(raf);io.disconnect();document.removeEventListener('visibilitychange',vis);evTarget.removeEventListener('pointermove',move);evTarget.removeEventListener('pointerdown',down);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);live.delete(ctl);if(!lost)gl.getExtension('WEBGL_lose_context')?.loseContext()},
   // Echtes Gelände im selben WebGL-Kontext einsetzen (kein zweiter Kontext, wichtig für Safari-Limits)
   setTerrain(d){if(disposed)return;info.tru=info.span?(d.hi-d.lo||1)/(d.relief*.55)/(info.span/2):0;info.lo=d.lo;info.hi=d.hi;info.regional=d.regional;info.osm=!!(d.mask||d.names);info.names=d.names||[];const o={...opts,detail:Math.max(96,d.hn-1),heights:d.heights,hn:d.hn,relief:d.relief,water:d.water,mask:d.mask,ink:d.ink};build(o);opts=o;reliefU=d.relief??.75;if(!opts.noIntro&&!reduce()&&!navigator.webdriver){exS=Math.min(exS,ex*.3);rise=true}water=d.water!=null?d.water:-1;kick()},
   redraw:kick})
  Object.defineProperty(ctl,'sun',{get:()=>light===3&&timed?sunNow():null,configurable:true});ctl.timed=timed
  Object.defineProperty(ctl,'cam',{get:()=>cam,configurable:true})
  live.add(ctl);host.classList.add('relief-on');loop()
  return ctl
 }
 function sweep(){for(const c of [...live])c.redraw()}

 /* Echtes Gelände: zuerst stilisiert zeichnen, dann Höhenkacheln (Mapzen Terrain, AWS) laden und
    nahtlos austauschen. Rückgabe ist ein Stellvertreter, der Einstellungen über den Austausch hinweg behält.
    opts.dem: Funktion oder Boolean, ob Kacheln geladen werden dürfen. */
 const demCache=new Map()
 /* Ersatz, wenn die Gewässerkacheln fehlen: Höhen bis 0 m sind nur als große zusammenhängende Fläche Wasser. An flachen Küsten liegen im Höhenmodell viele
    kleine Senken unter 0 m an Land, die sonst als Pfützen erscheinen. Rückgabe: 1 je Wasserpunkt, null ohne Wasser. */
 function sea(h,N,least=.02){
  const mark=new Uint8Array(h.length),out=new Uint8Array(h.length);let any=false
  for(let s=0;s<h.length;s++){if(mark[s]||!(h[s]<=0))continue
   const part=[s];mark[s]=1
   for(let i=0;i<part.length;i++){const k=part[i],x=k%N;for(const q of [x?k-1:-1,x<N-1?k+1:-1,k-N,k+N])if(q>=0&&q<h.length&&!mark[q]&&h[q]<=0){mark[q]=1;part.push(q)}}
   if(part.length>=h.length*least){any=true;for(const k of part)out[k]=1}}
  return any?out:null
 }
 function demFor(key,geo,size=97){
  const had=demCache.get(key);if(had?.size===size)return had
  const job=Promise.all([DEM.surface(geo,size),DEM.water?DEM.water(geo).catch(e=>{console.warn(e);return null}):null]).then(([grid,map])=>{
   const wet=map?null:sea(grid,size);if(wet)for(let k=0;k<grid.length;k++)if(!wet[k]&&grid[k]<0)grid[k]=0
   let lo=Infinity,hi=-Infinity;for(const h of grid){if(h<lo)lo=h;if(h>hi)hi=h}
   const range=Math.max(1,hi-lo)
   if(!isFinite(lo)||hi-lo<.5)throw Error('Keine Höhenunterschiede.')
   const relief=Math.min(1,Math.max(.12,range/1400)),water=wet||map?.any&&lo<0?.015+(-lo/range)*relief*.55+.0015:-1
   // Der Wasserspiegel liegt eine Spur über 0 m: Flaches Land bleibt knapp darüber trocken. Direkt am Ufer gelten die echten Höhen, sonst wird die Küste zackig.
   const dry=.002*range/(relief*.55),shore=k=>{const x=k%size;for(let r=k-2*size;r<=k+2*size;r+=size)for(let d=-2;d<3;d++)if(x+d>=0&&x+d<size&&wet[r+d])return true;return false}
   const n=Float32Array.from(grid,(h,k)=>((wet&&h<dry&&!shore(k)?dry:h)-lo)/range)
   return {heights:n,hn:size,relief,water,mask:map?.any?map.canvas:null,ink:map?.ink||null,names:map?.names||[],lo,hi,res:grid.res,regional:grid.regional}
  });job.size=size
  job.catch(()=>demCache.delete(key))
  if(demCache.size>16)demCache.delete(demCache.keys().next().value)
  demCache.set(key,job);return job
 }
 function mountReal(canvas,pts,opts={}){
  let cur=mount(canvas,pts,opts),swapped=false
  if(!cur)return null
  const proxy={get kind(){return cur.kind},get geo(){return cur.geo},get real(){return swapped},get info(){return cur.info},get cam(){return cur.cam},get sun(){return cur.sun},get timed(){return cur.timed},get gone(){return !!cur.gone},canvas,
   get onframe(){return cur.onframe},set onframe(f){cur.onframe=f},onReal:null}
  for(const k of ['Progress','Orbit','Light','Contours','Follow','Weather','Look','Ink','Color','Scale','Drape','Ways'])proxy['set'+k]=v=>cur['set'+k](v)
  for(const k of ['zoom','reset','redraw','dispose','project','nearest','fraction','snapshot','at','ground','scaleOf'])proxy[k]=(...a)=>cur[k](...a)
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
  }).catch(()=>proxy.onFail?.())
  return proxy
 }
 return {mount:mountReal,mountStylized:mount,sweep,gc,live,prepare,LIGHTS,demFor,sea}
})()
