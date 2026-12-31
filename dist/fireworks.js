'use strict'
/* LH2GPX · Silvesterfeuerwerk über der 3D-Karte, am letzten und am ersten Tag des Jahres.
   Jede Rakete steht an einem festen Ort im Raum: Sie steigt vom Boden auf, zerplatzt über der Landschaft und bleibt beim Drehen
   der Karte dort. Berge verdecken sie. Orte, Zeiten und Formen sind frei erfunden.
   Eigenes WebGL2-Bild über der Karte: Die Karte selbst wird dafür nicht neu gezeichnet. Die Funken rechnet die Grafikkarte. */
const Fireworks=(()=>{
 const rad=Math.PI/180,C=2*Math.PI*6378137,clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v,R=(a=1,b=0)=>b+Math.random()*(a-b),pick=a=>a[Math.random()*a.length|0]
 const isDay=d=>d.getMonth()===11&&d.getDate()===31||d.getMonth()===0&&d.getDate()===1
 // Das Jahr, das gefeiert wird.
 const year=d=>d.getFullYear()+(d.getMonth()===11?1:0)
 // Wie viel los ist (0 bis 1): tagsüber wenig, am Abend mehr, ab Mitternacht am meisten.
 function power(d){
  const h=d.getHours()+d.getMinutes()/60
  if(d.getMonth()===0)return h<.5?1:h<1.5?.8:h<5?.5:h<16?.3:.45
  return h>=23.5?.75:h>=18?.55:h>=16?.45:.3
 }
 /* Formen: n Funken, k Bilder der Leuchtspur, a Luftwiderstand, g Fall, life Dauer (s), d Abstand der Spurbilder (s). */
 const KIND={
  peony:{t:0,n:150,k:11,a:2.6,g:.16,life:2,d:.02},chrys:{t:0,n:120,k:16,a:2.2,g:.2,life:2.5,d:.034},willow:{t:1,n:96,k:26,a:1.7,g:.42,life:4,d:.05},
  palm:{t:2,n:15,k:34,a:1.9,g:.4,life:2.9,d:.03},ring:{t:3,n:90,k:10,a:2.6,g:.14,life:2.1,d:.02},crackle:{t:4,n:130,k:5,a:2.4,g:.2,life:2.8,d:.03},
  heart:{t:5,n:110,k:5,a:3,g:.07,life:2.6,d:.024},text:{t:5,n:420,k:3,a:3.4,g:.035,life:3.6,d:.02},mini:{t:0,n:46,k:6,a:3,g:.2,life:1.3,d:.026}}
 const COL={gold:[1,.68,.25],silver:[.86,.92,1],red:[1,.18,.16],green:[.22,1,.36],blue:[.25,.45,1],violet:[.72,.3,1],pink:[1,.36,.68],cyan:[.2,.9,1],orange:[1,.45,.12]},HUES=Object.values(COL)
 const HEAD=`#version 300 es
 precision highp float;precision highp int;
 vec4 h4(float n){vec4 p=fract(vec4(n)*vec4(.1031,.1030,.0973,.1099)+vec4(.17,.41,.73,.29));p+=dot(p,p.wzxy+33.33);return fract((p.xxyz+p.yzzw)*p.zywx);}
 `
 // Funken: Bahn mit Luftwiderstand, aus der Zeit berechnet. Ziffern und Herz bekommen ihre Punkte aus q.
 const PV=HEAD+`uniform mat4 m;uniform vec3 pos,side,c1,c2;uniform float ground,S,t,rise,life,a,g,gap,seed,w0,ppm,dpr,size;uniform int type,K,n;layout(location=0)in vec2 q;out vec4 col;
 void hide(){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;col=vec4(0.);}
 void put(vec3 p,float r,vec4 c){vec4 A=m*vec4(p,1.);if(A.w<=0.||c.a<.004){hide();return;}gl_Position=A;float px=S*r*ppm*w0/A.w;col=vec4(c.rgb,c.a*clamp(px/1.6,.5,1.));gl_PointSize=clamp(px,2.6,16.)*dpr*2.;}
 float up(float s){s=clamp(s,0.,1.);return 1.-pow(1.-s,2.1);}
 vec3 path(float s){float e=1.-clamp(s,0.,1.);return vec3(pos.xy+side.xy*S*.22*e*sin(seed*7.)+vec2(sin(s*19.+seed),cos(s*17.+seed))*S*.008,mix(ground,pos.z,up(s)));}
 void main(){int i=gl_VertexID/K,k=gl_VertexID%K;vec4 h=h4(float(i)*1.31+seed*57.);
  if(t<0.){ // Aufstieg: heller Kopf, darunter fallen goldene Funken aus der Bahn.
   float s=1.+t/rise;if(gl_VertexID==0){put(path(s),.034,vec4(1.,.9,.7,1.));return;}
   vec4 r=h4(float(gl_VertexID)*2.17+seed*31.);float e=r.x*1.02,o=(s-e)*rise;if(o<0.||o>.75){hide();return;}
   put(path(e)+(r.yzw-.5)*vec3(S*.16)*o-vec3(0.,0.,S*.35*o*o),.014+.008*r.y,vec4(mix(vec3(1.,.82,.5),vec3(1.,.42,.12),o/.75),(1.-o/.75)*.8));return;}
  float T=t-float(k)*gap*(.75+.5*h.w),L=life*(type==5?1.:.72+.28*h.x);if(T<0.||T>L){hide();return;}
  vec3 d;float v=1.;
  if(type==5)d=side*q.x+vec3(0.,0.,q.y);
  else if(type==3){float A=float(i)/float(n)*6.28318*1.4;bool core=float(i)>float(n)*.714;float z=core?h.x*2.-1.:0.;vec3 u=normalize(side+vec3(0.,0.,.7*sin(seed*9.))),w=normalize(cross(u,vec3(sin(seed*5.),cos(seed*5.),.6)));
   d=core?vec3(cos(A*9.)*sqrt(1.-z*z),sin(A*9.)*sqrt(1.-z*z),z)*.36:u*cos(A)+w*sin(A);}
  else{float z=1.-2.*(float(i)+.5)/float(n),A=float(i)*2.399963+seed*6.;d=vec3(cos(A)*sqrt(1.-z*z),sin(A)*sqrt(1.-z*z),z);d+=(h.xyz-.5)*(type==2?.35:.16);v=type==2?.9+.2*h.y:type==4?.55+.5*h.y:.9+.14*h.y;if(type==2)d.z=abs(d.z)*.8+.15;}
  float run=(1.-exp(-a*T));vec3 p=pos+S*(d*v*run+vec3(side.xy*.035*T,-g*(T-run/a)));
  if(p.z<ground)p.z=ground;
  float x=T/L,tail=1.-float(k)/float(K),b=pow(tail,1.6)*(1.-smoothstep(.55,1.,x+.25*(1.-tail)));
  vec3 c=mix(c1,c2,smoothstep(.28,.55,x));c=mix(c,vec3(1.,.97,.9),exp(-T*7.));
  if(type==1||type==2)c=mix(c,vec3(1.,.5,.16),(1.-tail)*.75);
  float blink=h4(float(i)*3.7+floor(t*22.+h.y*9.)).x;
  if(type==1)b*=mix(1.,.35+1.1*blink,smoothstep(.3,.7,x));
  if(type==4){float late=smoothstep(.3,.42,x);b=mix(b,k==0?step(.62,blink)*1.6*(1.-smoothstep(.8,1.,x)):0.,late);c=mix(c,vec3(1.,.93,.72),late);}
  if(type==5&&n>200)b*=.82+.3*blink;
  put(p,size*(k==0?1.:.35+.4*tail),vec4(c,b*(k==0?1.:.55)));}`
 const PF=`#version 300 es
 precision mediump float;in vec4 col;uniform float day;out vec4 o;
 void main(){float r=length(gl_PointCoord*2.-1.);if(r>1.)discard;float core=smoothstep(.55,.12,r),glow=pow(1.-r,2.)*.75;
  vec3 c=(mix(col.rgb,vec3(1.),core*.4*(1.-day))*core+col.rgb*glow)*col.a;float A=max(c.r,max(c.g,c.b));o=vec4(min(c,vec3(1.)),clamp(max(A,core*col.a*day),0.,1.));}`
 // Lichtblitz, Rauch und Lichtschein am Boden.
 const GV=`#version 300 es
 precision highp float;uniform mat4 m;uniform vec3 pos;uniform vec2 px;uniform float r,w0,ppm,flat_;out vec2 q;
 void main(){int i=gl_VertexID;q=vec2(i==0||i==2||i==3?-1.:1.,i==0||i==1||i==4?-1.:1.);vec4 A=m*vec4(pos+(flat_>.5?vec3(q*r,0.):vec3(0.)),1.);if(A.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  gl_Position=flat_>.5?A:vec4(A.xy+q*r*ppm*w0/A.w*px*A.w,0.,A.w);}`
 const GF=`#version 300 es
 precision highp float;in vec2 q;uniform vec4 col;uniform float smoke,seed;out vec4 o;
 float h(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
 void main(){float r=length(q);if(r>1.)discard;float a=pow(1.-r,2.2);if(smoke>.5){vec2 p=q*2.4+seed*9.;a=smoothstep(1.,.2,r+(.5-n(p)*.6-n(p*2.3)*.4)*1.1)*(1.-r);}
  a=clamp(a*col.a,0.,1.);o=vec4(col.rgb*a,a);}`
 // Punkte einer Ziffernfolge auf der Zeichenfläche, Breite rund 2 Einheiten.
 function letters(text,n){
  const c=document.createElement('canvas'),w=c.width=300,h=c.height=130,g=c.getContext('2d',{willReadFrequently:true});g.font='800 112px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(text,w/2,h/2+4)
  const p=g.getImageData(0,0,w,h).data,all=[],out=new Float32Array(n*2)
  for(let y=1;y<h;y+=3)for(let x=1;x<w;x+=3)if(p[(y*w+x)*4+3]>120)all.push([x,y])
  if(!all.length)return out
  for(let i=0;i<n;i++){const [x,y]=all[Math.floor((i+.5)/n*all.length)];out[i*2]=(x+R(1.2,-1.2)-w/2)/120;out[i*2+1]=(h/2-y+R(1.2,-1.2))/120}
  return out}
 function heart(n){const o=new Float32Array(n*2);for(let i=0;i<n;i++){const t=i/n*2*Math.PI;o[i*2]=Math.sin(t)**3;o[i*2+1]=(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/16}return o}
 function create(map,{low=false}={}){
  const host=map.getContainer(),cv=document.createElement('canvas');cv.className='mx-wx3-fx mx-fire';cv.setAttribute('aria-hidden','true')
  const g=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,powerPreference:'low-power'});if(!g)return null
  const prog=(v,f)=>{const p=g.createProgram();for(const [k,s] of [[g.VERTEX_SHADER,v],[g.FRAGMENT_SHADER,f]]){const o=g.createShader(k);g.shaderSource(o,s);g.compileShader(o);if(!g.getShaderParameter(o,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(o));g.attachShader(p,o)}
   g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));const u={};for(let i=0,n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<n;i++){const a=g.getActiveUniform(p,i).name;u[a]=g.getUniformLocation(p,a)}return {p,u}}
  let P,G;try{P=prog(PV,PF);G=prog(GV,GF)}catch(e){console.warn('Feuerwerk nicht möglich',e);g.getExtension('WEBGL_lose_context')?.loseContext();return null}
  const none=g.createVertexArray(),shapes=new Map()
  function shape(key,make){let s=shapes.get(key);if(!s){if(shapes.size>14){const [k,o]=shapes.entries().next().value;g.deleteBuffer(o.b);g.deleteVertexArray(o.vao);shapes.delete(k)}
    // Alle Bilder einer Leuchtspur teilen sich einen Punkt.
    const {k,n}=KIND[key==='heart'?'heart':'text'],src=make(n),a=new Float32Array(n*k*2);for(let i=0;i<n*k;i++){const j=Math.floor(i/k)*2;a[i*2]=src[j];a[i*2+1]=src[j+1]}
    s={vao:g.createVertexArray(),b:g.createBuffer()};g.bindVertexArray(s.vao);g.bindBuffer(g.ARRAY_BUFFER,s.b);g.bufferData(g.ARRAY_BUFFER,a,g.STATIC_DRAW);g.enableVertexAttribArray(0);g.vertexAttribPointer(0,2,g.FLOAT,false,0,0);g.bindVertexArray(null);shapes.set(key,s)}return s.vao}
  let M=null,dead=false,raf=0,last=0,blank=true,shells=[],queue=[],next=0,show=3,time=0,o={date:new Date(),live:true,night:true},second=-1,share=low?.55:1,sum=0,cnt=0
  // Die Karte gibt ihre Kameramatrix nur an eigene Ebenen weiter. Diese Ebene zeichnet nichts und merkt sie sich nur.
  const layer={id:'fire-cam',type:'custom',renderingMode:'3d',render(_,a){const d=a.defaultProjectionData;M=d&&(d.projectionTransition??0)<.001?Float64Array.from(d.mainMatrix):null}}
  const hook=()=>{if(!dead&&!map.getLayer(layer.id))try{map.addLayer(layer);map.triggerRepaint()}catch{}}
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();dead=true;cv.hidden=true})
  host.append(cv);map.on('styledata',hook);hook()
  const merc=c=>[(c.lng+180)/360,.5-Math.log(Math.tan(Math.PI/4+c.lat*rad/2))/(2*Math.PI)]
  function view(){
   const c=map.getCenter(),W=cv.clientWidth,H=cv.clientHeight,zoom=map.getZoom();if(!M||!W||!H||zoom<8.5)return null
   const cl=Math.cos(c.lat*rad),[X,Y]=merc(c),s=1/(C*cl),z0=map.getTerrain?.()?map.queryTerrainElevation(c)||0:0,m=new Float32Array(16)
   for(let i=0;i<4;i++){m[i]=M[i]*s;m[4+i]=-M[4+i]*s;m[8+i]=M[8+i]*s;m[12+i]=M[i]*X+M[4+i]*Y+M[12+i]}
   const w0=m[11]*z0+m[15];if(!(w0>0))return null
   const ppm=512*2**zoom*s,focal=H/2/Math.tan((map.getVerticalFieldOfView?.()||36.87)*rad/2)
   return {c,cl,X,Y,W,H,z0,m,w0,ppm,focal,D:focal/ppm,p:map.getPitch()*rad,b:map.getBearing()*rad}
  }
  const floor=(v,x,y)=>map.getTerrain?.()?map.queryTerrainElevation([v.c.lng+x/(111320*v.cl),v.c.lat+y/110540])||0:0
  // Platz am Himmel suchen: Bildstelle und Entfernung würfeln, bis die Rakete frei über dem Boden steht.
  function place(v,sx,sy,frac,near){
   const f=[Math.sin(v.b),Math.cos(v.b)],sp=Math.sin(v.p),cp=Math.cos(v.p)
   for(let i=0;i<18;i++){
    const x=(sx??R(.93,.07))-.5,y=.5-(sy??R(.46,.1)),d=v.D*(near?near*(1-.04*i):R(2.3,.65)),rx=x*v.W/v.focal,ry=y*v.H/v.focal
    const fw=sp+cp*ry,e=[f[0]*(fw*d-sp*v.D)+f[1]*rx*d,f[1]*(fw*d-sp*v.D)-f[0]*rx*d,v.z0+cp*v.D+(sp*ry-cp)*d]
    const S=Math.max(frac*Math.min(v.W,v.H*1.2)*d/v.focal,30),z=floor(v,e[0],e[1]);if(e[2]-z<S*1.15||e[2]-z>S*14)continue
    let hid=false;if(map.getTerrain?.())for(const k of [.3,.5,.7,.85]){const cx=-f[0]*sp*v.D,cy=-f[1]*sp*v.D,cz=v.z0+cp*v.D;if(floor(v,cx+(e[0]-cx)*k,cy+(e[1]-cy)*k)>cz+(e[2]-cz)*k){hid=true;break}}
    if(!hid)return {x:e[0],y:e[1],z:e[2],S,ground:z}}
   return null}
  function fire(v,kind,at={}){
   const K=KIND[kind],q=place(v,at.sx,at.sy,at.frac??(kind==='text'?.2:kind==='mini'?R(.075,.05):kind==='willow'||kind==='palm'?R(.23,.17):R(.21,.11)),at.near);if(!q)return
   const c1=at.c1||(kind==='willow'?COL.gold:kind==='palm'?pick([COL.gold,COL.orange,COL.silver]):kind==='heart'?pick([COL.red,COL.pink]):pick(HUES)),c2=at.c2||(kind==='willow'||kind==='heart'||Math.random()<.45?c1:pick(HUES))
   shells.push({K,kind,X:v.X+q.x/(C*v.cl),Y:v.Y-q.y/(C*v.cl),z:q.z,ground:q.ground,S:q.S,t:at.now?0:-(at.rise??R(1.5,1)),rise:at.rise??1.3,seed:Math.random(),c1,c2,life:at.life??K.life,side:[Math.cos(v.b),-Math.sin(v.b),0],vao:kind==='text'?shape(at.text,n=>letters(at.text,n)):kind==='heart'?shape('heart',heart):none})
   const s=shells.at(-1);if(s.t<0)s.rise=-s.t}
  const later=(s,f)=>queue.push({at:time+s,f})
  // Batterie: schnelle Folge kleiner Schüsse, die sich fächerförmig öffnet.
  function battery(){const x=R(.8,.2),y=R(.42,.28),n=9,near=R(1.7,.9),c=pick(HUES),d=pick([.03,-.03]);for(let i=0;i<n;i++)later(i*.17,v=>fire(v,'mini',{sx:clamp(x+(i-4)*d,.05,.95),sy:y-.05*Math.sin(i/(n-1)*Math.PI),near,c1:i%2?c:COL.gold,rise:.8}))}
  function finale(sec){for(let t=0;t<sec;t+=.3)later(t,v=>fire(v,pick(['willow','chrys','peony','crackle','palm','ring'])));for(let t=0;t<sec;t+=2.2)later(t,battery)}
  const number=()=>later(0,v=>fire(v,'text',{text:String(year(o.date)),sx:.5,sy:.3,near:1.25,frac:.21,c1:COL.gold,c2:pick([COL.silver,COL.pink,COL.cyan]),rise:1.3}))
  function direct(dt){
   const d=o.live?new Date():o.date,sec=d.getSeconds(),max=Math.round((low?9:20)*share)
   if(o.live&&sec!==second){second=sec;const left=60-sec
    if(d.getMonth()===11&&d.getDate()===31&&d.getHours()===23&&d.getMinutes()===59&&left<=10){shells=shells.filter(s=>s.kind!=='text');later(0,v=>fire(v,'text',{text:String(left),sx:.5,sy:.3,near:1.25,frac:.21,now:true,life:1.15,c1:COL.gold,c2:COL.red}));return}
    if(d.getMonth()===0&&d.getDate()===1&&!d.getHours()&&!d.getMinutes()&&!sec){o.date=d;queue=[];number();finale(30);show=40}}
   for(let i=queue.length;i--;)if(queue[i].at<=time){const q=queue.splice(i,1)[0];if(shells.length<max+8)q.f(cam)}
   next-=dt;show-=dt;const I=power(d)
   if(show<=0){show=R(48,34);number();later(2.2,()=>finale(2+I*4))}
   if(next<=0){next=R(1.5,.5)*(1.9-1.5*I)/share;if(shells.length<max){if(Math.random()<.14)battery();else fire(cam,pick(['peony','peony','chrys','chrys','willow','palm','ring','crackle','crackle',Math.random()<.3?'heart':'peony']))}}
  }
  let cam=null
  function glow(v,s,x,y,z,r,col,smoke,flat){const u=G.u;g.uniform3f(u.pos,x,y,z);g.uniform1f(u.r,r);g.uniform4fv(u.col,col);g.uniform1f(u.smoke,smoke);g.uniform1f(u.flat_,flat);g.uniform1f(u.seed,s.seed);g.drawArrays(g.TRIANGLES,0,6)}
  function draw(v){
   const dpr=Math.min(devicePixelRatio||1,low?1.25:2)*(share<.6?.7:1),w=Math.round(v.W*dpr),h=Math.round(v.H*dpr);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
   // Wetterbilder kommen teils später dazu. Das Feuerwerk bleibt davor.
   if(cv.nextElementSibling?.classList.contains('mx-wx3-fx'))host.append(cv)
   g.viewport(0,0,w,h);g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);blank=false;g.enable(g.BLEND)
   const at=s=>[(s.X-v.X)*C*v.cl,(v.Y-s.Y)*C*v.cl]
   g.useProgram(G.p);g.bindVertexArray(none);g.uniformMatrix4fv(G.u.m,false,v.m);g.uniform2f(G.u.px,2/v.W,2/v.H);g.uniform1f(G.u.w0,v.w0);g.uniform1f(G.u.ppm,v.ppm)
   g.blendFunc(g.ONE,g.ONE_MINUS_SRC_ALPHA)
   for(const s of shells)if(s.t>.1&&s.kind!=='text'){const [x,y]=at(s),f=s.t/(s.life+1.6),lit=Math.exp(-s.t*1.6),a=(o.night?.13:.2)*clamp(s.t*2)*(1-f);if(a>.004)glow(v,s,x+s.side[0]*s.S*.1*s.t,y+s.side[1]*s.S*.1*s.t,s.z-s.S*.06*s.t,s.S*(.5+.32*s.t),(o.night?[.2,.21,.25]:[.55,.56,.6]).map((c,i)=>c+(s.c1[i]-c)*lit*.7).concat(a),1,0)}
   if(o.night)g.blendFunc(g.ONE,g.ONE)
   for(const s of shells){if(s.t<0)continue;const [x,y]=at(s),fl=Math.exp(-s.t*9),lit=Math.exp(-s.t*1.5)*(s.kind==='mini'?.4:1)
    if(fl>.02)glow(v,s,x,y,s.z,s.S*(.55+.5*s.t),[...s.c1.map(c=>c*.45+.55),fl*.6],0,0)
    if(o.night&&lit>.03&&s.t<s.life){glow(v,s,x,y,s.z,s.S*1.35,[...s.c1,lit*.3],0,0);glow(v,s,x,y,s.ground+s.S*.03,s.S*1.8,[...s.c1,lit*.42],0,1)}}
   g.useProgram(P.p);const u=P.u;g.uniformMatrix4fv(u.m,false,v.m);g.uniform1f(u.w0,v.w0);g.uniform1f(u.ppm,v.ppm);g.uniform1f(u.dpr,dpr);g.uniform1f(u.day,o.night?0:1)
   for(const s of shells){const [x,y]=at(s),K=s.K;g.bindVertexArray(s.vao)
    g.uniform3f(u.pos,x,y,s.z);g.uniform3fv(u.side,s.side);g.uniform3fv(u.c1,s.c1);g.uniform3fv(u.c2,s.c2);g.uniform1f(u.ground,s.ground);g.uniform1f(u.S,s.S);g.uniform1f(u.t,s.t);g.uniform1f(u.rise,s.rise);g.uniform1f(u.life,s.life);g.uniform1f(u.a,K.a);g.uniform1f(u.g,K.g);g.uniform1f(u.gap,K.d);g.uniform1f(u.seed,s.seed);g.uniform1f(u.size,s.kind==='mini'?.06:s.kind==='palm'?.05:s.kind==='text'?.026:.031);g.uniform1i(u.type,K.t);g.uniform1i(u.K,K.k);g.uniform1i(u.n,K.n)
    g.drawArrays(g.POINTS,0,s.t<0?90:K.n*K.k)}
   g.bindVertexArray(null)
  }
  const clear=()=>{if(!blank){g.clearColor(0,0,0,0);g.clear(g.COLOR_BUFFER_BIT);blank=true}}
  function step(dt){cam=view();if(!cam){clear();return false}
   time+=dt;for(const s of shells)s.t+=dt;shells=shells.filter(s=>s.t<s.life+1.6);direct(dt);draw(cam);return true}
  function loop(now){raf=0;if(dead)return;const ms=now-last;last=now
   // Tempobremse: 30 Bilder je Sekunde (Stromsparmodus) sind in Ordnung, darunter wird es weniger.
   if(ms>0&&ms<250){sum+=ms;if(++cnt>=90){if(sum/cnt>42)share=Math.max(.35,share*.7);sum=cnt=0}}
   step(Math.min(.1,ms/1000));raf=requestAnimationFrame(loop)}
  const wake=()=>{if(document.hidden){cancelAnimationFrame(raf);raf=0}else if(!raf&&!dead){last=performance.now();raf=requestAnimationFrame(loop)}}
  document.addEventListener('visibilitychange',wake);wake()
  return {set(n){o={...o,...n}},step,finale,number,stat:()=>({shells:shells.length,burst:shells.filter(s=>s.t>0).length,seen:!!cam,share}),
   destroy(){dead=true;cancelAnimationFrame(raf);document.removeEventListener('visibilitychange',wake);map.off('styledata',hook);try{if(map.getLayer(layer.id))map.removeLayer(layer.id)}catch{}cv.remove();g.getExtension('WEBGL_lose_context')?.loseContext()}}
 }
 return {isDay,year,power,create}
})()
if(typeof module==='object')module.exports=Fireworks
