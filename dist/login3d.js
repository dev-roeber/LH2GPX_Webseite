'use strict'
/* LH2GPX · 3D-Szene der Anmeldeseite: das echte Stilfser Joch mit Ortler bei Nacht (Daten: login-relief.json).
   Ein Licht fährt die Passstraße hinauf. Wie weit, bestimmt das Formular; nach der Anmeldung geht die Sonne auf.
   Login3D.mount(canvas,{ready,head}) → Promise mit {set({goal,mood}),ping(x,y),fail(),win(),pause(an),destroy()} oder null ohne WebGL2.
   Ohne Bewegung (Motion.still), auf schwachen Geräten und in Tests werden nur Standbilder gezeichnet. */
const Login3D=(()=>{
 const TAU=Math.PI*2,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),lerp=(a,b,t)=>a+(b-a)*t,smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
 const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const UP=1.12 // Höhen leicht betont, Einheit: Kilometer
 const SUN=norm([.52,.38,.72]) // Licht aus Südost: erst Mond, dann Morgensonne auf dem Pass

 /* ---------- Daten ---------- */
 function decode(j){
  const s=atob(j.h),n=j.n,q=new Int32Array(n*n),h=new Float32Array(n*n)
  for(let i=0,k=0;i<n;i++)for(let c=0;c<n;c++,k++){
   let d=s.charCodeAt(k);if(d>127)d-=256
   q[k]=k?d+(c?q[k-1]:0)+(i?q[k-n]:0)-(c&&i?q[k-n-1]:0):j.first
   h[k]=(j.low+q[k]*j.step)/1000}
  const at=(x,z)=>{const u=clamp((x/j.km+.5)*(n-1),0,n-1.001),v=clamp((z/j.km+.5)*(n-1),0,n-1.001),c=u|0,r=v|0,f=u-c,g=v-r,k=r*n+c;return (h[k]*(1-f)+h[k+1]*f)*(1-g)+(h[k+n]*(1-f)+h[k+n+1]*f)*g}
  return {n,km:j.km,h,at,low:j.low/1000,m:j.m}
 }
 function mesh(g,every){
  const {n,km,h}=g,m=Math.floor((n-1)/every)+1,v=new Float32Array(m*m*6),cell=km/(n-1),H=(r,c)=>h[clamp(r,0,n-1)*n+clamp(c,0,n-1)]
  // Schlagschatten der Berge: vom Punkt zum Licht laufen
  const shade=(r,c)=>{const y=H(r,c),dx=SUN[0],dz=SUN[2],rise=SUN[1]/Math.hypot(dx,dz)*cell,l=Math.hypot(dx,dz);let s=1
   for(let k=3;k<90;k+=k<24?2:5){const a=r+dz/l*k,b=c+dx/l*k;if(a<0||b<0||a>n-1||b>n-1)break;const over=H(a|0,b|0)*UP-(y*UP+rise*k);if(over>0)s=Math.min(s,1-over/.06);if(s<=0)return 0}return s}
  let k=0
  for(let i=0;i<m;i++)for(let j=0;j<m;j++){const r=i*every,c=j*every,nx=(H(r,c-1)-H(r,c+1))*UP,nz=(H(r-1,c)-H(r+1,c))*UP,l=Math.hypot(nx,2*cell,nz)
   v[k++]=(c/(n-1)-.5)*km;v[k++]=H(r,c)*UP;v[k++]=(r/(n-1)-.5)*km;v[k++]=nx/l;v[k++]=nz/l;v[k++]=shade(r,c)}
  const ix=new Uint32Array((m-1)*(m-1)*6);k=0
  for(let i=0;i<m-1;i++)for(let j=0;j<m-1;j++){const a=i*m+j;ix[k++]=a;ix[k++]=a+m;ix[k++]=a+1;ix[k++]=a+1;ix[k++]=a+m;ix[k++]=a+m+1}
  return {v,ix}
 }
 /* Straße: gleichmäßig alle ~18 m, Höhe geglättet, damit das Licht nicht hüpft */
 function road(g,pts){
  const d=[0];for(let i=1;i<pts.length;i++)d.push(d[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))
  const L=d.at(-1),N=Math.round(L/.018),p=[];let i=0
  for(let k=0;k<=N;k++){const s=k/N*L;while(i<pts.length-2&&d[i+1]<s)i++;const f=(s-d[i])/((d[i+1]-d[i])||1),x=lerp(pts[i][0],pts[i+1][0],f),z=lerp(pts[i][1],pts[i+1][1],f);p.push([x,g.at(x,z),z])}
  const y=p.map((_,k)=>{let s=0,c=0;for(let q=Math.max(0,k-8);q<=Math.min(N,k+8);q++){s+=p[q][1];c++}return s/c})
  const pos=f=>{const s=clamp(f)*N,a=Math.min(N-1,s|0),t=s-a;return [lerp(p[a][0],p[a+1][0],t),lerp(y[a],y[a+1],t),lerp(p[a][2],p[a+1][2],t)]}
  const v=new Float32Array((N+1)*2*8);let k=0
  for(let a=0;a<=N;a++){const A=p[Math.max(0,a-1)],B=p[Math.min(N,a+1)],lift=Math.max(y[a],p[a][1])*UP+.012
   for(const side of [-1,1]){v[k++]=p[a][0];v[k++]=lift;v[k++]=p[a][2];v[k++]=B[0]-A[0];v[k++]=(y[Math.min(N,a+1)]-y[Math.max(0,a-1)])*UP;v[k++]=B[2]-A[2];v[k++]=side;v[k++]=a/N}}
  return {v,count:(N+1)*2,pos}
 }

 /* ---------- Shader ---------- */
 const HEAD='#version 300 es\nprecision highp float;\n'
 const NOISE='float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){return noise(p)*.55+noise(p*2.1+7.)*.3+noise(p*4.3+3.)*.15;}'
 const SKYFN=`uniform vec3 uSun;uniform float uDawn,uTime;
 vec3 sky(vec3 d){
  float h=max(d.y+.17,0.),s=max(dot(d,uSun),0.);
  vec3 night=mix(vec3(.055,.135,.2),vec3(.012,.03,.07),smoothstep(0.,.5,h));
  vec3 day=mix(mix(vec3(.62,.6,.74),vec3(1.,.66,.52),smoothstep(0.,.045,h)),vec3(.3,.45,.7),smoothstep(.03,.24,h));
  day=mix(day,vec3(1.,.8,.52),pow(s,5.)*.75);
  return mix(night+vec3(.1,.2,.24)*pow(s,6.)*.5,day,uDawn);}`
 const S={
  sky:[`out vec2 q;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);q=p;gl_Position=vec4(p,1.,1.);}`,
   `in vec2 q;out vec4 o;uniform vec3 X,Y,F;uniform vec2 uLens,uShift;${NOISE}${SKYFN}
   void main(){
    vec3 d=normalize(F+X*(q.x-uShift.x)*uLens.x+Y*(q.y-uShift.y)*uLens.y);vec3 c=sky(d);float up=d.y+.17; // die Kammlinie liegt aus dieser Höhe unter dem Horizont
    float n=1.-uDawn;vec2 g=vec2(atan(d.x,-d.z)*90.,d.y*110.);vec2 id=floor(g);float r=hash(id);
    float st=step(.965,r)*smoothstep(.24,0.,length(fract(g)-.5-.3*(vec2(hash(id+3.),hash(id+9.))-.5)))*(.45+.55*sin(uTime*(1.+r*2.)+r*90.));
    c+=vec3(.75,.88,1.)*st*n*smoothstep(.02,.12,up)*1.2;
    float a=atan(d.x,-d.z)*2.2,b=fbm(vec2(a*1.3+uTime*.03,uTime*.05)),band=.1+.09*b;
    float cur=smoothstep(band-.02,band+.012,up)*smoothstep(band+.2,band+.02,up)*(.35+.65*noise(vec2(a*16.+uTime*.25,uTime*.12)))*smoothstep(.25,.65,fbm(vec2(a*.9-uTime*.02,3.)));
    c+=mix(vec3(.08,.75,.55),vec3(.3,.25,.75),smoothstep(band,band+.2,up))*cur*n*n*.6;
    float s=dot(d,uSun);c+=vec3(1.,.86,.62)*(smoothstep(.9992,.9997,s)+pow(max(s,0.),220.)*.5)*uDawn;
    o=vec4(c+(hash(gl_FragCoord.xy)-.5)/200.,1.);}`],
  land:[`layout(location=0)in vec3 p;layout(location=1)in vec3 a;uniform mat4 V;uniform float uRise,uLow;out vec3 W;out vec3 A;out float R;
   void main(){R=length(p.xz-vec2(-.9,1.));float k=smoothstep(R-.4,R+1.8,uRise);vec3 w=vec3(p.x,mix(uLow-.25,p.y,k*k*(3.-2.*k)),p.z);W=w;A=a;gl_Position=V*vec4(w,1.);}`,
   `in vec3 W;in vec3 A;in float R;out vec4 o;uniform vec3 E,uHead,uPing,uAlarm;uniform float uRise,uPingAge,uUp,uHalf;${NOISE}${SKYFN}
   void main(){
    vec3 n=normalize(vec3(A.x,sqrt(max(0.,1.-A.x*A.x-A.y*A.y)),A.y)),v=E-W;float far=length(v),y=W.y/uUp;v/=far;
    float det=noise(W.xz*22.)*.6+noise(W.xz*55.)*.4;
    float snow=smoothstep(2.35,2.85,y+(det-.5)*.5)*smoothstep(.45,.75,n.y+(det-.5)*.25);
    float wood=smoothstep(2.15,1.9,y+(det-.5)*.25)*smoothstep(.5,.72,n.y);
    vec3 rock=mix(vec3(.2,.22,.25),vec3(.33,.32,.31),det),alb=mix(mix(rock,vec3(.16,.25,.17),smoothstep(2.6,2.1,y)*smoothstep(.62,.8,n.y)),vec3(.05,.12,.1),wood*.85);
    alb=mix(alb,vec3(.86,.92,.98),snow);
    float l=max(dot(n,uSun),0.)*A.z,up=.5+.5*n.y;
    vec3 lit=mix(vec3(.5,.7,.86)*l*1.05+vec3(.085,.16,.23)*up,vec3(1.55,.98,.6)*l+vec3(.24,.3,.42)*up,uDawn);
    vec3 c=alb*lit;
    // Höhenlinien alle 100 m, jede fünfte kräftiger
    float e=y*10.,w=fwidth(e),f=abs(fract(e-.5)-.5)/max(w,1e-4),e5=y*2.,f5=abs(fract(e5-.5)-.5)/max(fwidth(e5),1e-4);
    float line=(1.-smoothstep(.4,1.3,f))*smoothstep(.55,.12,w)*.42+(1.-smoothstep(.6,1.7,f5))*.5;
    vec3 teal=vec3(.32,.95,.84);
    c+=teal*line*mix(.34,.1,uDawn)*smoothstep(13.,4.,far);
    // Licht des Fahrers, Aufbauwelle, angetippter Punkt
    vec3 hd=uHead-W;float hl=length(hd);c+=(alb+.12)*vec3(1.,.86,.55)*(.018/(hl*hl+.012))*max(dot(n,hd/max(hl,1e-3))*.6+.4,0.);
    float wave=exp(-pow((R-uRise+.5)*3.2,2.))*step(uRise,11.);c+=teal*wave*(.35+line*2.5);
    if(uPingAge<2.4){float pr=length(W.xz-uPing.xz)-uPingAge*2.1;c+=mix(teal,vec3(1.,.36,.24),uAlarm.x)*(exp(-pr*pr*60.)*(.55+line*3.)+exp(-max(-pr,0.)*3.)*step(pr,0.)*line*1.2)*smoothstep(2.4,.6,uPingAge);}
    // Dunst: Ferne und Talnebel
    float mist=smoothstep(1.95,1.3,y+(fbm(W.xz*.9+vec2(uTime*.03,uTime*.012))-.5)*.75)*.62*smoothstep(1.,4.,far);
    vec3 sk=sky(normalize(vec3(-v.x,-.14,-v.z)));
    c=mix(c,mix(vec3(.09,.17,.23),vec3(.8,.66,.68),uDawn),mist);c=mix(c,sk,1.-exp(-pow(far*.062,2.2)));
    float edge=max(abs(W.x),abs(W.z));c=mix(c,sk,smoothstep(uHalf-1.4,uHalf,edge));
    o=vec4(c+(hash(gl_FragCoord.xy)-.5)/160.,1.);}`],
  road:[`layout(location=0)in vec3 p;layout(location=1)in vec3 t;layout(location=2)in vec2 s;uniform mat4 V;uniform vec2 uRes;uniform float uW;out float K,T;
   void main(){vec4 a=V*vec4(p,1.),b=V*vec4(p+t,1.);vec2 d=(b.xy/max(b.w,.01)-a.xy/max(a.w,.01))*uRes;d=length(d)>1e-5?normalize(d):vec2(1,0);
    float w=uW*clamp(3.4/a.w,.5,1.7);a.xy+=vec2(-d.y,d.x)*s.x*w/uRes*a.w*2.;a.z-=.0016*a.w;K=s.x;T=s.y;gl_Position=a;}`,
   `in float K,T;out vec4 o;uniform float uGo,uTime,uSoft,uLen,uShow;uniform vec3 uAlarm;
   void main(){
    float a=uSoft>.5?pow(1.-abs(K),2.)*.34:1.-smoothstep(.55,1.,abs(K)),done=step(T,uGo),tail=exp(-(uGo-T)*uLen*1.1)*done;
    float run=0.;for(int i=0;i<3;i++){float q=fract(uTime*.021+float(i)/3.);run+=smoothstep(.012,0.,abs(T-q));}
    vec3 c=mix(vec3(.5,.7,.74),vec3(.3,1.,.86),done);c=mix(c,vec3(1.,.83,.46),tail);c=mix(c,vec3(1.,.4,.28),uAlarm.x*.8);
    float b=mix(.55,1.,done)+tail*.7+run*.55*(1.-done);if(uSoft>.5)b=done*.75+tail+run*.35;
    b*=a*uShow;o=vec4(c*b,b*(uSoft>.5?0.:.75));}`],
  dots:[`layout(location=0)in vec4 p;layout(location=1)in vec4 c;uniform mat4 V;uniform float uPx;out vec4 C;
   void main(){C=c;gl_Position=V*vec4(p.xyz,1.);gl_PointSize=clamp(p.w*uPx/gl_Position.w,1.,420.);}`,
   `in vec4 C;out vec4 o;void main(){float r=length(gl_PointCoord-.5)*2.;float g=pow(max(0.,1.-r),2.6)*C.a+smoothstep(.16,.06,r)*C.a*step(.5,C.a);o=vec4(C.rgb*g,0.);}`],
 }
 function build(gl,[vs,fs]){
  const pr=gl.createProgram();for(const [t,s] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const o=gl.createShader(t);gl.shaderSource(o,HEAD+s);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS)&&!gl.isContextLost())throw Error('Shader: '+gl.getShaderInfoLog(o));gl.attachShader(pr,o)}
  gl.linkProgram(pr);if(!gl.getProgramParameter(pr,gl.LINK_STATUS)&&!gl.isContextLost())throw Error('Shader: '+gl.getProgramInfoLog(pr))
  const u={};for(let i=0,n=gl.getProgramParameter(pr,gl.ACTIVE_UNIFORMS);i<n;i++){const k=gl.getActiveUniform(pr,i).name;u[k]=gl.getUniformLocation(pr,k)}
  return {pr,u}
 }

 /* ---------- Szene ---------- */
 async function mount(cv,on={}){
  const weak=typeof Tier==='object'&&(Tier.auto()===0||Tier.level()===0),fixed=()=>Motion.still()||weak||navigator.webdriver
  const gl=cv.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});if(!gl)return null
  const r=await fetch('login-relief.json');if(!r.ok)throw Error('Relief '+r.status)
  const raw=await r.json(),g=decode(raw),rd=road(g,raw.road),land=mesh(g,weak||innerWidth<700?2:1)
  let P,B,lost=false,dead=false,stop=null,paused=false
  const glass=()=>{const o={};for(const k in S)o[k]=build(gl,S[k]);return o}
  const SPARK=innerWidth<700?70:150,dots=new Float32Array((SPARK+8)*8),seeds=Array.from({length:SPARK},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
  function setup(){
   P=glass();const vao=(d,layout,ix)=>{const a=gl.createVertexArray(),b=gl.createBuffer();gl.bindVertexArray(a);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,d,ix===0?gl.DYNAMIC_DRAW:gl.STATIC_DRAW);const st=layout.reduce((s,x)=>s+x,0)*4;let off=0;layout.forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,st,off);off+=n*4});if(ix){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,ix,gl.STATIC_DRAW)}gl.bindVertexArray(null);return {a,b}}
   B={sky:gl.createVertexArray(),land:vao(land.v,[3,3],land.ix),road:vao(rd.v,[3,3,2]),dots:vao(dots,[4,4],0)}
  }
  setup()
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true})
  cv.addEventListener('webglcontextrestored',()=>{lost=false;try{setup();wake()}catch{dead=true}})

  const st={t:0,rise:fixed()?14:0,go:0,goal:.16,dawn:0,dawnTo:0,alarm:0,ping:[0,0,0],pingAge:9,mood:'',near:0,nearTo:0,yaw:0,pit:0,px:0,py:0,sx:0,sy:0,drag:0,spin:0,win:0,scale:1}
  let W=0,H=0,cam=null
  function size(){const b=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,weak?1:1.75)*st.scale,w=Math.max(1,Math.round(b.width*d)),h=Math.max(1,Math.round(b.height*d));if(w!==W||h!==H){W=cv.width=w;H=cv.height=h}}
  function view(){
   const asp=W/H,wide=innerWidth>900,hd=rd.pos(st.go),k=smooth(st.near),w=smooth(st.win)
   // Blickpunkt: erst die ganze Passstraße, mit dem Ausfüllen näher ans Licht, zum Schluss Blick in die Sonne
   const aim=[lerp(-1.2,hd[0]*.7-.45,k),lerp(2.2,hd[1]*.7+.68,k)*UP,lerp(-.35,hd[2]*.7-.1,k)]
   const yaw=lerp(4.92+.1*k+Math.sin(st.t*.05)*.09,4.86,w)+st.yaw+st.sx*.06,pit=clamp(lerp(.33-.02*k,.2,w)+st.pit+st.sy*.04,.1,1.1),dist=lerp(lerp(6.2,4.3,k),5.2,w)*(wide?1:1.3)
   const eye=[aim[0]-Math.sin(yaw)*Math.cos(pit)*dist,aim[1]+Math.sin(pit)*dist,aim[2]-Math.cos(yaw)*Math.cos(pit)*dist]
   eye[1]=Math.max(eye[1],g.at(eye[0],eye[2])*UP+.35) // nie in den Berg
   const F=norm([aim[0]-eye[0],aim[1]-eye[1],aim[2]-eye[2]]),X=norm(cross(F,[0,1,0])),Y=cross(X,F),t=Math.tan(.36),lx=t*asp,ly=t,n=.05,f=40,sh=wide?[-.3,-.14]:[0,-.02],a=(f+n)/(n-f),b=2*f*n/(n-f)
   // Spalten: Projektion × Blick, Bildmitte um sh verschoben (Platz für die Karte)
   const V=new Float32Array(16),e=[-dot(X,eye),-dot(Y,eye),dot(F,eye)]
   for(let i=0;i<4;i++){const x=i<3?X[i]:e[0],y=i<3?Y[i]:e[1],z=i<3?-F[i]:e[2];V[i*4]=x/lx-z*sh[0];V[i*4+1]=y/ly-z*sh[1];V[i*4+2]=a*z+(i===3?b:0);V[i*4+3]=-z}
   return cam={eye,F,X,Y,lens:[lx,ly],sh,V,hd}
  }
  function draw(){
   if(lost||dead)return
   size();const c=view(),dawn=smooth(st.dawn),head=[c.hd[0],c.hd[1]*UP+.03,c.hd[2]],show=smooth((st.rise-5)/4)
   const use=(k,a)=>{gl.useProgram(P[k].pr);gl.bindVertexArray(a);const u=P[k].u;gl.uniformMatrix4fv(u.V??null,false,c.V);gl.uniform1f(u.uTime??null,st.t);gl.uniform1f(u.uDawn??null,dawn);gl.uniform3fv(u.uSun??null,SUN);gl.uniform3f(u.uAlarm??null,st.alarm,0,0);return u}
   gl.viewport(0,0,W,H);gl.disable(gl.BLEND);gl.depthMask(true);gl.clear(gl.DEPTH_BUFFER_BIT)
   gl.disable(gl.DEPTH_TEST);let u=use('sky',B.sky);gl.uniform3fv(u.X,c.X);gl.uniform3fv(u.Y,c.Y);gl.uniform3fv(u.F,c.F);gl.uniform2fv(u.uLens,c.lens);gl.uniform2fv(u.uShift,c.sh);gl.drawArrays(gl.TRIANGLES,0,3)
   gl.enable(gl.DEPTH_TEST);u=use('land',B.land.a);gl.uniform3fv(u.E,c.eye);gl.uniform3fv(u.uHead,show>.05?head:[0,-50,0]);gl.uniform3fv(u.uPing,st.ping);gl.uniform1f(u.uPingAge,st.pingAge);gl.uniform1f(u.uRise,st.rise);gl.uniform1f(u.uLow,g.low);gl.uniform1f(u.uUp,UP);gl.uniform1f(u.uHalf,g.km/2);gl.drawElements(gl.TRIANGLES,land.ix.length,gl.UNSIGNED_INT,0)
   gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
   u=use('road',B.road.a);gl.uniform2f(u.uRes,W,H);gl.uniform1f(u.uGo,st.go);gl.uniform1f(u.uLen,g.m/1000);gl.uniform1f(u.uShow,show)
   const px=H/900;for(const [w,s] of [[8,1],[1.5,0]]){gl.uniform1f(u.uW,Math.max(s?6:1,w*px));gl.uniform1f(u.uSoft,s);gl.drawArrays(gl.TRIANGLE_STRIP,0,rd.count)}
   // Lichter: Fahrer, Passhöhe, Schneekristalle
   let k=0;const put=(x,y,z,s,r,gg,b,a)=>{dots.set([x,y,z,s,r,gg,b,a],k);k+=8},beat=1+.12*Math.sin(st.t*3)
   const red=st.alarm;put(...head,.62*beat,lerp(1,1,red),lerp(.82,.35,red),lerp(.45,.22,red),.95*show);put(...head,.16,1,1,.92,show)
   const top=rd.pos(1);put(top[0],top[1]*UP+.05,top[2],.3+.25*smooth(st.go),.45,1,.88,(.45+.5*smooth((st.go-.9)*10))*show)
   for(const [a,b,q,z] of seeds){const x=((a+st.t*.006*(1+q))%1-.5)*7-.5,zz=(b-.5)*7+.3,y=(1.9+((z+st.t*.011*(.5+q))%1)*1.7)*UP;put(x,y,zz,.022+.02*q,.7,.95,1,(.12+.3*q)*(.6+.4*Math.sin(st.t*1.3+a*40))*show)}
   use('dots',B.dots.a);gl.uniform1f(P.dots.u.uPx,H/(2*c.lens[1]));gl.blendFunc(gl.ONE,gl.ONE);gl.bindBuffer(gl.ARRAY_BUFFER,B.dots.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,dots,0,k);gl.drawArrays(gl.POINTS,2,k/8-2);gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.POINTS,0,2)
   gl.depthMask(true);gl.bindVertexArray(null)
   on.head?.(c.hd[1]*1000,st.go*g.m/1000)
  }
  const near=(a,b,dt,ms)=>a+(b-a)*(1-Math.exp(-dt/ms))
  let slow=0,seen=0
  function step(dt){
   st.t+=dt/1000;st.rise=Math.min(14,st.rise+dt/1000*(2.6+st.rise*.55));st.pingAge+=dt/1000
   if(st.rise>8)st.go=near(st.go,st.goal,dt,st.win?420:1500)
   st.dawn=near(st.dawn,st.dawnTo,dt,st.win?430:1800);st.near=near(st.near,st.nearTo,dt,1700);st.alarm=near(st.alarm,0,dt,900)
   if(st.winning)st.win=near(st.win,1,dt,900)
   st.sx=near(st.sx,st.px,dt,500);st.sy=near(st.sy,st.py,dt,500)
   if(!st.drag){st.yaw+=st.spin*dt;st.spin*=Math.exp(-dt/350);st.yaw=near(st.yaw,0,dt,5000);st.pit=near(st.pit,0,dt,5000)}
   // zu langsam: Auflösung stufenweise senken
   if(dt>0){seen+=dt;if(dt>30)slow+=dt;if(seen>1500){if(slow/seen>.5&&st.scale>.5)st.scale=Math.max(.5,st.scale*.75);seen=slow=0}}
  }
  const settle=()=>{st.rise=14;st.go=st.goal;st.dawn=st.dawnTo;st.near=st.nearTo;st.win=st.winning?1:0;st.alarm=0;st.pingAge=9}
  let queued=0;const still=()=>{if(!queued)queued=requestAnimationFrame(()=>{queued=0;if(dead)return;if(!paused||fixed())settle();draw()})}
  function wake(){if(dead)return;if(fixed()||paused){stop?.();stop=null;return still()}if(!stop)stop=Motion.loop(dt=>{if(dead||paused||fixed()){stop=null;return false}step(dt);draw()})}
  const ro=new ResizeObserver(wake);ro.observe(cv)
  // Strahl vom Bildpunkt auf das Gelände
  function hit(x,y){
   if(!cam)return null;const b=cv.getBoundingClientRect(),q=[(x-b.left)/b.width*2-1-cam.sh[0],1-(y-b.top)/b.height*2-cam.sh[1]],d=norm([0,1,2].map(i=>cam.F[i]+cam.X[i]*q[0]*cam.lens[0]+cam.Y[i]*q[1]*cam.lens[1]))
   for(let s=.4;s<16;s+=.03){const p=[0,1,2].map(i=>cam.eye[i]+d[i]*s);if(Math.max(Math.abs(p[0]),Math.abs(p[2]))<g.km/2-.6&&p[1]<g.at(p[0],p[2])*UP)return p}return null
  }
  size();if(fixed())settle();draw();wake();on.ready?.(g)
  return {
   set({goal,near,dawn}={}){if(goal!=null)st.goal=clamp(goal);if(near!=null)st.nearTo=near;if(dawn!=null)st.dawnTo=dawn;wake()},
   ping(x,y){const p=hit(x,y);if(!p)return null;st.ping=p;st.pingAge=0;wake();return Math.round(g.at(p[0],p[2])*1000)},
   look(x,y){st.px=x;st.py=y},
   turn(dx,dy,ms){st.drag=1;st.yaw=clamp(st.yaw+dx,-1.3,1.3);st.pit=clamp(st.pit+dy,-.25,.6);st.spin=dx/Math.max(8,ms);wake()},
   release(){st.drag=0},
   fail(){st.alarm=1;const h=rd.pos(st.go);st.ping=[h[0],0,h[2]];st.pingAge=0;wake()},
   win(){st.goal=1;st.dawnTo=1;st.winning=true;wake()},
   pause(v){paused=v;wake()},paused:()=>paused,moving:()=>!fixed(),
   destroy(){dead=true;stop?.();ro.disconnect();gl.getExtension('WEBGL_lose_context')?.loseContext()},
  }
 }
 return {mount}
})()
